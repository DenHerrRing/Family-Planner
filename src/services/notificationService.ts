import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, firebaseApp, FIREBASE_VAPID_KEY, functions } from '../lib/firebase';
import type { NotificationPreferences, PushTokenPlatform } from '../types/models';

const LOCAL_TOKEN_ID_KEY = 'family-planner-push-token-id';

export const DEFAULT_NOTIFICATION_PREFS: Omit<NotificationPreferences, 'updatedAt'> = {
  enabled: true,
  taskCreated: true,
  taskDue: true,
  taskApproval: true,
  pinboardReminder: true,
  shoppingItem: true,
  bonusTime: true,
  dailyReminderTime: '08:00',
  shoppingCooldownMinutes: 10,
};

export const DAILY_REMINDER_TIME_OPTIONS: string[] = Array.from({ length: 24 * 4 }, (_, i) => {
  const hh = String(Math.floor(i / 4)).padStart(2, '0');
  const mm = String((i % 4) * 15).padStart(2, '0');
  return `${hh}:${mm}`;
});

export function getStoredDeviceTokenId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(LOCAL_TOKEN_ID_KEY);
}

export async function isPushMessagingSupported(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return false;
  }
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function detectDeviceInfo(): { platform: PushTokenPlatform; deviceLabel: string } {
  if (typeof navigator === 'undefined') {
    return { platform: 'other', deviceLabel: 'Unbekanntes Gerät' };
  }
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      document.referrer.startsWith('android-app://');
    return {
      platform: 'android',
      deviceLabel: isStandalone ? 'Android App (PWA)' : 'Android Browser',
    };
  }
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return { platform: 'ios', deviceLabel: 'iPhone / iPad' };
  }
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) {
    return { platform: 'desktop', deviceLabel: 'Computer / Browser' };
  }
  return { platform: 'other', deviceLabel: 'Mobilgerät' };
}

async function hashTokenId(token: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(token);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32);
  }
  // Fallback deterministic ID (length >= 16)
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `tok_${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function ensureServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) {
    await navigator.serviceWorker.ready;
    return existing;
  }
  await navigator.serviceWorker.register('/sw.js');
  return navigator.serviceWorker.ready;
}

export async function enablePushOnThisDevice(uid: string): Promise<{ tokenId: string }> {
  if (!FIREBASE_VAPID_KEY) {
    throw new Error(
      'Der Web-Push-Schlüssel (VITE_FIREBASE_VAPID_KEY) ist noch nicht hinterlegt. Bitte zuerst in Firebase Cloud Messaging erzeugen und als GitHub-Secret eintragen.'
    );
  }

  const supported = await isPushMessagingSupported();
  if (!supported) {
    throw new Error('Dieser Browser unterstützt leider keine Web-Push-Benachrichtigungen.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'Benachrichtigungen wurden im Browser nicht erlaubt. Bitte erlaube sie in den Website-Einstellungen deines Browsers.'
    );
  }

  const registration = await ensureServiceWorkerRegistration();
  const messaging = getMessaging(firebaseApp);
  const token = await getToken(messaging, {
    vapidKey: FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error('Kein Push-Token erhalten. Bitte lade die App neu und versuche es erneut.');
  }

  const tokenId = await hashTokenId(token);
  const { platform, deviceLabel } = detectDeviceInfo();
  const tokenRef = doc(db, 'users', uid, 'pushTokens', tokenId);
  const existing = await getDoc(tokenRef);

  if (existing.exists()) {
    await setDoc(
      tokenRef,
      {
        token: existing.data().token,
        platform,
        deviceLabel,
        createdAt: existing.data().createdAt,
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } else {
    await setDoc(tokenRef, {
      token,
      platform,
      deviceLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Ensure default preferences document exists if user hasn't saved preferences yet
  const prefsRef = doc(db, 'users', uid, 'preferences', 'notifications');
  const prefsSnap = await getDoc(prefsRef);
  if (!prefsSnap.exists()) {
    await setDoc(prefsRef, {
      ...DEFAULT_NOTIFICATION_PREFS,
      updatedAt: serverTimestamp(),
    });
  }

  window.localStorage.setItem(LOCAL_TOKEN_ID_KEY, tokenId);
  return { tokenId };
}

export async function disablePushOnThisDevice(uid: string): Promise<void> {
  const storedId = getStoredDeviceTokenId();
  try {
    const supported = await isPushMessagingSupported();
    if (supported) {
      const messaging = getMessaging(firebaseApp);
      await deleteToken(messaging);
    }
  } catch {
    // Ignore FCM delete errors if token was already invalidated
  }

  if (storedId) {
    try {
      await deleteDoc(doc(db, 'users', uid, 'pushTokens', storedId));
    } catch {
      // Ignore if already removed
    }
    window.localStorage.removeItem(LOCAL_TOKEN_ID_KEY);
  }
}

export async function deletePushTokenById(uid: string, tokenId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'pushTokens', tokenId));
  if (getStoredDeviceTokenId() === tokenId) {
    window.localStorage.removeItem(LOCAL_TOKEN_ID_KEY);
  }
}

export async function saveNotificationPreferences(
  uid: string,
  prefs: Omit<NotificationPreferences, 'updatedAt'>
): Promise<void> {
  const clampedCooldown = Math.max(1, Math.min(60, Math.round(prefs.shoppingCooldownMinutes || 10)));
  const validTime = DAILY_REMINDER_TIME_OPTIONS.includes(prefs.dailyReminderTime)
    ? prefs.dailyReminderTime
    : '08:00';

  await setDoc(doc(db, 'users', uid, 'preferences', 'notifications'), {
    enabled: Boolean(prefs.enabled),
    taskCreated: Boolean(prefs.taskCreated),
    taskDue: Boolean(prefs.taskDue),
    taskApproval: Boolean(prefs.taskApproval),
    pinboardReminder: Boolean(prefs.pinboardReminder),
    shoppingItem: Boolean(prefs.shoppingItem),
    bonusTime: Boolean(prefs.bonusTime),
    dailyReminderTime: validTime,
    shoppingCooldownMinutes: clampedCooldown,
    updatedAt: serverTimestamp(),
  });
}

export async function sendTestPushNotification(): Promise<{
  sentCount: number;
  failedCount: number;
}> {
  const callable = httpsCallable<undefined, { sentCount: number; failedCount: number }>(
    functions,
    'sendTestNotification'
  );
  const res = await callable();
  return res.data;
}
