import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import type { Family, FamilyMember } from '../types/models';

interface FamilySummary {
  id: string;
  name: string;
}

interface FamilyContextValue {
  family: Family | null;
  familyId: string | null;
  families: FamilySummary[];
  members: FamilyMember[];
  activeMembers: FamilyMember[];
  childMembers: FamilyMember[];
  currentMember: FamilyMember | null;
  isParent: boolean;
  isChild: boolean;
  loading: boolean;
  isOnline: boolean;
  getMemberById: (memberId: string | null | undefined) => FamilyMember | undefined;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { user, profile, setActiveFamilyId } = useAuth();
  const [family, setFamily] = useState<Family | null>(null);
  const [loadedFamilyId, setLoadedFamilyId] = useState<string | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [families, setFamilies] = useState<FamilySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeFamilyId = profile?.activeFamilyId ?? profile?.familyIds?.[0] ?? null;

  // Load summary names for all families the user belongs to (supports multi-family switching)
  useEffect(() => {
    const ids = profile?.familyIds ?? [];
    if (!user || ids.length === 0) {
      setFamilies([]);
      return;
    }

    let cancelled = false;
    Promise.all(
      ids.map(async (id) => {
        try {
          const snap = await getDoc(doc(db, 'families', id));
          if (snap.exists()) {
            return { id, name: (snap.data().name as string) || 'Familie' };
          }
        } catch {
          // Ignore inaccessible/deleted family
        }
        return null;
      })
    ).then((results) => {
      if (!cancelled) {
        setFamilies(results.filter((r): r is FamilySummary => r !== null));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, profile?.familyIds]);

  // Ensure activeFamilyId is persisted if user has families but activeFamilyId is null
  useEffect(() => {
    if (user && profile && !profile.activeFamilyId && profile.familyIds.length > 0) {
      setActiveFamilyId(profile.familyIds[0]).catch(() => undefined);
    }
  }, [user, profile, setActiveFamilyId]);

  useEffect(() => {
    if (!user || !activeFamilyId) {
      setFamily(null);
      setLoadedFamilyId(null);
      setMembers([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    let familyLoaded = false;
    let membersLoaded = false;
    const maybeDone = () => {
      if (familyLoaded && membersLoaded) {
        setLoadedFamilyId(activeFamilyId);
        setLoading(false);
      }
    };

    const unsubFamily = onSnapshot(
      doc(db, 'families', activeFamilyId),
      (snap) => {
        if (snap.exists()) {
          setFamily({ id: snap.id, ...(snap.data() as Omit<Family, 'id'>) });
        } else {
          setFamily(null);
        }
        familyLoaded = true;
        maybeDone();
      },
      (err) => {
        console.error('Fehler beim Laden der Familie:', err);
        setFamily(null);
        familyLoaded = true;
        maybeDone();
      }
    );

    const membersQuery = query(
      collection(db, 'families', activeFamilyId, 'members'),
      orderBy('createdAt', 'asc')
    );

    const unsubMembers = onSnapshot(
      membersQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FamilyMember, 'id'>),
        }));
        setMembers(list);
        membersLoaded = true;
        maybeDone();
      },
      (err) => {
        console.error('Fehler beim Laden der Familienmitglieder:', err);
        setMembers([]);
        membersLoaded = true;
        maybeDone();
      }
    );

    return () => {
      unsubFamily();
      unsubMembers();
    };
  }, [user, activeFamilyId]);

  const effectiveLoading =
    loading || Boolean(user && activeFamilyId && loadedFamilyId !== activeFamilyId);

  const currentMember = useMemo(() => {
    if (!user) return null;
    return members.find((m) => m.id === user.uid || m.uid === user.uid) ?? null;
  }, [members, user]);

  // Hide managed_child records that were already linked to a real child login to prevent duplicate rows
  const activeMembers = useMemo(
    () => members.filter((m) => !(m.role === 'managed_child' && m.linkedUid)),
    [members]
  );

  const childMembers = useMemo(
    () => activeMembers.filter((m) => m.role === 'child' || m.role === 'managed_child'),
    [activeMembers]
  );

  const getMemberById = (memberId: string | null | undefined) => {
    if (!memberId) return undefined;
    const direct = members.find((m) => m.id === memberId);
    if (direct && direct.role === 'managed_child' && direct.linkedUid) {
      return members.find((m) => m.id === direct.linkedUid) ?? direct;
    }
    return direct;
  };

  const isParent = currentMember?.role === 'parent';
  const isChild = currentMember?.role === 'child';

  return (
    <FamilyContext.Provider
      value={{
        family,
        familyId: family?.id ?? activeFamilyId,
        families,
        members,
        activeMembers,
        childMembers,
        currentMember,
        isParent,
        isChild,
        loading: effectiveLoading,
        isOnline,
        getMemberById,
      }}
    >
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily(): FamilyContextValue {
  const ctx = useContext(FamilyContext);
  if (!ctx) throw new Error('useFamily muss innerhalb von FamilyProvider verwendet werden.');
  return ctx;
}
