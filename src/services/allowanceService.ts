import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  increment,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatAllowancePeriodLabel, formatBonusMinutes } from '../lib/format';
import type { AllowanceAccount, AllowanceFrequency } from '../types/models';

export async function recordAllowanceEntry(params: {
  familyId: string;
  accountId: string;
  type: 'deposit' | 'withdrawal';
  amountCents: number;
  description: string;
  createdBy: string;
}): Promise<void> {
  const rawCents = Math.max(0, Math.round(params.amountCents));
  const signedCents = params.type === 'withdrawal' ? -rawCents : rawCents;

  const accountRef = doc(db, 'families', params.familyId, 'allowanceAccounts', params.accountId);
  const txRef = doc(
    collection(db, 'families', params.familyId, 'allowanceAccounts', params.accountId, 'transactions')
  );

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(accountRef);
    if (!snap.exists()) {
      throw new Error('Taschengeld-Konto wurde nicht gefunden.');
    }
    const currentMinutes = Math.max(0, Math.round(Number(snap.data().bonusMinutesBalance ?? 0)));

    tx.update(accountRef, {
      balanceCents: increment(signedCents),
      bonusMinutesBalance: currentMinutes,
      starsBalance: deleteField(),
      updatedAt: serverTimestamp(),
    });

    tx.set(txRef, {
      type: params.type,
      amountCents: signedCents,
      bonusMinutesDelta: 0,
      description:
        params.description.trim() || (params.type === 'deposit' ? 'Einzahlung' : 'Ausgabe'),
      taskId: null,
      periodKey: null,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
    });
  });
}

export async function recordBonusTimeEntry(params: {
  familyId: string;
  accountId: string;
  type: 'bonus_time_credit' | 'bonus_time_redeem';
  minutes: number;
  description: string;
  createdBy: string;
}): Promise<void> {
  const cleanMinutes = Math.max(0, Math.round(params.minutes));
  if (cleanMinutes <= 0) return;

  const accountRef = doc(db, 'families', params.familyId, 'allowanceAccounts', params.accountId);
  const txRef = doc(
    collection(db, 'families', params.familyId, 'allowanceAccounts', params.accountId, 'transactions')
  );

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(accountRef);
    if (!snap.exists()) {
      throw new Error('Taschengeld-Konto wurde nicht gefunden.');
    }
    const currentMinutes = Math.max(0, Math.round(Number(snap.data().bonusMinutesBalance ?? 0)));

    if (params.type === 'bonus_time_redeem' && cleanMinutes > currentMinutes) {
      throw new Error(
        `Es stehen aktuell nur ${formatBonusMinutes(currentMinutes)} Bonuszeit zur Verfügung.`
      );
    }

    const signedDelta = params.type === 'bonus_time_redeem' ? -cleanMinutes : cleanMinutes;
    const nextMinutes = Math.max(0, currentMinutes + signedDelta);

    tx.update(accountRef, {
      bonusMinutesBalance: nextMinutes,
      starsBalance: deleteField(),
      updatedAt: serverTimestamp(),
    });

    tx.set(txRef, {
      type: params.type,
      amountCents: 0,
      bonusMinutesDelta: signedDelta,
      description:
        params.description.trim() ||
        (params.type === 'bonus_time_credit' ? 'Bonuszeit gutgeschrieben' : 'Bonuszeit eingelöst'),
      taskId: null,
      periodKey: null,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
    });
  });
}

export async function updateAllowanceSchedule(
  familyId: string,
  accountId: string,
  regularAmountCents: number,
  regularFrequency: AllowanceFrequency
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'allowanceAccounts', accountId), {
    regularAmountCents: Math.max(0, Math.round(regularAmountCents)),
    regularFrequency,
    updatedAt: serverTimestamp(),
  });
}

export async function creditRegularAllowance(params: {
  familyId: string;
  account: AllowanceAccount;
  periodKey: string;
  parentUid: string;
}): Promise<boolean> {
  const { familyId, account, periodKey, parentUid } = params;
  if (account.regularFrequency === 'none' || account.regularAmountCents <= 0) return false;

  const accountRef = doc(db, 'families', familyId, 'allowanceAccounts', account.id);
  const txRef = doc(
    db,
    'families',
    familyId,
    'allowanceAccounts',
    account.id,
    'transactions',
    `reg_${periodKey}`
  );

  let credited = false;
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(accountRef);
    if (!snap.exists()) return;
    if (snap.data().lastRegularPeriodKey === periodKey) return;

    const currentMinutes = Math.max(0, Math.round(Number(snap.data().bonusMinutesBalance ?? 0)));

    tx.update(accountRef, {
      balanceCents: increment(account.regularAmountCents),
      bonusMinutesBalance: currentMinutes,
      starsBalance: deleteField(),
      lastRegularPeriodKey: periodKey,
      updatedAt: serverTimestamp(),
    });

    tx.set(txRef, {
      type: 'regular_allowance',
      amountCents: account.regularAmountCents,
      bonusMinutesDelta: 0,
      description: `Taschengeld ${formatAllowancePeriodLabel(periodKey)}`,
      taskId: null,
      periodKey,
      createdBy: parentUid,
      createdAt: serverTimestamp(),
    });
    credited = true;
  });

  return credited;
}

export async function createSavingsGoal(
  familyId: string,
  accountId: string,
  input: { title: string; targetCents: number; emoji: string; createdBy: string }
): Promise<void> {
  await addDoc(
    collection(db, 'families', familyId, 'allowanceAccounts', accountId, 'goals'),
    {
      title: input.title.trim(),
      targetCents: Math.max(100, Math.round(input.targetCents)),
      emoji: input.emoji || '🎯',
      completed: false,
      createdBy: input.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  );
}

export async function toggleSavingsGoalCompleted(
  familyId: string,
  accountId: string,
  goalId: string,
  completed: boolean
): Promise<void> {
  await updateDoc(
    doc(db, 'families', familyId, 'allowanceAccounts', accountId, 'goals', goalId),
    {
      completed: !completed,
      updatedAt: serverTimestamp(),
    }
  );
}

export async function deleteSavingsGoal(
  familyId: string,
  accountId: string,
  goalId: string
): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'allowanceAccounts', accountId, 'goals', goalId));
}
