/**
 * Télécommande de l'écran TV de la salle (site : <box>/tv). Les écrans sont appairés par un code à 4 chiffres,
 * puis pilotés par les RPC tv_* : cours et slide affichés, timer (à l'heure du serveur).
 *
 * Le calcul du timer (seedTimerPlan, expandMix, tvClock) est le portage à l'identique de src/lib/chrono.ts et
 * src/lib/tv.ts du site : la télécommande affiche le même temps que la TV. Garder les deux en phase.
 */
import type { RealtimeChannel } from '@supabase/supabase-js';

import { errMsg, supabase } from '@/lib/supabase';
import type { MixBlock } from '@/lib/chrono/types';
import type { KindColors, Level, ScoreOrder, ScoreType, TimerFormat } from '@/lib/types';

const MIGRATION = 'Écran TV pas encore activé sur la box (migration 20270117090000_tv_screens.sql).';
const MIGRATION_CUSTOM = 'Chrono perso pas encore activé sur le serveur (migration 20270122090000_tv_custom_timer.sql).';
const MIGRATION_PANELS = 'Panneaux Inscrits et Leaderboard pas encore activés sur le serveur (migration 20270125090000_tv_home_panels.sql).';
const MIGRATION_WHITEBOARD = 'Tableau pas encore activé sur le serveur (migration 20270127090000_tv_whiteboard.sql).';
const MIGRATION_IMAGE = 'Images TV pas encore activées sur le serveur (migration 20270128090000_tv_block_image.sql).';
const MIGRATION_THEME = 'Apparence de la TV pas encore activée sur le serveur (migration 20270118090000_tv_theme.sql).';
const MIGRATION_SLIDE_TIMER = 'Timer classique pas encore activé sur le serveur (migration 20270124090000_tv_slide_timer.sql).';
const MIGRATION_RENAME = 'Renommer un écran pas encore activé sur le serveur (migration 20270129090000_tv_rename.sql).';

/** Fonction tv_* introuvable : la migration n'est pas appliquée. Sinon le message du serveur. */
function tvError(e: { message: string }, migration = MIGRATION): Error {
  return new Error(/tv_/.test(e.message) && /schema cache|Could not find the function/i.test(e.message) ? migration : errMsg(e));
}

// ── Données ─────────────────────────────────────────────────────────────────

export interface TvScreen {
  id: string;
  name: string;
  paired_at: string;
  last_seen_at: string | null;
  online: boolean;
  slot_id: string | null;
  day: string | null;
  session_title: string | null;
  start_time: string | null;
}

/** Bloc d'un chrono créé depuis la télécommande : un bloc mix, ou 'down', le minuteur (décompte simple, time box). */
export type TvMixBlock = MixBlock | { m: 'down'; v: number };

export interface TvTimer {
  /** Timer d'un bloc de la séance. */
  block?: string;
  /** Chrono créé depuis la télécommande (tv_timer_custom), sans bloc : son plan et son nom (vide : « Chrono »). */
  plan?: TvMixBlock[];
  name?: string;
  seg?: number;
  /** ms déjà courues dans la phase seg. */
  base?: number;
  /** ms epoch du départ (après le décompte), null à l'arrêt. */
  started?: number | null;
}

export interface TvBlock {
  id: string;
  position: number;
  title: string;
  kind: string;
  timer_format: TimerFormat;
  minutes: number;
  timer_plan: unknown;
  elite: string;
  rx: string;
  scaled: string;
  beginner: string;
  tip: string;
  score_type: ScoreType;
  /**
   * Image du bloc pour la TV (ajoutée dans l'éditeur de blocs du site) : chemin dans le bucket public tv-images.
   * Seulement pour la télécommande : l'app ne la montre jamais aux adhérents. Absente sans la migration tv_block_image.
   */
  tv_image?: string | null;
}

export interface TvPerson {
  key: string;
  name: string;
  attendance: 'present' | 'absent' | null;
  attendance_at: number | null;
  trial: boolean;
}

