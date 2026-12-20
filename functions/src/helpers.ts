export interface NotificationPreferencesData {
  enabled: boolean;
  taskCreated: boolean;
  taskDue: boolean;
  taskApproval: boolean;
  pinboardReminder: boolean;
  shoppingItem: boolean;
  bonusTime: boolean;
  dailyReminderTime: string; // HH:MM in 15-min slots (00, 15, 30, 45)
  shoppingCooldownMinutes: number; // 1..60
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferencesData = {
  enabled: true,
  taskCreated: true,
  taskDue: true,
  taskApproval: true,
  pinboardReminder: true,
  shoppingItem: true,
  bonusTime: true,
  dailyReminderTime: '08:00',
  shoppingCooldownMinutes: 10,
};

export const VALID_TIME_SLOT_RE = /^([01][0-9]|2[0-3]):(00|15|30|45)$/;

export function normalizeNotificationPrefs(
  raw: Partial<NotificationPreferencesData> | undefined
): NotificationPreferencesData {
  const dailyReminderTime =
    typeof raw?.dailyReminderTime === 'string' && VALID_TIME_SLOT_RE.test(raw.dailyReminderTime)
      ? raw.dailyReminderTime
      : DEFAULT_NOTIFICATION_PREFS.dailyReminderTime;

  const rawCooldown = Number(raw?.shoppingCooldownMinutes);
  const shoppingCooldownMinutes =
    Number.isFinite(rawCooldown) && rawCooldown >= 1 && rawCooldown <= 60
      ? Math.round(rawCooldown)
      : DEFAULT_NOTIFICATION_PREFS.shoppingCooldownMinutes;

  return {
    enabled: raw?.enabled ?? DEFAULT_NOTIFICATION_PREFS.enabled,
    taskCreated: raw?.taskCreated ?? DEFAULT_NOTIFICATION_PREFS.taskCreated,
    taskDue: raw?.taskDue ?? DEFAULT_NOTIFICATION_PREFS.taskDue,
    taskApproval: raw?.taskApproval ?? DEFAULT_NOTIFICATION_PREFS.taskApproval,
    pinboardReminder: raw?.pinboardReminder ?? DEFAULT_NOTIFICATION_PREFS.pinboardReminder,
    shoppingItem: raw?.shoppingItem ?? DEFAULT_NOTIFICATION_PREFS.shoppingItem,
    bonusTime: raw?.bonusTime ?? DEFAULT_NOTIFICATION_PREFS.bonusTime,
    dailyReminderTime,
    shoppingCooldownMinutes,
  };
}

/**
 * Returns the current date (YYYY-MM-DD) and floored 15-minute slot (HH:00|15|30|45)
 * in the Europe/Berlin timezone (handles CET/CEST transitions automatically).
 */
export function getBerlinDateAndSlot(date: Date = new Date()): {
  today: string;
  slot: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = get('hour') === '24' ? '00' : get('hour');
  const rawMinute = Number(get('minute'));
  const slotMinute = String(Math.floor(rawMinute / 15) * 15).padStart(2, '0');

  return {
    today: `${year}-${month}-${day}`,
    slot: `${rawHour}:${slotMinute}`,
  };
}

export function isCooldownElapsed(
  lastSentAtMs: number | null | undefined,
  nowMs: number,
  cooldownMinutes: number
): boolean {
  if (!lastSentAtMs) return true;
  const clamped = Math.max(1, Math.min(60, Math.round(cooldownMinutes || 10)));
  return nowMs - lastSentAtMs >= clamped * 60 * 1000;
}

export function formatEuroCents(cents: number): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'currency',
    currency: 'EUR',
  }).format((cents || 0) / 100);
}

export function formatBonusMinutes(
  minutes: number,
  options?: { signed?: boolean }
): string {
  const rounded = Math.round(minutes || 0);
  const abs = Math.abs(rounded);
  const hours = Math.floor(abs / 60);
  const rem = abs % 60;

  let base: string;
  if (hours > 0 && rem > 0) {
    base = `${hours} Std. ${rem} Min.`;
  } else if (hours > 0) {
    base = `${hours} Std.`;
  } else {
    base = `${abs} Min.`;
  }

  if (options?.signed && rounded !== 0) {
    return `${rounded > 0 ? '+' : '−'}${base}`;
  }
  return rounded < 0 ? `−${base}` : base;
}

