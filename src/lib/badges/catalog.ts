import { hasBadgeArt } from '@/lib/badges/art';
import { getMovement, PR_MOVEMENTS, type PersonalRecord, type PrMovement, type PrUnit } from '@/lib/records';

/** Sexe de l'athlète, tel que saisi sur son adhésion. */
export type AthleteSex = 'F' | 'H';

/** Paliers reps par défaut, pour un mouvement sans paliers propres (voir GYM_TIERS). */
export const BADGE_TIERS_REPS = [1, 5, 10, 15] as const;
/** Alias historique. */
export const BADGE_TIERS = BADGE_TIERS_REPS;

export interface BadgeDef {
  /** Same as PR movement id. */
  id: string;
  movementId: string;
  name: string;
  tagline: string;
  requirement: string;
  unit: PrUnit;
  /** Paliers du barème appliqué (celui du sexe de l'athlète pour les trophées H/F). */
  tiers: readonly number[];
  /** Trophée à barème hommes / femmes : celui appliqué, et s'il est pris par défaut (sexe non renseigné). */
  scale: { sex: AthleteSex; assumed: boolean } | null;
  /** Autres mouvements PR qui font avancer le trophée (ex. un semi-marathon pour la distance). */
  feeders: readonly string[];
  /** À la place des initiales, sur les trophées sans visuel. */
  mark?: string;
  /** Précision affichée sous le trophée. */
  note?: string;
}

const TAGLINES: Record<string, string> = {
  'strict-pullup': 'La base de la barre, sans élan.',
  'kipping-pullup': 'Le rythme de la barre.',
  'butterfly-pullup': 'Le cycle fluide.',
  'chest-to-bar': 'La poitrine touche la barre.',
  'kipping-chest-to-bar': 'Chest-to-bar en kipping.',
  'butterfly-chest-to-bar': 'Chest-to-bar en butterfly.',
  'toes-to-bar': 'Orteils qui touchent la barre.',
  'bar-dips': 'Dips à la barre.',
  'ring-dips': 'Dips aux anneaux.',
  'strict-hspu': 'Force et équilibre à l’envers.',
  'kipping-hspu': 'HSPU en kipping.',
  hswalk: 'Marcher sur les mains.',
  'bar-mu': 'Passer au-dessus de la barre.',
  'ring-mu': 'Ton premier passage au-dessus des anneaux.',
  pistols: 'Squat sur une jambe.',
  'single-unders': 'Le rythme de la corde.',
  'double-unders': 'Deux tours de corde par saut.',
  crossovers: 'Bras croisés, la corde passe.',
  'rope-climb': 'Jusqu’en haut de la corde.',
  fran: 'Le benchmark mythique thrusters + pull-ups.',
  grace: '30 clean & jerk chronométrés.',
  murph: 'Le hero WOD ultime.',
  'run-400': 'Un tour de piste à fond.',
  'run-1000': 'Le kilomètre chrono.',
  'run-1600': 'Quatre tours de piste.',
  'run-5k': 'Le 5 km chrono.',
  'run-10k': 'Le 10 km chrono.',
};

const REQUIREMENTS: Record<string, string> = {
  'strict-pullup': 'Réaliser des pull-ups stricts complets, menton au-dessus de la barre, sans kipping.',
  'kipping-pullup': 'Enchaîner des kipping pull-ups avec amplitude complète.',
  'butterfly-pullup': 'Enchaîner des butterfly pull-ups fluides.',
  'chest-to-bar': 'Pull-ups stricts où la poitrine touche clairement la barre.',
  'kipping-chest-to-bar': 'Chest-to-bar en kipping, poitrine qui touche la barre.',
  'butterfly-chest-to-bar': 'Chest-to-bar en butterfly.',
  'toes-to-bar': 'Toes-to-bar : pieds qui touchent clairement la barre.',
  'bar-dips': 'Dips à la barre, épaules sous les coudes en bas.',
  'ring-dips': 'Dips aux anneaux, épaules sous les coudes en bas.',
  'strict-hspu': 'HSPU strict contre le mur, tête au sol puis bras tendus.',
  'kipping-hspu': 'HSPU en kipping, amplitude complète.',
  hswalk: 'Parcourir la distance en handstand walk sans chute.',
  'bar-mu': 'Bar muscle-up complet, du hang au support bras tendus.',
  'ring-mu': 'Ring muscle-up complet, sans assistance.',
  pistols: 'Pistol squats complets en alternant les jambes, sans aide des mains au sol : chaque jambe compte pour une rep.',
  'single-unders': 'Enchaîner des single-unders sans casser : un passage de corde par saut.',
  'double-unders': 'Enchaîner des double-unders sans casser : la corde passe deux fois sous les pieds à chaque saut.',
  crossovers: 'Enchaîner des crossovers sans casser : bras croisés devant soi à chaque passage de corde.',
  'rope-climb': 'Enchaîner des montées de corde complètes jusqu’à la cible (environ 4,5 m), sans pause au sol.',
};