export interface TvPaired {
  status: 'paired';
  id: string;
  name: string;
  now: number;
  box: {
    name: string;
    kind_colors: KindColors | null;
    elite_level: boolean;
    timezone: string;
    /** Apparence de la TV (boxes.tv_theme, Écran TV › Apparence du site) ; la télécommande n'en lit que le timer. */
    tv?: { slide_timer?: TvSlideTimer } | null;
  };
  session: {
    slot_id: string;
    day: string;
    title: string;
    start_time: string;
    end_time: string;
    capacity: number | null;
    cancelled: boolean;
    coach_name: string;
  } | null;
  roster: TvPerson[];
  waitlist: number;
  blocks: TvBlock[];
  view: string | null;
  timer: TvTimer;
  leaderboard: {
    block_id: string;
    score_type: ScoreType;
    /** Sens du classement d'une durée ; absent avant la migration. */
    score_order?: ScoreOrder;
    rows: { level: Level; name: string; value: number; capped?: boolean }[];
  } | null;
  /**
   * Panneaux Inscrits et Leaderboard affichés, pour toutes les slides : les inscrits ne sont qu'à l'accueil, le leaderboard
   * aussi sur la slide de son bloc. Absent tant que la migration n'est pas appliquée.
   */
  panels?: TvPanels;
  /** Types de blocs du jour que la box masque sur la TV (réglage Écran TV › Apparence du site). */
  hidden?: string[];
  /** Tableau blanc ; absent tant que la migration n'est pas appliquée. */
  whiteboard?: TvWhiteboard;
  /** Image du bloc affiché allumée sur la TV (à la place de son texte) ; absent sans la migration tv_block_image. */
  show_image?: boolean;
}

export interface TvPanels {
  roster: boolean;
  board: boolean;
}

/** Style du timer sur la TV (slides des blocs et accueil) : side, en carte, à droite du bloc (par défaut) ; top, classique (chiffres LED). */
export type TvSlideTimer = 'side' | 'top';

export async function listScreens(boxId: string): Promise<TvScreen[]> {
  const { data, error } = await supabase.rpc('tv_screen_list', { p_box: boxId });
  if (error) throw tvError(error);
  return (data as TvScreen[]) ?? [];
}

export async function pairScreen(boxId: string, code: string, name: string): Promise<string> {
  const { data, error } = await supabase.rpc('tv_pair', { p_box: boxId, p_code: code.trim(), p_name: name.trim() || null });
  if (error) throw tvError(error);
  return data as string;
}

export async function unpairScreen(screenId: string) {
  const { error } = await supabase.rpc('tv_unpair', { p_screen: screenId });
  if (error) throw tvError(error);
}

/** Nouveau nom de l'écran (40 caractères au plus, espaces retirés), tel qu'enregistré. */
export async function renameScreen(screenId: string, name: string): Promise<string> {
  const { data, error } = await supabase.rpc('tv_rename', { p_screen: screenId, p_name: name });
  if (error) throw tvError(error, MIGRATION_RENAME);
  return data as string;
}

export async function loadRemote(screenId: string): Promise<TvPaired> {
  const { data, error } = await supabase.rpc('tv_remote', { p_screen: screenId });
  if (error) throw tvError(error);
  return data as TvPaired;
}

/** Affiche un cours (et une slide : un bloc, ou null pour l'accueil). Un timer pas encore lancé suit la slide. */
export async function showOnScreen(screenId: string, slotId: string, day: string, blockId: string | null): Promise<TvPaired> {
  const { data, error } = await supabase.rpc('tv_show', { p_screen: screenId, p_slot: slotId, p_day: day, p_block: blockId });
  if (error) throw tvError(error);
  return data as TvPaired;
}

/** Affiche ou masque les panneaux Inscrits et Leaderboard de la TV, sur toutes les slides (clé absente : inchangé). */
export async function setPanels(screenId: string, panels: Partial<TvPanels>): Promise<TvPaired> {
  const { data, error } = await supabase.rpc('tv_panels', {
    p_screen: screenId, p_roster: panels.roster ?? null, p_board: panels.board ?? null,
  });
  if (error) throw tvError(error, MIGRATION_PANELS);
  return data as TvPaired;
}

/** Adresse publique de l'image TV d'un bloc (vignette de la télécommande). */
export const tvImageUrl = (path: string) => supabase.storage.from('tv-images').getPublicUrl(path).data.publicUrl;

