import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  deleteField,
  doc,
  getDoc,
  increment,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

const FAMILY_ID = 'fam_1';
const PARENT_UID = 'parent_anna';
const CHILD_UID = 'child_mia';
const OTHER_CHILD_UID = 'child_jonas';
const OUTSIDER_UID = 'outsider_bob';

beforeAll(async () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-family-planner',
    firestore: {
      rules,
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  await testEnv.cleanup();
});

async function seedFamily() {
  const now = Timestamp.now();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'families', FAMILY_ID), {
      name: 'Familie Lindner',
      currency: 'EUR',
      createdBy: PARENT_UID,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'members', PARENT_UID), {
      uid: PARENT_UID,
      displayName: 'Anna',
      role: 'parent',
      color: 'terracotta',
      avatarEmoji: '🦊',
      allowanceAccountId: null,
      linkedUid: null,
      inviteCode: null,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'members', CHILD_UID), {
      uid: CHILD_UID,
      displayName: 'Mia',
      role: 'child',
      color: 'sage',
      avatarEmoji: '🐻',
      allowanceAccountId: CHILD_UID,
      linkedUid: null,
      inviteCode: 'CODE1234',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'members', OTHER_CHILD_UID), {
      uid: OTHER_CHILD_UID,
      displayName: 'Jonas',
      role: 'child',
      color: 'ocean',
      avatarEmoji: '🚀',
      allowanceAccountId: OTHER_CHILD_UID,
      linkedUid: null,
      inviteCode: 'CODE1234',
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID), {
      memberId: CHILD_UID,
      ownerUid: CHILD_UID,
      balanceCents: 2000,
      bonusMinutesBalance: 45,
      regularAmountCents: 500,
      regularFrequency: 'weekly',
      lastRegularPeriodKey: null,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'allowanceAccounts', OTHER_CHILD_UID), {
      memberId: OTHER_CHILD_UID,
      ownerUid: OTHER_CHILD_UID,
      balanceCents: 1500,
      bonusMinutesBalance: 15,
      regularAmountCents: 500,
      regularFrequency: 'weekly',
      lastRegularPeriodKey: null,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'parentNotes', 'secret_1'), {
      type: 'note',
      title: 'Geschenke',
      content: 'Geheim',
      phone: null,
      address: null,
      reminderDate: null,
      color: 'peach',
      pinned: true,
      createdBy: PARENT_UID,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'financeTransactions', 'tx_1'), {
      type: 'expense',
      amountCents: 12000,
      category: 'groceries',
      date: '2026-12-10',
      monthKey: '2026-12',
      paidByMemberId: PARENT_UID,
      note: 'Supermarkt',
      recurringTemplateId: null,
      createdBy: PARENT_UID,
      createdAt: now,
      updatedAt: now,
    });
    await setDoc(doc(db, 'families', FAMILY_ID, 'tasks', 'bonus_task'), {
      title: 'Zimmer aufräumen',
      description: '',
      assigneeMemberId: CHILD_UID,
      dueDate: '2026-12-20',
      recurrence: 'weekly',
      rewardCents: 200,
      rewardBonusMinutes: 30,
      requiresApproval: true,
      status: 'open',
      completedBy: null,
      approvedBy: null,
      completedAt: null,
      createdBy: PARENT_UID,
      createdAt: now,
      updatedAt: now,
    });
  });
}