/**
 * Gymnastique : paliers propres à chaque mouvement, communs hommes / femmes — Bronze (premières
 * réussites), Argent (maîtrisé), Or (avancé), Diamant (remarquable). Reps, sauf handstand walk (m).
 */
const GYM_TIERS: Record<string, readonly number[]> = {
  // Tractions
  'strict-pullup': [1, 5, 10, 15],
  'kipping-pullup': [3, 10, 20, 30],
  'butterfly-pullup': [3, 10, 20, 35],
  'chest-to-bar': [1, 3, 6, 12],
  'kipping-chest-to-bar': [3, 8, 15, 25],
  'butterfly-chest-to-bar': [3, 10, 20, 30],
  // Muscle-ups
  'bar-mu': [1, 5, 15, 25],
  'ring-mu': [1, 5, 10, 15],
  // Dips
  'bar-dips': [3, 8, 15, 25],
  'ring-dips': [1, 5, 10, 20],
  // Handstand
  'strict-hspu': [1, 8, 15, 25],
  'kipping-hspu': [5, 15, 25, 40],
  hswalk: [3, 5, 15, 25],
  // Corde à sauter
  'single-unders': [25, 75, 150, 300],
  'double-unders': [5, 25, 50, 100],
  crossovers: [3, 10, 25, 50],
  // Autres
  'toes-to-bar': [5, 15, 30, 50],
  pistols: [2, 10, 20, 40],
  'rope-climb': [1, 3, 5, 8],
};

/** Paliers temps (secondes) — du plus accessible au plus exigeant. */
const TIME_TIERS: Record<string, readonly number[]> = {
  'row-500': [120, 105, 95, 85],
  'row-2000': [540, 480, 450, 420],
  'bike-cal': [180, 150, 130, 110],
  fran: [300, 240, 200, 150],
  grace: [180, 150, 120, 90],
  murph: [3600, 3000, 2700, 2400],
};

/** Chronos « m:ss » ou « h:mm:ss » → secondes. */
function clock(...times: string[]): number[] {
  return times.map((time) => time.split(':').reduce((total, part) => total * 60 + Number(part), 0));
}

type SexTiers = Record<AthleteSex, readonly number[]>;

const CLEAN_AND_JERK: SexTiers = { H: [50, 75, 95, 115], F: [35, 50, 65, 80] };

/**
 * Barèmes hommes / femmes — Bronze, Argent, Or, Diamant — pensés pour les adhérents d'une box,
 * pas seulement pour les compétiteurs. Course : temps à battre. Haltéro et force : meilleur 1RM
 * en kg, barre comprise.
 */