/** Allume ou éteint l'image du bloc affiché sur la TV ; allumée, elle prend la place du texte (et du tableau). */
export async function setImage(screenId: string, on: boolean): Promise<TvPaired> {
  const { data, error } = await supabase.rpc('tv_image', { p_screen: screenId, p_on: on });
  if (error) throw tvError(error, MIGRATION_IMAGE);
  return data as TvPaired;
}

/**
 * Style du timer sur la TV (slides des blocs et accueil), comme Écran TV › Apparence du site : réglage de la box (tous ses écrans),
 * réservé aux admins. tv_theme_save remplace toute l'apparence : on repart de celle enregistrée, relue juste avant.
 * Renvoie le réglage enregistré ; les écrans se redessinent aussitôt (tv_ping).
 */
export async function setSlideTimer(boxId: string, mode: TvSlideTimer): Promise<TvSlideTimer> {
  const read = await supabase.from('boxes').select('tv_theme').eq('id', boxId).single();
  if (read.error) throw tvError(read.error, MIGRATION_THEME);
  const current = (read.data as { tv_theme: Record<string, unknown> | null }).tv_theme ?? {};
  const { data, error } = await supabase.rpc('tv_theme_save', { p_box: boxId, p_theme: { ...current, slide_timer: mode } });
  if (error) throw tvError(error, MIGRATION_THEME);
  const saved = (data ?? {}) as { slide_timer?: string };
  // Ancienne version de tv_theme_save : la clé est écartée sans erreur.
  if (mode === 'top' && saved.slide_timer !== 'top') throw new Error(MIGRATION_SLIDE_TIMER);
  return saved.slide_timer === 'top' ? 'top' : 'side';
}

// ── Canal Realtime de l'écran ───────────────────────────────────────────────

const hubs = new Map<string, { ch: RealtimeChannel; refresh: Set<() => void>; refs: number }>();

/**
 * Canal tv:<écran>, partagé par la télécommande et le tableau : un seul abonnement par écran (le client Supabase
 * rend le même canal pour le même nom, le retirer le couperait pour l'autre écran). refresh : la TV a changé ;
 * send : diffuse un événement à la TV (le trait en cours du tableau).
 */
export function joinScreenChannel(screenId: string, onRefresh: () => void) {
  let hub = hubs.get(screenId);
  if (!hub) {
    const refresh = new Set<() => void>();
    const ch = supabase
      .channel('tv:' + screenId)
      .on('broadcast', { event: 'refresh' }, () => refresh.forEach((fn) => fn()))
      .subscribe();
    hub = { ch, refresh, refs: 0 };
    hubs.set(screenId, hub);
  }
  const h = hub;
  const listener = () => onRefresh();
  h.refs += 1;
  h.refresh.add(listener);
  let left = false;
  return {
    send(event: string, payload: Record<string, unknown>) {
      if (!left) void h.ch.send({ type: 'broadcast', event, payload });
    },
    leave() {
      if (left) return;
      left = true;
      h.refresh.delete(listener);
      h.refs -= 1;
      if (h.refs === 0) {
        hubs.delete(screenId);
        void supabase.removeChannel(h.ch);
      }
    },
  };
}

// ── Tableau blanc ───────────────────────────────────────────────────────────
// Même format que le site (src/lib/tv.ts) : garder les deux en phase.

/** Le tableau sur la scène 1920 × 1080 de la TV, sous l'en-tête : coordonnées des traits. */
export const WB_W = 1824;
export const WB_H = 848;
/**
 * Largeur visible du tableau quand le chrono lancé occupe la colonne de droite de la TV (En colonne), comme sur les
 * slides (540 px, 28 px d'écart). Même échelle : les traits gardent leur taille, ceux de la bande de droite sont masqués.
 */
export const WB_W_TIMER = WB_W - 540 - 28;

/**
 * Chrono sur le tableau de la TV, une fois lancé (GO, même en pause ou fini) : dans l'en-tête en chiffres LED
 * (Classique), dans la colonne de droite (En colonne) ; null sinon.
 */
export function tvBoardTimer(timer: TvTimer, blocks: { id: string }[], slideTimer?: string | null): 'head' | 'side' | null {
  const loaded = blocks.some((b) => b.id === timer.block) || !!timer.plan?.length;
  if (!loaded || (timer.started == null && !(timer.base ?? 0))) return null;
  return slideTimer === 'top' ? 'head' : 'side';
}

