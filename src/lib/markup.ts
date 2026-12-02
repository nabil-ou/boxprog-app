/**
 * Texte stylé des blocs. Même grammaire que le site (`src/lib/markup.ts`) :
 *   **gras**   *italique*   ++souligné++
 * Une marque ne traverse pas un retour à la ligne. Sans fermeture, elle reste visible.
 * Les marques s'imbriquent. `\*`, `\+` et `\\` donnent le caractère tel quel.
 * Pas de HTML : ce module ne fait que découper le texte.
 * Les shortcodes `@mouvement:70%` sont résolus avant l'appel.
 */

export type Mark = 'bold' | 'italic' | 'underline';

export type MarkupNode =
  | { type: 'text'; text: string }
  | { type: 'mark'; mark: Mark; children: MarkupNode[] };

const TOKENS: { mark: Mark; token: string }[] = [
  { mark: 'bold', token: '**' },
  { mark: 'underline', token: '++' },
  { mark: 'italic', token: '*' },
];

const escapedAt = (src: string, i: number) => src[i] === '\\' && (src[i + 1] === '*' || src[i + 1] === '+' || src[i + 1] === '\\');

function openerAt(src: string, i: number) {
  return TOKENS.find((t) => src.startsWith(t.token, i)) ?? null;
}

/** Saute une marque complète d'un autre type, pour ne pas prendre sa fermeture pour la nôtre. */
function skipCompleteMark(src: string, i: number, limit: number, seeking: string): number {
  const open = openerAt(src, i);
  if (!open || open.token === seeking) return i;
  const closeAt = findCloser(src, i + open.token.length, limit, open.token);
  if (closeAt == null) return i;
  return closeAt + open.token.length;
}

/** Index de la fermeture, ou null si la marque est vide ou non fermée avant la fin ou un retour à la ligne. */
function findCloser(src: string, from: number, limit: number, token: string): number | null {
  let i = from;
  while (i < limit) {
    if (src[i] === '\n') return null;
    if (escapedAt(src, i)) { i += 2; continue; }
    if (i > from && src.startsWith(token, i)) {
      const open = openerAt(src, i);
      if (open && open.token.length > token.length) {
        const skipped = skipCompleteMark(src, i, limit, token);
        if (skipped > i) { i = skipped; continue; }
      }
      return i;
    }
    const skipped = skipCompleteMark(src, i, limit, token);
    if (skipped > i) { i = skipped; continue; }
    i += 1;
  }
  return null;
}

function parseRange(src: string, start: number, end: number): MarkupNode[] {
  const nodes: MarkupNode[] = [];
  let text = '';
  const flush = () => {
    if (!text) return;
    nodes.push({ type: 'text', text });
    text = '';
  };
  let i = start;
  while (i < end) {
    if (escapedAt(src, i)) {
      text += src[i + 1];
      i += 2;
      continue;
    }
    const open = openerAt(src, i);
    if (open) {
      const closeAt = findCloser(src, i + open.token.length, end, open.token);
      if (closeAt != null) {
        flush();
        nodes.push({ type: 'mark', mark: open.mark, children: parseRange(src, i + open.token.length, closeAt) });
        i = closeAt + open.token.length;
        continue;
      }
      text += open.token;
      i += open.token.length;
      continue;
    }
    text += src[i];
    i += 1;
  }
  flush();
  return nodes;
}

export function parseMarkup(src: string): MarkupNode[] {
  return parseRange(src, 0, src.length);
}
