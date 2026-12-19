import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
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
  Wallet,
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
import { BotanicalSprig } from '../components/ui/BotanicalSprig';
import type {
  BudgetEntry,
  FinanceBudget,
  FinanceRecurringTemplate,
  FinanceTransaction,
} from '../types/models';

type FinanceTab = 'overview' | 'budgets' | 'recurring';

const BUDGET_EMOJIS = [
  '🛒', '🏠', '🚗', '🎒', '🎡', '🩺', '📺', '🧾',
  '🎁', '✈️', '🐾', '☕', '🍽️', '👕', '🪴', '⚡',
] as const;

export function FinancesPage() {
  const { user } = useAuth();
  const { family, familyId, activeMembers, isParent, getMemberById } = useFamily();

  const [monthKey, setMonthKey] = useState<string>(currentMonthKey());
  const [tab, setTab] = useState<FinanceTab>('overview');
  const [transactions, setTransactions] = useState<FinanceTransaction[]>([]);
  const [budget, setBudget] = useState<FinanceBudget | null>(null);
  const [prevBudget, setPrevBudget] = useState<FinanceBudget | null>(null);
  const [recurring, setRecurring] = useState<FinanceRecurringTemplate[]>([]);
  const [applyingRecurring, setApplyingRecurring] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Add expense modal
  const [txModalOpen, setTxModalOpen] = useState(false);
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
  const [entryColor, setEntryColor] = useState<string>('#2D8A68');
  const [entryLimit, setEntryLimit] = useState('');

  // Recurring expense template modal
  const [recModalOpen, setRecModalOpen] = useState(false);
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

  // Month-scoped category lookup so renamed/custom budgets show up in charts & expenses for that month only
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

  // Focus exclusively on expenses (legacy income docs, if any exist, are ignored in budget tracking)
  const expenseTransactions = useMemo(
    () => transactions.filter((tx) => tx.type === 'expense'),
    [transactions]
  );

  const recurringExpenses = useMemo(
    () => recurring.filter((r) => r.type === 'expense'),
    [recurring]
  );

  const summary = useMemo(() => {
    let totalSpent = 0;
    const byCategory = new Map<string, number>();
    const countByCategory = new Map<string, number>();
    const latestByCategory = new Map<string, FinanceTransaction>();

    for (const tx of expenseTransactions) {
      totalSpent += tx.amountCents;
      byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + tx.amountCents);
      countByCategory.set(tx.category, (countByCategory.get(tx.category) ?? 0) + 1);
      if (!latestByCategory.has(tx.category)) {
        latestByCategory.set(tx.category, tx);
      }
    }

    const totalBudget = displayEntries.reduce((acc, e) => acc + (e.limitCents || 0), 0);
    const activeBudgetCount = displayEntries.filter((e) => e.limitCents > 0).length;
    const remaining = totalBudget - totalSpent;
    const overallPct = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;

    // Build per-budget status rows for overview (all budgets with limit > 0 OR expenses > 0)
    const entryIds = new Set(displayEntries.map((e) => e.id));
    const budgetRows = displayEntries
      .map((entry) => {
        const spent = byCategory.get(entry.id) ?? 0;
        const limit = entry.limitCents;
        const diff = limit - spent;
        const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
        return {
          ...entry,
          spent,
          limit,
          diff,
          pct,
          txCount: countByCategory.get(entry.id) ?? 0,
          latestExpense: latestByCategory.get(entry.id) ?? null,
        };
      })
      .filter((row) => row.limit > 0 || row.spent > 0);

    // Include any expenses whose category was deleted from this month's budgets so no cent disappears
    for (const [catId, spent] of byCategory.entries()) {
      if (!entryIds.has(catId)) {
        const meta = getCategoryMeta(catId);
        budgetRows.push({
          id: catId,
          label: meta.label,
          emoji: meta.emoji,
          color: meta.color,
          limitCents: 0,
          spent,
          limit: 0,
          diff: -spent,
          pct: 0,
          txCount: countByCategory.get(catId) ?? 0,
          latestExpense: latestByCategory.get(catId) ?? null,
        });
      }
    }

    const chartData = budgetRows
      .filter((r) => r.spent > 0 || r.limit > 0)
      .map((r) => ({
        id: r.id,
        name: r.label,
        ausgaben: Number((r.spent / 100).toFixed(2)),
        budget: Number((r.limit / 100).toFixed(2)),
        spentCents: r.spent,
        limitCents: r.limit,
        color: r.limit > 0 && r.spent > r.limit ? '#E05263' : r.color,
      }))
      .sort((a, b) => b.spentCents - a.spentCents || b.limitCents - a.limitCents);

    return {
      totalBudget,
      activeBudgetCount,
      totalSpent,
      remaining,
      overallPct,
      byCategory,
      budgetRows,
      chartData,
    };
  }, [expenseTransactions, displayEntries]);

  const filteredExpenses = useMemo(() => {
    if (categoryFilter === 'all') return expenseTransactions;
    return expenseTransactions.filter((tx) => tx.category === categoryFilter);
  }, [expenseTransactions, categoryFilter]);

  const dueRecurring = useMemo(
    () => recurringExpenses.filter((r) => r.active && r.lastAppliedMonth !== monthKey),
    [recurringExpenses, monthKey]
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

  const expenseCategoryOptions =
    displayEntries.length > 0
      ? displayEntries.map((e) => ({
          id: e.id,
          label: e.label,
          emoji: e.emoji,
          color: e.color,
          limitCents: e.limitCents,
        }))
      : EXPENSE_CATEGORIES.map((c) => ({ ...c, limitCents: 0 }));

  const openExpenseModal = (preselectCategoryId?: string) => {
    setTxCategory(preselectCategoryId || expenseCategoryOptions[0]?.id || 'groceries');
    setTxDate(monthKey === currentMonthKey() ? todayIsoDate() : `${monthKey}-01`);
    setTxAmount('');
    setTxNote('');
    setTxModalOpen(true);
  };

  const handleAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user) return;
    const amountCents = parseEuroToCents(txAmount);
    if (amountCents <= 0) return;

    setTxSaving(true);
    try {
      await createFinanceTransaction(familyId, {
        type: 'expense',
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
    setEntryColor('#2D8A68');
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
      type: 'expense',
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
      await applyDueRecurringTemplates(familyId, monthKey, recurringExpenses, user.uid);
    } finally {
      setApplyingRecurring(false);
    }
  };

  const selectedTxBudgetMeta = expenseCategoryOptions.find((c) => c.id === txCategory);
  const selectedTxSpent = summary.byCategory.get(txCategory) ?? 0;
  const isOverBudget = summary.totalBudget > 0 && summary.remaining < 0;
  const isNearBudget = summary.totalBudget > 0 && !isOverBudget && summary.overallPct >= 80;

  return (
    <div className="animate-in space-y-6">
      {/* Header & Month Switcher (Style 5 Scandi Botanical Greeting) */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            <span>Hallo {family?.name ?? 'Familie'}</span>
            <span aria-hidden="true">👋</span>
            <BotanicalSprig variant="inline" className="h-7 w-7 sm:h-8 sm:w-8" />
          </h1>
          <p className="mt-1 text-sm text-muted">
            Haushaltsbuch · <span className="capitalize">{formatMonthLabel(monthKey)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <div className="inline-flex items-center rounded-xl border border-line bg-surface p-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setBudgetNotice(null);
                setCategoryFilter('all');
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
                setCategoryFilter('all');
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
            onClick={() => openExpenseModal()}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Ausgabe
          </button>
        </div>
      </div>

      {/* Due Recurring Expenses Banner */}
      {dueRecurring.length > 0 && (
        <div className="surface-card flex flex-col justify-between gap-3 bg-honey-soft/50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-5 w-5 shrink-0 text-honey" />
            <div className="text-sm">
              <p className="font-semibold text-ink">
                {dueRecurring.length} Fixkosten für {formatMonthLabel(monthKey)} fällig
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
            className="btn-primary shrink-0 self-end py-1.5 text-xs sm:self-auto"
          >
            {applyingRecurring ? 'Wird verbucht…' : 'Jetzt übernehmen'}
          </button>
        </div>
      )}

      {/* Budget-First KPI Cards (Style 5 circular icon badges + soft status pills) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setTab('budgets')}
          className="surface-card p-5 text-left transition-transform hover:-translate-y-0.5"
        >
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-muted">Monatsbudget</span>
              <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">
                {formatEuro(summary.totalBudget)}
              </p>
            </div>
          </div>
          <span className="mt-3 inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
            {summary.activeBudgetCount > 0
              ? `Geplant · ${summary.activeBudgetCount} ${summary.activeBudgetCount === 1 ? 'Budget' : 'Budgets'}`
              : 'Jetzt festlegen'}
          </span>
        </button>

        <div className="surface-card p-5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-honey-soft text-honey">
              <Coins className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-muted">Ausgaben</span>
              <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">
                {formatEuro(summary.totalSpent)}
              </p>
            </div>
          </div>
          <span className="tabular-nums mt-3 inline-flex rounded-full bg-honey-soft px-2.5 py-0.5 text-xs font-semibold text-honey">
            {summary.totalBudget > 0
              ? `Aktuell · ${summary.overallPct} % verbraucht`
              : `${expenseTransactions.length} ${expenseTransactions.length === 1 ? 'Ausgabe' : 'Ausgaben'}`}
          </span>
        </div>

        <div className="surface-card p-5">
          <div className="flex items-center gap-3.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                summary.totalBudget === 0
                  ? 'bg-subtle text-muted'
                  : isOverBudget
                    ? 'bg-berry-soft text-berry'
                    : isNearBudget
                      ? 'bg-honey-soft text-honey'
                      : 'bg-sage-soft text-sage'
              }`}
            >
              {isOverBudget ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <span className="block text-xs font-medium text-muted">
                {isOverBudget ? 'Über Budget' : 'Noch frei'}
              </span>
              {summary.totalBudget > 0 ? (
                <p
                  className={`tabular-nums mt-0.5 text-2xl font-bold ${
                    isOverBudget ? 'text-berry' : isNearBudget ? 'text-honey' : 'text-ink'
                  }`}
                >
                  {isOverBudget
                    ? `−${formatEuro(Math.abs(summary.remaining))}`
                    : formatEuro(summary.remaining)}
                </p>
              ) : (
                <p className="mt-0.5 text-lg font-bold text-muted">Kein Limit</p>
              )}
            </div>
          </div>
          {summary.totalBudget > 0 ? (
            <span
              className={`tabular-nums mt-3 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isOverBudget
                  ? 'bg-berry-soft text-berry'
                  : isNearBudget
                    ? 'bg-honey-soft text-honey'
                    : 'bg-sage-soft text-sage'
              }`}
            >
              {isOverBudget
                ? 'Monatsbudget überschritten'
                : isNearBudget
                  ? 'Über 80 % verbraucht'
                  : 'Alles im Budget'}
            </span>
          ) : (
            <span className="mt-3 inline-flex rounded-full bg-subtle px-2.5 py-0.5 text-xs font-medium text-muted">
              Unter Monatsbudgets festlegen
            </span>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="grid w-full grid-cols-3 rounded-2xl border border-line bg-surface p-1 shadow-xs sm:inline-flex sm:w-auto">
        {(
          [
            { id: 'overview', label: 'Budget-Übersicht', shortLabel: 'Übersicht', icon: Coins },
            { id: 'budgets', label: 'Monatsbudgets', shortLabel: 'Budgets', icon: SlidersHorizontal },
            { id: 'recurring', label: 'Fixkosten', shortLabel: 'Fixkosten', icon: Repeat },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${
                tab === t.id ? 'bg-accent-soft text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate sm:hidden">{t.shortLabel}</span>
              <span className="hidden truncate sm:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Budget Overview & Expenses */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Per-Budget Standalone Scandi Cards (matching Style 5 mockup) */}
          <section className="space-y-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-bold text-ink">
                  Status je Budget ({formatMonthLabel(monthKey)})
                </h2>
                <p className="text-xs text-muted">
                  Alle Monatsbudgets direkt im Überblick — mit Klick auf + sofort eine Ausgabe erfassen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('budgets')}
                className="btn-secondary shrink-0 self-end py-1.5 text-xs sm:self-auto"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Budgets anpassen
              </button>
            </div>

            {summary.budgetRows.length === 0 ? (
              <div className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-10 text-center">
                <p className="text-sm font-semibold text-ink">
                  Noch keine Budgets mit Limit oder Ausgaben für {formatMonthLabel(monthKey)}
                </p>
                <p className="max-w-md text-xs text-muted">
                  Lege unter „Monatsbudgets“ deine Limits fest und erfasse anschließend deine Ausgaben.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('budgets')}
                    className="btn-primary text-xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Monatsbudgets festlegen
                  </button>
                  <button
                    type="button"
                    onClick={() => openExpenseModal()}
                    className="btn-secondary text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Erste Ausgabe erfassen
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {summary.budgetRows.map((row) => {
                  const over = row.limit > 0 && row.spent > row.limit;
                  const accentHex = over ? '#E05263' : row.color;

                  return (
                    <div
                      key={row.id}
                      className="surface-card min-w-0 overflow-hidden p-4 transition-transform hover:-translate-y-0.5 sm:p-5"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl shadow-xs"
                            style={{ backgroundColor: row.color }}
                          >
                            {row.emoji}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-base font-bold text-ink">{row.label}</p>
                            <p className="truncate text-xs text-muted">
                              {row.txCount > 0
                                ? `${row.txCount} ${row.txCount === 1 ? 'Ausgabe' : 'Ausgaben'} im Monat`
                                : 'Monatsbudget aktiv'}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => openExpenseModal(row.id)}
                          className="btn-ghost shrink-0 p-1.5 text-muted hover:text-accent"
                          aria-label={`Ausgabe für ${row.label} hinzufügen`}
                          title={`Ausgabe zu ${row.label} hinzufügen`}
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                        <p className="tabular-nums text-sm">
                          <span className="font-bold text-ink">{formatEuro(row.spent)}</span>
                          <span className="text-muted">
                            {row.limit > 0 ? ` von ${formatEuro(row.limit)}` : ' · ohne Limit'}
                          </span>
                        </p>

                        {row.limit > 0 && (
                          <span
                            className={`tabular-nums whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              over
                                ? 'bg-berry-soft text-berry'
                                : row.pct >= 80
                                  ? 'bg-honey-soft text-honey'
                                  : 'bg-sage-soft text-sage'
                            }`}
                          >
                            {over
                              ? `+${formatEuro(Math.abs(row.diff))} drüber`
                              : `${formatEuro(row.diff)} frei`}
                          </span>
                        )}
                      </div>

                      {row.limit > 0 && (
                        <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-subtle">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, row.pct)}%`,
                              backgroundColor: accentHex,
                            }}
                          />
                        </div>
                      )}

                      <p className="mt-3 truncate text-xs text-muted">
                        {row.latestExpense
                          ? `Zuletzt: ${row.latestExpense.note || row.label} (${formatEuro(row.latestExpense.amountCents)})`
                          : `Noch keine Ausgabe im ${formatMonthLabel(monthKey)}`}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Chart: Ausgaben vs. Budget */}
          {summary.chartData.some((d) => d.spentCents > 0) && (
            <section className="surface-card overflow-hidden p-4 sm:p-5">
              <h2 className="font-display mb-4 text-base font-bold text-ink">
                Ausgaben nach Budget ({formatMonthLabel(monthKey)})
              </h2>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summary.chartData.filter((d) => d.spentCents > 0)}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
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
                      width={118}
                      tick={{ fontSize: 12, fill: 'var(--text-primary)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--bg-subtle)', opacity: 0.6 }}
                      formatter={(val, name) => [
                        formatEuro(Math.round(Number(val) * 100)),
                        name === 'budget' ? 'Monatsbudget' : 'Ausgaben',
                      ]}
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '13px',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-float)',
                      }}
                      labelStyle={{
                        color: 'var(--text-primary)',
                        fontWeight: 600,
                        marginBottom: '2px',
                      }}
                      itemStyle={{
                        color: 'var(--text-muted)',
                      }}
                    />
                    <Bar dataKey="ausgaben" radius={[0, 8, 8, 0]} barSize={22}>
                      {summary.chartData
                        .filter((d) => d.spentCents > 0)
                        .map((entry) => (
                          <Cell key={entry.id} fill={entry.color} />
                        ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Expense List (with delicate Style 5 botanical watermark in corner) */}
          {expenseTransactions.length === 0 ? (
            <EmptyState
              icon={<Coins className="h-6 w-6" />}
              title={`Keine Ausgaben für ${formatMonthLabel(monthKey)}`}
              description="Erfasse deine erste Ausgabe, um deinen Fortschritt gegen die Monatsbudgets zu sehen."
              action={
                <button type="button" onClick={() => openExpenseModal()} className="btn-primary text-sm">
                  <Plus className="h-4 w-4" />
                  Ausgabe erfassen
                </button>
              }
            />
          ) : (
            <section className="surface-card relative overflow-hidden">
              <BotanicalSprig
                variant="watermark"
                className="pointer-events-none absolute right-1 bottom-1 z-0 h-16 w-16 opacity-75"
              />
              <div className="relative z-10 flex flex-col justify-between gap-2 border-b border-line bg-subtle/45 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                <h2 className="font-display text-sm font-bold text-ink">
                  Letzte Aktivitäten ({filteredExpenses.length})
                </h2>
                <div className="flex items-center justify-end gap-2">
                  <label htmlFor="expense-filter" className="text-xs text-muted">
                    Budget:
                  </label>
                  <select
                    id="expense-filter"
                    className="input-field w-auto max-w-full py-1 text-xs"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <option value="all">Alle Budgets</option>
                    {expenseCategoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <ul className="relative z-10 divide-y divide-line">
                {filteredExpenses.map((tx) => {
                  const meta = resolveCategoryDisplay(tx.category);
                  const payer = getMemberById(tx.paidByMemberId);
                  return (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-subtle/30 sm:px-5"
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
                          <p className="truncate text-xs text-muted">
                            {meta.label} · {formatGermanDate(tx.date)}
                            {payer ? ` · ${payer.displayName}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums text-sm font-bold text-ink">
                          −{formatEuro(tx.amountCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => familyId && deleteFinanceTransaction(familyId, tx.id)}
                          className="btn-ghost p-1.5 text-muted hover:text-berry"
                          aria-label="Ausgabe löschen"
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
        <form onSubmit={handleSaveBudgetLimits} className="surface-card space-y-5 overflow-hidden p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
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
                className="btn-secondary shrink-0 self-end py-1.5 text-xs sm:self-auto"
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
                  <div key={entry.id} className="surface-subtle min-w-0 overflow-hidden p-3.5 sm:p-4">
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

                      <div className="flex flex-wrap items-center justify-end gap-2">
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

      {/* TAB 3: Recurring Expense Templates */}
      {tab === 'recurring' && (
        <section className="surface-card space-y-4 overflow-hidden p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink">Wiederkehrende Fixkosten</h2>
              <p className="text-xs text-muted">
                Monatliche feste Ausgaben (z. B. Miete, Kita, Internet) lassen sich per 1-Klick in dein Budget übernehmen.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRecCategory(expenseCategoryOptions[0]?.id ?? 'housing');
                setRecModalOpen(true);
              }}
              className="btn-primary shrink-0 self-end text-sm sm:self-auto"
            >
              <Plus className="h-4 w-4" />
              Neue Fixkosten
            </button>
          </div>

          {recurringExpenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted">
              Noch keine Fixkosten-Vorlagen angelegt (z. B. Miete, Strom, Kita, Internet).
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recurringExpenses.map((tpl) => {
                const meta = resolveCategoryDisplay(tpl.category);
                const appliedThisMonth = tpl.lastAppliedMonth === monthKey;
                return (
                  <li
                    key={tpl.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="shrink-0 text-xl">{meta.emoji}</span>
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-semibold ${tpl.active ? 'text-ink' : 'text-muted line-through'}`}>
                          {tpl.title}
                        </p>
                        <p className="text-xs text-muted">
                          {meta.label} · jeden {tpl.dayOfMonth}. des Monats
                          {appliedThisMonth && ' · ✓ Für diesen Monat verbucht'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-end gap-3">
                      <span className="tabular-nums text-sm font-bold text-ink">
                        −{formatEuro(tpl.amountCents)}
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
                        aria-label="Fixkosten-Vorlage löschen"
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
              Monatslimit (€)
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

      {/* New Expense Modal */}
      <Modal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        title="Neue Ausgabe erfassen"
        subtitle={`Wird direkt auf dein Monatsbudget (${formatMonthLabel(monthKey)}) angerechnet.`}
      >
        <form onSubmit={handleAddExpense} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Budget
            </label>
            <select
              id="tx-category"
              className="input-field"
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
            >
              {expenseCategoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
            {selectedTxBudgetMeta && selectedTxBudgetMeta.limitCents > 0 && (
              <p className="tabular-nums mt-1.5 text-xs text-muted">
                Aktuell im Budget „{selectedTxBudgetMeta.label}“:{' '}
                <strong>{formatEuro(selectedTxSpent)}</strong> von{' '}
                <strong>{formatEuro(selectedTxBudgetMeta.limitCents)}</strong> verbraucht
              </p>
            )}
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
              {txSaving ? 'Speichere…' : 'Ausgabe speichern'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Recurring Expense Template Modal */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title="Neue Fixkosten-Vorlage"
        subtitle="Wiederkehrende monatliche Ausgabe (z. B. Miete, Strom, Kita)."
      >
        <form onSubmit={handleAddRecurring} className="space-y-4">
          <div>
            <label htmlFor="rec-title" className="mb-1.5 block text-sm font-medium">
              Bezeichnung
            </label>
            <input
              id="rec-title"
              type="text"
              required
              placeholder="z. B. Warmmiete oder Kita-Beitrag"
              className="input-field"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
              Budget
            </label>
            <select
              id="rec-category"
              className="input-field"
              value={recCategory}
              onChange={(e) => setRecCategory(e.target.value)}
            >
              {expenseCategoryOptions.map((c) => (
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