export type TvInk = 'ink' | 'accent' | 'red' | 'blue' | 'green';

export interface TvStroke {
  id: string;
  tool: 'pen' | 'line' | 'arrow';
  /** ink : la couleur du texte de la TV ; accent : celle de la box. */
  color: TvInk;
  size: 1 | 2;
  /** x, y, x, y… entiers dans le tableau (deux points pour une ligne ou une flèche). */
  pts: number[];
}

export interface TvWhiteboard {
  on: boolean;
  strokes: TvStroke[];
}

export const WB_WIDTHS: Record<TvStroke['size'], number> = { 1: 7, 2: 16 };
export const WB_FIXED: Record<'red' | 'blue' | 'green', string> = { red: '#EF4444', blue: '#3B82F6', green: '#22C55E' };

/** Tracé SVG d'un trait : stylo lissé (courbes par les milieux), ligne, ou flèche avec sa pointe. */
export function strokePath(s: Pick<TvStroke, 'tool' | 'size' | 'pts'>): string {
  const p = s.pts;
  if (p.length < 2) return '';
  if (p.length === 2) return `M${p[0]} ${p[1]}h0.01`;
  if (s.tool !== 'pen') {
    const [x0, y0, x1, y1] = p;
    let d = `M${x0} ${y0}L${x1} ${y1}`;
    if (s.tool === 'arrow') {
      const a = Math.atan2(y1 - y0, x1 - x0);
      const len = Math.min(s.size === 2 ? 56 : 38, Math.hypot(x1 - x0, y1 - y0) * 0.6);
      for (const k of [-1, 1]) {
        const b = a + Math.PI + k * 0.5;
        d += `M${x1} ${y1}L${(x1 + len * Math.cos(b)).toFixed(1)} ${(y1 + len * Math.sin(b)).toFixed(1)}`;
      }
    }
    return d;
  }
  let d = `M${p[0]} ${p[1]}`;
  if (p.length === 4) return `${d}L${p[2]} ${p[3]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    d += `Q${p[i]} ${p[i + 1]} ${(p[i] + p[i + 2]) / 2} ${(p[i + 1] + p[i + 3]) / 2}`;
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

/** Le point (x, y) touche-t-il le trait, à `slop` près (coordonnées du tableau) ? Pour la gomme. */
export function strokeHit(s: TvStroke, x: number, y: number, slop: number): boolean {
  const p = s.pts;
  const r = WB_WIDTHS[s.size] / 2 + slop;
  if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= r;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, ay, bx, by] = [p[i], p[i + 1], p[i + 2], p[i + 3]];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    if (Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) <= r) return true;
  }
  return false;
}

export type TvWhiteboardAction = 'show' | 'add' | 'remove' | 'clear';

/** show : la TV affiche le tableau · add : un trait · remove : le trait `id` · clear : tout effacer. */
export async function whiteboardAction(
  screenId: string,
  action: TvWhiteboardAction,
  opts: { stroke?: TvStroke; id?: string } = {},
): Promise<TvPaired> {
  const { data, error } = await supabase.rpc('tv_whiteboard', {
    p_screen: screenId, p_action: action, p_stroke: opts.stroke ?? null, p_id: opts.id ?? null,
  });
  if (error) throw tvError(error, MIGRATION_WHITEBOARD);
  return data as TvPaired;
}

export type TvTimerAction = 'load' | 'start' | 'pause' | 'reset' | 'seg' | 'clear';

export async function timerAction(
  screenId: string,
  action: TvTimerAction,
  opts: { block?: string; seg?: number } = {},
): Promise<{ timer: TvTimer; now: number }> {
  const { data, error } = await supabase.rpc('tv_timer', {
    p_screen: screenId, p_action: action, p_block: opts.block ?? null, p_seg: opts.seg ?? null,
  });
  if (error) throw tvError(error);
  return data as { timer: TvTimer; now: number };
}

/** Charge sur l'écran un chrono créé depuis la télécommande, prêt (GO le lance). Remplace le timer en cours. */
export async function customTimer(screenId: string, name: string, plan: TvMixBlock[]): Promise<{ timer: TvTimer; now: number }> {
  const { data, error } = await supabase.rpc('tv_timer_custom', { p_screen: screenId, p_name: name.trim(), p_plan: plan });
  if (error) throw tvError(error, MIGRATION_CUSTOM);
  return data as { timer: TvTimer; now: number };
}

// ── Timer : portage de src/lib/chrono.ts (site) ─────────────────────────────

const MAX_DURATION_S = 99 * 60 + 59;
const MAX_ROUNDS = 99;
const MIX_SET = new Set<string>(['amrap', 'fort', 'emom', 'tabata', 'int', 'up', 'rest']);

const pad = (n: number) => (n < 10 ? '0' : '') + n;
export const fmtDur = (s: number) => `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
const fmtClock = (s: number) => {
  s = Math.max(0, Math.round(s));
  return pad(Math.floor(s / 60)) + ':' + pad(s % 60);
};
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n) || 0));

