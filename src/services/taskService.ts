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
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { nextDueDate } from '../lib/format';
import type { FamilyMember, FamilyTask, TaskRecurrence } from '../types/models';

export interface CreateTaskInput {
  title: string;
  description: string;
  assigneeMemberId: string | null;
  dueDate: string | null;
  recurrence: TaskRecurrence;
  rewardCents: number;
  rewardBonusMinutes: number;
  requiresApproval: boolean;
  createdBy: string;
}

export async function createTask(familyId: string, input: CreateTaskInput): Promise<string> {
  const rewardCents = Math.max(0, Math.round(input.rewardCents || 0));
  const rewardBonusMinutes = Math.max(0, Math.round(input.rewardBonusMinutes || 0));
  const ref = await addDoc(collection(db, 'families', familyId, 'tasks'), {
    title: input.title.trim(),
    description: input.description.trim(),
    assigneeMemberId: input.assigneeMemberId || null,
    dueDate: input.dueDate || null,
    recurrence: input.recurrence || 'none',
    rewardCents,
    rewardBonusMinutes,
    requiresApproval: input.requiresApproval || rewardCents > 0 || rewardBonusMinutes > 0,
    status: 'open',
    completedBy: null,
    approvedBy: null,
    completedAt: null,
    createdBy: input.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateTask(
  familyId: string,
  taskId: string,
  updates: Partial<
    Pick<
      FamilyTask,
      | 'title'
      | 'description'
      | 'assigneeMemberId'
      | 'dueDate'
      | 'recurrence'
      | 'rewardCents'
      | 'rewardBonusMinutes'
      | 'requiresApproval'
    >
  >
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'tasks', taskId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTask(familyId: string, taskId: string): Promise<void> {
  await deleteDoc(doc(db, 'families', familyId, 'tasks', taskId));
}

export async function submitTaskByChild(
  familyId: string,
  task: FamilyTask,
  childUid: string
): Promise<void> {
  const rewardBonusMinutes = Math.max(0, Math.round(Number(task.rewardBonusMinutes ?? 0)));
  const needsApproval = task.requiresApproval || task.rewardCents > 0 || rewardBonusMinutes > 0;
  const taskRef = doc(db, 'families', familyId, 'tasks', task.id);

  if (needsApproval) {
    if (task.status === 'open') {
      await updateDoc(taskRef, {
        status: 'pending_approval',
        completedBy: childUid,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (task.status === 'pending_approval') {
      await updateDoc(taskRef, {
        status: 'open',
        completedBy: null,
        completedAt: null,
        updatedAt: serverTimestamp(),
      });
    }
    return;
  }

  const nextStatus = task.status === 'done' ? 'open' : 'done';
  await updateDoc(taskRef, {
    status: nextStatus,
    completedBy: nextStatus === 'done' ? childUid : null,
    completedAt: nextStatus === 'done' ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  });
}

export async function markTaskPendingForMember(
  familyId: string,
  task: FamilyTask,
  memberId: string
): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'tasks', task.id), {
    status: 'pending_approval',
    completedBy: memberId,
    completedAt: null,
    updatedAt: serverTimestamp(),
  });
}

export async function rejectTaskApproval(familyId: string, taskId: string): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'tasks', taskId), {
    status: 'open',
    completedBy: null,
    approvedBy: null,
    completedAt: null,
    updatedAt: serverTimestamp(),
  });
}

export async function reopenTask(familyId: string, taskId: string): Promise<void> {
  await updateDoc(doc(db, 'families', familyId, 'tasks', taskId), {
    status: 'open',
    completedBy: null,
    approvedBy: null,
    completedAt: null,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Parent completes or approves a task.
 * Atomically marks done, credits any Euro or Bonuszeit reward to the child's allowance account,
 * and schedules the next recurring instance if recurrence !== 'none'.
 */
export async function approveOrCompleteTaskByParent(params: {
  familyId: string;
  task: FamilyTask;
  parentUid: string;
  members: FamilyMember[];
  beneficiaryMemberId?: string | null;
}): Promise<void> {
  const { familyId, task, parentUid, members, beneficiaryMemberId } = params;
  const taskRef = doc(db, 'families', familyId, 'tasks', task.id);

  // Determine which child's allowance account should receive the bonus (if any)
  const targetMemberId = beneficiaryMemberId ?? task.completedBy ?? task.assigneeMemberId;
  const targetMember = targetMemberId
    ? members.find((m) => m.id === targetMemberId || m.uid === targetMemberId)
    : undefined;
  const allowanceAccountId = targetMember?.allowanceAccountId ?? null;
  const rewardBonusMinutes = Math.max(0, Math.round(Number(task.rewardBonusMinutes ?? 0)));
  const hasReward = (task.rewardCents > 0 || rewardBonusMinutes > 0) && Boolean(allowanceAccountId);

  const nextDue = nextDueDate(task.dueDate, task.recurrence);

  if (hasReward && allowanceAccountId) {
    const accountRef = doc(db, 'families', familyId, 'allowanceAccounts', allowanceAccountId);
    const txRef = doc(
      collection(db, 'families', familyId, 'allowanceAccounts', allowanceAccountId, 'transactions')
    );

    await runTransaction(db, async (tx) => {
      const taskSnap = await tx.get(taskRef);
      if (!taskSnap.exists() || taskSnap.data().status === 'done') {
        return;
      }

      const accountSnap = await tx.get(accountRef);

      tx.update(taskRef, {
        status: 'done',
        completedBy: targetMember?.id ?? parentUid,
        approvedBy: parentUid,
        completedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (accountSnap.exists()) {
        const currentMinutes = Math.max(
          0,
          Math.round(Number(accountSnap.data().bonusMinutesBalance ?? 0))
        );

        tx.update(accountRef, {
          balanceCents: increment(task.rewardCents),
          bonusMinutesBalance: currentMinutes + rewardBonusMinutes,
          starsBalance: deleteField(),
          updatedAt: serverTimestamp(),
        });

        tx.set(txRef, {
          type: 'task_bonus',
          amountCents: task.rewardCents,
          bonusMinutesDelta: rewardBonusMinutes,
          description: `Bonus: ${task.title}`,
          taskId: task.id,
          periodKey: null,
          createdBy: parentUid,
          createdAt: serverTimestamp(),
        });
      }

      if (task.recurrence !== 'none' && nextDue) {
        const nextTaskRef = doc(collection(db, 'families', familyId, 'tasks'));
        tx.set(nextTaskRef, {
          title: task.title,
          description: task.description,
          assigneeMemberId: task.assigneeMemberId,
          dueDate: nextDue,
          recurrence: task.recurrence,
          rewardCents: task.rewardCents,
          rewardBonusMinutes,
          requiresApproval: task.requiresApproval,
          status: 'open',
          completedBy: null,
          approvedBy: null,
          completedAt: null,
          createdBy: parentUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    return;
  }

  // No monetary/time allowance transfer needed — simple batch
  const batch = writeBatch(db);
  batch.update(taskRef, {
    status: 'done',
    completedBy: task.completedBy ?? parentUid,
    approvedBy: parentUid,
    completedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (task.recurrence !== 'none' && nextDue) {
    const nextTaskRef = doc(collection(db, 'families', familyId, 'tasks'));
    batch.set(nextTaskRef, {
      title: task.title,
      description: task.description,
      assigneeMemberId: task.assigneeMemberId,
      dueDate: nextDue,
      recurrence: task.recurrence,
      rewardCents: task.rewardCents,
      rewardBonusMinutes,
      requiresApproval: task.requiresApproval,
      status: 'open',
      completedBy: null,
      approvedBy: null,
      completedAt: null,
      createdBy: parentUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}