describe('Family Planner Firestore Security Rules', () => {
  it('allows founding a new family + parent member in an atomic batch', async () => {
    const db = testEnv.authenticatedContext(PARENT_UID).firestore();
    const now = Timestamp.now();
    const batch = writeBatch(db);
    batch.set(doc(db, 'families', 'new_fam'), {
      name: 'Familie Neu',
      currency: 'EUR',
      createdBy: PARENT_UID,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'families', 'new_fam', 'members', PARENT_UID), {
      uid: PARENT_UID,
      displayName: 'Anna',
      role: 'parent',
      color: 'terracotta',
      avatarEmoji: '🦊',
      allowanceAccountId: null,
      linkedUid: null,
      inviteCode: null,
      createdAt: now,
      updatedAt: now,
    });
    await assertSucceeds(batch.commit());
  });

  it('blocks outsiders from reading any family data', async () => {
    await seedFamily();
    const outsiderDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore();
    await assertFails(getDoc(doc(outsiderDb, 'families', FAMILY_ID)));
    await assertFails(getDoc(doc(outsiderDb, 'families', FAMILY_ID, 'tasks', 'bonus_task')));
    await assertFails(
      getDoc(doc(outsiderDb, 'families', FAMILY_ID, 'financeTransactions', 'tx_1'))
    );
  });

  it('blocks children from reading parentNotes and Haushaltsbuch finances', async () => {
    await seedFamily();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();
    const parentDb = testEnv.authenticatedContext(PARENT_UID).firestore();

    await assertSucceeds(getDoc(doc(parentDb, 'families', FAMILY_ID, 'parentNotes', 'secret_1')));
    await assertSucceeds(
      getDoc(doc(parentDb, 'families', FAMILY_ID, 'financeTransactions', 'tx_1'))
    );

    await assertFails(getDoc(doc(childDb, 'families', FAMILY_ID, 'parentNotes', 'secret_1')));
    await assertFails(
      getDoc(doc(childDb, 'families', FAMILY_ID, 'financeTransactions', 'tx_1'))
    );
  });

  it('isolates child allowance accounts so siblings cannot view or edit each other', async () => {
    await seedFamily();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();

    await assertSucceeds(
      getDoc(doc(childDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID))
    );
    await assertFails(
      getDoc(doc(childDb, 'families', FAMILY_ID, 'allowanceAccounts', OTHER_CHILD_UID))
    );
    // Child cannot self-credit their balance
    await assertFails(
      updateDoc(doc(childDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID), {
        balanceCents: 999999,
        updatedAt: Timestamp.now(),
      })
    );
  });

  it('enforces child task approval workflow (can submit pending_approval, never self-approve done)', async () => {
    await seedFamily();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();
    const now = Timestamp.now();

    // Self-approving a rewarded task directly to 'done' MUST fail
    await assertFails(
      updateDoc(doc(childDb, 'families', FAMILY_ID, 'tasks', 'bonus_task'), {
        status: 'done',
        completedBy: CHILD_UID,
        completedAt: now,
        updatedAt: now,
      })
    );

    // Submitting for parent approval MUST succeed
    await assertSucceeds(
      updateDoc(doc(childDb, 'families', FAMILY_ID, 'tasks', 'bonus_task'), {
        status: 'pending_approval',
        completedBy: CHILD_UID,
        completedAt: now,
        updatedAt: now,
      })
    );
  });

  it('supports atomic invite redemption and prevents privilege escalation', async () => {
    await seedFamily();
    const now = Timestamp.now();
    const future = Timestamp.fromMillis(Date.now() + 86400000);

    const parentDb = testEnv.authenticatedContext(PARENT_UID).firestore();
    await assertSucceeds(
      setDoc(doc(parentDb, 'invites', 'JOIN2026'), {
        code: 'JOIN2026',
        familyId: FAMILY_ID,
        familyName: 'Familie Lindner',
        role: 'child',
        targetMemberId: null,
        createdBy: PARENT_UID,
        createdAt: now,
        expiresAt: future,
        maxUses: 2,
        usedCount: 0,
        active: true,
      })
    );

    // Outsider tries to escalate to 'parent' using a 'child' invite -> MUST fail
    const badDb = testEnv.authenticatedContext(OUTSIDER_UID).firestore();
    const badBatch = writeBatch(badDb);
    badBatch.update(doc(badDb, 'invites', 'JOIN2026'), { usedCount: increment(1) });
    badBatch.set(doc(badDb, 'families', FAMILY_ID, 'members', OUTSIDER_UID), {
      uid: OUTSIDER_UID,
      displayName: 'Bob',
      role: 'parent',
      color: 'ocean',
      avatarEmoji: '🦁',
      allowanceAccountId: null,
      linkedUid: null,
      inviteCode: 'JOIN2026',
      createdAt: now,
      updatedAt: now,
    });
    await assertFails(badBatch.commit());

    // Valid child join batch -> MUST succeed
    const goodBatch = writeBatch(badDb);
    goodBatch.update(doc(badDb, 'invites', 'JOIN2026'), { usedCount: increment(1) });
    goodBatch.set(doc(badDb, 'families', FAMILY_ID, 'members', OUTSIDER_UID), {
      uid: OUTSIDER_UID,
      displayName: 'Lena',
      role: 'child',
      color: 'coral',
      avatarEmoji: '🌻',
      allowanceAccountId: OUTSIDER_UID,
      linkedUid: null,
      inviteCode: 'JOIN2026',
      createdAt: now,
      updatedAt: now,
    });
    goodBatch.set(doc(badDb, 'families', FAMILY_ID, 'allowanceAccounts', OUTSIDER_UID), {
      memberId: OUTSIDER_UID,
      ownerUid: OUTSIDER_UID,
      balanceCents: 0,
      bonusMinutesBalance: 0,
      regularAmountCents: 0,
      regularFrequency: 'none',
      lastRegularPeriodKey: null,
      createdAt: now,
      updatedAt: now,
    });
    await assertSucceeds(goodBatch.commit());
  });

  it('allows parents to edit/delete monthly budget entries independently per month and blocks children', async () => {
    await seedFamily();
    const now = Timestamp.now();
    const parentDb = testEnv.authenticatedContext(PARENT_UID).firestore();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();

    const novEntries = [
      { id: 'groceries', label: 'Lebensmittel', emoji: '🛒', color: '#2F7D5B', limitCents: 50000 },
      { id: 'mobility', label: 'Mobilität & Auto', emoji: '🚗', color: '#2E6F8E', limitCents: 20000 },
    ];
    const decEntries = [
      { id: 'groceries', label: 'Supermarkt & Markt', emoji: '🥕', color: '#2F7D5B', limitCents: 65000 },
      { id: 'bud_xmas', label: 'Weihnachtsgeschenke', emoji: '🎁', color: '#D96B43', limitCents: 30000 },
    ];

    await assertSucceeds(
      setDoc(doc(parentDb, 'families', FAMILY_ID, 'financeBudgets', '2026-11'), {
        monthKey: '2026-11',
        limitsByCategory: { groceries: 50000, mobility: 20000 },
        entries: novEntries,
        updatedBy: PARENT_UID,
        updatedAt: now,
      })
    );

    await assertSucceeds(
      setDoc(doc(parentDb, 'families', FAMILY_ID, 'financeBudgets', '2026-12'), {
        monthKey: '2026-12',
        limitsByCategory: { groceries: 65000, bud_xmas: 30000 },
        entries: decEntries,
        updatedBy: PARENT_UID,
        updatedAt: now,
      })
    );

    // November snapshot remains untouched with original standard categories
    const novSnap = await assertSucceeds(
      getDoc(doc(parentDb, 'families', FAMILY_ID, 'financeBudgets', '2026-11'))
    );
    const novData = novSnap.data() as { entries: Array<{ id: string; label: string }> };
    if (novData.entries.length !== 2 || novData.entries[1].id !== 'mobility') {
      throw new Error('November budget snapshot was unexpectedly modified');
    }

    // Children cannot read or modify monthly budgets
    await assertFails(getDoc(doc(childDb, 'families', FAMILY_ID, 'financeBudgets', '2026-12')));
    await assertFails(
      setDoc(doc(childDb, 'families', FAMILY_ID, 'financeBudgets', '2026-12'), {
        monthKey: '2026-12',
        limitsByCategory: {},
        entries: [],
        updatedBy: CHILD_UID,
        updatedAt: now,
      })
    );
  });

  it('isolates pushTokens & notification preferences per user, validates time/cooldown/bonusTime, and locks notificationState', async () => {
    await seedFamily();
    const now = Timestamp.now();
    const parentDb = testEnv.authenticatedContext(PARENT_UID).firestore();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();
    const tokenId = 'abcdef0123456789abcdef0123456789';

    // Owner can register a valid FCM push token
    await assertSucceeds(
      setDoc(doc(parentDb, 'users', PARENT_UID, 'pushTokens', tokenId), {
        token: 'fcm_example_token_string_1234567890_abcdef',
        platform: 'android',
        deviceLabel: 'Android App (PWA)',
        createdAt: now,
        updatedAt: now,
      })
    );

    // Another user cannot read or overwrite someone else's push token
    await assertFails(getDoc(doc(childDb, 'users', PARENT_UID, 'pushTokens', tokenId)));
    await assertFails(
      setDoc(doc(childDb, 'users', PARENT_UID, 'pushTokens', tokenId), {
        token: 'fcm_spoofed_token_string_1234567890_abcdef',
        platform: 'android',
        deviceLabel: 'Spoofed',
        createdAt: now,
        updatedAt: now,
      })
    );

    // Owner can save valid notification preferences (15-min slot, 1..60 min cooldown, bonusTime)
    await assertSucceeds(
      setDoc(doc(parentDb, 'users', PARENT_UID, 'preferences', 'notifications'), {
        enabled: true,
        taskCreated: true,
        taskDue: true,
        taskApproval: true,
        pinboardReminder: true,
        shoppingItem: true,
        bonusTime: true,
        dailyReminderTime: '07:30',
        shoppingCooldownMinutes: 1,
        updatedAt: now,
      })
    );

    // Child can toggle bonusTime notifications on/off for their own preferences
    await assertSucceeds(
      setDoc(doc(childDb, 'users', CHILD_UID, 'preferences', 'notifications'), {
        enabled: true,
        taskCreated: true,
        taskDue: true,
        taskApproval: true,
        pinboardReminder: true,
        shoppingItem: false,
        bonusTime: false,
        dailyReminderTime: '08:00',
        shoppingCooldownMinutes: 10,
        updatedAt: now,
      })
    );

    // Invalid time slot (not on 15-min boundary) or cooldown < 1 MUST fail
    await assertFails(
      setDoc(doc(parentDb, 'users', PARENT_UID, 'preferences', 'notifications'), {
        enabled: true,
        taskCreated: true,
        taskDue: true,
        taskApproval: true,
        pinboardReminder: true,
        shoppingItem: true,
        bonusTime: true,
        dailyReminderTime: '08:05',
        shoppingCooldownMinutes: 10,
        updatedAt: now,
      })
    );
    await assertFails(
      setDoc(doc(parentDb, 'users', PARENT_UID, 'preferences', 'notifications'), {
        enabled: true,
        taskCreated: true,
        taskDue: true,
        taskApproval: true,
        pinboardReminder: true,
        shoppingItem: true,
        bonusTime: true,
        dailyReminderTime: '08:00',
        shoppingCooldownMinutes: 0,
        updatedAt: now,
      })
    );

    // Cross-user preference read MUST fail
    await assertFails(getDoc(doc(childDb, 'users', PARENT_UID, 'preferences', 'notifications')));

    // Server-only notificationState collections MUST deny all client reads/writes
    await assertFails(
      setDoc(doc(parentDb, 'families', FAMILY_ID, 'notificationState', 'shopping_list1_parent'), {
        lastSentAt: now,
      })
    );
    await assertFails(
      setDoc(doc(parentDb, 'users', PARENT_UID, 'notificationState', 'dailyReminder'), {
        lastSentDate: '2026-12-20',
      })
    );
  });

  it('enforces Bonuszeit security rules, non-negative balance, and backwards-compatible legacy stars migration', async () => {
    await seedFamily();
    const now = Timestamp.now();
    const parentDb = testEnv.authenticatedContext(PARENT_UID).firestore();
    const childDb = testEnv.authenticatedContext(CHILD_UID).firestore();

    // Child cannot create a task with rewardBonusMinutes > 0
    await assertFails(
      setDoc(doc(childDb, 'families', FAMILY_ID, 'tasks', 'child_cheat_task'), {
        title: 'Gratis Spielzeit',
        description: '',
        assigneeMemberId: CHILD_UID,
        dueDate: null,
        recurrence: 'none',
        rewardCents: 0,
        rewardBonusMinutes: 60,
        requiresApproval: false,
        status: 'open',
        completedBy: null,
        approvedBy: null,
        completedAt: null,
        createdBy: CHILD_UID,
        createdAt: now,
        updatedAt: now,
      })
    );

    // Child cannot self-credit bonusMinutesBalance
    await assertFails(
      updateDoc(doc(childDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID), {
        bonusMinutesBalance: 999,
        updatedAt: now,
      })
    );

    // Parent can redeem Bonuszeit down to >= 0 and log bonus_time_redeem transaction
    const redeemBatch = writeBatch(parentDb);
    redeemBatch.update(doc(parentDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID), {
      bonusMinutesBalance: 15,
      updatedAt: now,
    });
    redeemBatch.set(
      doc(parentDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID, 'transactions', 'redeem_1'),
      {
        type: 'bonus_time_redeem',
        amountCents: 0,
        bonusMinutesDelta: -30,
        description: 'Nintendo Switch',
        taskId: null,
        periodKey: null,
        createdBy: PARENT_UID,
        createdAt: now,
      }
    );
    await assertSucceeds(redeemBatch.commit());

    // Negative bonusMinutesBalance MUST fail even for parents
    await assertFails(
      updateDoc(doc(parentDb, 'families', FAMILY_ID, 'allowanceAccounts', CHILD_UID), {
        bonusMinutesBalance: -15,
        updatedAt: now,
      })
    );

    // Legacy account with starsBalance can be lazily migrated by a parent to bonusMinutesBalance
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'families', FAMILY_ID, 'allowanceAccounts', 'legacy_child'), {
        memberId: 'legacy_child',
        ownerUid: null,
        balanceCents: 1000,
        starsBalance: 12,
        regularAmountCents: 0,
        regularFrequency: 'none',
        lastRegularPeriodKey: null,
        createdAt: now,
        updatedAt: now,
      });
    });

    await assertSucceeds(
      updateDoc(doc(parentDb, 'families', FAMILY_ID, 'allowanceAccounts', 'legacy_child'), {
        bonusMinutesBalance: 30,
        starsBalance: deleteField(),
        updatedAt: now,
      })
    );
  });
});
