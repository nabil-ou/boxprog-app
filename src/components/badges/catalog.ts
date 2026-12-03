// Catalogue des badges CrossFit (noms anglais, standards CrossFit). Fichier généré : ne pas éditer à la main.
// Un badge = un mouvement × un niveau. Son id est `${movement}-${tier}`, ex. "ring-dip-gold".

export type TierId = 'bronze' | 'silver' | 'gold' | 'diamond';
export type MovementId =
  | "strict-pull-up"
  | "kipping-pull-up"
  | "butterfly-pull-up"
  | "strict-chest-to-bar"
  | "kipping-chest-to-bar"
  | "butterfly-chest-to-bar"
  | "bar-muscle-up"
  | "ring-muscle-up"
  | "parallel-bar-dip"
  | "ring-dip"
  | "strict-handstand-push-up"
  | "kipping-handstand-push-up"
  | "handstand-walk"
  | "single-unders"
  | "double-unders"
  | "crossovers"
  | "back-squat"
  | "front-squat"
  | "overhead-squat"
  | "deadlift"
  | "bench-press"
  | "strict-press"
  | "squat-snatch"
  | "power-snatch"
  | "squat-clean"
  | "power-clean"
  | "split-jerk"
  | "toes-to-bar"
  | "rope-climb"
  | "pistol-squat";
export type BadgeId = `${MovementId}-${TierId}`;

export interface Tier {
  id: TierId;
  label: string;
  /** Nombre d'étoiles gravées au verso (1 à 4). */
  stars: number;
  /** Couleur du métal (tranche du badge). */
  metal: string;
  patina: string;
  /** 1 = reflets irisés (diamant). */
  iridescence: number;
}

export interface Movement {
  id: MovementId;
  /** Famille affichée dans les listes (ex. "Pull-Ups"). */
  group: string;
  label: string;
  /** Nom court dans sa famille (ex. "Strict"). */
  short: string;
  /** Texte gravé au verso : [petite ligne, grande ligne]. */
  engraving: [string, string];
}

export const TIERS: readonly Tier[] = [
  { id: "bronze", label: "Bronze", stars: 1, metal: "#c58663", patina: "#381b11", iridescence: 0 },
  { id: "silver", label: "Silver", stars: 2, metal: "#cfd3da", patina: "#262b34", iridescence: 0 },
  { id: "gold", label: "Gold", stars: 3, metal: "#ddb052", patina: "#46300e", iridescence: 0 },
  { id: "diamond", label: "Diamond", stars: 4, metal: "#e2e6f3", patina: "#27304c", iridescence: 1 },
];