const MIX_LABELS: Record<MixBlock['m'], string> = {
  amrap: 'AMRAP', fort: 'For Time', emom: 'EMOM', tabata: 'Tabata', int: 'Intervalles', up: 'Libre', rest: 'Repos',
};

type LegacyPhase = { kind?: string; seconds?: number };

function legacyToMix(p: LegacyPhase): MixBlock {
  const s = clamp(p.seconds || 0, 1, 7200);
  if (p.kind === 'amrap') return { m: 'amrap', v: clamp(s, 10, MAX_DURATION_S) };
  if (p.kind === 'fortime') return { m: 'fort', v: clamp(s, 0, MAX_DURATION_S) };
  if (p.kind === 'emom') return { m: 'emom', v: clamp(Math.round(s / 60), 1, MAX_ROUNDS), iv: 60 };
  if (p.kind === 'rest') return { m: 'rest', v: clamp(s, 5, MAX_DURATION_S) };
  return { m: 'int', v: 1, iv: clamp(s, 5, MAX_DURATION_S), rs: 0 };
}

function isMix(p: unknown): p is MixBlock {
  return !!p && typeof p === 'object' && MIX_SET.has((p as MixBlock).m) && typeof (p as MixBlock).v === 'number';
}

function toMixPlan(plan: unknown): MixBlock[] {
  if (!Array.isArray(plan)) return [];
  return plan.slice(0, 40).map((p) => (isMix(p) ? p : legacyToMix((p || {}) as LegacyPhase)));
}

/** Plan joué pour un bloc (vide s'il n'a pas de timer). */
export function tvPlan(b: Pick<TvBlock, 'timer_format' | 'minutes' | 'timer_plan'> | undefined): MixBlock[] {
  if (!b || !b.timer_format) return [];
  const existing = toMixPlan(b.timer_plan);
  if (existing.length) return existing;
  const minutes = clamp(b.minutes || 12, 1, 120);
  if (b.timer_format === 'tabata') return [{ m: 'tabata', v: 8, iv: 20, rs: 10 }];
  if (b.timer_format === 'amrap') return [{ m: 'amrap', v: clamp(minutes * 60, 10, MAX_DURATION_S) }];
  if (b.timer_format === 'emom') return [{ m: 'emom', v: clamp(minutes, 1, MAX_ROUNDS), iv: 60 }];
  if (b.timer_format === 'fortime') return [{ m: 'fort', v: clamp(minutes * 60, 0, MAX_DURATION_S) }];
  return [{ m: 'amrap', v: 12 * 60 }];
}

interface Segment {
  block: number;
  label: string;
  sub: string;
  next: string;
  rest: boolean;
  dir: 'down' | 'up';
  seconds: number;
}

