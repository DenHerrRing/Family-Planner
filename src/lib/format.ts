import type { AllowanceFrequency, TaskRecurrence } from '../types/models';

const eurFormatter = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
});

export function formatEuro(cents: number): string {
  return eurFormatter.format((cents || 0) / 100);
}

export function parseEuroToCents(input: string): number {
  const normalized = input.trim().replace(/\s/g, '').replace(',', '.');
  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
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

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, 1);
  return new Intl.DateTimeFormat('de-DE', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatGermanDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatRelativeDueDate(isoDate: string | null | undefined): {
  label: string;
  isOverdue: boolean;
  isToday: boolean;
} {
  if (!isoDate) return { label: 'Kein Datum', isOverdue: false, isToday: false };
  const today = todayIsoDate();
  if (isoDate === today) {
    return { label: 'Heute', isOverdue: false, isToday: true };
  }
  const [y, m, d] = isoDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const target = new Date(y, m - 1, d).getTime();
  const now = new Date(ty, tm - 1, td).getTime();
  const diffDays = Math.round((target - now) / (1000 * 60 * 60 * 24));

  if (diffDays === 1) return { label: 'Morgen', isOverdue: false, isToday: false };
  if (diffDays === -1) return { label: 'Gestern', isOverdue: true, isToday: false };
  if (diffDays < 0) {
    return {
      label: `Überfällig (${formatGermanDate(isoDate)})`,
      isOverdue: true,
      isToday: false,
    };
  }
  return { label: formatGermanDate(isoDate), isOverdue: false, isToday: false };
}

export function nextDueDate(currentDueDate: string | null, recurrence: TaskRecurrence): string | null {
  if (recurrence === 'none') return null;
  const baseStr = currentDueDate || todayIsoDate();
  const [y, m, d] = baseStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (recurrence === 'daily') {
    date.setDate(date.getDate() + 1);
  } else if (recurrence === 'weekly') {
    date.setDate(date.getDate() + 7);
  } else if (recurrence === 'monthly') {
    date.setMonth(date.getMonth() + 1);
  }
  const ny = date.getFullYear();
  const nm = String(date.getMonth() + 1).padStart(2, '0');
  const nd = String(date.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function getIsoWeekKey(date = new Date()): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((temp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentAllowancePeriodKey(frequency: AllowanceFrequency): string | null {
  if (frequency === 'weekly') return getIsoWeekKey();
  if (frequency === 'monthly') return currentMonthKey();
  return null;
}

export function formatAllowancePeriodLabel(periodKey: string): string {
  if (periodKey.includes('-W')) {
    const [year, week] = periodKey.split('-W');
    return `KW ${Number(week)} / ${year}`;
  }
  return formatMonthLabel(periodKey);
}

export function generateInviteCode(length = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export function clampDayInMonth(monthKey: string, dayOfMonth: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(y, m, 0).getDate();
  const clamped = Math.max(1, Math.min(dayOfMonth, lastDay));
  return `${monthKey}-${String(clamped).padStart(2, '0')}`;
}