export function buildBonusTimeNotification(params: {
  type: string;
  bonusMinutesDelta: number;
  amountCents: number;
  description: string;
  currentBalanceMinutes: number;
}): { title: string; body: string; url: string } | null {
  const delta = Math.round(params.bonusMinutesDelta || 0);
  if (delta === 0) return null;

  const balanceLabel = formatBonusMinutes(Math.max(0, params.currentBalanceMinutes));
  const cleanDesc = params.description.trim();

  if (params.type === 'task_bonus') {
    const taskTitle = cleanDesc.replace(/^Bonus:\s*/i, '') || 'deine Aufgabe';
    const parts = [`+${formatBonusMinutes(Math.abs(delta))} Bonuszeit`];
    if (params.amountCents > 0) {
      parts.unshift(`+${formatEuroCents(params.amountCents)}`);
    }
    return {
      title: 'Bonuszeit verdient! 🎉',
      body: `„${taskTitle}“: ${parts.join(' & ')} gutgeschrieben (Aktuell: ${balanceLabel}).`,
      url: '/taschengeld',
    };
  }

  if (delta < 0 || params.type === 'bonus_time_redeem') {
    const reason = cleanDesc && cleanDesc !== 'Bonuszeit eingelöst' ? ` (${cleanDesc})` : '';
    return {
      title: 'Bonuszeit eingelöst ⏱️',
      body: `−${formatBonusMinutes(Math.abs(delta))} abgezogen${reason} · Rest: ${balanceLabel}.`,
      url: '/taschengeld',
    };
  }

  const reason = cleanDesc && cleanDesc !== 'Bonuszeit gutgeschrieben' ? ` (${cleanDesc})` : '';
  return {
    title: 'Bonuszeit gutgeschrieben! ⏱️',
    body: `+${formatBonusMinutes(Math.abs(delta))} erhalten${reason} · Aktuell: ${balanceLabel}.`,
    url: '/taschengeld',
  };
}

export function formatGermanIsoDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function buildDailySummaryMessage(params: {
  dueTodayTitles: string[];
  overdueTitles: string[];
  reminderTitles: string[];
}): { title: string; body: string; url: string } | null {
  const { dueTodayTitles, overdueTitles, reminderTitles } = params;
  const totalTasks = dueTodayTitles.length + overdueTitles.length;
  const totalReminders = reminderTitles.length;

  if (totalTasks === 0 && totalReminders === 0) return null;

  const segments: string[] = [];

  if (overdueTitles.length > 0) {
    const sample = overdueTitles.slice(0, 2).map((t) => `„${t}“`).join(', ');
    segments.push(
      overdueTitles.length === 1
        ? `1 überfällige Aufgabe (${sample})`
        : `${overdueTitles.length} überfällige Aufgaben (${sample}${overdueTitles.length > 2 ? ' …' : ''})`
    );
  }

  if (dueTodayTitles.length > 0) {
    const sample = dueTodayTitles.slice(0, 2).map((t) => `„${t}“`).join(', ');
    segments.push(
      dueTodayTitles.length === 1
        ? `1 Aufgabe heute fällig (${sample})`
        : `${dueTodayTitles.length} Aufgaben heute fällig (${sample}${dueTodayTitles.length > 2 ? ' …' : ''})`
    );
  }

  if (reminderTitles.length > 0) {
    const sample = reminderTitles.slice(0, 2).map((t) => `„${t}“`).join(', ');
    segments.push(
      reminderTitles.length === 1
        ? `Erinnerung: ${sample}`
        : `${reminderTitles.length} Pinnwand-Erinnerungen (${sample}${reminderTitles.length > 2 ? ' …' : ''})`
    );
  }

  const title =
    totalTasks > 0 && totalReminders > 0
      ? 'Tagesüberblick · Family Planner'
      : totalTasks > 0
        ? totalTasks === 1
          ? 'Aufgabe fällig · Family Planner'
          : `${totalTasks} Aufgaben fällig · Family Planner`
        : totalReminders === 1
          ? 'Pinnwand-Erinnerung'
          : `${totalReminders} Pinnwand-Erinnerungen`;

  return {
    title,
    body: segments.join(' · '),
    url: totalTasks > 0 ? '/aufgaben' : '/pinnwand',
  };
}
