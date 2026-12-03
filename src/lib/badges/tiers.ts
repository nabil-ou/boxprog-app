import { badgeValue, higherIsBetter, type BadgeDef } from '@/lib/badges/catalog';
import { formatKm, formatPrValue, type PersonalRecord, type PrUnit } from '@/lib/records';

/** Paliers du trophée Distance : la course à boucler. */
const DISTANCE_RACES: Record<string, string> = {
  '5': 'Boucler un 5 km',
  '10': 'Boucler un 10 km',
  '21.0975': 'Boucler un semi-marathon (21,0975 km)',
  '42.195': 'Boucler un marathon (42,195 km)',
};

/** Ce qu'il faut réussir pour un palier, en toutes lettres (ex. « 10 répétitions consécutives »). */
export function tierGoalLabel(target: number, unit: PrUnit): string {
  if (unit === 'reps') {
    return target > 1 ? `${target} répétitions consécutives` : '1 répétition complète';
  }
  if (unit === 'm') return `${target} mètres d’affilée`;
  if (unit === 'km') {
    return DISTANCE_RACES[String(target)] ?? `${formatKm(target)} km d’une traite`;
  }
  if (unit === 'kg') return `${formatPrValue(target, unit)} sur une répétition`;
  return `${formatPrValue(target, unit)} ou moins`;
}

/** Date (ISO) de la première perf qui a atteint ce palier, ou null s'il n'est pas atteint. */
export function tierUnlockedOn(
  rows: PersonalRecord[] | null,
  badge: BadgeDef,
  target: number,
): string | null {
  if (!rows) return null;
  const better = higherIsBetter(badge.unit);
  let first: string | null = null;
  for (const r of rows) {
    const value = badgeValue(badge, r);
    if (value == null) continue;
    if (better ? value < target : value > target) continue;
    const day = r.performed_on || r.created_at;
    if (day && (first == null || day < first)) first = day;
  }
  return first;
}

/** Avancement 0–100 de `best` vers `target` (temps : plus bas = mieux). */
export function progressTowards(best: number, target: number, unit: PrUnit): number {
  if (best <= 0 || target <= 0) return 0;
  const ratio = higherIsBetter(unit) ? best / target : target / best;
  return Math.max(0, Math.min(100, Math.round(ratio * 100)));
}
