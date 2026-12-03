import 'expo-sqlite/localStorage/install';

import { DEFAULT_CONFIG, MAX_DURATION_S } from '@/lib/chrono/defaults';
import type { ChronoConfig, ChronoMode, MixBlock, MixFavorite } from '@/lib/chrono/types';

const KEY = 'wod-chrono-v2';
/** v1 stored AMRAP / For Time durations in minutes; v2 uses seconds. */
const LEGACY_KEY = 'wod-chrono-v1';

export function newFavoriteId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const clampDuration = (s: number) => Math.min(MAX_DURATION_S, Math.max(0, s));

function sanitizeMix(raw: unknown, legacy: boolean): MixBlock[] {
  if (!Array.isArray(raw)) return [];
  return (raw as MixBlock[]).map((b) => {
    const next = { ...b };
    if ((next.m === 'amrap' || next.m === 'fort') && legacy) next.v *= 60;
    if (next.m === 'amrap' || next.m === 'fort' || next.m === 'rest') next.v = clampDuration(next.v);
    if (next.iv != null) next.iv = clampDuration(next.iv);
    if (next.rs != null) next.rs = clampDuration(next.rs);
    return next;
  });
}

function sanitizeFavs(raw: unknown, legacy: boolean): MixFavorite[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (f): f is Partial<MixFavorite> =>
        typeof f === 'object' && f !== null && Array.isArray((f as MixFavorite).mix),
    )
    .map((f) => ({
      id: typeof f.id === 'string' && f.id ? f.id : newFavoriteId(),
      name: typeof f.name === 'string' && f.name.trim() ? f.name : 'Mon chrono',
      mix: sanitizeMix(f.mix, legacy),
      cd: Number.isFinite(Number(f.cd)) ? Math.max(0, Math.min(60, Number(f.cd))) : undefined,
      updatedAt: Number.isFinite(Number(f.updatedAt)) ? Number(f.updatedAt) : 0,
    }));
}

function sanitize(raw: Partial<ChronoConfig>, legacy: boolean): ChronoConfig {
  const base = { ...DEFAULT_CONFIG, ...raw };
  if (legacy) {
    if (raw.amrap != null) base.amrap = raw.amrap * 60;
    if (raw.cap != null) base.cap = raw.cap * 60;
  }
  base.amrap = clampDuration(Number(base.amrap) || DEFAULT_CONFIG.amrap);
  base.cap = clampDuration(Number(base.cap) || 0);
  base.voice = Boolean(raw.voice ?? DEFAULT_CONFIG.voice);
  base.vib = Boolean(raw.vib ?? DEFAULT_CONFIG.vib);
  base.cd = Number.isFinite(Number(raw.cd)) ? Math.max(0, Math.min(60, Number(raw.cd))) : DEFAULT_CONFIG.cd;
  base.favs = sanitizeFavs(raw.favs, legacy);
  base.mix = Array.isArray(raw.mix) ? sanitizeMix(raw.mix, legacy) : [...DEFAULT_CONFIG.mix];
  const modes: ChronoMode[] = ['amrap', 'fort', 'emom', 'tabata', 'int', 'up', 'down', 'mix'];
  if (!modes.includes(base.mode)) base.mode = 'amrap';
  return base;
}

export function loadConfig(): ChronoConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return sanitize(JSON.parse(raw) as Partial<ChronoConfig>, false);
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const migrated = sanitize(JSON.parse(legacy) as Partial<ChronoConfig>, true);
      saveConfig(migrated);
      localStorage.removeItem(LEGACY_KEY);
      return migrated;
    }
    return { ...DEFAULT_CONFIG, mix: [...DEFAULT_CONFIG.mix] };
  } catch {
    return { ...DEFAULT_CONFIG, mix: [...DEFAULT_CONFIG.mix] };
  }
}

export function saveConfig(cfg: ChronoConfig) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* ignore quota */
  }
}
