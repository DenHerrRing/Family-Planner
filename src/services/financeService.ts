import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { clampDayInMonth } from '../lib/format';
import type {
  FinanceRecurringTemplate,
  FinanceTransactionType,
} from '../types/models';

export async function createFinanceTransaction(
  familyId: string,
  input: {
    type: FinanceTransactionType;
    amountCents: number;
    category: string;
    date: string;
    paidByMemberId: string;
    note: string;
    createdBy: string;
    recurringTemplateId?: string | null;
  }
): Promise<void> {
  const monthKey = input.date.slice(0, 7);
  await addDoc(collection(db, 'families', familyId, 'financeTransactions'), {
    type: input.type,
    amountCents: Math.max(1, Math.round(input.amountCents)),
    category: input.category,
    date: input.date,
    monthKey,
    paidByMemberId: input.paidByMemberId,
    note: input.note.trim(),
    recurringTemplateId: input.recurringTemplateId ?? null,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteFinanceTransaction(familyId: string, txId: string): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'financeTransactions', txId));
}

export async function saveMonthlyBudget(
  familyId: string,
  monthKey: string,
  limitsByCategory: Record<string, number>,
  updatedBy: string
): Promise<void> {
  const sanitized: Record<string, number> = {};
  for (const [k, v] of Object.entries(limitsByCategory)) {
    if (Number.isFinite(v) && v > 0) {
      sanitized[k] = Math.round(v);
    }
  }
  await setDoc(doc(db, 'families', familyId, 'financeBudgets', monthKey), {
    monthKey,
    limitsByCategory: sanitized,
    updatedBy,
    updatedAt: serverTimestamp(),
  });
}

export async function createRecurringTemplate(
  familyId: string,
  input: {
    type: FinanceTransactionType;
    title: string;
    amountCents: number;
    category: string;
    dayOfMonth: number;
    createdBy: string;
  }
): Promise<void> {
  await addDoc(collection(db, 'families', familyId, 'financeRecurring'), {
    type: input.type,
    title: input.title.trim(),
    amountCents: Math.max(1, Math.round(input.amountCents)),
    category: input.category,
    dayOfMonth: Math.max(1, Math.min(31, Math.round(input.dayOfMonth || 1))),
    active: true,
    lastAppliedMonth: null,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function toggleRecurringTemplate(
  familyId: string,
  templateId: string,
  active: boolean
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'financeRecurring', templateId), {
    active: !active,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteRecurringTemplate(
  familyId: string,
  templateId: string
): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'financeRecurring', templateId));
}

export async function applyDueRecurringTemplates(
  familyId: string,
  monthKey: string,
  templates: FinanceRecurringTemplate[],
  parentUid: string
): Promise<number> {
  const due = templates.filter((t) => t.active && t.lastAppliedMonth !== monthKey);
  if (due.length === 0) return 0;

  const batch = writeBatch(db);
  for (const tpl of due) {
    const txId = `rec_${tpl.id}_${monthKey}`;
    batch.set(doc(db, 'families', familyId, 'financeTransactions', txId), {
      type: tpl.type,
      amountCents: tpl.amountCents,
      category: tpl.category,
      date: clampDayInMonth(monthKey, tpl.dayOfMonth),
      monthKey,
      paidByMemberId: parentUid,
      note: `${tpl.title} (Fixposten)`,
      recurringTemplateId: tpl.id,
      createdBy: parentUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'families', familyId, 'financeRecurring', tpl.id), {
      lastAppliedMonth: monthKey,
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
  return due.length;
}
