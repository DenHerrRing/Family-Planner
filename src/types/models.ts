import type { Timestamp } from 'firebase/firestore';

export type MemberRole = 'parent' | 'child' | 'managed_child';
export type InviteRole = 'parent' | 'child';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  activeFamilyId: string | null;
  familyIds: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Family {
  id: string;
  name: string;
  currency: 'EUR';
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FamilyMember {
  id: string;
  uid: string | null;
  displayName: string;
  role: MemberRole;
  color: string;
  avatarEmoji: string;
  allowanceAccountId: string | null;
  linkedUid: string | null;
  inviteCode: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FamilyInvite {
  code: string;
  familyId: string;
  familyName: string;
  role: InviteRole;
  targetMemberId: string | null;
  createdBy: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  maxUses: number;
  usedCount: number;
  active: boolean;
}

export interface ShoppingList {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string;
  checked: boolean;
  checkedBy: string | null;
  addedBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface FrequentItem {
  id: string;
  name: string;
  normalizedName: string;
  defaultCategory: string;
  defaultUnit: string;
  useCount: number;
  lastUsedAt: Timestamp;
}

export type TaskRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';
export type TaskStatus = 'open' | 'pending_approval' | 'done';

export interface FamilyTask {
  id: string;
  title: string;
  description: string;
  assigneeMemberId: string | null;
  dueDate: string | null;
  recurrence: TaskRecurrence;
  rewardCents: number;
  rewardBonusMinutes: number;
  requiresApproval: boolean;
  status: TaskStatus;
  completedBy: string | null;
  approvedBy: string | null;
  completedAt: Timestamp | null;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type NoteType = 'note' | 'contact' | 'reminder';

export interface PinboardNote {
  id: string;
  type: NoteType;
  title: string;
  content: string;
  phone: string | null;
  address: string | null;
  reminderDate: string | null;
  color: string;
  pinned: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  scope?: 'family' | 'parents';
}

export type FinanceTransactionType = 'income' | 'expense';

export interface FinanceTransaction {
  id: string;
  type: FinanceTransactionType;
  amountCents: number;
  category: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  paidByMemberId: string;
  note: string;
  recurringTemplateId: string | null;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BudgetEntry {
  id: string;
  label: string;
  emoji: string;
  color: string;
  limitCents: number;
}

export interface FinanceBudget {
  monthKey: string;
  limitsByCategory: Record<string, number>;
  entries?: BudgetEntry[];
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface FinanceRecurringTemplate {
  id: string;
  type: FinanceTransactionType;
  title: string;
  amountCents: number;
  category: string;
  dayOfMonth: number;
  active: boolean;
  lastAppliedMonth: string | null;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AllowanceFrequency = 'none' | 'weekly' | 'monthly';

export interface AllowanceAccount {
  id: string;
  memberId: string;
  ownerUid: string | null;
  balanceCents: number;
  bonusMinutesBalance: number;
  regularAmountCents: number;
  regularFrequency: AllowanceFrequency;
  lastRegularPeriodKey: string | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type AllowanceTxType =
  | 'deposit'
  | 'withdrawal'
  | 'task_bonus'
  | 'regular_allowance'
  | 'bonus_time_credit'
  | 'bonus_time_redeem';

export interface AllowanceTransaction {
  id: string;
  type: AllowanceTxType;
  amountCents: number;
  bonusMinutesDelta: number;
  description: string;
  taskId: string | null;
  periodKey: string | null;
  createdBy: string;
  createdAt: Timestamp;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetCents: number;
  emoji: string;
  completed: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type PushTokenPlatform = 'android' | 'ios' | 'desktop' | 'other';

export interface PushTokenRecord {
  id: string;
  token: string;
  platform: PushTokenPlatform;
  deviceLabel: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface NotificationPreferences {
  enabled: boolean;
  taskCreated: boolean;
  taskDue: boolean;
  taskApproval: boolean;
  pinboardReminder: boolean;
  shoppingItem: boolean;
  bonusTime: boolean;
  dailyReminderTime: string; // HH:MM in 15-min steps
  shoppingCooldownMinutes: number; // 1..60
  updatedAt?: Timestamp;
}
