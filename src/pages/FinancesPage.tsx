import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coins,
  Copy,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  MEMBER_COLORS,
  getCategoryMeta,
} from '../lib/constants';
import {
  currentMonthKey,
  formatEuro,
  formatGermanDate,
  formatMonthLabel,
  generateInviteCode,
  parseEuroToCents,
  shiftMonthKey,
  todayIsoDate,
} from '../lib/format';
import {
  applyDueRecurringTemplates,
  buildDefaultBudgetEntries,
  createFinanceTransaction,
  createRecurringTemplate,
  deleteFinanceTransaction,
  deleteRecurringTemplate,
  resolveBudgetEntries,
  saveMonthlyBudget,
  toggleRecurringTemplate,
} from '../services/financeService';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import type {
  BudgetEntry,
  FinanceBudget,
  FinanceRecurringTemplate,
  FinanceTransaction,
  FinanceTransactionType,
} from '../types/models';

type FinanceTab = 'overview' | 'budgets' | 'recurring';

const BUDGET_EMOJIS = [
  '🛒', '🏠', '🚗', '🎒', '🎡', '🩺', '📺', '🧾',
  '🎁', '✈️', '🐾', '☕', '🍽️', '👕', '🪴', '⚡',
] as const;

export function FinancesPage() {
  const { user } = useAuth();
  const { familyId, activeMembers, isParent, getMemberById } = useFamily();

  const [monthKey, setMonthKey] = useState<string>(currentMonthKey());
  const [tab, setTab] = useState<FinanceTab>('overview');
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [budget, setBudget] = useState<FinanceBudget | null>(null);
  const [prevBudget, setPrevBudget] = useState<FinanceBudget | null>(null);
  const [recurring, setRecurring] = useState<FinanceRecurringTemplate[]>([]);
  const [applyingRecurring, setApplyingRecurring] = useState(false);

  // Add transaction modal
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txType, setTxType] = useState<FinanceTransactionType>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState<string>('groceries');
  const [txDate, setTxDate] = useState<string>(todayIsoDate());
  const [txNote, setTxNote] = useState('');
  const [txSaving, setTxSaving] = useState(false);

  // Budget inline draft + add/edit modal state
  const [budgetDraft, setBudgetDraft] = useState<Record<string, string>>({});
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetNotice, setBudgetNotice] = useState<string | null>(null);
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<BudgetEntry | null>(null);
  const [entryLabel, setEntryLabel] = useState('');
  const [entryEmoji, setEntryEmoji] = useState<string>('🛒');
  const [entryColor, setEntryColor] = useState<string>('#2F7D5B');
  const [entryLimit, setEntryLimit] = useState('');

  // Recurring template modal
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recType, setRecType] = useState<FinanceTransactionType>('expense');
  const [recTitle, setRecTitle] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<string>('housing');
  const [recDay, setRecDay] = useState('1');

  const prevMonthKey = useMemo(() => shiftMonthKey(monthKey, -1), [monthKey]);

  useEffect(() => {
    if (!familyId || !isParent) return;

    const unsubTx = onSnapshot(
      query(
        collection(db, 'families', familyId, 'financeTransactions'),
        where('monthKey', '==', monthKey),
        orderBy('date', 'desc')
      ),
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceTransaction, 'id'>) }))
        );
      }
    );

    const unsubBudget = onSnapshot(
      doc(db, 'families', familyId, 'financeBudgets', monthKey),
      (snap) => {
        const data = snap.exists() ? (snap.data() as FinanceBudget) : null;
        setBudget(data);
        const resolved = resolveBudgetEntries(data) ?? buildDefaultBudgetEntries();
        const draft: Record<string, string> = {};
        for (const entry of resolved) {
          draft[entry.id] =
            entry.limitCents > 0 ? (entry.limitCents / 100).toFixed(2).replace('.', ',') : '';
        }
        setBudgetDraft(draft);
      }
    );

    const unsubPrevBudget = onSnapshot(
      doc(db, 'families', familyId, 'financeBudgets', prevMonthKey),
      (snap) => {
        setPrevBudget(snap.exists() ? (snap.data() as FinanceBudget) : null);
      }
    );

    const unsubRec = onSnapshot(
      query(collection(db, 'families', familyId, 'financeRecurring'), orderBy('dayOfMonth', 'asc')),
      (snap) => {
        setRecurring(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FinanceRecurringTemplate, 'id'>),
          }))
        );
      }
    );

    return () => {
      unsubTx();
      unsubBudget();
      unsubPrevBudget();
      unsubRec();
    };
  }, [familyId, isParent, monthKey, prevMonthKey]);

  // Saved snapshot entries for this month (null means no snapshot saved yet for this month)
  const savedEntries = useMemo(() => resolveBudgetEntries(budget), [budget]);
  const prevSavedEntries = useMemo(() => resolveBudgetEntries(prevBudget), [prevBudget]);

  // Entries shown in the UI: if this month has a saved snapshot (even empty after deleting all),
  // use it strictly; otherwise show default categories as an editable starting point for this month.
  const displayEntries = useMemo(
    () => (savedEntries !== null ? savedEntries : buildDefaultBudgetEntries()),
    [savedEntries]
  );

  // Month-scoped category lookup so renamed/custom budgets show up in charts & transactions for that month only
  const resolveCategoryDisplay = useMemo(() => {
    const map = new Map(displayEntries.map((e) => [e.id, e]));
    return (categoryId: string) => {
      const custom = map.get(categoryId);
      if (custom) {
        return {
          id: custom.id,
          label: custom.label,
          color: custom.color,
          emoji: custom.emoji,
        };
      }
      return getCategoryMeta(categoryId);
    };
  }, [displayEntries]);

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCategory = new Map<string, number>();

    for (const tx of transactions) {
      if (tx.type === 'income') {
        income += tx.amountCents;
      } else {
        expense += tx.amountCents;
        byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amountCents);
      }
    }

    const chartData = Array.from(byCategory.entries())
      .map(([catId, cents]) => {
        const meta = resolveCategoryDisplay(catId);
        return {
          id: catId,
          name: meta.label,
          euro: Number((cents / 100).toFixed(2)),
          cents,
          color: meta.color,
          emoji: meta.emoji,
        };
      })
      .sort((a, b) => b.cents - a.cents);

    return { income, expense, balance: income - expense, byCategory, chartData };
  }, [transactions, resolveCategoryDisplay]);

  const dueRecurring = useMemo(
    () => recurring.filter((r) => r.active && r.lastAppliedMonth !== monthKey),
    [recurring, monthKey]
  );

  // Strict UI guard for children (Firestore rules also block all access)
  if (!isParent) {
    return <Navigate to="/taschengeld" replace />;
  }

  const persistMonthEntries = async (nextEntries: BudgetEntry[], message: string) => {
    if (!familyId || !user) return;
    setBudgetSaving(true);
    setBudgetNotice(null);
    try {
      await saveMonthlyBudget(familyId, monthKey, nextEntries, user.uid);
      setBudgetNotice(message);
    } finally {
      setBudgetSaving(false);
    }
  };

  const handleAddTransaction = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user) return;
    const amountCents = parseEuroToCents(txAmount);
    if (amountCents <= 0) return;

    setTxSaving(true);
    try {
      await createFinanceTransaction(familyId, {
        type: txType,
        amountCents,
        category: txCategory,
        date: txDate,
        paidByMemberId: user.uid,
        note: txNote,
        createdBy: user.uid,
      });
      setTxAmount('');
      setTxNote('');
      setTxModalOpen(false);
    } finally {
      setTxSaving(false);
    }
  };

  const handleSaveBudgetLimits = async (e: FormEvent) => {
    e.preventDefault();
    const updated: BudgetEntry[] = displayEntries.map((entry) => ({
      ...entry,
      limitCents: parseEuroToCents(budgetDraft[entry.id] ?? ''),
    }));
    await persistMonthEntries(
      updated,
      `Monatsbudgets für ${formatMonthLabel(monthKey)} gespeichert.`
    );
  };

  const openCreateBudgetModal = () => {
    setEditingEntry(null);
    setEntryLabel('');
    setEntryEmoji('🎁');
    setEntryColor('#D96B43');
    setEntryLimit('');
    setBudgetModalOpen(true);
  };

  const openEditBudgetModal = (entry: BudgetEntry) => {
    setEditingEntry(entry);
    setEntryLabel(entry.label);
    setEntryEmoji(entry.emoji);
    setEntryColor(entry.color);
    const currentDraft = budgetDraft[entry.id];
    setEntryLimit(
      currentDraft !== undefined
        ? currentDraft
        : entry.limitCents > 0
          ? (entry.limitCents / 100).toFixed(2).replace('.', ',')
          : ''
    );
    setBudgetModalOpen(true);
  };

  const handleSaveBudgetEntryModal = async (e: FormEvent) => {
    e.preventDefault();
    const cleanLabel = entryLabel.trim();
    if (!cleanLabel) return;
    const limitCents = parseEuroToCents(entryLimit);

    // Preserve any unsaved inline limit edits on sibling entries
    const syncedBase = displayEntries.map((item) => ({
      ...item,
      limitCents:
        budgetDraft[item.id] !== undefined
          ? parseEuroToCents(budgetDraft[item.id])
          : item.limitCents,
    }));

    let nextEntries: BudgetEntry[];
    if (editingEntry) {
      nextEntries = syncedBase.map((item) =>
        item.id === editingEntry.id
          ? {
              ...item,
              label: cleanLabel,
              emoji: entryEmoji,
              color: entryColor,
              limitCents,
            }
          : item
      );
    } else {
      const newEntry: BudgetEntry = {
        id: `bud_${generateInviteCode(6).toLowerCase()}`,
        label: cleanLabel,
        emoji: entryEmoji,
        color: entryColor,
        limitCents,
      };
      nextEntries = [...syncedBase, newEntry];
    }

    setBudgetModalOpen(false);
    await persistMonthEntries(
      nextEntries,
      editingEntry
        ? `„${cleanLabel}“ wurde nur für ${formatMonthLabel(monthKey)} aktualisiert.`
        : `„${cleanLabel}“ wurde für ${formatMonthLabel(monthKey)} angelegt.`
    );
  };

  const handleDeleteBudgetEntry = async (entry: BudgetEntry) => {
    if (
      !window.confirm(
        `Budget „${entry.label}“ nur für ${formatMonthLabel(monthKey)} löschen? Andere Monate bleiben unverändert.`
      )
    ) {
      return;
    }
    const nextEntries = displayEntries
      .filter((item) => item.id !== entry.id)
      .map((item) => ({
        ...item,
        limitCents:
          budgetDraft[item.id] !== undefined
            ? parseEuroToCents(budgetDraft[item.id])
            : item.limitCents,
      }));
    await persistMonthEntries(
      nextEntries,
      `„${entry.label}“ wurde aus ${formatMonthLabel(monthKey)} entfernt.`
    );
  };

  const handleCopyFromPreviousMonth = async () => {
    if (!prevSavedEntries) return;
    await persistMonthEntries(
      prevSavedEntries.map((item) => ({ ...item })),
      `Budgets aus ${formatMonthLabel(prevMonthKey)} als eigene Kopie für ${formatMonthLabel(monthKey)} übernommen.`
    );
  };

  const handleRestoreDefaults = async () => {
    await persistMonthEntries(
      buildDefaultBudgetEntries(),
      `Standard-Kategorien für ${formatMonthLabel(monthKey)} wiederhergestellt.`
    );
  };

  const handleAddRecurring = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user) return;
    const amountCents = parseEuroToCents(recAmount);
    if (amountCents <= 0 || !recTitle.trim()) return;
    await createRecurringTemplate(familyId, {
      type: recType,
      title: recTitle,
      amountCents,
      category: recCategory,
      dayOfMonth: Number(recDay) || 1,
      createdBy: user.uid,
    });
    setRecTitle('');
    setRecAmount('');
    setRecModalOpen(false);
  };

  const handleApplyDueRecurring = async () => {
    if (!familyId || !user) return;
    setApplyingRecurring(true);
    try {
      await applyDueRecurringTemplates(familyId, monthKey, recurring, user.uid);
    } finally {
      setApplyingRecurring(false);
    }
  };

  const expenseCategoryOptions =
    displayEntries.length > 0
      ? displayEntries.map((e) => ({ id: e.id, label: e.label, emoji: e.emoji, color: e.color }))
      : EXPENSE_CATEGORIES;

  const activeCategoryList = txType === 'income' ? INCOME_CATEGORIES : expenseCategoryOptions;

  return (
    <div className="animate-in space-y-6">
      {/* Header & Month Switcher */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Haushaltsbuch
          </h1>
          <p className="mt-1 text-sm text-muted">
            Nur für Eltern sichtbar — Einnahmen, Ausgaben, Budgets & wiederkehrende Fixkosten.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => {
                setBudgetNotice(null);
                setMonthKey((m) => shiftMonthKey(m, -1));
              }}
              className="btn-ghost p-1.5"
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[130px] text-center text-sm font-semibold capitalize">
              {formatMonthLabel(monthKey)}
            </span>
            <button
              type="button"
              onClick={() => {
                setBudgetNotice(null);
                setMonthKey((m) => shiftMonthKey(m, 1));
              }}
              className="btn-ghost p-1.5"
              aria-label="Nächster Monat"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            id="finance-add-tx-btn"
            onClick={() => {
              setTxType('expense');
              setTxCategory(expenseCategoryOptions[0]?.id ?? 'groceries');
              setTxDate(monthKey === currentMonthKey() ? todayIsoDate() : `${monthKey}-01`);
              setTxModalOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Buchung
          </button>
        </div>
      </div>

      {/* Due Recurring Banner */}
      {dueRecurring.length > 0 && (
        <div className="surface-card flex flex-col justify-between gap-3 bg-honey-soft/50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-5 w-5 shrink-0 text-honey" />
            <div className="text-sm">
              <p className="font-semibold text-ink">
                {dueRecurring.length} Fixposten für {formatMonthLabel(monthKey)} fällig
              </p>
              <p className="text-xs text-muted">
                {dueRecurring.map((d) => d.title).join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={applyingRecurring}
            onClick={handleApplyDueRecurring}
            className="btn-primary shrink-0 py-1.5 text-xs"
          >
            {applyingRecurring ? 'Wird verbucht…' : 'Jetzt übernehmen'}
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
            <span>Einnahmen</span>
            <ArrowDownLeft className="h-4 w-4 text-sage" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-sage">
            {formatEuro(summary.income)}
          </p>
        </div>
        <div className="surface-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
            <span>Ausgaben</span>
            <ArrowUpRight className="h-4 w-4 text-berry" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-bold text-berry">
            {formatEuro(summary.expense)}
          </p>
        </div>
        <div className="surface-card p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
            <span>Monatsbilanz</span>
            <Coins className="h-4 w-4 text-ocean" />
          </div>
          <p
            className={`tabular-nums mt-2 text-2xl font-bold ${
              summary.balance >= 0 ? 'text-ink' : 'text-berry'
            }`}
          >
            {formatEuro(summary.balance)}
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="inline-flex rounded-xl bg-subtle p-1">
        {(
          [
            { id: 'overview', label: 'Übersicht & Buchungen', icon: Coins },
            { id: 'budgets', label: 'Monatsbudgets', icon: SlidersHorizontal },
            { id: 'recurring', label: 'Fixkosten', icon: Repeat },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                tab === t.id ? 'bg-surface text-ink shadow-xs' : 'text-muted'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview & Transactions */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {summary.chartData.length > 0 && (
            <section className="surface-card p-5">
              <h2 className="mb-4 text-base font-bold text-ink">
                Ausgaben nach Kategorie ({formatMonthLabel(monthKey)})
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.chartData}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                  >
                    <XAxis
                      type="number"
                      tickFormatter={(v) => `${v} €`}
                      tick={{ fontSize: 12, fill: 'var(--text-muted)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={135}
                      tick={{ fontSize: 12, fill: 'var(--text-primary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val) => formatEuro(Math.round(Number(val) * 100))}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '13px',
                      }}
                    />
                    <Bar dataKey="euro" radius={[0, 8, 8, 0]} barSize={22}>
                      {summary.chartData.map((entry) => (
                        <Cell key={entry.id} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {transactions.length === 0 ? (
            <EmptyState
              icon={<Coins className="h-6 w-6" />}
              title={`Keine Buchungen für ${formatMonthLabel(monthKey)}`}
              description="Erfasse deine erste Einnahme oder Ausgabe, um die Monatsübersicht zu starten."
            />
          ) : (
            <section className="surface-card overflow-hidden">
              <div className="border-b border-line bg-subtle/45 px-5 py-3">
                <h2 className="text-sm font-bold text-ink">
                  Buchungen ({transactions.length})
                </h2>
              </div>
              <ul className="divide-y divide-line">
                {transactions.map((tx) => {
                  const meta = resolveCategoryDisplay(tx.category);
                  const payer = getMemberById(tx.paidByMemberId);
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-subtle/30"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{ backgroundColor: `${meta.color}1e` }}
                        >
                          {meta.emoji}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            {tx.note || meta.label}
                          </p>
                          <p className="text-xs text-muted">
                            {meta.label} · {formatGermanDate(tx.date)}
                            {payer ? ` · ${payer.displayName}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span
                          className={`tabular-nums text-sm font-bold ${
                            tx.type === 'income' ? 'text-sage' : 'text-ink'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '−'}
                          {formatEuro(tx.amountCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => familyId && deleteFinanceTransaction(familyId, tx.id)}
                          className="btn-ghost p-1.5 text-muted hover:text-berry"
                          aria-label="Buchung löschen"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: Monthly Budgets (Per-Month Independent Snapshots) */}
      {tab === 'budgets' && (
        <form onSubmit={handleSaveBudgetLimits} className="surface-card space-y-5 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-ink">
                Monatsbudgets für {formatMonthLabel(monthKey)}
              </h2>
              <p className="text-xs text-muted">
                Alle Einträge gelten nur für {formatMonthLabel(monthKey)} — Bearbeiten oder Löschen
                verändert andere Monate nicht.
              </p>
            </div>
            <div className="flex shrink-0 justify-end">
              <button
                type="button"
                id="budget-add-entry-btn"
                onClick={openCreateBudgetModal}
                disabled={budgetSaving || displayEntries.length >= 30}
                className="btn-secondary text-sm"
              >
                <Plus className="h-4 w-4" />
                Neues Budget
              </button>
            </div>
          </div>

          {savedEntries === null && prevSavedEntries && prevSavedEntries.length > 0 && (
            <div className="surface-subtle flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center">
              <p className="text-xs text-muted">
                Für <strong>{formatMonthLabel(monthKey)}</strong> wurden noch keine eigenen Budgets
                gespeichert. Du kannst die Einträge aus{' '}
                <strong>{formatMonthLabel(prevMonthKey)}</strong> als unabhängige Kopie übernehmen.
              </p>
              <button
                type="button"
                disabled={budgetSaving}
                onClick={handleCopyFromPreviousMonth}
                className="btn-secondary shrink-0 py-1.5 text-xs"
              >
                <Copy className="h-3.5 w-3.5" />
                Aus {formatMonthLabel(prevMonthKey)} übernehmen
              </button>
            </div>
          )}

          {budgetNotice && (
            <p className="rounded-xl bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage">
              {budgetNotice}
            </p>
          )}

          {displayEntries.length === 0 ? (
            <div className="surface-subtle flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
              <p className="text-sm font-semibold text-ink">
                Keine Budgets für {formatMonthLabel(monthKey)} vorhanden
              </p>
              <p className="max-w-md text-xs text-muted">
                Lege ein eigenes Budget an oder lade die Standard-Kategorien für diesen Monat neu.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={openCreateBudgetModal}
                  className="btn-primary text-xs"
                >
                  <Plus className="h-4 w-4" />
                  Neues Budget
                </button>
                <button
                  type="button"
                  onClick={handleRestoreDefaults}
                  className="btn-secondary text-xs"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Standard-Kategorien laden
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {displayEntries.map((entry) => {
                const spent = summary.byCategory.get(entry.id) ?? 0;
                const limitCents = entry.limitCents;
                const pct = limitCents > 0 ? Math.round((spent / limitCents) * 100) : 0;
                const barColor =
                  pct > 100 ? 'bg-berry' : pct >= 80 ? 'bg-honey' : 'bg-sage';

                return (
                  <div key={entry.id} className="surface-subtle p-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-lg"
                          style={{ backgroundColor: `${entry.color}20` }}
                        >
                          {entry.emoji}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">{entry.label}</p>
                          <p className="tabular-nums text-xs text-muted">
                            Ausgegeben: <strong>{formatEuro(spent)}</strong>
                            {limitCents > 0 && ` von ${formatEuro(limitCents)} (${pct} %)`}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`budget-${entry.id}`} className="text-xs text-muted">
                          Limit (€):
                        </label>
                        <input
                          id={`budget-${entry.id}`}
                          type="text"
                          inputMode="decimal"
                          placeholder="z. B. 500"
                          className="input-field tabular-nums w-28 py-1.5 text-right text-sm"
                          value={budgetDraft[entry.id] ?? ''}
                          onChange={(e) =>
                            setBudgetDraft((prev) => ({ ...prev, [entry.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          onClick={() => openEditBudgetModal(entry)}
                          className="btn-ghost p-1.5 text-muted hover:text-ink"
                          aria-label={`${entry.label} bearbeiten`}
                          title="Budget bearbeiten"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBudgetEntry(entry)}
                          className="btn-ghost p-1.5 text-muted hover:text-berry"
                          aria-label={`${entry.label} löschen`}
                          title={`Nur in ${formatMonthLabel(monthKey)} löschen`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    {limitCents > 0 && (
                      <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-end border-t border-line pt-4">
                <button type="submit" disabled={budgetSaving} className="btn-primary text-sm">
                  {budgetSaving ? 'Speichere…' : 'Limits speichern'}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {/* TAB 3: Recurring Templates */}
      {tab === 'recurring' && (
        <section className="surface-card space-y-4 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-ink">Wiederkehrende Fixkosten & Einnahmen</h2>
              <p className="text-xs text-muted">
                Vorlagen lassen sich jeden Monat per 1-Klick sicher übernehmen (ohne Doppelbuchung).
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecType('expense');
                setRecCategory(expenseCategoryOptions[0]?.id ?? 'housing');
                setRecModalOpen(true);
              }}
              className="btn-primary self-start text-sm sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              Neue Vorlage
            </button>
          </div>

          {recurring.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              Noch keine Fixkosten-Vorlagen angelegt (z. B. Miete, Kita, Internet, Kindergeld).
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recurring.map((tpl) => {
                const meta = resolveCategoryDisplay(tpl.category);
                const appliedThisMonth = tpl.lastAppliedMonth === monthKey;
                return (
                  <li
                    key={tpl.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{meta.emoji}</span>
                      <div>
                        <p className={`text-sm font-semibold ${tpl.active ? 'text-ink' : 'text-muted line-through'}`}>
                          {tpl.title}
                        </p>
                        <p className="text-xs text-muted">
                          {meta.label} · jeden {tpl.dayOfMonth}. des Monats
                          {appliedThisMonth && ' · ✓ Für diesen Monat verbucht'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`tabular-nums text-sm font-bold ${
                          tpl.type === 'income' ? 'text-sage' : 'text-ink'
                        }`}
                      >
                        {tpl.type === 'income' ? '+' : '−'}
                        {formatEuro(tpl.amountCents)}
                      </span>
                      <button
                        type="button"
                        onClick={() => familyId && toggleRecurringTemplate(familyId, tpl.id, tpl.active)}
                        className="btn-secondary py-1 text-xs"
                      >
                        {tpl.active ? 'Pausieren' : 'Aktivieren'}
                      </button>
                      <button
                        type="button"
                        onClick={() => familyId && deleteRecurringTemplate(familyId, tpl.id)}
                        className="btn-ghost p-1.5 text-muted hover:text-berry"
                        aria-label="Vorlage löschen"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Add / Edit Monthly Budget Entry Modal */}
      <Modal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title={editingEntry ? 'Budget bearbeiten' : 'Neues Monatsbudget'}
        subtitle={`Gilt nur für ${formatMonthLabel(monthKey)} — frühere Monate bleiben unverändert.`}
        maxWidth="sm"
      >
        <form onSubmit={handleSaveBudgetEntryModal} className="space-y-4">
          <div>
            <label htmlFor="budget-entry-label" className="mb-1.5 block text-sm font-medium">
              Bezeichnung
            </label>
            <input
              id="budget-entry-label"
              type="text"
              required
              maxLength={60}
              placeholder="z. B. Lebensmittel oder Weihnachtsgeschenke"
              className="input-field"
              value={entryLabel}
              onChange={(e) => setEntryLabel(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="budget-entry-limit" className="mb-1.5 block text-sm font-medium">
              Monatslimit (€, optional)
            </label>
            <input
              id="budget-entry-limit"
              type="text"
              inputMode="decimal"
              placeholder="z. B. 450,00"
              className="input-field tabular-nums"
              value={entryLimit}
              onChange={(e) => setEntryLimit(e.target.value)}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium">Farbe</span>
            <div className="flex flex-wrap gap-2">
              {MEMBER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setEntryColor(c.hex)}
                  className={`h-7 w-7 rounded-full ${
                    entryColor === c.hex ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-sm font-medium">Symbol</span>
            <div className="flex flex-wrap gap-1.5">
              {BUDGET_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setEntryEmoji(em)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg ${
                    entryEmoji === em ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBudgetModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={budgetSaving} className="btn-primary">
              {editingEntry ? 'Für diesen Monat speichern' : 'Budget anlegen'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Transaction Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title="Neue Buchung erfassen"
      >
        <form onSubmit={handleAddTransaction} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setTxType('expense');
                setTxCategory(expenseCategoryOptions[0]?.id ?? 'groceries');
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold ${
                txType === 'expense' ? 'bg-berry text-white' : 'bg-subtle text-muted'
              }`}
            >
              Ausgabe
            </button>
            <button
              type="button"
              onClick={() => {
                setTxType('income');
                setTxCategory('salary');
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold ${
                txType === 'income' ? 'bg-sage text-white' : 'bg-subtle text-muted'
              }`}
            >
              Einnahme
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="tx-amount" className="mb-1.5 block text-sm font-medium">
                Betrag (€)
              </label>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="z. B. 45,90"
                className="input-field tabular-nums"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="tx-date" className="mb-1.5 block text-sm font-medium">
                Datum
              </label>
              <input
                id="tx-date"
                type="date"
                required
                className="input-field"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="tx-category" className="mb-1.5 block text-sm font-medium">
              Kategorie / Budget
            </label>
            <select
              id="tx-category"
              className="input-field"
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
            >
              {activeCategoryList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="tx-note" className="mb-1.5 block text-sm font-medium">
              Beschreibung
            </label>
            <input
              id="tx-note"
              type="text"
              placeholder="z. B. Wocheneinkauf REWE"
              className="input-field"
              value={txNote}
              onChange={(e) => setTxNote(e.target.value)}
            />
          </div>

          <p className="text-xs text-muted">
            Erfasst von: {activeMembers.find((m) => m.id === user?.uid)?.displayName ?? 'Elternteil'}
          </p>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setTxModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={txSaving} className="btn-primary">
              {txSaving ? 'Speichere…' : 'Buchung speichern'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Recurring Template Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Neue Fixkosten-Vorlage"
      >
        <form onSubmit={handleAddRecurring} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setRecType('expense');
                setRecCategory(expenseCategoryOptions[0]?.id ?? 'housing');
              }}
              className={`rounded-xl py-2 text-sm font-semibold ${
                recType === 'expense' ? 'bg-berry text-white' : 'bg-subtle text-muted'
              }`}
            >
              Ausgabe
            </button>
            <button
              type="button"
              onClick={() => {
                setRecType('income');
                setRecCategory('child_benefit');
              }}
              className={`rounded-xl py-2 text-sm font-semibold ${
                recType === 'income' ? 'bg-sage text-white' : 'bg-subtle text-muted'
              }`}
            >
              Einnahme
            </button>
          </div>

          <div>
            <label htmlFor="rec-title" className="mb-1.5 block text-sm font-medium">
              Bezeichnung
            </label>
            <input
              id="rec-title"
              type="text"
              required
              placeholder="z. B. Warmmiete oder Kindergeld"
              className="input-field"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="rec-amount" className="mb-1.5 block text-sm font-medium">
                Betrag (€)
              </label>
              <input
                id="rec-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="z. B. 1250,00"
                className="input-field tabular-nums"
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="rec-day" className="mb-1.5 block text-sm font-medium">
                Tag im Monat (1–31)
              </label>
              <input
                id="rec-day"
                type="number"
                min="1"
                max="31"
                required
                className="input-field tabular-nums"
                value={recDay}
                onChange={(e) => setRecDay(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="rec-category" className="mb-1.5 block text-sm font-medium">
              Kategorie
            </label>
            <select
              id="rec-category"
              className="input-field"
              value={recCategory}
              onChange={(e) => setRecCategory(e.target.value)}
            >
              {(recType === 'income' ? INCOME_CATEGORIES : expenseCategoryOptions).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setRecModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Vorlage anlegen
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
