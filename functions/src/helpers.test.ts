import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySummaryMessage,
  getBerlinDateAndSlot,
  isCooldownElapsed,
  normalizeNotificationPrefs,
} from './helpers';

test('normalizeNotificationPrefs applies defaults and validates time slot & cooldown bounds', () => {
  const defaults = normalizeNotificationPrefs(undefined);
  assert.equal(defaults.enabled, true);
  assert.equal(defaults.dailyReminderTime, '08:00');
  assert.equal(defaults.shoppingCooldownMinutes, 10);

  const custom = normalizeNotificationPrefs({
    dailyReminderTime: '07:45',
    shoppingCooldownMinutes: 1,
    shoppingItem: false,
  });
  assert.equal(custom.dailyReminderTime, '07:45');
  assert.equal(custom.shoppingCooldownMinutes, 1);
  assert.equal(custom.shoppingItem, false);

  const invalid = normalizeNotificationPrefs({
    dailyReminderTime: '08:07',
    shoppingCooldownMinutes: 0,
  });
  assert.equal(invalid.dailyReminderTime, '08:00');
  assert.equal(invalid.shoppingCooldownMinutes, 10);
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
