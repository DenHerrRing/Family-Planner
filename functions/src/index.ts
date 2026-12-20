import * as admin from 'firebase-admin';
import { setGlobalOptions } from 'firebase-functions/v2';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import * as logger from 'firebase-functions/logger';
import {
  buildBonusTimeNotification,
  buildDailySummaryMessage,
  formatBonusMinutes,
  formatEuroCents,
  formatGermanIsoDate,
  getBerlinDateAndSlot,
  isCooldownElapsed,
  normalizeNotificationPrefs,
  type NotificationPreferencesData,
} from './helpers';

if (admin.apps.length === 0) {
  admin.initializeApp();
}

const REGION = 'europe-west3';
setGlobalOptions({ region: REGION, maxInstances: 10 });

const db = admin.firestore();
const messaging = admin.messaging();

interface MemberDoc {
  uid: string | null;
  linkedUid: string | null;
  displayName: string;
  role: 'parent' | 'child' | 'managed_child';
}

interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

type PreferenceFlag =
  | 'taskCreated'
  | 'taskDue'
  | 'taskApproval'
  | 'pinboardReminder'
  | 'shoppingItem'
  | 'bonusTime';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

async function getUserPrefs(uid: string): Promise<NotificationPreferencesData> {
  const snap = await db.doc(`users/${uid}/preferences/notifications`).get();
  return normalizeNotificationPrefs(
    snap.exists ? (snap.data() as Partial<NotificationPreferencesData>) : undefined
  );
}

async function getFamilyMembers(familyId: string): Promise<Map<string, MemberDoc>> {
  const snap = await db.collection(`families/${familyId}/members`).get();
  const map = new Map<string, MemberDoc>();
  for (const docSnap of snap.docs) {
    map.set(docSnap.id, docSnap.data() as MemberDoc);
  }
  return map;
}

function resolveMemberUid(members: Map<string, MemberDoc>, memberId: string | null): string | null {
  if (!memberId) return null;
  const member = members.get(memberId);
  if (!member) return null;
  return member.uid ?? member.linkedUid ?? null;
}

function getAllActiveMemberUids(members: Map<string, MemberDoc>, excludeUid?: string | null): string[] {
  const uids = new Set<string>();
  for (const m of members.values()) {
    if (m.uid && m.uid !== excludeUid) {
      uids.add(m.uid);
    }
  }
  return Array.from(uids);
}

function getParentUids(members: Map<string, MemberDoc>, excludeUid?: string | null): string[] {
  const uids = new Set<string>();
  for (const m of members.values()) {
    if (m.role === 'parent' && m.uid && m.uid !== excludeUid) {
      uids.add(m.uid);
    }
  }
  return Array.from(uids);
}

async function sendPushToUser(
  uid: string,
  payload: PushPayload
): Promise<{ sentCount: number; failedCount: number }> {
  const tokensSnap = await db.collection(`users/${uid}/pushTokens`).get();
  if (tokensSnap.empty) return { sentCount: 0, failedCount: 0 };

  const tokenDocs = tokensSnap.docs
    .map((d) => ({ ref: d.ref, token: String(d.data().token ?? '') }))
    .filter((item) => item.token.length >= 20);

  if (tokenDocs.length === 0) return { sentCount: 0, failedCount: 0 };

  const response = await messaging.sendEachForMulticast({
    tokens: tokenDocs.map((t) => t.token),
    data: {
      title: payload.title,
      body: payload.body,
      url: payload.url,
      tag: payload.tag,
    },
    webpush: {
      headers: {
        Urgency: 'high',
        TTL: '86400',
      },
      fcmOptions: {
        link: payload.url,
      },
    },
  });

  const cleanupDeletes: Promise<admin.firestore.WriteResult>[] = [];
  response.responses.forEach((res, idx) => {
    if (!res.success && res.error && INVALID_TOKEN_CODES.has(res.error.code)) {
      cleanupDeletes.push(tokenDocs[idx].ref.delete());
    }
  });
  if (cleanupDeletes.length > 0) {
    await Promise.allSettled(cleanupDeletes);
  }

  return {
    sentCount: response.successCount,
    failedCount: response.failureCount,
  };
}

async function sendPushToEligibleUsers(
  uids: string[],
  category: PreferenceFlag,
  payload: PushPayload
): Promise<void> {
  const uniqueUids = Array.from(new Set(uids.filter(Boolean)));
  await Promise.allSettled(
    uniqueUids.map(async (uid) => {
      const prefs = await getUserPrefs(uid);
      if (!prefs.enabled || !prefs[category]) return;
      await sendPushToUser(uid, payload);
    })
  );
}

