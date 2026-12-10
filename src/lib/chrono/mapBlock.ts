import { MAX_DURATION_S, MAX_ROUNDS, MIN_DURATION_S } from '@/lib/chrono/defaults';
import type { ChronoMode, MixBlock } from '@/lib/chrono/types';
import type { TimerFormat, TimerPhase } from '@/lib/types';

export type SetupParams = {
  mode: ChronoMode;
  /** seconds */
  amrap?: number;
  /** seconds */
  cap?: number;
  iv?: number;
  rounds?: number;
  tw?: number;
  tr?: number;
  tn?: number;
  mix?: MixBlock[];
};

const MIX_KINDS = new Set<MixBlock['m']>(['amrap', 'fort', 'emom', 'tabata', 'int', 'up', 'rest']);

function isMixBlock(p: TimerPhase | MixBlock): p is MixBlock {
  return typeof (p as MixBlock).m === 'string' && MIX_KINDS.has((p as MixBlock).m) && typeof (p as MixBlock).v === 'number';
}

/** Ancien plan aplati, tant qu'une ligne n'est pas migrée. */
function phaseToMix(p: TimerPhase): MixBlock {
  const s = Math.min(MAX_DURATION_S, Math.max(1, Math.round(p.seconds) || 1));
  const m = Math.max(1, Math.round(s / 60));
  if (p.kind === 'amrap') return { m: 'amrap', v: Math.max(MIN_DURATION_S, s) };
  if (p.kind === 'fortime') return { m: 'fort', v: Math.max(MIN_DURATION_S, s) };
  if (p.kind === 'emom') return { m: 'emom', v: Math.min(MAX_ROUNDS, m), iv: 60 };
  if (p.kind === 'rest') return { m: 'rest', v: Math.max(MIN_DURATION_S, s) };
  return { m: 'int', v: 1, iv: Math.max(MIN_DURATION_S, s), rs: 0 };
}

/** Plan déjà au format mix : on le passe tel quel, sans le réécrire en intervalles. */
function passMix(p: MixBlock): MixBlock {
  if (p.m === 'emom') return { m: 'emom', v: p.v, iv: p.iv ?? 60 };
  if (p.m === 'tabata') return { m: 'tabata', v: p.v, iv: p.iv ?? 20, rs: p.rs ?? 10 };
  if (p.m === 'int') return { m: 'int', v: p.v, iv: p.iv ?? 40, rs: p.rs ?? 20 };
  if (p.m === 'up') return { m: 'up', v: 0 };
  return { m: p.m, v: p.v };
}

/** Map a programming block timer to chrono setup params. */
export function mapBlockToSetup(
  timerFormat: TimerFormat,
  minutes: number,
  plan?: Array<TimerPhase | MixBlock> | null,
): SetupParams | null {
  if (!timerFormat) return null;
  if (timerFormat === 'custom') {
    if (!plan?.length) return null;
    return { mode: 'mix', mix: plan.map((p) => (isMixBlock(p) ? passMix(p) : phaseToMix(p))) };
  }
  const m = Math.max(1, Math.round(minutes) || 1);
  if (timerFormat === 'amrap') return { mode: 'amrap', amrap: Math.min(MAX_DURATION_S, m * 60) };
  if (timerFormat === 'fortime') return { mode: 'fort', cap: Math.min(MAX_DURATION_S, m * 60) };
  if (timerFormat === 'emom') return { mode: 'emom', iv: 60, rounds: Math.min(MAX_ROUNDS, m) };
  if (timerFormat === 'tabata') return { mode: 'tabata', tw: 20, tr: 10, tn: 8 };
  return null;
}

export function setupParamsToQuery(p: SetupParams): Record<string, string> {
  const q: Record<string, string> = { mode: p.mode };
  if (p.amrap != null) q.amrap = String(p.amrap);
  if (p.cap != null) q.cap = String(p.cap);
  if (p.iv != null) q.iv = String(p.iv);
  if (p.rounds != null) q.rounds = String(p.rounds);
  if (p.tw != null) q.tw = String(p.tw);
  if (p.tr != null) q.tr = String(p.tr);
  if (p.tn != null) q.tn = String(p.tn);
  if (p.mix) q.mix = JSON.stringify(p.mix);
  return q;
}
