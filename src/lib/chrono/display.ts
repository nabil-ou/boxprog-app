import { fmt } from '@/lib/chrono/format';
import type { RunSnapshot } from '@/lib/chrono/types';

export const LED = {
  bg: '#0A0A0A',
  off: '#1A1A1A',
  colon: '#2A2A2A',
  rounds: '#1E6BFF',
  text: '#FFFFFF',
  muted: '#8E8E93',
} as const;

const PHASE_COLORS: Record<RunSnapshot['displayPhase'], string> = {
  cd: '#F2B91C',
  run: '#FF1A1A',
  rest: '#1EE05A',
  pause: '#6B7280',
  done: '#1EE05A',
};

export const phaseColor = (phase: RunSnapshot['displayPhase']) => PHASE_COLORS[phase];

/** Always mm:ss. `big` holds bare seconds during the countdown and a count (rounds…) on some done screens. */
export function clockValue(snap: RunSnapshot): string {
  const big = snap.big;
  if (big.includes(':')) return big.padStart(5, '0');
  if (snap.phase === 'done') return snap.elapsed;
  return fmt(Number(big) || 0);
}

const ROUND_MODES: RunSnapshot['mode'][] = ['emom', 'tabata', 'int'];

/** Hidden during the get-ready countdown, where the round counter is still 0. */
export const hasRounds = (snap: RunSnapshot) => ROUND_MODES.includes(snap.mode) && snap.tour > 0;

export const roundValue = (snap: RunSnapshot) =>
  String(Math.max(0, snap.tour) % 100).padStart(2, '0');

/** `03/10` when the total is known, otherwise just the current round. */
export const roundOfTotalValue = (snap: RunSnapshot) =>
  snap.tourTotal > 0
    ? `${roundValue(snap)}/${String(snap.tourTotal % 100).padStart(2, '0')}`
    : roundValue(snap);