/**
 * 1. Instant push when a new task is created.
 *    - Assigned task -> only the assigned member (if they have an account and != creator)
 *    - Unassigned ("Für alle") -> all other family members
 */
export const onTaskCreated = onDocumentCreated(
  {
    document: 'families/{familyId}/tasks/{taskId}',
    region: REGION,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const { familyId, taskId } = event.params;
    const task = snap.data();
    const title = String(task.title ?? 'Aufgabe');
    const createdBy = String(task.createdBy ?? '');
    const assigneeMemberId = (task.assigneeMemberId as string | null) ?? null;
    const dueDate = (task.dueDate as string | null) ?? null;
    const rewardCents = Number(task.rewardCents ?? 0);
    const rewardBonusMinutes = Number(task.rewardBonusMinutes ?? 0);

    const members = await getFamilyMembers(familyId);
    const creatorName = members.get(createdBy)?.displayName;

    let targetUids: string[] = [];
    if (assigneeMemberId) {
      const targetUid = resolveMemberUid(members, assigneeMemberId);
      if (targetUid && targetUid !== createdBy) {
        targetUids = [targetUid];
      }
    } else {
      targetUids = getAllActiveMemberUids(members, createdBy);
    }

    if (targetUids.length === 0) return;

    const extras: string[] = [];
    if (dueDate) extras.push(`Fällig: ${formatGermanIsoDate(dueDate)}`);
    if (rewardCents > 0) extras.push(`Bonus: ${formatEuroCents(rewardCents)}`);
    if (rewardBonusMinutes > 0) extras.push(`Bonuszeit: +${formatBonusMinutes(rewardBonusMinutes)}`);

    const bodyParts = [
      creatorName ? `${creatorName}: „${title}“` : `„${title}“`,
      ...extras,
    ];

    await sendPushToEligibleUsers(targetUids, 'taskCreated', {
      title: assigneeMemberId ? 'Neue Aufgabe für dich' : 'Neue Familien-Aufgabe',
      body: bodyParts.join(' · '),
      url: '/aufgaben',
      tag: `task-created-${taskId}`,
    });
  }
);

/**
 * 2. Instant push on task approval workflow transitions:
 *    - open -> pending_approval: notify all parents
 *    - pending_approval -> done: notify the child (with Euro bonus details;
 *      Bonuszeit pushes are handled by onAllowanceTransactionCreated to avoid duplicates)
 */
export const onTaskUpdated = onDocumentUpdated(
  {
    document: 'families/{familyId}/tasks/{taskId}',
    region: REGION,
  },
  async (event) => {
    const change = event.data;
    if (!change) return;

    const before = change.before.data();
    const after = change.after.data();
    if (!before || !after || before.status === after.status) return;

    const { familyId, taskId } = event.params;
    const title = String(after.title ?? 'Aufgabe');
    const members = await getFamilyMembers(familyId);

    // Child submitted task for parent approval
    if (after.status === 'pending_approval') {
      const submittedByUid = (after.completedBy as string | null) ?? null;
      const submitterName =
        (submittedByUid && members.get(submittedByUid)?.displayName) || 'Ein Kind';
      const parentUids = getParentUids(members, submittedByUid);
      if (parentUids.length === 0) return;

      await sendPushToEligibleUsers(parentUids, 'taskApproval', {
        title: 'Aufgabe wartet auf Freigabe',
        body: `${submitterName} hat „${title}“ als erledigt eingereicht.`,
        url: '/aufgaben',
        tag: `task-approval-${taskId}`,
      });
      return;
    }

    // Parent approved a previously submitted task
    if (before.status === 'pending_approval' && after.status === 'done') {
      const approvedByUid = (after.approvedBy as string | null) ?? null;
      const recipientUid =
        (after.completedBy as string | null) ??
        resolveMemberUid(members, (after.assigneeMemberId as string | null) ?? null);

      if (!recipientUid || recipientUid === approvedByUid) return;

      const rewardCents = Number(after.rewardCents ?? 0);
      const rewardBonusMinutes = Number(after.rewardBonusMinutes ?? 0);

      // If this task awards Bonuszeit and the child has Bonuszeit notifications enabled,
      // onAllowanceTransactionCreated sends the single combined Bonuszeit notification.
      if (rewardBonusMinutes > 0) {
        const recipientPrefs = await getUserPrefs(recipientUid);
        if (recipientPrefs.enabled && recipientPrefs.bonusTime) {
          return;
        }
      }

      const rewards: string[] = [];
      if (rewardCents > 0) rewards.push(`+${formatEuroCents(rewardCents)}`);

      const body =
        rewards.length > 0
          ? `„${title}“ wurde freigegeben — ${rewards.join(' & ')} gutgeschrieben!`
          : `„${title}“ wurde freigegeben. Super gemacht!`;

      await sendPushToEligibleUsers([recipientUid], 'taskApproval', {
        title: 'Aufgabe freigegeben! 🎉',
        body,
        url: rewards.length > 0 ? '/taschengeld' : '/aufgaben',
        tag: `task-approved-${taskId}`,
      });
    }
  }
);

