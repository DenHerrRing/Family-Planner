import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  CheckCircle2,
  PiggyBank,
  Plus,
  Settings2,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { GOAL_EMOJIS } from '../lib/constants';
import {
  formatAllowancePeriodLabel,
  formatEuro,
  getCurrentAllowancePeriodKey,
  parseEuroToCents,
} from '../lib/format';
import {
  createSavingsGoal,
  creditRegularAllowance,
  deleteSavingsGoal,
  recordAllowanceEntry,
  toggleSavingsGoalCompleted,
  updateAllowanceSchedule,
} from '../services/allowanceService';
import { EmptyState } from '../components/ui/EmptyState';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { Modal } from '../components/ui/Modal';
import type {
  AllowanceAccount,
  AllowanceFrequency,
  AllowanceTransaction,
  SavingsGoal,
} from '../types/models';

export function AllowancePage() {
  const { user } = useAuth();
  const { familyId, childMembers, currentMember, isParent } = useFamily();

  const [accounts, setAccounts] = useState<AllowanceAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<AllowanceTransaction[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);

  // Parent transaction modal
  const [entryModal, setEntryModal] = useState<'deposit' | 'withdrawal' | null>(null);
  const [entryAmount, setEntryAmount] = useState('');
  const [entryDesc, setEntryDesc] = useState('');
  const [entrySaving, setEntrySaving] = useState(false);

  // Schedule modal
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [schedAmount, setSchedAmount] = useState('');
  const [schedFreq, setSchedFreq] = useState<AllowanceFrequency>('weekly');
  const [creditingRegular, setCreditingRegular] = useState(false);

  // Savings Goal modal
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalEmoji, setGoalEmoji] = useState<string>('🚲');

  // Subscribe to accounts (parents read all; child reads strictly their own account doc)
  useEffect(() => {
    if (!familyId) return;

    if (isParent) {
      const unsub = onSnapshot(
        collection(db, 'families', familyId, 'allowanceAccounts'),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AllowanceAccount, 'id'>),
          }));
          setAccounts(list);
          setSelectedAccountId((prev) => {
            if (prev && list.some((a) => a.id === prev)) return prev;
            return list[0]?.id ?? null;
          });
        }
      );
      return unsub;
    }

    const ownAccountId = currentMember?.allowanceAccountId;
    if (!ownAccountId) {
      setAccounts([]);
      setSelectedAccountId(null);
      return;
    }

    setSelectedAccountId(ownAccountId);
    const unsub = onSnapshot(
      doc(db, 'families', familyId, 'allowanceAccounts', ownAccountId),
      (snap) => {
        if (snap.exists()) {
          setAccounts([{ id: snap.id, ...(snap.data() as Omit<AllowanceAccount, 'id'>) }]);
        } else {
          setAccounts([]);
        }
      }
    );
    return unsub;
  }, [familyId, isParent, currentMember?.allowanceAccountId]);

  // Subscribe to selected account's transactions and goals
  useEffect(() => {
    if (!familyId || !selectedAccountId) {
      setTransactions([]);
      setGoals([]);
      return;
    }

    const unsubTx = onSnapshot(
      query(
        collection(db, 'families', familyId, 'allowanceAccounts', selectedAccountId, 'transactions'),
        orderBy('createdAt', 'desc'),
        limit(40)
      ),
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AllowanceTransaction, 'id'>),
          }))
        );
      }
    );

    const unsubGoals = onSnapshot(
      query(
        collection(db, 'families', familyId, 'allowanceAccounts', selectedAccountId, 'goals'),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setGoals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) })));
      }
    );

    return () => {
      unsubTx();
      unsubGoals();
    };
  }, [familyId, selectedAccountId]);

  const activeAccount = accounts.find((a) => a.id === selectedAccountId) ?? null;

  const memberForAccount = (acc: AllowanceAccount) => {
    return (
      childMembers.find((m) => m.allowanceAccountId === acc.id || m.id === acc.memberId) ??
      currentMember
    );
  };

  const activeMember = activeAccount ? memberForAccount(activeAccount) : null;

  const duePeriodKey = useMemo(() => {
    if (!activeAccount) return null;
    if (activeAccount.regularFrequency === 'none' || activeAccount.regularAmountCents <= 0) {
      return null;
    }
    const currentKey = getCurrentAllowancePeriodKey(activeAccount.regularFrequency);
    if (!currentKey || activeAccount.lastRegularPeriodKey === currentKey) return null;
    return currentKey;
  }, [activeAccount]);

  const handleRecordEntry = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !activeAccount || !user || !entryModal) return;
    const amountCents = parseEuroToCents(entryAmount);
    if (amountCents <= 0) return;

    setEntrySaving(true);
    try {
      await recordAllowanceEntry({
        familyId,
        accountId: activeAccount.id,
        type: entryModal,
        amountCents,
        description: entryDesc,
        createdBy: user.uid,
      });
      setEntryAmount('');
      setEntryDesc('');
      setEntryModal(null);
    } finally {
      setEntrySaving(false);
    }
  };

  const handleSaveSchedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !activeAccount) return;
    await updateAllowanceSchedule(
      familyId,
      activeAccount.id,
      parseEuroToCents(schedAmount),
      schedFreq
    );
    setScheduleOpen(false);
  };

  const handleCreditRegular = async () => {
    if (!familyId || !activeAccount || !duePeriodKey || !user) return;
    setCreditingRegular(true);
    try {
      await creditRegularAllowance({
        familyId,
        account: activeAccount,
        periodKey: duePeriodKey,
        parentUid: user.uid,
      });
    } finally {
      setCreditingRegular(false);
    }
  };

  const handleCreateGoal = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !activeAccount || !user || !goalTitle.trim()) return;
    const targetCents = parseEuroToCents(goalTarget);
    if (targetCents <= 0) return;
    await createSavingsGoal(familyId, activeAccount.id, {
      title: goalTitle,
      targetCents,
      emoji: goalEmoji,
      createdBy: user.uid,
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalOpen(false);
  };

  return (
    <div className="animate-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {isParent ? 'Taschengeld & Sparziele' : 'Mein Taschengeld'}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {isParent
              ? 'Verwalte die virtuellen Spardosen, Aufgaben-Boni und Sparziele eurer Kinder.'
              : 'Dein aktuelles Guthaben, deine gesammelten Sterne und deine Sparziele.'}
          </p>
        </div>

        {isParent && (
          <Link to="/familie" className="btn-secondary self-end sm:self-auto">
            <Plus className="h-4 w-4" />
            Kind hinzufügen
          </Link>
        )}
      </div>

      {/* Parent Child Selector */}
      {isParent && accounts.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => {
            const member = memberForAccount(acc);
            const selected = acc.id === selectedAccountId;
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setSelectedAccountId(acc.id)}
                className={`surface-card flex items-center justify-between gap-2 p-4 text-left transition-all ${
                  selected ? 'ring-2 ring-accent' : 'hover:bg-subtle/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <MemberAvatar member={member} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {member?.displayName ?? 'Kind'}
                    </p>
                    <p className="text-xs text-muted">⭐ {acc.starsBalance} Sterne</p>
                  </div>
                </div>
                <p className="tabular-nums text-lg font-bold text-sage">
                  {formatEuro(acc.balanceCents)}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {!activeAccount ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="Noch kein Taschengeld-Konto vorhanden"
          description={
            isParent
              ? 'Lege unter „Familie & Profil“ ein Kinder-Profil an oder lade ein Kind ein, um sein Taschengeld-Konto zu starten.'
              : 'Dein Konto wird gerade eingerichtet.'
          }
          action={
            isParent ? (
              <Link to="/familie" className="btn-primary">
                Zu Familie & Profil
              </Link>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Due Regular Allowance Banner for Parents */}
          {isParent && duePeriodKey && (
            <div className="surface-card flex flex-col justify-between gap-3 bg-sage-soft/50 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <CalendarCheck className="h-5 w-5 shrink-0 text-sage" />
                <div className="text-sm">
                  <p className="font-semibold text-ink">
                    Regelmäßiges Taschengeld für {activeMember?.displayName} fällig (
                    {formatAllowancePeriodLabel(duePeriodKey)})
                  </p>
                  <p className="tabular-nums text-xs text-muted">
                    Betrag: {formatEuro(activeAccount.regularAmountCents)} (
                    {activeAccount.regularFrequency === 'weekly' ? 'wöchentlich' : 'monatlich'})
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={creditingRegular}
                onClick={handleCreditRegular}
                className="btn-primary shrink-0 self-end py-1.5 text-xs sm:self-auto"
              >
                {creditingRegular ? 'Wird gutgeschrieben…' : 'Jetzt gutschreiben'}
              </button>
            </div>
          )}

          {/* Hero Balance Card */}
          <section className="surface-card flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <MemberAvatar member={activeMember} size="lg" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Aktuelles Guthaben · {activeMember?.displayName}
                </p>
                <p className="tabular-nums mt-1 text-3xl font-bold text-ink sm:text-4xl">
                  {formatEuro(activeAccount.balanceCents)}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span className="inline-flex items-center gap-1 font-semibold text-honey">
                    <Sparkles className="h-3.5 w-3.5" />
                    {activeAccount.starsBalance} Sterne
                  </span>
                  {activeAccount.regularFrequency !== 'none' && activeAccount.regularAmountCents > 0 && (
                    <span className="tabular-nums">
                      Regelmäßig: {formatEuro(activeAccount.regularAmountCents)} /{' '}
                      {activeAccount.regularFrequency === 'weekly' ? 'Woche' : 'Monat'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {isParent && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  id="allowance-deposit-btn"
                  onClick={() => setEntryModal('deposit')}
                  className="btn-primary text-sm"
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  Einzahlen
                </button>
                <button
                  type="button"
                  id="allowance-withdraw-btn"
                  onClick={() => setEntryModal('withdrawal')}
                  className="btn-secondary text-sm"
                >
                  <ArrowUpRight className="h-4 w-4 text-berry" />
                  Ausgabe
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSchedAmount(
                      activeAccount.regularAmountCents
                        ? (activeAccount.regularAmountCents / 100).toFixed(2).replace('.', ',')
                        : ''
                    );
                    setSchedFreq(activeAccount.regularFrequency);
                    setScheduleOpen(true);
                  }}
                  className="btn-ghost p-2"
                  title="Regelmäßiges Taschengeld einstellen"
                  aria-label="Regelmäßiges Taschengeld einstellen"
                >
                  <Settings2 className="h-4 w-4" />
                </button>
              </div>
            )}
          </section>

          {/* Two Columns: Savings Goals & Ledger */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Savings Goals */}
            <section className="surface-card p-5 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Target className="h-5 w-5 text-ocean" />
                  <h2 className="text-base font-bold text-ink">Sparziele</h2>
                </div>
                <button
                  type="button"
                  id="allowance-add-goal-btn"
                  onClick={() => setGoalOpen(true)}
                  className="btn-secondary py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Neues Ziel
                </button>
              </div>

              {goals.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">
                  Noch kein Sparziel eingetragen. Wofür wird gespart?
                </p>
              ) : (
                <div className="space-y-3">
                  {goals.map((goal) => {
                    const saved = Math.max(0, activeAccount.balanceCents);
                    const pct = Math.min(100, Math.round((saved / goal.targetCents) * 100));
                    const reached = saved >= goal.targetCents;
                    return (
                      <div key={goal.id} className="surface-subtle p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="shrink-0 text-2xl">{goal.emoji}</span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-sm font-bold ${
                                  goal.completed ? 'text-muted line-through' : 'text-ink'
                                }`}
                              >
                                {goal.title}
                              </p>
                              <p className="tabular-nums text-xs text-muted">
                                Ziel: {formatEuro(goal.targetCents)} · {pct} % erreicht
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                familyId &&
                                toggleSavingsGoalCompleted(
                                  familyId,
                                  activeAccount.id,
                                  goal.id,
                                  goal.completed
                                )
                              }
                              className={`rounded-lg p-1 ${
                                goal.completed || reached ? 'text-sage' : 'text-muted hover:text-ink'
                              }`}
                              title="Als erreicht markieren"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                familyId && deleteSavingsGoal(familyId, activeAccount.id, goal.id)
                              }
                              className="rounded-lg p-1 text-muted hover:text-berry"
                              aria-label="Sparziel löschen"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface">
                          <div
                            className={`h-full rounded-full transition-all ${
                              reached || goal.completed ? 'bg-sage' : 'bg-ocean'
                            }`}
                            style={{ width: `${goal.completed ? 100 : pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Transaction Ledger */}
            <section className="surface-card overflow-hidden lg:col-span-7">
              <div className="border-b border-line bg-subtle/45 px-5 py-3.5">
                <h2 className="text-sm font-bold text-ink">Buchungsverlauf</h2>
              </div>

              {transactions.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted">
                  Noch keine Buchungen vorhanden.
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {transactions.map((tx) => {
                    const positive = tx.amountCents >= 0;
                    const dateLabel = tx.createdAt?.toDate
                      ? new Intl.DateTimeFormat('de-DE', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                        }).format(tx.createdAt.toDate())
                      : 'Gerade eben';

                    return (
                      <li
                        key={tx.id}
                        className="flex items-center justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-ink">
                            {tx.description}
                          </p>
                          <p className="text-xs text-muted">
                            {dateLabel}
                            {tx.type === 'task_bonus' && ' · Aufgaben-Bonus'}
                            {tx.type === 'regular_allowance' && ' · Regelmäßiges Taschengeld'}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          {tx.amountCents !== 0 && (
                            <p
                              className={`tabular-nums text-sm font-bold ${
                                positive ? 'text-sage' : 'text-berry'
                              }`}
                            >
                              {positive ? '+' : ''}
                              {formatEuro(tx.amountCents)}
                            </p>
                          )}
                          {tx.starsDelta !== 0 && (
                            <p className="tabular-nums text-xs font-semibold text-honey">
                              {tx.starsDelta > 0 ? '+' : ''}
                              {tx.starsDelta} ⭐
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Deposit / Withdrawal Modal */}
      <Modal
        open={entryModal !== null}
        onClose={() => setEntryModal(null)}
        title={entryModal === 'deposit' ? 'Taschengeld einzahlen' : 'Ausgabe abbuchen'}
        subtitle={`Konto von ${activeMember?.displayName ?? 'Kind'}`}
        maxWidth="sm"
      >
        <form onSubmit={handleRecordEntry} className="space-y-4">
          <div>
            <label htmlFor="entry-amount" className="mb-1.5 block text-sm font-medium">
              Betrag (€)
            </label>
            <input
              id="entry-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="z. B. 5,00"
              className="input-field tabular-nums"
              value={entryAmount}
              onChange={(e) => setEntryAmount(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="entry-desc" className="mb-1.5 block text-sm font-medium">
              Verwendungszweck
            </label>
            <input
              id="entry-desc"
              type="text"
              required
              placeholder={entryModal === 'deposit' ? 'z. B. Geld von Oma' : 'z. B. Buch gekauft'}
              className="input-field"
              value={entryDesc}
              onChange={(e) => setEntryDesc(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEntryModal(null)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={entrySaving} className="btn-primary">
              {entrySaving ? 'Verbuche…' : 'Speichern'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Regular Schedule Modal */}
      <Modal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        title="Regelmäßiges Taschengeld"
        maxWidth="sm"
      >
        <form onSubmit={handleSaveSchedule} className="space-y-4">
          <div>
            <label htmlFor="sched-freq" className="mb-1.5 block text-sm font-medium">
              Rhythmus
            </label>
            <select
              id="sched-freq"
              className="input-field"
              value={schedFreq}
              onChange={(e) => setSchedFreq(e.target.value as AllowanceFrequency)}
            >
              <option value="none">Kein fester Rhythmus</option>
              <option value="weekly">Wöchentlich</option>
              <option value="monthly">Monatlich</option>
            </select>
          </div>
          {schedFreq !== 'none' && (
            <div>
              <label htmlFor="sched-amount" className="mb-1.5 block text-sm font-medium">
                Betrag pro Zeitraum (€)
              </label>
              <input
                id="sched-amount"
                type="text"
                inputMode="decimal"
                placeholder="z. B. 10,00"
                className="input-field tabular-nums"
                value={schedAmount}
                onChange={(e) => setSchedAmount(e.target.value)}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setScheduleOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Speichern
            </button>
          </div>
        </form>
      </Modal>

      {/* Savings Goal Modal */}
      <Modal
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        title="Neues Sparziel anlegen"
        maxWidth="sm"
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label htmlFor="goal-title" className="mb-1.5 block text-sm font-medium">
              Wofür sparst du?
            </label>
            <input
              id="goal-title"
              type="text"
              required
              placeholder="z. B. Neues Fahrrad oder Kopfhörer"
              className="input-field"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="goal-target" className="mb-1.5 block text-sm font-medium">
              Zielbetrag (€)
            </label>
            <input
              id="goal-target"
              type="text"
              inputMode="decimal"
              required
              placeholder="z. B. 45,00"
              className="input-field tabular-nums"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
            />
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium">Symbol</span>
            <div className="flex flex-wrap gap-2">
              {GOAL_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setGoalEmoji(em)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg ${
                    goalEmoji === em ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setGoalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Sparziel speichern
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
