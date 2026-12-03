import type { Session } from '@/lib/booking';
import { monthRange, monthOptions, yearOptions } from '@/lib/bookingStats';
import { addDays, addMonths, isoDow, monthTitle, parse, startOfMonth, todayIso } from '@/lib/dates';
import type { PersonalRecord } from '@/lib/records';

export type StatsKind = 'month' | 'year' | 'all';

export type StatsPeriod =
  | { kind: 'month'; year: number; month: number }
  | { kind: 'year'; year: number }
  | { kind: 'all' };

export type MonthBucket = { key: string; label: string; count: number };

/** Séances comptées : réservation confirmée (pas waitlist). */
export function completedSessions(history: Session[]): Session[] {
  return history.filter((s) => s.status === 'booked');
}

export function periodRange(period: StatsPeriod): { from: string; to: string } | null {
  if (period.kind === 'month') return monthRange(period.year, period.month);
  if (period.kind === 'year') return { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  return null;
}

export function inPeriod(day: string, period: StatsPeriod): boolean {
  const range = periodRange(period);
  if (!range) return true;
  return day >= range.from && day <= range.to;
}

export function sessionsInPeriod(history: Session[], period: StatsPeriod): Session[] {
  return completedSessions(history).filter((s) => inPeriod(s.day, period));
}

/** Entrées PR dont la date de perf tombe dans la période. */
export function newPrCount(rows: PersonalRecord[], period: StatsPeriod): number {
  return rows.filter((r) => inPeriod(r.performed_on.slice(0, 10), period)).length;
}

/** Histogramme L→D (index 0 = lundi). */
export function weekdayCounts(sessions: Session[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const s of sessions) {
    counts[isoDow(s.day) - 1] += 1;
  }
  return counts;
}

export const WEEKDAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

const MONTH_SHORT = ['Jan.', 'Fév.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

/** 6 derniers mois calendaires jusqu’à aujourd’hui (du plus ancien au plus récent). */
export function lastSixMonthBuckets(history: Session[], today = todayIso()): MonthBucket[] {
  const done = completedSessions(history);
  const end = startOfMonth(today);
  const keys: string[] = [];
  for (let i = 5; i >= 0; i--) {
    keys.push(startOfMonth(addMonths(end, -i)).slice(0, 7));
  }
  const tally = new Map(keys.map((k) => [k, 0]));
  for (const s of done) {
    const key = s.day.slice(0, 7);
    if (tally.has(key)) tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  return keys.map((key) => {
    const month = Number(key.slice(5, 7)) - 1;
    return { key, label: MONTH_SHORT[month], count: tally.get(key) ?? 0 };
  });
}

export function periodLabel(period: StatsPeriod): string {
  if (period.kind === 'month') return monthTitle(monthRange(period.year, period.month).from);
  if (period.kind === 'year') return String(period.year);
  return 'Tout';
}

/** Période courante (mois / année en cours). */
export function currentPeriod(kind: Exclude<StatsKind, 'all'>): StatsPeriod {
  const now = new Date();
  if (kind === 'month') return { kind: 'month', year: now.getFullYear(), month: now.getMonth() + 1 };
  return { kind: 'year', year: now.getFullYear() };
}

export function canShiftPeriod(period: StatsPeriod, delta: -1 | 1, since: string | null): boolean {
  if (period.kind === 'all') return false;
  if (period.kind === 'month') {
    const options = monthOptions(since);
    const idx = options.findIndex((o) => o.year === period.year && o.month === period.month);
    if (idx < 0) return false;
    // options: plus récent → plus ancien ; delta -1 = plus ancien, +1 = plus récent
    const next = idx - delta;
    return next >= 0 && next < options.length;
  }
  const years = yearOptions(since);
  const idx = years.indexOf(period.year);
  if (idx < 0) return false;
  const next = idx - delta;
  return next >= 0 && next < years.length;
}

export function shiftPeriod(period: StatsPeriod, delta: -1 | 1, since: string | null): StatsPeriod {
  if (period.kind === 'all') return period;
  if (period.kind === 'month') {
    const options = monthOptions(since);
    const idx = options.findIndex((o) => o.year === period.year && o.month === period.month);
    const next = options[idx - delta];
    return next ? { kind: 'month', year: next.year, month: next.month } : period;
  }
  const years = yearOptions(since);
  const idx = years.indexOf(period.year);
  const next = years[idx - delta];
  return next != null ? { kind: 'year', year: next } : period;
}

/** Libellé relatif pour la dernière séance (Hier, Aujourd’hui, ou date courte). */
export function relativeSessionDay(day: string, today = todayIso()): string {
  if (day === today) return 'Aujourd’hui';
  if (day === addDays(today, -1)) return 'Hier';
  const d = parse(day);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
}
