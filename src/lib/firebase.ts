import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  connectAuthEmulator,
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  connectFirestoreEmulator,
  type Firestore,
} from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'demo-family-planner.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'demo-family-planner',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'demo-family-planner.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:0000000000000000000000',
};

export const isUsingEmulators = import.meta.env.VITE_USE_EMULATORS === 'true';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
auth.languageCode = 'de';

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
    ...(isUsingEmulators
      ? { experimentalForceLongPolling: true }
      : { experimentalAutoDetectLongPolling: true }),
  });
} catch {
  dbInstance = getFirestore(app);
}

export const db = dbInstance;

let emulatorsConnected = false;
if (isUsingEmulators && !emulatorsConnected) {
  const emulatorHost =
    typeof window !== 'undefined' && window.location.hostname
      ? window.location.hostname
      : 'localhost';
  try {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  } catch {
    // Already connected during HMR
  }
  try {
    connectFirestoreEmulator(db, emulatorHost, 8080);
  } catch {
    // Already connected during HMR
  }
  emulatorsConnected = true;
}
