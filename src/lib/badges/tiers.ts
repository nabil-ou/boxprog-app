import { higherIsBetter } from '@/lib/badges/catalog';
import { formatPrValue, type PersonalRecord, type PrUnit } from '@/lib/records';

/** Ce qu'il faut réussir pour un palier, en toutes lettres (ex. « 10 répétitions consécutives »). */
export function tierGoalLabel(target: number, unit: PrUnit): string {
  if (unit === 'reps') {
    return target > 1 ? `${target} répétitions consécutives` : '1 répétition complète';
  }
  if (unit === 'm') return `${target} mètres d’affilée`;
  if (unit === 'kg') return `${formatPrValue(target, unit)} sur une répétition`;
  return `Moins de ${formatPrValue(target, unit)}`;
}

/** Date (ISO) du premier PR qui a atteint ce palier, ou null s'il n'est pas atteint. */
export function tierUnlockedOn(
  rows: PersonalRecord[] | null,
  movementId: string,
  target: number,
  unit: PrUnit,
): string | null {
  if (!rows) return null;
  const better = higherIsBetter(unit);
  let first: string | null = null;
  for (const r of rows) {
    if (r.movement_id !== movementId || r.value <= 0) continue;
    if (better ? r.value < target : r.value > target) continue;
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
