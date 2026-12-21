import type { Session } from '@/lib/booking';
import { monthRange, monthOptions, yearOptions } from '@/lib/bookingStats';
import { addDays, addMonths, mondayOf, monthTitle, parse, startOfMonth, todayIso } from '@/lib/dates';
import type { PersonalRecord } from '@/lib/records';

export type StatsKind = 'month' | 'year' | 'all';

export type StatsPeriod =
  | { kind: 'month'; year: number; month: number }
  | { kind: 'year'; year: number }
  | { kind: 'all' };

export type MonthBucket = { key: string; label: string; count: number };

/**
 * Séances réalisées : réservation confirmée ET marquée présente à l’appel.
 * Même règle que le serveur (box_sessions_done) : un absent ou un cours sans appel ne compte pas.
 */
export function completedSessions(history: Session[]): Session[] {
  return history.filter((s) => s.status === 'booked' && s.attendance === 'present');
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

export const WEEKDAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

const MONTH_SHORT = ['Jan.', 'Fév.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];

/** Une colonne de la grille de régularité : une semaine, lundi → dimanche. */
export type HeatWeek = {
  /** Lundi de la semaine (YYYY-MM-DD). */
  monday: string;
  /** 7 jours ; null = hors de la période affichée (case invisible). */
  days: (string | null)[];
  /** Libellé de mois si un 1er du mois tombe dans cette semaine (dans la période). */
  label: string | null;
};

/** Jours couverts par la grille : la période, ou de la première séance à aujourd’hui pour « Tout ». */
export function heatmapRange(
  period: StatsPeriod,
  since: string | null,
  today = todayIso(),
): { from: string; to: string } {
  const range = periodRange(period);
  if (range) return range;
  const from = since && since < today ? since : startOfMonth(today);
  return { from, to: today };
}

/** Semaines de la grille, du lundi de `from` au dimanche de `to`. En mode « Tout », janvier est libellé par l’année. */
export function heatmapWeeks(from: string, to: string, yearLabels = false): HeatWeek[] {
  const weeks: HeatWeek[] = [];
  const last = mondayOf(to);
  for (let monday = mondayOf(from); monday <= last; monday = addDays(monday, 7)) {
    let label: string | null = null;
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const day = addDays(monday, i);
      if (day < from || day > to) return null;
      if (day.endsWith('-01')) {
        const month = Number(day.slice(5, 7)) - 1;
        label = yearLabels && month === 0 ? day.slice(0, 4) : MONTH_SHORT[month];
      }
      return day;
    });
    weeks.push({ monday, days, label });
  }
  return weeks;
}

/** Séances réalisées regroupées par jour. */
export function sessionsByDay(history: Session[]): Map<string, Session[]> {
  const map = new Map<string, Session[]>();
  for (const s of completedSessions(history)) {
    const list = map.get(s.day);
    if (list) list.push(s);
    else map.set(s.day, [s]);
  }
  return map;
}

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
