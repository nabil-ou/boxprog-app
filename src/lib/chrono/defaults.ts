import type { LucideIcon } from 'lucide-react-native';
import { BarChart3, Copy, Flag, Infinity, RefreshCw, Timer } from 'lucide-react-native';

import type { ChronoConfig, HomeFormat, MixBlock } from '@/lib/chrono/types';

export const DEFAULT_CONFIG: ChronoConfig = {
  mode: 'mix',
  amrap: 720,
  cap: 900,
  iv: 60,
  rounds: 10,
  tw: 20,
  tr: 10,
  tn: 8,
  iw: 40,
  ir: 20,
  in: 8,
  down: 300,
  cd: 10,
  voice: true,
  vib: true,
  favs: [],
  mix: [],
};

/** Longest duration the 2-digit-minute clock can show. */
export const MAX_DURATION_S = 99 * 60 + 59;
export const MAX_ROUNDS = 99;
/** Shortest duration a chrono field accepts (0 stays allowed where it means "off"). */
export const MIN_DURATION_S = 5;

export const MIX_BLOCK_META: Record<
  MixBlock['m'],
  { n: string; min: number; max: number; v: number; fixed?: boolean }
> = {
  amrap: { n: 'AMRAP', min: MIN_DURATION_S, max: MAX_DURATION_S, v: 720 },
  // 0 = sans cap (voir fieldLimits).
  fort: { n: 'For Time', min: MIN_DURATION_S, max: MAX_DURATION_S, v: 900 },
  emom: { n: 'EMOM', min: 1, max: MAX_ROUNDS, v: 10 },
  tabata: { n: 'Tabata', min: 1, max: MAX_ROUNDS, v: 8 },
  int: { n: 'Intervalles', min: 1, max: MAX_ROUNDS, v: 8 },
  up: { n: 'Libre', min: 0, max: 0, v: 0, fixed: true },
  rest: { n: 'Repos', min: MIN_DURATION_S, max: MAX_DURATION_S, v: 60 },
};

export type MixField = 'v' | 'iv' | 'rs';

export type FieldLimits = {
  min: number;
  max: number;
  kind: 'duration' | 'count';
  /** 0 is accepted on top of `min`…`max` (no time cap, no rest between rounds). */
  allowZero?: boolean;
};

/** Bounds shared by the +/- steppers and the wheel picker. */
export function fieldLimits(b: MixBlock, field: MixField): FieldLimits {
  if (field === 'iv') return { min: MIN_DURATION_S, max: MAX_DURATION_S, kind: 'duration' };
  if (field === 'rs') {
    return { min: MIN_DURATION_S, max: MAX_DURATION_S, kind: 'duration', allowZero: true };
  }
  const meta = MIX_BLOCK_META[b.m];
  const duration = b.m === 'amrap' || b.m === 'fort' || b.m === 'rest';
  return {
    min: meta.min,
    max: meta.max,
    kind: duration ? 'duration' : 'count',
    allowZero: b.m === 'fort',
  };
}

/**
 * Brings a value inside the limits. Between 0 and `min` (when 0 is allowed), `dir` picks the
 * side a +/- press was heading to; without it, the closest of 0 and `min` wins.
 */
export function clampField(limits: FieldLimits, value: number, dir = 0): number {
  const { min, max, allowZero } = limits;
  const v = Math.min(max, Math.round(value));
  if (v >= min) return v;
  if (!allowZero) return min;
  if (v <= 0) return 0;
  if (dir) return dir > 0 ? min : 0;
  return v * 2 < min ? 0 : min;
}

export function defaultFieldValue(b: MixBlock, field: MixField): number {
  if (field === 'iv') return b.iv || (b.m === 'emom' ? 60 : b.m === 'tabata' ? 20 : 40);
  if (field === 'rs') return b.rs ?? (b.m === 'tabata' ? 10 : 20);
  return b.v;
}

export const HOME_FORMATS: {
  id: HomeFormat;
  title: string;
  desc: string;
  Icon: LucideIcon;
}[] = [
  { id: 'amrap', title: 'AMRAP', desc: 'Un max de tours', Icon: RefreshCw },
  { id: 'fort', title: 'For Time', desc: 'Contre la montre', Icon: Flag },
  { id: 'emom', title: 'EMOM', desc: 'À chaque minute', Icon: Timer },
  { id: 'tabata', title: 'Tabata', desc: '20 s / 10 s • 8 tours', Icon: BarChart3 },
  { id: 'int', title: 'Intervalles', desc: 'Effort / repos', Icon: Copy },
  { id: 'up', title: 'Libre', desc: 'Sans limite', Icon: Infinity },
];

export function presetBlock(format: HomeFormat): MixBlock {
  switch (format) {
    case 'amrap':
      return { m: 'amrap', v: 720 };
    case 'fort':
      return { m: 'fort', v: 900 };
    case 'emom':
      return { m: 'emom', v: 10, iv: 60 };
    case 'tabata':
      return { m: 'tabata', v: 8, iv: 20, rs: 10 };
    case 'int':
      return { m: 'int', v: 8, iv: 40, rs: 20 };
    case 'up':
      return { m: 'up', v: 0 };
  }
}

export function workRestRounds(cfg: ChronoConfig): [number, number, number] {
  return cfg.mode === 'tabata' ? [cfg.tw, cfg.tr, cfg.tn] : [cfg.iw, cfg.ir, cfg.in];
}

/** Total session length in ms (0 = open-ended). Last rest of tabata/int skipped. */
export function totalMs(cfg: ChronoConfig): number {
  const m = cfg.mode;
  if (m === 'amrap') return cfg.amrap * 1000;
  if (m === 'fort') return cfg.cap ? cfg.cap * 1000 : 0;
  if (m === 'up') return 0;
  if (m === 'down') return cfg.down * 1000;
  if (m === 'int' || m === 'tabata') {
    const [w, rs, n] = workRestRounds(cfg);
    return ((w + rs) * n - rs) * 1000;
  }
  if (m === 'emom') return cfg.iv * cfg.rounds * 1000;
  return 0;
}

export function mixBlockSeconds(b: MixBlock): number {
  if (b.m === 'tabata') {
    const w = b.iv || 20;
    const rs = b.rs ?? 10;
    const n = b.v || 8;
    return (w + rs) * n - rs;
  }
  if (b.m === 'int') {
    const w = b.iv || 40;
    const rs = b.rs ?? 20;
    const n = b.v || 8;
    return (w + rs) * n - rs;
  }
  if (b.m === 'rest') return b.v;
  if (b.m === 'emom') return b.v * (b.iv || 60);
  if (b.m === 'up') return 0;
  return b.v;
}

export function mixTotalSeconds(mix: MixBlock[]): number {
  return mix.reduce((s, b) => s + mixBlockSeconds(b), 0);
}