const SEX_TIERS: Record<string, SexTiers> = {
  // Course
  'run-400': { H: clock('1:55', '1:35', '1:20', '1:10'), F: clock('2:10', '1:50', '1:35', '1:25') },
  'run-1000': { H: clock('6:00', '5:00', '4:15', '3:40'), F: clock('6:45', '5:40', '4:50', '4:15') },
  'run-1600': { H: clock('10:00', '8:30', '7:00', '6:00'), F: clock('11:00', '9:30', '8:00', '7:00') },
  'run-5k': { H: clock('35:00', '29:00', '24:00', '21:00'), F: clock('40:00', '33:00', '27:00', '24:00') },
  'run-10k': {
    H: clock('1:15:00', '1:02:00', '52:00', '45:00'),
    F: clock('1:25:00', '1:10:00', '59:00', '51:00'),
  },
  // Haltérophilie
  'squat-clean': { H: [50, 75, 100, 120], F: [35, 50, 70, 85] },
  'power-clean': { H: [50, 70, 90, 110], F: [30, 45, 65, 80] },
  'squat-snatch': { H: [40, 65, 100, 110], F: [25, 40, 65, 75] },
  'power-snatch': { H: [35, 55, 80, 95], F: [20, 35, 55, 65] },
  'clean-and-jerk': CLEAN_AND_JERK,
  // Pas de barème à lui : celui du clean & jerk, qui n'a pas encore de visuel.
  'split-jerk': CLEAN_AND_JERK,
  // Force
  'back-squat': { H: [80, 110, 150, 190], F: [50, 75, 100, 130] },
  'front-squat': { H: [60, 95, 130, 160], F: [40, 65, 85, 110] },
  deadlift: { H: [100, 140, 190, 230], F: [65, 100, 130, 160] },
  'bench-press': { H: [50, 75, 100, 125], F: [30, 50, 65, 85] },
  'strict-press': { H: [40, 55, 70, 90], F: [25, 35, 45, 55] },
  'oh-squat': { H: [40, 65, 90, 115], F: [25, 45, 60, 80] },
};

/** Sans barème H/F connu : celui des hommes, le plus exigeant, pour qu'indiquer son sexe ne retire rien. */
const DEFAULT_SEX: AthleteSex = 'H';

/** Trophée Distance (km), commun hommes / femmes, sans condition de temps : 5 km, 10 km, semi, marathon. */
export const DISTANCE_TIERS = [5, 10, 21.0975, 42.195] as const;
export const DISTANCE_BADGE_ID = 'run-distance';

/** Courses chronométrées assez longues pour un palier de distance : chacune prouve sa distance. */
const DISTANCE_RACES = PR_MOVEMENTS.filter((m) => (m.distanceKm ?? 0) >= DISTANCE_TIERS[0]);

const MARKS: Record<string, string> = {
  'run-400': '400',
  'run-1000': '1K',
  'run-1600': '1600',
  'run-5k': '5K',
  'run-10k': '10K',
  'single-unders': 'SU',
  'double-unders': 'DU',
};

export function tiersForMovement(m: PrMovement, sex: AthleteSex | null = null): readonly number[] {
  const scaled = SEX_TIERS[m.id];
  if (scaled) return scaled[sex ?? DEFAULT_SEX];
  const gym = GYM_TIERS[m.id];
  if (gym) return gym;
  if (m.unit === 'reps') return BADGE_TIERS_REPS;
  if (m.unit === 'm') return [5, 10, 15, 25];
  if (m.unit === 'km') return DISTANCE_TIERS;
  if (m.unit === 'kg') {
    if (m.family === 'weighted') return [10, 20, 30, 40];
    return [40, 60, 80, 100];
  }
  return TIME_TIERS[m.id] ?? [300, 240, 180, 120];
}

function fromMovement(m: PrMovement, sex: AthleteSex | null): BadgeDef {
  const tiers = tiersForMovement(m, sex);
  const unitHint =
    m.unit === 'reps'
      ? 'reps'
      : m.unit === 'kg'
        ? 'kg'
        : m.unit === 'm'
          ? 'mètres'
          : m.unit === 'km'
            ? 'km'
            : 'temps';
  return {
    id: m.id,
    movementId: m.id,
    name: m.name,
    unit: m.unit,
    tagline: TAGLINES[m.id] ?? `Progresse sur ${m.name}.`,
    requirement:
      REQUIREMENTS[m.id] ??
      (m.unit === 's'
        ? `Améliore ton temps sur ${m.name} pour passer les niveaux.`
        : `Atteins les niveaux (${unitHint}) sur ${m.name}.`),
    tiers,
    scale: SEX_TIERS[m.id] ? { sex: sex ?? DEFAULT_SEX, assumed: sex == null } : null,
    feeders: [],
    mark: MARKS[m.id],
  };
}

