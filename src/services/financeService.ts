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
import { EXPENSE_CATEGORIES } from '../lib/constants';
import type {
  BudgetEntry,
  FinanceBudget,
  FinanceRecurringTemplate,
  FinanceTransactionType,
} from '../types/models';

export function buildDefaultBudgetEntries(
  limitsByCategory?: Record<string, number>
): BudgetEntry[] {
  return EXPENSE_CATEGORIES.map((cat) => ({
    id: cat.id,
    label: cat.label,
    emoji: cat.emoji,
    color: cat.color,
    limitCents: Math.max(0, Math.round(limitsByCategory?.[cat.id] ?? 0)),
  }));
}

export function resolveBudgetEntries(budget: FinanceBudget | null): BudgetEntry[] | null {
  if (!budget) return null;
  if (Array.isArray(budget.entries)) {
    return budget.entries;
  }
  return buildDefaultBudgetEntries(budget.limitsByCategory);
}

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
  entries: BudgetEntry[],
  updatedBy: string
): Promise<void> {
  const cleanEntries: BudgetEntry[] = entries.slice(0, 30).map((entry) => ({
    id: entry.id.trim().slice(0, 50),
    label: entry.label.trim().slice(0, 60),
    emoji: (entry.emoji.trim() || '🧾').slice(0, 16),
    color: (entry.color.trim() || '#2F7D5B').slice(0, 30),
    limitCents: Math.max(0, Math.min(100000000, Math.round(entry.limitCents || 0))),
  }));

  const limitsByCategory: Record<string, number> = {};
  for (const entry of cleanEntries) {
    if (entry.limitCents > 0) {
      limitsByCategory[entry.id] = entry.limitCents;
    }
  }

  await setDoc(doc(db, 'families', familyId, 'financeBudgets', monthKey), {
    monthKey,
    limitsByCategory,
    entries: cleanEntries,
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