function expandMix(plan: MixBlock[]): Segment[] {
  const out: Segment[] = [];
  plan.forEach((b, block) => {
    if (b.m === 'emom') {
      const n = Math.max(1, b.v || 1);
      const iv = Math.max(1, b.iv || 60);
      for (let i = 0; i < n; i++) out.push({ block, label: 'EMOM', sub: `minute ${i + 1} / ${n}`, next: '', rest: false, dir: 'down', seconds: iv });
      return;
    }
    if (b.m === 'tabata' || b.m === 'int') {
      const n = Math.max(1, b.v || 1);
      const w = Math.max(1, b.iv || (b.m === 'tabata' ? 20 : 40));
      const rs = b.rs ?? (b.m === 'tabata' ? 10 : 20);
      const label = b.m === 'tabata' ? 'TABATA' : 'INTERVALLES';
      for (let i = 0; i < n; i++) {
        out.push({ block, label, sub: `EFFORT · round ${i + 1} / ${n}`, next: '', rest: false, dir: 'down', seconds: w });
        if (i < n - 1 && rs > 0) out.push({ block, label, sub: `REPOS · round ${i + 1} / ${n}`, next: '', rest: true, dir: 'down', seconds: rs });
      }
      return;
    }
    if (b.m === 'fort') {
      out.push({ block, label: b.v ? `FOR TIME · CAP ${fmtDur(b.v)}` : 'FOR TIME', sub: b.v ? 'chrono' : 'sans cap', next: '', rest: false, dir: 'up', seconds: b.v });
      return;
    }
    if (b.m === 'up') {
      out.push({ block, label: 'LIBRE', sub: 'sans limite', next: '', rest: false, dir: 'up', seconds: 0 });
      return;
    }
    if (b.m === 'rest') {
      out.push({ block, label: 'REPOS', sub: 'temps restant', next: '', rest: true, dir: 'down', seconds: b.v });
      return;
    }
    out.push({ block, label: 'AMRAP', sub: 'temps restant', next: '', rest: false, dir: 'down', seconds: b.v });
  });
  for (let i = 0; i < out.length; i++) {
    const nxt = out[i + 1];
    if (!nxt) continue;
    const same = nxt.block === out[i].block;
    out[i].next = same && nxt.rest ? 'Repos' : same ? 'Effort' : MIX_LABELS[plan[nxt.block].m];
  }
  return out;
}

export interface TvClock {
  countdown: number | null;
  running: boolean;
  started: boolean;
  done: boolean;
  segIndex: number;
  segCount: number;
  /** La phase en cours n'a pas de durée (Libre, For Time sans cap) : seul « Phase suivante » la termine. */
  open: boolean;
  shown: string;
  label: string;
  sub: string;
  next: string;
  rest: boolean;
  progress: number;
}

/** Plan joué par le timer de l'écran : celui du chrono perso s'il y en a un, sinon celui du bloc chargé. */
export function tvTimerPlan(b: Pick<TvBlock, 'timer_format' | 'minutes' | 'timer_plan'> | undefined, timer: TvTimer): TvMixBlock[] {
  if (timer.plan) return Array.isArray(timer.plan) ? timer.plan.filter((x) => x && typeof x.v === 'number') : [];
  return tvPlan(b);
}

function segLabel(s: Segment): string {
  if ((s.label === 'AMRAP' || s.label === 'REPOS' || s.label === 'MINUTEUR') && s.seconds) return `${s.label} ${fmtDur(s.seconds)}`;
  return s.label;
}

/** Phases du plan : le minuteur se joue comme un AMRAP (un décompte) mais s'affiche MINUTEUR. */
function tvSegments(plan: TvMixBlock[]): Segment[] {
  const segs = expandMix(plan.map((b) => (b.m === 'down' ? { m: 'amrap' as const, v: b.v } : b)));
  segs.forEach((s, i) => {
    if (plan[s.block].m === 'down') s.label = 'MINUTEUR';
    const nxt = segs[i + 1];
    if (nxt && nxt.block !== s.block && plan[nxt.block].m === 'down') s.next = 'Minuteur';
  });
  return segs;
}

