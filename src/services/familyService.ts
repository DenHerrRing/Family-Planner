import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  updateDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { DEFAULT_SHOPPING_LISTS } from '../lib/constants';
import {
  currentMonthKey,
  generateInviteCode,
  todayIsoDate,
} from '../lib/format';
import { buildDefaultBudgetEntries } from './financeService';
import type {
  AllowanceFrequency,
  FamilyInvite,
  InviteRole,
} from '../types/models';

export interface CreateFamilyInput {
  familyName: string;
  creatorUid: string;
  creatorEmail?: string;
  creatorDisplayName: string;
  creatorColor: string;
  creatorEmoji: string;
  seedDemoData?: boolean;
}

export async function createFamily(input: CreateFamilyInput): Promise<string> {
  const familyRef = doc(collection(db, 'families'));
  const familyId = familyRef.id;
  const memberRef = doc(db, 'families', familyId, 'members', input.creatorUid);
  const userRef = doc(db, 'users', input.creatorUid);
  const userSnap = await getDoc(userRef);

  const batch = writeBatch(db);
  batch.set(familyRef, {
    name: input.familyName.trim(),
    currency: 'EUR',
    createdBy: input.creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    uid: input.creatorUid,
    displayName: input.creatorDisplayName.trim() || 'Elternteil',
    role: 'parent',
    color: input.creatorColor,
    avatarEmoji: input.creatorEmoji,
    allowanceAccountId: null,
    linkedUid: null,
    inviteCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (userSnap.exists()) {
    batch.update(userRef, {
      activeFamilyId: familyId,
      familyIds: arrayUnion(familyId),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(userRef, {
      uid: input.creatorUid,
      email: input.creatorEmail || '',
      displayName: input.creatorDisplayName.trim() || 'Elternteil',
      photoURL: null,
      activeFamilyId: familyId,
      familyIds: [familyId],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();

  // Initialize default shopping lists after parent membership is established
  const initBatch = writeBatch(db);
  const listIds: string[] = [];

  for (const list of DEFAULT_SHOPPING_LISTS) {
    const listRef = doc(collection(db, 'families', familyId, 'shoppingLists'));
    listIds.push(listRef.id);
    initBatch.set(listRef, {
      name: list.name,
      icon: list.icon,
      sortOrder: list.sortOrder,
      createdBy: input.creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await initBatch.commit();

  if (input.seedDemoData) {
    await seedSampleFamilyData(familyId, input.creatorUid, listIds[0], listIds[1]);
  }

  return familyId;
}

async function seedSampleFamilyData(
  familyId: string,
  creatorUid: string,
  supermarketListId: string,
  drugstoreListId?: string
): Promise<void> {
  const today = todayIsoDate();
  const monthKey = currentMonthKey();
  const childId = `mc_${generateInviteCode(6).toLowerCase()}`;
  const child2Id = `mc_${generateInviteCode(6).toLowerCase()}`;

  const batch = writeBatch(db);

  // Two managed child profiles
  batch.set(doc(db, 'families', familyId, 'members', childId), {
    uid: null,
    displayName: 'Mia',
    role: 'managed_child',
    color: 'sage',
    avatarEmoji: '🦊',
    allowanceAccountId: childId,
    linkedUid: null,
    inviteCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'families', familyId, 'members', child2Id), {
    uid: null,
    displayName: 'Jonas',
    role: 'managed_child',
    color: 'ocean',
    avatarEmoji: '🚀',
    allowanceAccountId: child2Id,
    linkedUid: null,
    inviteCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Allowance accounts
  batch.set(doc(db, 'families', familyId, 'allowanceAccounts', childId), {
    memberId: childId,
    ownerUid: null,
    balanceCents: 3850,
    starsBalance: 14,
    regularAmountCents: 1000,
    regularFrequency: 'weekly',
    lastRegularPeriodKey: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'families', familyId, 'allowanceAccounts', child2Id), {
    memberId: child2Id,
    ownerUid: null,
    balanceCents: 2400,
    starsBalance: 9,
    regularAmountCents: 500,
    regularFrequency: 'weekly',
    lastRegularPeriodKey: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample allowance transactions & goals
  batch.set(doc(collection(db, 'families', familyId, 'allowanceAccounts', childId, 'transactions')), {
    type: 'deposit',
    amountCents: 3500,
    starsDelta: 0,
    description: 'Startguthaben Spardose',
    taskId: null,
    periodKey: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'allowanceAccounts', childId, 'transactions')), {
    type: 'task_bonus',
    amountCents: 350,
    starsDelta: 4,
    description: 'Bonus: Spülmaschine ausgeräumt',
    taskId: null,
    periodKey: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'allowanceAccounts', childId, 'goals')), {
    title: 'Neues Fahrradlicht & Korb',
    targetCents: 5500,
    emoji: '🚲',
    completed: false,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'allowanceAccounts', child2Id, 'goals')), {
    title: 'LEGO Technic Bausatz',
    targetCents: 4500,
    emoji: '🧱',
    completed: false,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample shopping items
  const supermarketItems = [
    { name: 'Bio-Äpfel', quantity: 1, unit: 'kg', category: 'produce', checked: false },
    { name: 'Vollmilch', quantity: 2, unit: 'l', category: 'dairy', checked: false },
    { name: 'Sauerteigbrot', quantity: 1, unit: 'Stk.', category: 'bakery', checked: false },
    { name: 'Haferflocken', quantity: 2, unit: 'Packung', category: 'pantry', checked: false },
    { name: 'Apfelschorle', quantity: 1, unit: 'Flasche', category: 'drinks', checked: true },
  ];

  for (const item of supermarketItems) {
    batch.set(
      doc(collection(db, 'families', familyId, 'shoppingLists', supermarketListId, 'items')),
      {
        ...item,
        checkedBy: item.checked ? creatorUid : null,
        addedBy: creatorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  }

  if (drugstoreListId) {
    batch.set(
      doc(collection(db, 'families', familyId, 'shoppingLists', drugstoreListId, 'items')),
      {
        name: 'Kinder-Zahnpasta',
        quantity: 2,
        unit: 'Stk.',
        category: 'drugstore',
        checked: false,
        checkedBy: null,
        addedBy: creatorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  }

  // Frequent items
  for (const freq of [
    { name: 'Vollmilch', defaultCategory: 'dairy', defaultUnit: 'l', useCount: 12 },
    { name: 'Bananen', defaultCategory: 'produce', defaultUnit: 'Bund', useCount: 9 },
    { name: 'Eier (Freiland)', defaultCategory: 'dairy', defaultUnit: 'Packung', useCount: 8 },
    { name: 'Brot', defaultCategory: 'bakery', defaultUnit: 'Stk.', useCount: 10 },
  ]) {
    const normalizedName = freq.name.toLowerCase();
    batch.set(doc(db, 'families', familyId, 'frequentItems', normalizedName.replace(/[^a-z0-9]/g, '_')), {
      ...freq,
      normalizedName,
      lastUsedAt: serverTimestamp(),
    });
  }

  // Sample tasks (including one waiting for approval!)
  batch.set(doc(collection(db, 'families', familyId, 'tasks')), {
    title: 'Zimmer aufräumen & Schreibtisch wischen',
    description: 'Alles vom Boden wegräumen und Bücher ins Regal stellen.',
    assigneeMemberId: childId,
    dueDate: today,
    recurrence: 'weekly',
    rewardCents: 200,
    rewardStars: 3,
    requiresApproval: true,
    status: 'pending_approval',
    completedBy: childId,
    approvedBy: null,
    completedAt: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'tasks')), {
    title: 'Biomüll & Papier rausbringen',
    description: 'Blaue Tonne steht morgen früh an der Straße.',
    assigneeMemberId: child2Id,
    dueDate: today,
    recurrence: 'weekly',
    rewardCents: 150,
    rewardStars: 2,
    requiresApproval: true,
    status: 'open',
    completedBy: null,
    approvedBy: null,
    completedAt: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'tasks')), {
    title: 'Wocheneinkauf planen',
    description: 'Vorräte prüfen und Supermarkt-Liste ergänzen.',
    assigneeMemberId: creatorUid,
    dueDate: today,
    recurrence: 'weekly',
    rewardCents: 0,
    rewardStars: 0,
    requiresApproval: false,
    status: 'open',
    completedBy: null,
    approvedBy: null,
    completedAt: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample Pinboard notes (family + parent-only)
  batch.set(doc(collection(db, 'families', familyId, 'notes')), {
    type: 'contact',
    title: 'Kinderarztpraxis Dr. Weber',
    content: 'Sprechzeiten Mo–Fr 8:00–12:30 Uhr, Akutsprechstunde ab 11:00 Uhr.',
    phone: '030 456 78 90',
    address: 'Lindenstraße 14, 10115 Berlin',
    reminderDate: null,
    color: 'sage',
    pinned: true,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'notes')), {
    type: 'reminder',
    title: 'Sportzeug & Schwimmsachen einpacken',
    content: 'Dienstags Schwimmunterricht (Handtuch + Schwimmbrille nicht vergessen!).',
    phone: null,
    address: null,
    reminderDate: today,
    color: 'honey',
    pinned: true,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'parentNotes')), {
    type: 'note',
    title: 'Geschenkideen Geburtstag Mia',
    content: '1. Fahrradkorb in Salbeigrün\n2. Aquarell-Set\n3. Hörspiel-Gutschein',
    phone: null,
    address: null,
    reminderDate: null,
    color: 'peach',
    pinned: true,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sample Finance entries, budget & recurring templates
  const financeEntries = [
    { type: 'income', amountCents: 385000, category: 'salary', note: 'Monatsgehalt', day: '01' },
    { type: 'income', amountCents: 51000, category: 'child_benefit', note: 'Kindergeld (2 Kinder)', day: '05' },
    { type: 'expense', amountCents: 145000, category: 'housing', note: 'Warmmiete & Strom', day: '02' },
    { type: 'expense', amountCents: 18450, category: 'groceries', note: 'Wocheneinkauf Supermarkt', day: '06' },
    { type: 'expense', amountCents: 9200, category: 'kids', note: 'Schulbedarf & Sportverein', day: '09' },
    { type: 'expense', amountCents: 6490, category: 'leisure', note: 'Schwimmbad & Eis am Wochenende', day: '12' },
  ] as const;

  for (const tx of financeEntries) {
    batch.set(doc(collection(db, 'families', familyId, 'financeTransactions')), {
      type: tx.type,
      amountCents: tx.amountCents,
      category: tx.category,
      date: `${monthKey}-${tx.day}`,
      monthKey,
      paidByMemberId: creatorUid,
      note: tx.note,
      recurringTemplateId: null,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const seedLimits = {
    groceries: 65000,
    housing: 155000,
    kids: 25000,
    leisure: 18000,
    mobility: 20000,
  };
  batch.set(doc(db, 'families', familyId, 'financeBudgets', monthKey), {
    monthKey,
    limitsByCategory: seedLimits,
    entries: buildDefaultBudgetEntries(seedLimits),
    updatedBy: creatorUid,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'financeRecurring')), {
    type: 'expense',
    title: 'Warmmiete',
    amountCents: 132000,
    category: 'housing',
    dayOfMonth: 1,
    active: true,
    lastAppliedMonth: monthKey,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(collection(db, 'families', familyId, 'financeRecurring')), {
    type: 'expense',
    title: 'Internet & Mobilfunk',
    amountCents: 5490,
    category: 'subscriptions',
    dayOfMonth: 15,
    active: true,
    lastAppliedMonth: null,
    createdBy: creatorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
}

export async function lookupInvite(rawCode: string): Promise<FamilyInvite | null> {
  const code = rawCode.trim().toUpperCase();
  if (code.length < 6) return null;
  const snap = await getDoc(doc(db, 'invites', code));
  if (!snap.exists()) return null;
  return snap.data() as FamilyInvite;
}

export async function createInvite(params: {
  familyId: string;
  familyName: string;
  role: InviteRole;
  createdBy: string;
  targetMemberId?: string | null;
  maxUses?: number;
  validDays?: number;
}): Promise<string> {
  const code = generateInviteCode(8);
  const expiresAt = Timestamp.fromDate(
    new Date(Date.now() + (params.validDays ?? 7) * 24 * 60 * 60 * 1000)
  );
  const maxUses = params.targetMemberId ? 1 : Math.max(1, Math.min(20, params.maxUses ?? 5));

  const batch = writeBatch(db);
  batch.set(doc(db, 'invites', code), {
    code,
    familyId: params.familyId,
    familyName: params.familyName,
    role: params.role,
    targetMemberId: params.targetMemberId ?? null,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    expiresAt,
    maxUses,
    usedCount: 0,
    active: true,
  });
  await batch.commit();
  return code;
}

export async function deactivateInvite(code: string): Promise<void> {
  await updateDoc(doc(db, 'invites', code), {
    active: false,
  });
}

export async function joinFamilyByInvite(params: {
  code: string;
  uid: string;
  email?: string;
  displayName: string;
  color: string;
  avatarEmoji: string;
}): Promise<string> {
  const cleanCode = params.code.trim().toUpperCase();
  const inviteRef = doc(db, 'invites', cleanCode);
  const inviteSnap = await getDoc(inviteRef);
  if (!inviteSnap.exists()) {
    throw new Error('Einladungscode wurde nicht gefunden.');
  }
  const invite = inviteSnap.data() as FamilyInvite;
  if (!invite.active) {
    throw new Error('Dieser Einladungscode wurde deaktiviert.');
  }
  if (invite.usedCount >= invite.maxUses) {
    throw new Error('Dieser Einladungscode wurde bereits vollständig verwendet.');
  }
  if (invite.expiresAt.toDate().getTime() < Date.now()) {
    throw new Error('Dieser Einladungscode ist abgelaufen.');
  }

  const familyId = invite.familyId;
  const allowanceAccountId =
    invite.role === 'child' ? invite.targetMemberId ?? params.uid : null;
  const userRef = doc(db, 'users', params.uid);
  const userSnap = await getDoc(userRef);

  const batch = writeBatch(db);

  batch.update(inviteRef, {
    usedCount: increment(1),
  });

  batch.set(doc(db, 'families', familyId, 'members', params.uid), {
    uid: params.uid,
    displayName: params.displayName.trim() || 'Mitglied',
    role: invite.role,
    color: params.color,
    avatarEmoji: params.avatarEmoji,
    allowanceAccountId,
    linkedUid: null,
    inviteCode: cleanCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (invite.role === 'child') {
    if (invite.targetMemberId) {
      batch.update(doc(db, 'families', familyId, 'members', invite.targetMemberId), {
        linkedUid: params.uid,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'families', familyId, 'allowanceAccounts', invite.targetMemberId), {
        ownerUid: params.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(doc(db, 'families', familyId, 'allowanceAccounts', params.uid), {
        memberId: params.uid,
        ownerUid: params.uid,
        balanceCents: 0,
        starsBalance: 0,
        regularAmountCents: 0,
        regularFrequency: 'none',
        lastRegularPeriodKey: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  if (userSnap.exists()) {
    batch.update(userRef, {
      activeFamilyId: familyId,
      familyIds: arrayUnion(familyId),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(userRef, {
      uid: params.uid,
      email: params.email || '',
      displayName: params.displayName.trim() || 'Mitglied',
      photoURL: null,
      activeFamilyId: familyId,
      familyIds: [familyId],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return familyId;
}

export async function addManagedChild(params: {
  familyId: string;
  displayName: string;
  color: string;
  avatarEmoji: string;
  initialBalanceCents?: number;
  regularAmountCents?: number;
  regularFrequency?: AllowanceFrequency;
  createdBy: string;
}): Promise<string> {
  const memberId = `mc_${generateInviteCode(8).toLowerCase()}`;
  const initialBalance = Math.max(0, Math.round(params.initialBalanceCents ?? 0));
  const regularAmount = Math.max(0, Math.round(params.regularAmountCents ?? 0));
  const frequency = params.regularFrequency ?? 'none';

  const batch = writeBatch(db);

  batch.set(doc(db, 'families', params.familyId, 'members', memberId), {
    uid: null,
    displayName: params.displayName.trim(),
    role: 'managed_child',
    color: params.color,
    avatarEmoji: params.avatarEmoji,
    allowanceAccountId: memberId,
    linkedUid: null,
    inviteCode: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'families', params.familyId, 'allowanceAccounts', memberId), {
    memberId,
    ownerUid: null,
    balanceCents: initialBalance,
    starsBalance: 0,
    regularAmountCents: regularAmount,
    regularFrequency: frequency,
    lastRegularPeriodKey: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (initialBalance > 0) {
    batch.set(
      doc(collection(db, 'families', params.familyId, 'allowanceAccounts', memberId, 'transactions')),
      {
        type: 'deposit',
        amountCents: initialBalance,
        starsDelta: 0,
        description: 'Startguthaben',
        taskId: null,
        periodKey: null,
        createdBy: params.createdBy,
        createdAt: serverTimestamp(),
      }
    );
  }

  await batch.commit();
  return memberId;
}

export async function updateMemberProfile(
  familyId: string,
  memberId: string,
  data: { displayName?: string; color?: string; avatarEmoji?: string }
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'members', memberId), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function updateFamilyName(familyId: string, name: string): Promise<void> {
  await updateDoc(doc(db, 'families', familyId), {
    name: name.trim(),
    updatedAt: serverTimestamp(),
  });
}

export async function removeFamilyMember(familyId: string, memberId: string): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'members', memberId));
}
