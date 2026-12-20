import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  Clock,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { TASK_RECURRENCE_LABELS } from '../lib/constants';
import {
  formatBonusMinutes,
  formatEuro,
  formatRelativeDueDate,
  parseEuroToCents,
  todayIsoDate,
} from '../lib/format';
import {
  approveOrCompleteTaskByParent,
  createTask,
  deleteTask,
  markTaskPendingForMember,
  rejectTaskApproval,
  reopenTask,
  submitTaskByChild,
} from '../services/taskService';
import { EmptyState } from '../components/ui/EmptyState';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { Modal } from '../components/ui/Modal';
import type { FamilyTask, TaskRecurrence } from '../types/models';

type StatusFilter = 'open' | 'pending_approval' | 'done';

const BONUS_TIME_PRESETS = [15, 30, 45, 60] as const;

export function TasksPage() {
  const { user } = useAuth();
  const { familyId, members, activeMembers, currentMember, isParent, getMemberById } = useFamily();

  const [tasks, setTasks] = useState<FamilyTask[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('open');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  // Create Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assigneeMemberId, setAssigneeMemberId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(todayIsoDate());
  const [recurrence, setRecurrence] = useState<TaskRecurrence>('none');
  const [rewardEuro, setRewardEuro] = useState('');
  const [rewardBonusMinutes, setRewardBonusMinutes] = useState('');
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!familyId) return;
    const unsub = onSnapshot(
      query(collection(db, 'families', familyId, 'tasks'), orderBy('createdAt', 'desc')),
      (snap) => {
        setTasks(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyTask, 'id'>) })));
      }
    );
    return unsub;
  }, [familyId]);

  const counts = useMemo(
    () => ({
      open: tasks.filter((t) => t.status === 'open').length,
      pending_approval: tasks.filter((t) => t.status === 'pending_approval').length,
      done: tasks.filter((t) => t.status === 'done').length,
    }),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => t.status === statusFilter)
      .filter((t) => {
        if (memberFilter === 'all') return true;
        if (memberFilter === 'mine') {
          return (
            t.assigneeMemberId === null ||
            t.assigneeMemberId === currentMember?.id ||
            (currentMember?.allowanceAccountId != null &&
              t.assigneeMemberId === currentMember.allowanceAccountId)
          );
        }
        return t.assigneeMemberId === memberFilter;
      })
      .sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'));
  }, [tasks, statusFilter, memberFilter, currentMember]);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setAssigneeMemberId(isParent ? '' : currentMember?.id ?? '');
    setDueDate(todayIsoDate());
    setRecurrence('none');
    setRewardEuro('');
    setRewardBonusMinutes('');
    setRequiresApproval(false);
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user || !title.trim()) return;
    setSaving(true);
    try {
      const rewardCents = isParent ? parseEuroToCents(rewardEuro) : 0;
      const bonusMinutes = isParent ? Math.max(0, Number.parseInt(rewardBonusMinutes, 10) || 0) : 0;
      await createTask(familyId, {
        title,
        description,
        assigneeMemberId: assigneeMemberId || null,
        dueDate: dueDate || null,
        recurrence,
        rewardCents,
        rewardBonusMinutes: bonusMinutes,
        requiresApproval: isParent ? requiresApproval || rewardCents > 0 || bonusMinutes > 0 : false,
        createdBy: user.uid,
      });
      resetForm();
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const canChildInteract = (task: FamilyTask) => {
    if (!currentMember) return false;
    return (
      task.assigneeMemberId === null ||
      task.assigneeMemberId === currentMember.id ||
      (currentMember.allowanceAccountId != null &&
        task.assigneeMemberId === currentMember.allowanceAccountId)
    );
  };

  const handleAction = async (task: FamilyTask, action: 'complete' | 'submit' | 'approve' | 'reject' | 'reopen') => {
    if (!familyId || !user) return;
    setBusyTaskId(task.id);
    try {
      if (action === 'approve' || action === 'complete') {
        await approveOrCompleteTaskByParent({
          familyId,
          task,
          parentUid: user.uid,
          members,
        });
      } else if (action === 'submit') {
        if (isParent && task.assigneeMemberId) {
          await markTaskPendingForMember(familyId, task, task.assigneeMemberId);
        } else {
          await submitTaskByChild(familyId, task, user.uid);
        }
      } else if (action === 'reject') {
        await rejectTaskApproval(familyId, task.id);
      } else if (action === 'reopen') {
        await reopenTask(familyId, task.id);
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div className="animate-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Aufgaben & Haushaltsplan
          </h1>
          <p className="mt-1 text-sm text-muted">
            Wiederkehrende Aufgaben, Zuständigkeiten und optionale Taschengeld-Boni mit Eltern-Freigabe.
          </p>
        </div>

        <button
          type="button"
          id="tasks-new-btn"
          onClick={() => {
            resetForm();
            setModalOpen(true);
          }}
          className="btn-primary self-end sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Neue Aufgabe
        </button>
      </div>

      {/* Status Tabs & Member Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid w-full grid-cols-3 rounded-xl bg-subtle p-1 sm:inline-flex sm:w-auto">
          {(
            [
              { id: 'open', label: 'Offen', count: counts.open },
              { id: 'pending_approval', label: 'Freigabe', count: counts.pending_approval },
              { id: 'done', label: 'Erledigt', count: counts.done },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors sm:px-3.5 sm:text-sm ${
                statusFilter === tab.id ? 'bg-surface text-ink shadow-xs' : 'text-muted'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              <span
                className={`tabular-nums shrink-0 rounded-full px-1.5 py-0.5 text-[11px] ${
                  tab.id === 'pending_approval' && tab.count > 0
                    ? 'bg-honey-soft text-honey'
                    : 'bg-subtle text-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setMemberFilter('all')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              memberFilter === 'all' ? 'bg-ink text-canvas' : 'bg-surface border border-line text-muted'
            }`}
          >
            Alle
          </button>
          <button
            type="button"
            onClick={() => setMemberFilter('mine')}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              memberFilter === 'mine' ? 'bg-ink text-canvas' : 'bg-surface border border-line text-muted'
            }`}
          >
            Meine
          </button>
          {activeMembers.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMemberFilter(m.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                memberFilter === m.id ? 'bg-accent text-white' : 'bg-surface border border-line text-muted'
              }`}
            >
              <span>{m.avatarEmoji}</span>
              <span>{m.displayName}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title={
            statusFilter === 'pending_approval'
              ? 'Keine Aufgaben warten auf Freigabe'
              : statusFilter === 'done'
                ? 'Noch keine erledigten Aufgaben'
                : 'Keine offenen Aufgaben in dieser Ansicht'
          }
          description="Erstelle eine neue Familienaufgabe mit Fälligkeit, Wiederholung oder Taschengeld-Bonus."
        />
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const assignee = getMemberById(task.assigneeMemberId);
            const due = formatRelativeDueDate(task.dueDate);
            const busy = busyTaskId === task.id;
            const bonusMin = task.rewardBonusMinutes ?? 0;
            const hasReward = task.rewardCents > 0 || bonusMin > 0;
            const needsApproval = task.requiresApproval || hasReward;
            const childAllowed = !isParent && canChildInteract(task);

            return (
              <article
                key={task.id}
                className="surface-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5">
                  <MemberAvatar member={assignee} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className={`text-sm font-bold ${
                          task.status === 'done' ? 'text-muted line-through' : 'text-ink'
                        }`}
                      >
                        {task.title}
                      </h3>
                      {task.recurrence !== 'none' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-muted">
                          <Repeat className="h-3 w-3" />
                          {TASK_RECURRENCE_LABELS[task.recurrence]}
                        </span>
                      )}
                      {hasReward && (
                        <span className="tabular-nums inline-flex items-center gap-1 rounded-full bg-honey-soft px-2.5 py-0.5 text-xs font-semibold text-honey">
                          <Sparkles className="h-3 w-3" />
                          {task.rewardCents > 0 && formatEuro(task.rewardCents)}
                          {task.rewardCents > 0 && bonusMin > 0 && ' + '}
                          {bonusMin > 0 && `⏱️ ${formatBonusMinutes(bonusMin)}`}
                        </span>
                      )}
                    </div>

                    {task.description && (
                      <p className="mt-1 text-xs text-muted">{task.description}</p>
                    )}

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                      <span>{assignee ? assignee.displayName : 'Für alle'}</span>
                      <span className={due.isOverdue && task.status === 'open' ? 'font-semibold text-berry' : ''}>
                        Fällig: {due.label}
                      </span>
                      {task.status === 'pending_approval' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-honey">
                          <Clock className="h-3.5 w-3.5" />
                          Wartet auf Eltern-Freigabe
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Task Actions */}
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  {task.status === 'open' && isParent && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(task, 'complete')}
                      className="btn-primary py-1.5 text-xs"
                    >
                      <Check className="h-4 w-4" />
                      {hasReward ? 'Abnehmen & Bonus buchen' : 'Erledigen'}
                    </button>
                  )}

                  {task.status === 'open' && childAllowed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(task, 'submit')}
                      className="btn-primary py-1.5 text-xs"
                    >
                      <Check className="h-4 w-4" />
                      {needsApproval ? 'Zur Freigabe melden' : 'Erledigt'}
                    </button>
                  )}

                  {task.status === 'pending_approval' && isParent && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(task, 'approve')}
                        className="btn-primary py-1.5 text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Freigeben
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAction(task, 'reject')}
                        className="btn-secondary py-1.5 text-xs text-berry"
                      >
                        <XCircle className="h-4 w-4" />
                        Zurück
                      </button>
                    </>
                  )}

                  {task.status === 'pending_approval' && childAllowed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(task, 'submit')}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      Zurückziehen
                    </button>
                  )}

                  {task.status === 'done' && isParent && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAction(task, 'reopen')}
                      className="btn-secondary py-1.5 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Wieder öffnen
                    </button>
                  )}

                  {(isParent ||
                    (task.createdBy === user?.uid && !hasReward)) && (
                    <button
                      type="button"
                      onClick={() => familyId && deleteTask(familyId, task.id)}
                      className="btn-ghost p-1.5 text-muted hover:text-berry"
                      aria-label={`Aufgabe ${task.title} löschen`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Neue Aufgabe anlegen"
        subtitle="Verteile Haushaltsaufgaben mit optionalem Taschengeld-Bonus."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label htmlFor="task-title" className="mb-1.5 block text-sm font-medium">
              Aufgabe
            </label>
            <input
              id="task-title"
              type="text"
              required
              placeholder="z. B. Spülmaschine ausräumen"
              className="input-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="task-desc" className="mb-1.5 block text-sm font-medium">
              Beschreibung (optional)
            </label>
            <textarea
              id="task-desc"
              rows={2}
              placeholder="Kurze Hinweise zur Aufgabe…"
              className="input-field"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="task-assignee" className="mb-1.5 block text-sm font-medium">
                Zuständig
              </label>
              <select
                id="task-assignee"
                className="input-field"
                value={assigneeMemberId}
                onChange={(e) => setAssigneeMemberId(e.target.value)}
              >
                <option value="">Alle Familienmitglieder</option>
                {activeMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.avatarEmoji} {m.displayName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="task-due" className="mb-1.5 block text-sm font-medium">
                Fällig am
              </label>
              <input
                id="task-due"
                type="date"
                className="input-field"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="task-recurrence" className="mb-1.5 block text-sm font-medium">
              Wiederholung
            </label>
            <select
              id="task-recurrence"
              className="input-field"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as TaskRecurrence)}
            >
              {Object.entries(TASK_RECURRENCE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {isParent && (
            <div className="surface-subtle space-y-3 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">
                Optionale Belohnung & Freigabe
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="task-reward-euro" className="mb-1 block text-xs font-medium">
                    Taschengeld-Bonus (€)
                  </label>
                  <input
                    id="task-reward-euro"
                    type="text"
                    inputMode="decimal"
                    placeholder="z. B. 2,00"
                    className="input-field tabular-nums"
                    value={rewardEuro}
                    onChange={(e) => setRewardEuro(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="task-reward-bonus-min" className="mb-1 block text-xs font-medium">
                    Bonuszeit (Min.)
                  </label>
                  <div className="relative">
                    <input
                      id="task-reward-bonus-min"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      placeholder="z. B. 30"
                      className="input-field pr-12 tabular-nums"
                      value={rewardBonusMinutes}
                      onChange={(e) =>
                        setRewardBonusMinutes(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted"
                    >
                      Min.
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted">Schnellwahl:</span>
                {BONUS_TIME_PRESETS.map((min) => {
                  const active = rewardBonusMinutes === String(min);
                  return (
                    <button
                      key={min}
                      type="button"
                      onClick={() =>
                        setRewardBonusMinutes(active ? '' : String(min))
                      }
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-accent text-white'
                          : 'bg-surface text-muted hover:bg-accent-soft hover:text-accent'
                      }`}
                    >
                      +{min} Min.
                    </button>
                  );
                })}
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--brand-accent)]"
                  checked={
                    requiresApproval ||
                    parseEuroToCents(rewardEuro) > 0 ||
                    Number(rewardBonusMinutes) > 0
                  }
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                />
                Eltern-Freigabe erforderlich (bei Bonus automatisch aktiv)
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Speichere…' : 'Aufgabe erstellen'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
