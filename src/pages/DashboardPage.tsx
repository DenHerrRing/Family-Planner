import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  CheckSquare,
  Clock,
  Coins,
  Phone,
  PiggyBank,
  Pin,
  ShoppingCart,
  Sparkles,
  StickyNote,
  X,
} from 'lucide-react';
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
  currentMonthKey,
  formatBonusMinutes,
  formatEuro,
  formatGermanDate,
  formatMonthLabel,
  formatRelativeDueDate,
} from '../lib/format';
import { approveOrCompleteTaskByParent } from '../services/taskService';
import { resolveBudgetEntries } from '../services/financeService';
import {
  getNotificationPermissionState,
  getStoredDeviceTokenId,
  isPushMessagingSupported,
} from '../services/notificationService';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { BotanicalSprig } from '../components/ui/BotanicalSprig';
import type {
  AllowanceAccount,
  FamilyTask,
  FinanceBudget,
  FinanceTransaction,
  PinboardNote,
  SavingsGoal,
  ShoppingList,
} from '../types/models';

const PUSH_BANNER_DISMISSED_KEY = 'family-planner-push-banner-dismissed';

export function DashboardPage() {
  const { user } = useAuth();
  const { family, familyId, members, currentMember, isParent, getMemberById } = useFamily();

  const [tasks, setTasks] = useState<FamilyTask[]>([]);
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [openShoppingCount, setOpenShoppingCount] = useState(0);
  const [pinnedNotes, setPinnedNotes] = useState<PinboardNote[]>([]);
  const [monthTransactions, setMonthTransactions] = useState<FinanceTransaction[]>([]);
  const [monthBudget, setMonthBudget] = useState<FinanceBudget | null>(null);
  const [childAccount, setChildAccount] = useState<AllowanceAccount | null>(null);
  const [childGoals, setChildGoals] = useState<SavingsGoal[]>([]);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [showPushBanner, setShowPushBanner] = useState(false);

  const monthKey = currentMonthKey();

  useEffect(() => {
    let active = true;
    if (typeof window === 'undefined') return;
    if (window.localStorage.getItem(PUSH_BANNER_DISMISSED_KEY) === 'true') return;
    if (getStoredDeviceTokenId()) return;
    if (getNotificationPermissionState() !== 'default') return;

    isPushMessagingSupported().then((ok) => {
      if (active && ok) setShowPushBanner(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!familyId) return;

    const unsubTasks = onSnapshot(
      query(collection(db, 'families', familyId, 'tasks'), orderBy('createdAt', 'desc')),
      (snap) => {
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyTask, 'id'>) })));
      }
    );

    const unsubLists = onSnapshot(
      query(collection(db, 'families', familyId, 'shoppingLists'), orderBy('sortOrder', 'asc')),
      (snap) => {
        setLists(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShoppingList, 'id'>) })));
      }
    );

    const unsubNotes = onSnapshot(
      query(
        collection(db, 'families', familyId, 'notes'),
        where('pinned', '==', true)
      ),
      (snap) => {
        setPinnedNotes(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PinboardNote, 'id'>), scope: 'family' }))
        );
      }
    );

    return () => {
      unsubTasks();
      unsubLists();
      unsubNotes();
    };
  }, [familyId]);

  // Listen to open items on the primary shopping list for quick badge count
  useEffect(() => {
    if (!familyId || lists.length === 0) {
      setOpenShoppingCount(0);
      return;
    }
    const primaryListId = lists[0].id;
    const unsub = onSnapshot(
      query(
        collection(db, 'families', familyId, 'shoppingLists', primaryListId, 'items'),
        where('checked', '==', false)
      ),
      (snap) => setOpenShoppingCount(snap.size)
    );
    return unsub;
  }, [familyId, lists]);

  // Parents: subscribe to current month's expenses and monthly budget
  useEffect(() => {
    if (!familyId || !isParent) {
      setMonthTransactions([]);
      setMonthBudget(null);
      return;
    }
    const unsubTx = onSnapshot(
      query(
        collection(db, 'families', familyId, 'financeTransactions'),
        where('monthKey', '==', monthKey)
      ),
      (snap) => {
        setMonthTransactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FinanceTransaction, 'id'>) }))
        );
      }
    );
    const unsubBudget = onSnapshot(
      doc(db, 'families', familyId, 'financeBudgets', monthKey),
      (snap) => {
        setMonthBudget(snap.exists() ? (snap.data() as FinanceBudget) : null);
      }
    );
    return () => {
      unsubTx();
      unsubBudget();
    };
  }, [familyId, isParent, monthKey]);

  // Children: subscribe to own allowance account and goals
  useEffect(() => {
    const accountId = currentMember?.allowanceAccountId;
    if (!familyId || isParent || !accountId) {
      setChildAccount(null);
      setChildGoals([]);
      return;
    }

    const unsubAcc = onSnapshot(
      doc(db, 'families', familyId, 'allowanceAccounts', accountId),
      (snap) => {
        if (snap.exists()) {
          setChildAccount({ id: snap.id, ...(snap.data() as Omit<AllowanceAccount, 'id'>) });
        }
      }
    );

    const unsubGoals = onSnapshot(
      collection(db, 'families', familyId, 'allowanceAccounts', accountId, 'goals'),
      (snap) => {
        setChildGoals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) }))
        );
      }
    );

    return () => {
      unsubAcc();
      unsubGoals();
    };
  }, [familyId, isParent, currentMember?.allowanceAccountId]);

  const pendingApprovals = useMemo(
    () => tasks.filter((t) => t.status === 'pending_approval'),
    [tasks]
  );

  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.status === 'open')
        .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31')),
    [tasks]
  );

  const financeTotals = useMemo(() => {
    let expense = 0;
    for (const tx of monthTransactions) {
      if (tx.type === 'expense') expense += tx.amountCents;
    }
    const entries = resolveBudgetEntries(monthBudget) ?? [];
    const totalBudget = entries.reduce((sum, e) => sum + (e.limitCents || 0), 0);
    const remaining = totalBudget - expense;
    const pct = totalBudget > 0 ? Math.round((expense / totalBudget) * 100) : 0;
    return { totalBudget, expense, remaining, pct };
  }, [monthTransactions, monthBudget]);

  const todayFormatted = new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  const handleQuickApprove = async (task: FamilyTask) => {
    if (!familyId || !user) return;
    setApprovingId(task.id);
    try {
      await approveOrCompleteTaskByParent({
        familyId,
        task,
        parentUid: user.uid,
        members,
      });
    } finally {
      setApprovingId(null);
    }
  };

  const activeGoal = childGoals.find((g) => !g.completed) ?? null;

  return (
    <div className="animate-in space-y-6">
      {/* Header Greeting */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium capitalize text-muted">{todayFormatted}</p>
          <h1 className="font-display mt-1 flex flex-wrap items-center gap-2 text-3xl font-bold tracking-tight text-ink">
            <span>Hallo {currentMember?.displayName ?? 'Familie'}</span>
            <span aria-hidden="true">👋</span>
            <BotanicalSprig variant="inline" className="h-8 w-8" />
          </h1>
          <p className="mt-1 text-sm text-muted">
            Hier ist euer aktueller Überblick für <strong>{family?.name}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Link to="/einkauf" className="btn-secondary text-sm">
            <ShoppingCart className="h-4 w-4 text-accent" />
            Einkaufsliste
          </Link>
          <Link to="/aufgaben" className="btn-primary text-sm">
            <CheckSquare className="h-4 w-4" />
            Aufgaben
          </Link>
        </div>
      </div>

      {/* One-Time Push Notification Opt-In Hint */}
      {showPushBanner && (
        <div className="surface-card flex flex-col justify-between gap-3 bg-accent-soft/55 p-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-accent shadow-xs">
              <Bell className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-ink">
                Benachrichtigungen für dein Handy aktivieren
              </p>
              <p className="text-xs text-muted">
                Erhalte Push-Mitteilungen bei neuen oder fälligen Aufgaben — mit eigener Wunsch-Uhrzeit und Cooldown.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <Link to="/benachrichtigungen" className="btn-primary py-1.5 text-xs">
              Einrichten
            </Link>
            <button
              type="button"
              onClick={() => {
                window.localStorage.setItem(PUSH_BANNER_DISMISSED_KEY, 'true');
                setShowPushBanner(false);
              }}
              className="btn-ghost p-1.5 text-muted"
              aria-label="Hinweis ausblenden"
              title="Später erinnern"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Key Metrics Strip (Style 5 circular icon badges + soft pills) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/einkauf" className="surface-card group p-5 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <ShoppingCart className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-xs font-medium text-muted">
                {lists[0]?.name ?? 'Einkaufsliste'}
              </span>
              <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">{openShoppingCount}</p>
            </div>
          </div>
          <span className="mt-3 inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
            offene Artikel
          </span>
        </Link>

        <Link to="/aufgaben" className="surface-card group p-5 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sage-soft text-sage">
              <CheckSquare className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-xs font-medium text-muted">Offene Aufgaben</span>
              <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">{openTasks.length}</p>
            </div>
          </div>
          <span
            className={`mt-3 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              pendingApprovals.length > 0
                ? 'bg-honey-soft text-honey'
                : 'bg-sage-soft text-sage'
            }`}
          >
            {pendingApprovals.length > 0
              ? `${pendingApprovals.length} zur Freigabe`
              : 'Alles im Plan'}
          </span>
        </Link>

        <Link to="/pinnwand" className="surface-card group p-5 transition-transform hover:-translate-y-0.5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-honey-soft text-honey">
              <StickyNote className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <span className="block truncate text-xs font-medium text-muted">Angepinnt</span>
              <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">{pinnedNotes.length}</p>
            </div>
          </div>
          <span className="mt-3 inline-flex rounded-full bg-honey-soft px-2.5 py-0.5 text-xs font-semibold text-honey">
            Familien-Karten
          </span>
        </Link>

        {isParent ? (
          <Link to="/finanzen" className="surface-card group p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-center gap-3.5">
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                  financeTotals.totalBudget > 0 && financeTotals.remaining < 0
                    ? 'bg-berry-soft text-berry'
                    : financeTotals.pct >= 80
                      ? 'bg-honey-soft text-honey'
                      : 'bg-ocean-soft text-ocean'
                }`}
              >
                <Coins className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-xs font-medium text-muted">
                  Budget {formatMonthLabel(monthKey)}
                </span>
                {financeTotals.totalBudget > 0 ? (
                  <p
                    className={`tabular-nums mt-0.5 text-2xl font-bold ${
                      financeTotals.remaining < 0
                        ? 'text-berry'
                        : financeTotals.pct >= 80
                          ? 'text-honey'
                          : 'text-ink'
                    }`}
                  >
                    {financeTotals.remaining < 0
                      ? `−${formatEuro(Math.abs(financeTotals.remaining))}`
                      : formatEuro(financeTotals.remaining)}
                  </p>
                ) : (
                  <p className="tabular-nums mt-0.5 text-2xl font-bold text-ink">
                    {formatEuro(financeTotals.expense)}
                  </p>
                )}
              </div>
            </div>
            {financeTotals.totalBudget > 0 ? (
              <span
                className={`tabular-nums mt-3 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  financeTotals.remaining < 0
                    ? 'bg-berry-soft text-berry'
                    : financeTotals.pct >= 80
                      ? 'bg-honey-soft text-honey'
                      : 'bg-sage-soft text-sage'
                }`}
              >
                {financeTotals.remaining < 0
                  ? `Über Budget (${financeTotals.pct} %)`
                  : `Noch frei · ${financeTotals.pct} % genutzt`}
              </span>
            ) : (
              <span className="mt-3 inline-flex rounded-full bg-ocean-soft px-2.5 py-0.5 text-xs font-semibold text-ocean">
                Budget festlegen
              </span>
            )}
          </Link>
        ) : (
          <Link to="/taschengeld" className="surface-card group p-5 transition-transform hover:-translate-y-0.5">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ocean-soft text-ocean">
                <PiggyBank className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <span className="block truncate text-xs font-medium text-muted">Mein Taschengeld</span>
                <p className="tabular-nums mt-0.5 text-2xl font-bold text-sage">
                  {formatEuro(childAccount?.balanceCents ?? 0)}
                </p>
              </div>
            </div>
            <span className="mt-3 inline-flex rounded-full bg-honey-soft px-2.5 py-0.5 text-xs font-semibold text-honey">
              ⏱️ {formatBonusMinutes(childAccount?.bonusMinutesBalance ?? 0)} Bonuszeit
            </span>
          </Link>
        )}
      </div>

      {/* Parent Approval Queue (only shown when items are waiting) */}
      {isParent && pendingApprovals.length > 0 && (
        <section className="surface-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-honey" />
              <h2 className="text-base font-bold text-ink">
                Wartet auf Eltern-Freigabe ({pendingApprovals.length})
              </h2>
            </div>
            <Link to="/aufgaben" className="text-xs font-semibold text-accent hover:underline">
              Alle ansehen
            </Link>
          </div>
          <div className="space-y-2.5">
            {pendingApprovals.map((task) => {
              const assignee = getMemberById(task.completedBy || task.assigneeMemberId);
              const bonusMin = task.rewardBonusMinutes ?? 0;
              return (
                <div
                  key={task.id}
                  className="surface-subtle flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <MemberAvatar member={assignee} size="sm" />
                    <div>
                      <p className="text-sm font-semibold text-ink">{task.title}</p>
                      <p className="text-xs text-muted">
                        Eingereicht von {assignee?.displayName ?? 'Kind'}
                        {task.rewardCents > 0 && ` · Bonus ${formatEuro(task.rewardCents)}`}
                        {bonusMin > 0 && ` · +${formatBonusMinutes(bonusMin)} Bonuszeit`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={approvingId === task.id}
                    onClick={() => handleQuickApprove(task)}
                    className="btn-primary self-end py-1.5 text-xs sm:self-auto"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {approvingId === task.id ? 'Wird verbucht…' : 'Freigeben & gutschreiben'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Child Savings Goal Highlight */}
      {!isParent && activeGoal && childAccount && (
        <section className="surface-card p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="text-2xl">{activeGoal.emoji}</span>
              <div>
                <h2 className="text-base font-bold text-ink">Dein Sparziel: {activeGoal.title}</h2>
                <p className="tabular-nums text-xs text-muted">
                  {formatEuro(Math.max(0, childAccount.balanceCents))} von {formatEuro(activeGoal.targetCents)}
                </p>
              </div>
            </div>
            <Link to="/taschengeld" className="btn-ghost text-xs">
              Details <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-subtle">
            <div
              className="h-full rounded-full bg-sage transition-all"
              style={{
                width: `${Math.min(100, Math.max(0, Math.round((childAccount.balanceCents / activeGoal.targetCents) * 100)))}%`,
              }}
            />
          </div>
        </section>
      )}

      {/* Two-Column Detail Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Upcoming Tasks */}
        <section className="surface-card relative overflow-hidden p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Nächste Aufgaben</h2>
            <Link to="/aufgaben" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
              Alle Aufgaben <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {openTasks.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              Aktuell sind alle Aufgaben erledigt. Super gemacht!
            </p>
          ) : (
            <ul className="relative z-10 space-y-2.5">
              {openTasks.slice(0, 5).map((task) => {
                const assignee = getMemberById(task.assigneeMemberId);
                const due = formatRelativeDueDate(task.dueDate);
                const bonusMin = task.rewardBonusMinutes ?? 0;
                return (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-subtle/60 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <MemberAvatar member={assignee} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-ink">{task.title}</p>
                        <p className={`text-xs ${due.isOverdue ? 'font-semibold text-berry' : 'text-muted'}`}>
                          {due.label}
                          {assignee ? ` · ${assignee.displayName}` : ' · Alle'}
                        </p>
                      </div>
                    </div>
                    {(task.rewardCents > 0 || bonusMin > 0) && (
                      <span className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full bg-honey-soft px-2.5 py-0.5 text-xs font-semibold text-honey">
                        <Sparkles className="h-3 w-3" />
                        {task.rewardCents > 0 && formatEuro(task.rewardCents)}
                        {task.rewardCents > 0 && bonusMin > 0 && ' + '}
                        {bonusMin > 0 && formatBonusMinutes(bonusMin)}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Pinned Notes */}
        <section className="surface-card relative overflow-hidden p-5">
          <BotanicalSprig
            variant="watermark"
            className="pointer-events-none absolute right-1 bottom-1 h-16 w-16 opacity-75"
          />
          <div className="relative z-10 mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Familien-Pinnwand</h2>
            <Link to="/pinnwand" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
              Zur Pinnwand <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {pinnedNotes.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">
              Noch keine angepinnten Notizen oder Kontakte.
            </p>
          ) : (
            <div className="space-y-2.5">
              {pinnedNotes.slice(0, 4).map((note) => (
                <div key={note.id} className="rounded-xl bg-subtle/60 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">{note.title}</p>
                    <Pin className="h-3.5 w-3.5 shrink-0 text-accent" />
                  </div>
                  {note.content && (
                    <p className="mt-1 line-clamp-2 text-xs text-muted">{note.content}</p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                    {note.phone && (
                      <a href={`tel:${note.phone}`} className="inline-flex items-center gap-1 font-medium text-ocean hover:underline">
                        <Phone className="h-3 w-3" />
                        {note.phone}
                      </a>
                    )}
                    {note.reminderDate && (
                      <span className="font-medium text-honey">
                        Erinnerung: {formatGermanDate(note.reminderDate)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
