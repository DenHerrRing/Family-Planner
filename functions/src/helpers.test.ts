import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBonusTimeNotification,
  buildDailySummaryMessage,
  formatBonusMinutes,
  getBerlinDateAndSlot,
  isCooldownElapsed,
  normalizeNotificationPrefs,
} from './helpers';

test('normalizeNotificationPrefs applies defaults and validates time slot & cooldown bounds', () => {
  const defaults = normalizeNotificationPrefs(undefined);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.bonusTime, true);
  assert.equal(defaults.dailyReminderTime, '08:00');
  assert.equal(defaults.shoppingCooldownMinutes, 10);

  const custom = normalizeNotificationPrefs({
    dailyReminderTime: '07:45',
    shoppingCooldownMinutes: 1,
    shoppingItem: false,
    bonusTime: false,
  });
  assert.equal(custom.dailyReminderTime, '07:45');
  assert.equal(custom.shoppingCooldownMinutes, 1);
  assert.equal(custom.shoppingItem, false);
  assert.equal(custom.bonusTime, false);

  const invalid = normalizeNotificationPrefs({
    dailyReminderTime: '08:07',
    shoppingCooldownMinutes: 0,
  });
  assert.equal(invalid.dailyReminderTime, '08:00');
  assert.equal(invalid.shoppingCooldownMinutes, 10);
});

test('formatBonusMinutes and buildBonusTimeNotification format credit, redeem, and task bonus pushes', () => {
  assert.equal(formatBonusMinutes(0), '0 Min.');
  assert.equal(formatBonusMinutes(45), '45 Min.');
  assert.equal(formatBonusMinutes(60), '1 Std.');
  assert.equal(formatBonusMinutes(75), '1 Std. 15 Min.');

  assert.equal(
    buildBonusTimeNotification({
      type: 'deposit',
      bonusMinutesDelta: 0,
      amountCents: 500,
      description: 'Einzahlung',
      currentBalanceMinutes: 30,
    }),
    null
  );

  const taskMsg = buildBonusTimeNotification({
    type: 'task_bonus',
    bonusMinutesDelta: 30,
    amountCents: 200,
    description: 'Bonus: Zimmer aufräumen',
    currentBalanceMinutes: 75,
  });
  assert.ok(taskMsg);
  assert.equal(taskMsg.url, '/taschengeld');
  assert.match(taskMsg.body, /Zimmer aufräumen/);
  assert.match(taskMsg.body, /\+30 Min\. Bonuszeit/);
  assert.match(taskMsg.body, /1 Std\. 15 Min\./);

  const redeemMsg = buildBonusTimeNotification({
    type: 'bonus_time_redeem',
    bonusMinutesDelta: -30,
    amountCents: 0,
    description: 'Nintendo Switch',
    currentBalanceMinutes: 45,
  });
  assert.ok(redeemMsg);
  assert.match(redeemMsg.title, /eingelöst/);
  assert.match(redeemMsg.body, /−30 Min\./);
  assert.match(redeemMsg.body, /Nintendo Switch/);
  assert.match(redeemMsg.body, /45 Min\./);

  const creditMsg = buildBonusTimeNotification({
    type: 'bonus_time_credit',
    bonusMinutesDelta: 15,
    amountCents: 0,
    description: 'Spontan geholfen',
    currentBalanceMinutes: 60,
  });
  assert.ok(creditMsg);
  assert.match(creditMsg.title, /gutgeschrieben/);
  assert.match(creditMsg.body, /\+15 Min\./);
  assert.match(creditMsg.body, /1 Std\./);
});

test('getBerlinDateAndSlot computes Europe/Berlin date and 15-min slot in winter & summer', () => {
  // 2026-12-20T07:19:00Z -> CET (UTC+1) = 08:19 -> slot 08:15
  const winter = getBerlinDateAndSlot(new Date('2026-12-20T07:19:00Z'));
  assert.equal(winter.today, '2026-12-20');
  assert.equal(winter.slot, '08:15');

  // 2026-07-15T06:02:00Z -> CEST (UTC+2) = 08:02 -> slot 08:00
  const summer = getBerlinDateAndSlot(new Date('2026-07-15T06:02:00Z'));
  assert.equal(summer.today, '2026-07-15');
  assert.equal(summer.slot, '08:00');
});

test('isCooldownElapsed respects configurable 1-minute to 60-minute cooldown', () => {
  const now = 1_700_000_000_000;
  assert.equal(isCooldownElapsed(null, now, 1), true);
  assert.equal(isCooldownElapsed(now - 59_000, now, 1), false);
  assert.equal(isCooldownElapsed(now - 60_000, now, 1), true);
  assert.equal(isCooldownElapsed(now - 9 * 60_000, now, 10), false);
  assert.equal(isCooldownElapsed(now - 10 * 60_000, now, 10), true);
});

test('buildDailySummaryMessage combines overdue, today tasks, and pinboard reminders', () => {
  assert.equal(
    buildDailySummaryMessage({ dueTodayTitles: [], overdueTitles: [], reminderTitles: [] }),
    null
  );

  const msg = buildDailySummaryMessage({
    dueTodayTitles: ['Müll rausbringen'],
    overdueTitles: ['Pflanzen gießen'],
    reminderTitles: ['Kinderarzt 15 Uhr'],
  });
  assert.ok(msg);
  assert.equal(msg.url, '/aufgaben');
  assert.match(msg.body, /überfällige Aufgabe/);
  assert.match(msg.body, /Müll rausbringen/);
  assert.match(msg.body, /Kinderarzt 15 Uhr/);
});