/**
 * 3. Instant push when a new shopping item is added, with configurable
 *    per-recipient cooldown (1..60 min, default 10 min) per shopping list.
 */
export const onShoppingItemCreated = onDocumentCreated(
  {
    document: 'families/{familyId}/shoppingLists/{listId}/items/{itemId}',
    region: REGION,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const { familyId, listId } = event.params;
    const item = snap.data();
    if (item.checked) return;

    const addedBy = String(item.addedBy ?? '');
    const itemName = String(item.name ?? 'Neuer Artikel');

    const [members, listSnap] = await Promise.all([
      getFamilyMembers(familyId),
      db.doc(`families/${familyId}/shoppingLists/${listId}`).get(),
    ]);

    const listName = String(listSnap.data()?.name ?? 'Einkaufsliste');
    const adderName = members.get(addedBy)?.displayName ?? 'Jemand';
    const recipientUids = getAllActiveMemberUids(members, addedBy);
    if (recipientUids.length === 0) return;

    const nowMs = Date.now();
    await Promise.allSettled(
      recipientUids.map(async (uid) => {
        const prefs = await getUserPrefs(uid);
        if (!prefs.enabled || !prefs.shoppingItem) return;

        const stateRef = db.doc(`families/${familyId}/notificationState/shopping_${listId}_${uid}`);
        const shouldSend = await db.runTransaction(async (tx) => {
          const stateSnap = await tx.get(stateRef);
          const lastSentAt = stateSnap.data()?.lastSentAt as admin.firestore.Timestamp | undefined;
          const lastSentMs = lastSentAt?.toMillis();

          if (!isCooldownElapsed(lastSentMs, nowMs, prefs.shoppingCooldownMinutes)) {
            return false;
          }

          tx.set(
            stateRef,
            {
              lastSentAt: admin.firestore.Timestamp.fromMillis(nowMs),
              listId,
              uid,
            },
            { merge: true }
          );
          return true;
        });

        if (!shouldSend) return;

        await sendPushToUser(uid, {
          title: `Einkaufsliste · ${listName}`,
          body: `${adderName} hat „${itemName}“ hinzugefügt.`,
          url: '/einkauf',
          tag: `shopping-${listId}`,
        });
      })
    );
  }
);

/**
 * 4. Scheduled every 15 minutes in Europe/Berlin to deliver each user's
 *    personalized daily summary (default 08:00, customizable in 15-min steps)
 *    for due/overdue tasks and today's pinboard reminders.
 */