/** État du timer à l'instant `now` (heure du serveur, ms). Même calcul que tvClock du site. */
export function tvClock(plan: TvMixBlock[], timer: TvTimer, now: number): TvClock {
  const segs = tvSegments(plan);
  const started = timer.started ?? null;
  const base = timer.base ?? 0;
  let seg = Math.max(0, timer.seg ?? 0);
  let countdown: number | null = null;
  let t = base / 1000;
  if (started != null) {
    if (now < started) countdown = Math.ceil((started - now) / 1000);
    else t += (now - started) / 1000;
  }
  const hasRun = started != null || base > 0 || seg > 0;
  const finite = segs.length > 0 && segs.every((s) => s.seconds > 0);
  const total = segs.reduce((n, s) => n + s.seconds, 0);
  const before = (i: number) => segs.slice(0, i).reduce((n, s) => n + s.seconds, 0);

  while (seg < segs.length && segs[seg].seconds > 0 && t >= segs[seg].seconds && seg < segs.length - 1) {
    t -= segs[seg].seconds;
    seg += 1;
  }
  const last = segs[segs.length - 1];
  const done = !segs.length || seg >= segs.length || (seg === segs.length - 1 && last.seconds > 0 && t >= last.seconds);

  if (done) {
    const end = last && last.seconds ? (last.dir === 'up' ? fmtClock(last.seconds) : '00:00') : fmtClock(t);
    return {
      countdown: null, running: false, started: hasRun, done: true, segIndex: Math.min(seg, segs.length), segCount: segs.length,
      open: false, shown: segs.length ? end : '00:00', label: last ? segLabel(last) : 'TIMER', sub: 'Terminé', next: '',
      rest: false, progress: finite ? 1 : -1,
    };
  }

  const cur = segs[seg];
  const shownSeconds = cur.dir === 'down' ? Math.max(0, cur.seconds - t) : t;
  return {
    countdown,
    running: started != null,
    started: hasRun,
    done: false,
    segIndex: seg,
    segCount: segs.length,
    open: cur.seconds === 0,
    shown: fmtClock(cur.dir === 'down' ? Math.ceil(shownSeconds - 1e-6) : Math.floor(shownSeconds)),
    label: segLabel(cur),
    sub: cur.sub,
    next: cur.next,
    rest: cur.rest,
    progress: finite && total > 0 ? Math.min(1, (before(seg) + t) / total) : -1,
  };
}

/** Nom d'un bloc : son titre, sinon son type (« Échauffement » pour un Warm-up sans titre) ; mêmes noms que sur la TV. */
export function tvBlockNames(blocks: TvBlock[]): Map<string, string> {
  return new Map(blocks.map((b) => [b.id, b.kind === 'Warm-up' && !b.title.trim() ? 'Échauffement' : b.title.trim() || b.kind]));
}

/** « For Time 16' », « AMRAP 12' », « Chrono · 3 blocs »… vide sans timer. */
export function timerSummary(b: Pick<TvBlock, 'timer_format' | 'minutes' | 'timer_plan'>): string {
  if (!b.timer_format) return '';
  if (b.timer_format === 'custom') {
    const n = toMixPlan(b.timer_plan).length;
    return `Chrono · ${n} bloc${n > 1 ? 's' : ''}`;
  }
  const names: Record<string, string> = { amrap: 'AMRAP', emom: 'EMOM', fortime: 'For Time', tabata: 'Tabata' };
  return names[b.timer_format] + (b.timer_format !== 'tabata' ? ` ${b.minutes}'` : '');
}

/** Nom de chaque type de bloc d'un chrono perso. */
export const TV_CHRONO_NAMES: Record<TvMixBlock['m'], string> = {
  down: 'Minuteur', amrap: 'AMRAP', fort: 'For Time', emom: 'EMOM', tabata: 'Tabata', int: 'Intervalles', up: 'Libre', rest: 'Repos',
};

/** « Minuteur 08:00 », « EMOM 10 × 01:00 », « Tabata 8 × 20 s / 10 s »… pour un chrono perso. */
export function customSummary(plan: TvMixBlock[]): string {
  if (plan.length !== 1) return `Chrono · ${plan.length} blocs`;
  const b = plan[0];
  const name = TV_CHRONO_NAMES[b.m];
  if (b.m === 'down' || b.m === 'amrap' || b.m === 'rest') return `${name} ${fmtDur(b.v)}`;
  if (b.m === 'fort') return b.v ? `${name} · cap ${fmtDur(b.v)}` : name;
  if (b.m === 'emom') return `${name} ${b.v} × ${fmtDur(b.iv || 60)}`;
  if (b.m === 'tabata' || b.m === 'int') return `${name} ${b.v} × ${b.iv ?? 0} s / ${b.rs ?? 0} s`;
  return name;
}
