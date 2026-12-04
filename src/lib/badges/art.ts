// Visuels 3D des badges (kit src/components/badges) pour les mouvements PR qui en ont un.
// On importe le catalogue seul pour ne pas charger three.js dans les écrans de liste.
import {
  badgeId,
  TIERS,
  type BadgeId,
  type MovementId,
} from '@/components/badges/catalog';

/** Mouvement PR (lib/records) → mouvement du kit de badges 3D. */
const ART_MOVEMENTS: Record<string, MovementId> = {
  'strict-pullup': 'strict-pull-up',
  'kipping-pullup': 'kipping-pull-up',
  'butterfly-pullup': 'butterfly-pull-up',
  'chest-to-bar': 'strict-chest-to-bar',
  'kipping-chest-to-bar': 'kipping-chest-to-bar',
  'butterfly-chest-to-bar': 'butterfly-chest-to-bar',
  'toes-to-bar': 'toes-to-bar',
  'bar-dips': 'parallel-bar-dip',
  'ring-dips': 'ring-dip',
  'strict-hspu': 'strict-handstand-push-up',
  'kipping-hspu': 'kipping-handstand-push-up',
  hswalk: 'handstand-walk',
  'bar-mu': 'bar-muscle-up',
  'ring-mu': 'ring-muscle-up',
  pistols: 'pistol-squat',
  'single-unders': 'single-unders',
  'double-unders': 'double-unders',
  crossovers: 'crossovers',
  'rope-climb': 'rope-climb',
  // Strength
  'back-squat': 'back-squat',
  'front-squat': 'front-squat',
  'oh-squat': 'overhead-squat',
  deadlift: 'deadlift',
  'bench-press': 'bench-press',
  'strict-press': 'strict-press',
  // Weightlifting
  'squat-snatch': 'squat-snatch',
  'power-snatch': 'power-snatch',
  'squat-clean': 'squat-clean',
  'power-clean': 'power-clean',
  'split-jerk': 'split-jerk',
  // Running
  'run-400': 'run-400m',
  'run-1000': 'run-1km',
  'run-1600': 'run-1600m',
  'run-5k': 'run-5km',
  'run-10k': 'run-10km',
  // Trophée Distance (5 km → marathon, quel que soit le temps)
  'run-distance': 'race-finisher',
};

export function hasBadgeArt(movementId: string): boolean {
  return movementId in ART_MOVEMENTS;
}

/**
 * Id du visuel pour un palier (0 = bronze … 3 = diamant).
 * Palier verrouillé (-1) : le bronze, à afficher en version grisée.
 */
export function badgeArtId(movementId: string, tierIndex: number): BadgeId | null {
  const movement = ART_MOVEMENTS[movementId];
  if (!movement) return null;
  const tier = TIERS[Math.min(Math.max(tierIndex, 0), TIERS.length - 1)];
  return badgeId(movement, tier.id);
}
