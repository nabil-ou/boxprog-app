import { TIER_NAMES } from "@/lib/badges/catalog";
import { mix } from "@/lib/theme";

/** Identité visuelle des 4 niveaux (bronze → diamant). */
export interface TierLook {
  /** nom affiché, ex. « Or » */
  label: string;
  /** couleur du métal : halo, bordures, pastilles */
  metal: string;
  /** seconde teinte du halo (reflets irisés du diamant) */
  glow: string;
}

export const TIER_LOOKS: readonly TierLook[] = [
  { label: TIER_NAMES[0], metal: "#C27A4E", glow: "#D99266" },
  { label: TIER_NAMES[1], metal: "#9EA9B8", glow: "#C3CCD8" },
  { label: TIER_NAMES[2], metal: "#E0A93A", glow: "#F2C766" },
  { label: TIER_NAMES[3], metal: "#8AA2FF", glow: "#C3A4FF" },
];

/** Badge verrouillé : halo neutre. */
export const LOCKED_LOOK: TierLook = {
  label: "Verrouillé",
  metal: "#9A9A9A",
  glow: "#BDBDBD",
};

export function tierLook(tierIndex: number): TierLook {
  return TIER_LOOKS[tierIndex] ?? LOCKED_LOOK;
}

/** Teintes dérivées du métal, lisibles sur le fond clair ou sombre de l'app. */
export function tierShades(look: TierLook, surface: string, dark: boolean) {
  return dark
    ? {
        /** fond de la pastille de niveau */
        soft: mix(look.metal, surface, 0.78),
        /** fond de la case sélectionnée */
        softer: mix(look.metal, surface, 0.86),
        border: mix(look.metal, surface, 0.3),
        /** texte et icônes posés sur `soft` */
        ink: mix(look.metal, "#FFFFFF", 0.45),
      }
    : {
        soft: mix(look.metal, "#FFFFFF", 0.72),
        softer: mix(look.metal, "#FFFFFF", 0.84),
        border: mix(look.metal, "#FFFFFF", 0.25),
        ink: mix(look.metal, "#000000", 0.62),
      };
}

/** Trophée verrouillé : discret, légèrement flou et estompé. */
export const LOCKED_OPACITY = 0.55;

/** Flou proportionnel à la taille affichée, pour un rendu identique de 48 à 180 pt. */
export function lockedBlurRadius(size: number): number {
  return Math.max(2, Math.round(size / 24));
}