export const MOVEMENTS: readonly Movement[] = [
  { id: "strict-pull-up", group: "Pull-Ups", label: "Strict Pull-Up", short: "Strict", engraving: ["STRICT", "PULL-UP"] },
  { id: "kipping-pull-up", group: "Pull-Ups", label: "Kipping Pull-Up", short: "Kipping", engraving: ["KIPPING", "PULL-UP"] },
  { id: "butterfly-pull-up", group: "Pull-Ups", label: "Butterfly Pull-Up", short: "Butterfly", engraving: ["BUTTERFLY", "PULL-UP"] },
  { id: "strict-chest-to-bar", group: "Chest-to-Bar", label: "Strict Chest-to-Bar", short: "Strict", engraving: ["STRICT", "CHEST-TO-BAR"] },
  { id: "kipping-chest-to-bar", group: "Chest-to-Bar", label: "Kipping Chest-to-Bar", short: "Kipping", engraving: ["KIPPING", "CHEST-TO-BAR"] },
  { id: "butterfly-chest-to-bar", group: "Chest-to-Bar", label: "Butterfly Chest-to-Bar", short: "Butterfly", engraving: ["BUTTERFLY", "CHEST-TO-BAR"] },
  { id: "bar-muscle-up", group: "Muscle-Ups", label: "Bar Muscle-Up", short: "Bar", engraving: ["BAR", "MUSCLE-UP"] },
  { id: "ring-muscle-up", group: "Muscle-Ups", label: "Ring Muscle-Up", short: "Ring", engraving: ["RING", "MUSCLE-UP"] },
  { id: "parallel-bar-dip", group: "Dips", label: "Parallel Bar Dip", short: "Parallel Bar", engraving: ["PARALLEL BAR", "DIP"] },
  { id: "ring-dip", group: "Dips", label: "Ring Dip", short: "Ring", engraving: ["RING", "DIP"] },
  { id: "strict-handstand-push-up", group: "Handstand", label: "Strict Handstand Push-Up", short: "Strict HSPU", engraving: ["STRICT", "HANDSTAND PUSH-UP"] },
  { id: "kipping-handstand-push-up", group: "Handstand", label: "Kipping Handstand Push-Up", short: "Kipping HSPU", engraving: ["KIPPING", "HANDSTAND PUSH-UP"] },
  { id: "handstand-walk", group: "Handstand", label: "Handstand Walk", short: "Walk", engraving: ["HANDSTAND", "WALK"] },
  { id: "single-unders", group: "Jump Rope", label: "Single-Unders", short: "Single-Unders", engraving: ["JUMP ROPE", "SINGLE-UNDERS"] },
  { id: "double-unders", group: "Jump Rope", label: "Double-Unders", short: "Double-Unders", engraving: ["JUMP ROPE", "DOUBLE-UNDERS"] },
  { id: "crossovers", group: "Jump Rope", label: "Crossovers", short: "Crossovers", engraving: ["JUMP ROPE", "CROSSOVERS"] },
  { id: "back-squat", group: "Strength", label: "Back Squat", short: "Back Squat", engraving: ["BACK", "SQUAT"] },
  { id: "front-squat", group: "Strength", label: "Front Squat", short: "Front Squat", engraving: ["FRONT", "SQUAT"] },
  { id: "overhead-squat", group: "Strength", label: "Overhead Squat", short: "Overhead Squat", engraving: ["OVERHEAD", "SQUAT"] },
  { id: "deadlift", group: "Strength", label: "Deadlift", short: "Deadlift", engraving: ["", "DEADLIFT"] },
  { id: "bench-press", group: "Strength", label: "Bench Press", short: "Bench Press", engraving: ["BENCH", "PRESS"] },
  { id: "strict-press", group: "Strength", label: "Strict Press", short: "Strict Press", engraving: ["STRICT", "PRESS"] },
  { id: "squat-snatch", group: "Weightlifting", label: "Squat Snatch", short: "Squat Snatch", engraving: ["SQUAT", "SNATCH"] },
  { id: "power-snatch", group: "Weightlifting", label: "Power Snatch", short: "Power Snatch", engraving: ["POWER", "SNATCH"] },
  { id: "squat-clean", group: "Weightlifting", label: "Squat Clean", short: "Squat Clean", engraving: ["SQUAT", "CLEAN"] },
  { id: "power-clean", group: "Weightlifting", label: "Power Clean", short: "Power Clean", engraving: ["POWER", "CLEAN"] },
  { id: "split-jerk", group: "Weightlifting", label: "Split Jerk", short: "Split Jerk", engraving: ["SPLIT", "JERK"] },
  { id: "toes-to-bar", group: "Other", label: "Toes-to-Bar", short: "Toes-to-Bar", engraving: ["", "TOES-TO-BAR"] },
  { id: "rope-climb", group: "Other", label: "Rope Climb", short: "Rope Climb", engraving: ["ROPE", "CLIMB"] },
  { id: "pistol-squat", group: "Other", label: "Pistol Squat", short: "Pistol Squat", engraving: ["PISTOL", "SQUAT"] },
];

export interface BadgeInfo {
  id: BadgeId;
  movement: Movement;
  tier: Tier;
  /** Nom complet, ex. "Ring Dip · Gold". */
  name: string;
}

export const badgeId = (movement: MovementId, tier: TierId): BadgeId => `${movement}-${tier}`;

export const BADGES: readonly BadgeInfo[] = MOVEMENTS.flatMap(movement =>
  TIERS.map(tier => ({ id: badgeId(movement.id, tier.id), movement, tier, name: `${movement.label} · ${tier.label}` })),
);

const byId = new Map(BADGES.map(b => [b.id as string, b]));

/** Infos d'un badge à partir de son id (undefined si inconnu). */
export const getBadge = (id: string): BadgeInfo | undefined => byId.get(id);

/** Familles dans l'ordre du catalogue, avec leurs mouvements. */
export const MOVEMENT_GROUPS: { group: string; movements: Movement[] }[] = [...new Set(MOVEMENTS.map(m => m.group))]
  .map(group => ({ group, movements: MOVEMENTS.filter(m => m.group === group) }));