/** Pas de PR à son nom : il avance avec les chronos sur 5 km, 10 km, semi-marathon et marathon. */
const DISTANCE_BADGE: BadgeDef = {
  id: DISTANCE_BADGE_ID,
  movementId: DISTANCE_BADGE_ID,
  name: 'Distance',
  unit: 'km',
  tagline: 'Toujours plus loin.',
  requirement: 'Boucler un 5 km, un 10 km, un semi-marathon puis un marathon, quel que soit le temps.',
  tiers: DISTANCE_TIERS,
  scale: null,
  feeders: DISTANCE_RACES.map((m) => m.id),
  mark: 'KM',
  note: 'Se débloque avec tes chronos sur 5 km, 10 km, semi-marathon et marathon, quel que soit le temps.',
};

/**
 * Seuls les mouvements qui ont leur visuel 3D animé ont un trophée. Pour en ajouter un :
 * mettre ses fichiers en ligne dans le bucket « badges », puis le relier dans ART_MOVEMENTS (art.ts).
 * Les chronos sans trophée propre (semi, marathon) comptent quand même pour la Distance.
 */
const BADGE_MOVEMENTS = PR_MOVEMENTS.filter((m) => hasBadgeArt(m.id));

function catalogFor(sex: AthleteSex | null): BadgeDef[] {
  // Distance juste après les trophées chrono de course.
  return BADGE_MOVEMENTS.flatMap((m) =>
    m.id === 'run-10k' ? [fromMovement(m, sex), DISTANCE_BADGE] : [fromMovement(m, sex)],
  );
}

const CATALOGS = {
  H: catalogFor('H'),
  F: catalogFor('F'),
  unknown: catalogFor(null),
};

/** Un trophée par mouvement PR qui a son visuel 3D, barème hommes par défaut. */
export const BADGES: BadgeDef[] = CATALOGS.unknown;

/** @deprecated utilise BADGES */
export const GYM_REP_BADGES = BADGES;

/** Tous les trophées, avec le barème du sexe de l'athlète. */
export function allBadges(sex: AthleteSex | null = null): BadgeDef[] {
  return sex ? CATALOGS[sex] : CATALOGS.unknown;
}

/** @deprecated utilise allBadges */
export function gymRepBadges(): BadgeDef[] {
  return BADGES;
}

export function getBadge(id: string, sex: AthleteSex | null = null): BadgeDef | undefined {
  return allBadges(sex).find((b) => b.id === id);
}

/** Trophées qu'une perf sur ce mouvement peut faire avancer. */
export function badgesFedBy(movementId: string, sex: AthleteSex | null = null): BadgeDef[] {
  return allBadges(sex).filter((b) => b.movementId === movementId || b.feeders.includes(movementId));
}

/** Valeur d'une perf pour ce trophée, null si elle ne compte pas (ex. 21,0975 km pour un semi-marathon). */
export function badgeValue(badge: BadgeDef, row: PersonalRecord): number | null {
  if (row.value <= 0) return null;
  if (row.movement_id === badge.movementId) return row.value;
  if (!badge.feeders.includes(row.movement_id)) return null;
  return getMovement(row.movement_id)?.distanceKm ?? null;
}

/**
 * Mouvement PR à ouvrir depuis un trophée. Distance : la course du prochain palier
 * (5 km pour le Bronze… marathon une fois tout débloqué).
 */
export function badgePrMovementId(badge: Pick<BadgeDef, 'movementId' | 'feeders'>, nextTarget: number | null): string {
  if (getMovement(badge.movementId) || badge.feeders.length === 0) return badge.movementId;
  const races = badge.feeders.map((id) => getMovement(id)).filter((m): m is PrMovement => m != null);
  const next = nextTarget != null ? races.find((m) => m.distanceKm === nextTarget) : undefined;
  return (next ?? races[races.length - 1] ?? { id: badge.movementId }).id;
}

/** Ce qu'affiche un trophée sans visuel : son repère (« 5K ») ou ses initiales. */
export function badgeMark(badge: Pick<BadgeDef, 'name' | 'mark'>): string {
  return badge.mark ?? badgeInitials(badge.name);
}

export function badgeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/** Noms des 4 niveaux d'un badge, du plus accessible au plus exigeant. */
export const TIER_NAMES = ['Bronze', 'Argent', 'Or', 'Diamant'] as const;

/** Nom d'un niveau (0 = Bronze … 3 = Diamant). */
export function tierName(tierIndex: number): string {
  return TIER_NAMES[tierIndex] ?? '';
}

export function higherIsBetter(unit: PrUnit): boolean {
  return unit !== 's';
}
