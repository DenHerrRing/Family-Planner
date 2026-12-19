import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import type { UserProfile } from '../types/models';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  setActiveFamilyId: (familyId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const inFlightProfileSync = new Map<string, Promise<void>>();

async function ensureUserProfile(user: User, explicitDisplayName?: string): Promise<void> {
  const existing = inFlightProfileSync.get(user.uid);
  if (existing && !explicitDisplayName) {
    return existing;
  }

  const run = (async () => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    const displayName =
      explicitDisplayName?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0] ||
      'Familienmitglied';

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: user.email || '',
        displayName,
        photoURL: user.photoURL || null,
        activeFamilyId: null,
        familyIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (explicitDisplayName && snap.data().displayName !== displayName) {
      await updateDoc(userRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  })().finally(() => {
    if (inFlightProfileSync.get(user.uid) === run) {
      inFlightProfileSync.delete(user.uid);
    }
  });

  inFlightProfileSync.set(user.uid, run);
  return run;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      setUser(firebaseUser);

      if (!firebaseUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        await ensureUserProfile(firebaseUser);
      } catch (err) {
        console.error('Fehler beim Initialisieren des Nutzerprofils:', err);
      }

      const userRef = doc(db, 'users', firebaseUser.uid);
      unsubProfile = onSnapshot(
        userRef,
        (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          }
          setLoading(false);
        },
        (err) => {
          console.error('Fehler beim Laden des Nutzerprofils:', err);
          setLoading(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureUserProfile(cred.user);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    await ensureUserProfile(cred.user);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cleanName = displayName.trim();
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }
    await ensureUserProfile(cred.user, cleanName);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const setActiveFamilyId = async (familyId: string) => {
    if (!user) return;
    await updateDoc(doc(db, 'users', user.uid), {
      activeFamilyId: familyId,
      updatedAt: serverTimestamp(),
    });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        signOut,
        setActiveFamilyId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth muss innerhalb von AuthProvider verwendet werden.');
  return ctx;
}