export const sendDailyReminders = onSchedule(
  {
    schedule: '*/15 * * * *',
    timeZone: 'Europe/Berlin',
    region: REGION,
  },
  async () => {
    const { today, slot } = getBerlinDateAndSlot(new Date());

    // Only inspect users who actually have at least one registered push token
    const tokenGroupSnap = await db.collectionGroup('pushTokens').get();
    if (tokenGroupSnap.empty) return;

    const candidateUids = new Set<string>();
    for (const docSnap of tokenGroupSnap.docs) {
      const userDocRef = docSnap.ref.parent.parent;
      if (userDocRef) candidateUids.add(userDocRef.id);
    }

    await Promise.allSettled(
      Array.from(candidateUids).map(async (uid) => {
        const prefs = await getUserPrefs(uid);
        if (!prefs.enabled) return;
        if (!prefs.taskDue && !prefs.pinboardReminder) return;
        if (prefs.dailyReminderTime !== slot) return;

        // Idempotency guard: send at most once per Berlin calendar day per user
        const dailyStateRef = db.doc(`users/${uid}/notificationState/dailyReminder`);
        const dailyStateSnap = await dailyStateRef.get();
        if (dailyStateSnap.data()?.lastSentDate === today) return;

        const userSnap = await db.doc(`users/${uid}`).get();
        const familyIds = Array.isArray(userSnap.data()?.familyIds)
          ? (userSnap.data()?.familyIds as string[])
          : [];
        if (familyIds.length === 0) return;

        const dueTodayTitles: string[] = [];
        const overdueTitles: string[] = [];
        const reminderTitles: string[] = [];

        for (const familyId of familyIds) {
          const memberSnap = await db.doc(`families/${familyId}/members/${uid}`).get();
          if (!memberSnap.exists) continue;
          const member = memberSnap.data() as MemberDoc;
          const isParent = member.role === 'parent';

          if (prefs.taskDue) {
            const openTasksSnap = await db
              .collection(`families/${familyId}/tasks`)
              .where('status', '==', 'open')
              .get();

            for (const tDoc of openTasksSnap.docs) {
              const t = tDoc.data();
              const dueDate = (t.dueDate as string | null) ?? null;
              if (!dueDate || dueDate > today) continue;

              const assigneeId = (t.assigneeMemberId as string | null) ?? null;
              // Match tasks assigned to this user OR unassigned ("Für alle")
              if (assigneeId !== null && assigneeId !== uid) continue;

              const tTitle = String(t.title ?? 'Aufgabe');
              if (dueDate < today) overdueTitles.push(tTitle);
              else dueTodayTitles.push(tTitle);
            }
          }

          if (prefs.pinboardReminder) {
            const familyNotesSnap = await db
              .collection(`families/${familyId}/notes`)
              .where('reminderDate', '==', today)
              .get();

            for (const nDoc of familyNotesSnap.docs) {
              reminderTitles.push(String(nDoc.data().title ?? 'Erinnerung'));
            }

            // Strictly parents-only for parentNotes
            if (isParent) {
              const parentNotesSnap = await db
                .collection(`families/${familyId}/parentNotes`)
                .where('reminderDate', '==', today)
                .get();

              for (const pDoc of parentNotesSnap.docs) {
                reminderTitles.push(String(pDoc.data().title ?? 'Eltern-Erinnerung'));
              }
            }
          }
        }

        const summary = buildDailySummaryMessage({
          dueTodayTitles,
          overdueTitles,
          reminderTitles,
        });
        if (!summary) return;

        await dailyStateRef.set(
          {
            lastSentDate: today,
            slot,
            sentAt: admin.firestore.FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        await sendPushToUser(uid, {
          title: summary.title,
          body: summary.body,
          url: summary.url,
          tag: `daily-reminder-${today}`,
        });
      })
    );

    logger.info('sendDailyReminders completed', { today, slot, usersChecked: candidateUids.size });
  }
);

/**
 * 5. Instant push to the child when Bonuszeit is added (task reward or parent credit)
 *    or deducted (redeemed) on their allowance account.
 */
export const onAllowanceTransactionCreated = onDocumentCreated(
  {
    document: 'families/{familyId}/allowanceAccounts/{accountId}/transactions/{txId}',
    region: REGION,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const { familyId, accountId, txId } = event.params;
    const tx = snap.data();
    const bonusMinutesDelta = Math.round(Number(tx.bonusMinutesDelta ?? 0));
    if (bonusMinutesDelta === 0) return;

    const accountSnap = await db.doc(`families/${familyId}/allowanceAccounts/${accountId}`).get();
    if (!accountSnap.exists) return;

    const accountData = accountSnap.data();
    const ownerUid = (accountData?.ownerUid as string | null) ?? null;
    const createdBy = String(tx.createdBy ?? '');
    if (!ownerUid || ownerUid === createdBy) return;

    const currentBalanceMinutes = Math.max(
      0,
      Math.round(Number(accountData?.bonusMinutesBalance ?? 0))
    );

    const notification = buildBonusTimeNotification({
      type: String(tx.type ?? ''),
      bonusMinutesDelta,
      amountCents: Math.round(Number(tx.amountCents ?? 0)),
      description: String(tx.description ?? ''),
      currentBalanceMinutes,
    });
    if (!notification) return;

    await sendPushToEligibleUsers([ownerUid], 'bonusTime', {
      title: notification.title,
      body: notification.body,
      url: notification.url,
      tag: `bonus-time-${txId}`,
    });
  }
);

/**
 * 6. Callable function so users can verify Android PWA push delivery
 *    with a single tap from the notification settings page.
 */
export const sendTestNotification = onCall({ region: REGION }, async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Bitte melde dich zuerst an.');
  }

  const uid = request.auth.uid;
  const result = await sendPushToUser(uid, {
    title: 'Family Planner · Test erfolgreich 🌿',
    body: 'Push-Benachrichtigungen sind auf diesem Gerät aktiv und funktionieren.',
    url: '/benachrichtigungen',
    tag: 'family-planner-test',
  });

  return result;
});
