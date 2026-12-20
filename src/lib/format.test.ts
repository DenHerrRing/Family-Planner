import { describe, expect, it } from 'vitest';
import {
  clampDayInMonth,
  formatBonusMinutes,
  formatEuro,
  nextDueDate,
  parseEuroToCents,
  shiftMonthKey,
} from './format';

describe('format utilities', () => {
  it('formats Euro cents in de-DE locale', () => {
    expect(formatEuro(1250)).toContain('12,50');
    expect(formatEuro(1250)).toContain('€');
    expect(formatEuro(0)).toContain('0,00');
  });

  it('parses German and international Euro strings to integer cents', () => {
    expect(parseEuroToCents('12,50')).toBe(1250);
    expect(parseEuroToCents('45.99')).toBe(4599);
    expect(parseEuroToCents('0')).toBe(0);
    expect(parseEuroToCents('abc')).toBe(0);
  });

  it('formats Bonuszeit minutes cleanly as Min. and Std.', () => {
    expect(formatBonusMinutes(0)).toBe('0 Min.');
    expect(formatBonusMinutes(45)).toBe('45 Min.');
    expect(formatBonusMinutes(60)).toBe('1 Std.');
    expect(formatBonusMinutes(75)).toBe('1 Std. 15 Min.');
    expect(formatBonusMinutes(120)).toBe('2 Std.');
    expect(formatBonusMinutes(30, { signed: true })).toBe('+30 Min.');
    expect(formatBonusMinutes(-75, { signed: true })).toBe('−1 Std. 15 Min.');
    expect(formatBonusMinutes(0, { signed: true })).toBe('0 Min.');
  });

  it('advances recurring task due dates cleanly', () => {
    expect(nextDueDate('2026-12-19', 'none')).toBeNull();
    expect(nextDueDate('2026-12-19', 'daily')).toBe('2026-12-20');
    expect(nextDueDate('2026-12-19', 'weekly')).toBe('2026-12-26');
    expect(nextDueDate('2026-12-19', 'monthly')).toBe('2027-01-19');
  });

  it('shifts month keys across year boundaries', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
  });

  it('clamps recurring template days to valid month end dates', () => {
    expect(clampDayInMonth('2026-02', 31)).toBe('2026-02-28');
    expect(clampDayInMonth('2026-04', 31)).toBe('2026-04-30');
    expect(clampDayInMonth('2026-12', 1)).toBe('2026-12-01');
  });
});
