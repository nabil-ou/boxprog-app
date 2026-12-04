import { getMovement } from '@/lib/records/catalog';

const SHORTCODE = /@([a-z0-9-]+):(\d+(?:[.,]\d+)?)%/gi;

/** Jeton privé, uniquement entre `resolvePrShortcodes` et `splitPrTags`. */
const OPEN = '\uE000';
const MID = '\uE001';
const END = '\uE002';
const TOKEN = /\uE000(\d+)\uE001(\d+(?:[.,]\d+)?)\uE002/g;

export type PrTextPart =
  | { type: 'text'; text: string }
  | { type: 'load'; kg: number; pct: string };

/**
 * Remplace `@back-squat:70%` par un jeton de charge (kg + %), dessiné en pastille.
 * Sans PR, le shortcode reste le pourcentage brut (`70%`).
 * Même calcul que le site et que l'onglet Pourcentages.
 */
export function resolvePrShortcodes(text: string, best: Record<string, number>): string {
  return text.replace(SHORTCODE, (_, rawId: string, rawPct: string) => {
    const id = rawId.toLowerCase();
    const pr = getMovement(id)?.unit === 'kg' ? best[id] : undefined;
    if (!pr) return `${rawPct}%`;
    const kg = Math.round((pr * Number(rawPct.replace(',', '.'))) / 100);
    return `${OPEN}${kg}${MID}${rawPct.replace(".", ",")}${END}`;
  });
}

/** Découpe un texte déjà résolu en morceaux de prose et en charges à afficher. */
export function splitPrTags(text: string): PrTextPart[] {
  const parts: PrTextPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ type: 'text', text: text.slice(cursor, index) });
    parts.push({ type: 'load', kg: Number(match[1]), pct: match[2] });
    cursor = index + match[0].length;
  }
  if (cursor < text.length || parts.length === 0) parts.push({ type: 'text', text: text.slice(cursor) });
  return parts;
}
