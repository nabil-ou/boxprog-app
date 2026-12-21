import { mixBlockSeconds } from '@/lib/chrono/defaults';
import type { MixBlock } from '@/lib/chrono/types';
import { singleLevelKind, type Block, type Level, type TimerFormat } from '@/lib/types';

const FORMATS: Record<TimerFormat, string> = {
  '': 'Sans timer',
  amrap: 'AMRAP',
  emom: 'EMOM',
  fortime: 'For Time',
  tabata: 'Tabata',
  custom: 'Chrono personnalisé',
};

export * from './scoreFormat';

/** Elite → elite, Inter → scaled, Scaled → beginner, RX → rx. Un niveau vide retombe sur RX.
 *  Warm-up, Mobilité, Force et Cool down n'ont qu'un texte, le même pour tous les niveaux. */
export function levelText(b: Pick<Block, 'rx' | 'scaled' | 'beginner' | 'elite'> & { kind?: string }, l: Level): string {
  if (b.kind && singleLevelKind(b.kind)) return b.rx;
  return (l === 'Elite' ? b.elite : l === 'Inter' ? b.scaled : l === 'Scaled' ? b.beginner : b.rx) || b.rx;
}

/** Texte saisi pour ce niveau, sans repli sur RX. Vide si le coach n'a rien écrit. */
export function levelOwnText(b: Pick<Block, 'rx' | 'scaled' | 'beginner' | 'elite'>, l: Level): string {
  const raw = l === 'Elite' ? b.elite : l === 'Inter' ? b.scaled : l === 'Scaled' ? b.beginner : b.rx;
  return raw?.trim() ?? '';
}

export const blockTitle = (b: Pick<Block, 'title' | 'kind'>) => b.title.trim() || b.kind;

function isMix(p: TimerPhaseLike | MixBlock): p is MixBlock {
  return typeof (p as MixBlock).m === 'string';
}

type TimerPhaseLike = { kind?: string; seconds?: number };

/** Durée affichée seulement si chaque bloc a une fin (pas de Libre, pas de For Time sans cap). */
function customSubtitle(plan: Array<TimerPhaseLike | MixBlock>): string {
  const blocs = `${plan.length} bloc${plan.length > 1 ? 's' : ''}`;
  let total = 0;
  for (const p of plan) {
    if (isMix(p)) {
      if (p.m === 'up' || (p.m === 'fort' && !p.v)) return `Chrono · ${blocs}`;
      total += mixBlockSeconds(p);
    } else {
      total += Math.max(0, p.seconds || 0);
    }
  }
  if (total <= 0) return `Chrono · ${blocs}`;
  return `Chrono · ${blocs} · ${Math.max(1, Math.round(total / 60))}'`;
}

export function blockSubtitle(b: Pick<Block, 'timer_format' | 'minutes' | 'timer_plan'>): string {
  if (!b.timer_format) return '';
  if (b.timer_format === 'custom') return customSubtitle(b.timer_plan || []);
  return FORMATS[b.timer_format] + (b.timer_format !== 'tabata' ? ` ${b.minutes}'` : '');
}
