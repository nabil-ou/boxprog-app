import { supabase } from '@/lib/supabase';
import { FEEDBACK_COLUMNS, type Block, type Feedback, type Level, type MemberStatus, type Role, type Track, type WorkoutDay } from '@/lib/types';

/**
 * Espace Coaching (staff) : les adhérents suivis en programmation perso, comme sur le web.
 * Les notes viennent de la migration 20261228090000_coaching_notes.sql : lues et écrites par ceux qui programment
 * le suivi (admins, coachs à qui il est confié), jamais par l'adhérent. Sans la migration, elles ne s'affichent pas.
 */

export const COACHING_NOTE_MAX = 5000;
export const BLOCK_NOTE_MAX = 2000;

export const isAdmin = (r: Role | null | undefined) => r === 'owner' || r === 'admin';
export const isStaff = (r: Role | null | undefined) => r === 'owner' || r === 'admin' || r === 'coach';

export const memberName = (m: { full_name: string | null; display_name: string }) =>
  m.full_name?.trim() || m.display_name;

/** Recherche sans accents ni casse. */
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface CoachingClient {
  track_id: string;
  user_id: string;
  display_name: string;
  full_name: string | null;
  avatar_url: string | null;
  default_level: Level;
  status: MemberStatus;
  coaches: { user_id: string; name: string }[];
  created_at: string;
  last_day: string | null;
  last_published_day: string | null;
  feedbacks_7d: number;
  last_feedback_at: string | null;
  last_score_at: string | null;
  /** Client hors box, sans compte : il se suit depuis le site. */
  external?: boolean;
  /** Cycle de vie (migration coaching_lifecycle) : 'upcoming' | 'active' | 'paused' | 'ended'. */
  coaching_status?: 'upcoming' | 'active' | 'paused' | 'ended';
}

/** Membre tel que le renvoie la RPC box_members (champs utiles ici). */
export interface BoxMember {
  user_id: string;
  display_name: string;
  full_name: string | null;
  avatar_url: string | null;
  role: Role;
  status: MemberStatus;
  default_level: Level;
  sex: 'F' | 'H' | null;
}

/**
 * Adhérents coachés que l'utilisateur peut programmer. null si la migration n'est pas appliquée.
 * Les clients hors box (sans compte) et les coachings terminés restent sur le site.
 */
export async function loadCoachingClients(boxId: string): Promise<CoachingClient[] | null> {
  const { data, error } = await supabase.rpc('coaching_clients', { p_box: boxId });
  if (error) return null;
  return ((data as CoachingClient[]) || []).filter((c) => !c.external && c.coaching_status !== 'ended');
}

/** Retours récents d'abord, puis par nom. */
export const byActivity = (a: CoachingClient, b: CoachingClient) =>
  (b.last_feedback_at || '').localeCompare(a.last_feedback_at || '') || memberName(a).localeCompare(memberName(b));

export async function loadBoxMember(boxId: string, userId: string): Promise<BoxMember | null> {
  const { data, error } = await supabase.rpc('box_members', { p_box: boxId, p_user: userId });
  if (error) throw error;
  return (data as BoxMember[] | null)?.[0] ?? null;
}

/** Programmation perso de l'adhérent, si l'utilisateur y a accès. */
export async function loadPersonalTrack(boxId: string, userId: string): Promise<Track | null> {
  const { data, error } = await supabase
    .from('tracks')
    .select('*')
    .eq('box_id', boxId)
    .eq('member_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as Track | null) ?? null;
}

/** Jours (+ blocs) d'une période de la programmation perso, brouillons compris (droit d'édition). */
export async function loadTrackDays(boxId: string, trackId: string, from: string, to: string): Promise<WorkoutDay[]> {
  const { data, error } = await supabase
    .from('workout_days')
    .select('id, box_id, day, publish_at, blocks(*)')
    .eq('box_id', boxId)
    .eq('track_id', trackId)
    .gte('day', from)
    .lte('day', to)
    .order('day');
  if (error) throw error;
  return ((data || []) as WorkoutDay[]).map((d) => ({
    ...d,
    blocks: [...(d.blocks || [])].sort((a: Block, b: Block) => a.position - b.position),
  }));
}

// ---------------------------------------------------------------------
// Note générale du suivi
// ---------------------------------------------------------------------

export interface GeneralNote {
  body: string;
  updated_at: string;
  updated_by: string | null;
}

/** undefined : migration absente (les notes ne s'affichent pas). */
export async function loadCoachingNote(trackId: string): Promise<GeneralNote | null | undefined> {
  const { data, error } = await supabase
    .from('coaching_notes')
    .select('body, updated_at, updated_by')
    .eq('track_id', trackId)
    .maybeSingle();
  if (error) return undefined;
  return (data as GeneralNote | null) ?? null;
}

/** Enregistre la note ; vide, elle est supprimée. */
export async function saveCoachingNote(trackId: string, draft: string): Promise<GeneralNote | null> {
  const body = draft.trim();
  if (!body) {
    const { error } = await supabase.from('coaching_notes').delete().eq('track_id', trackId);
    if (error) throw error;
    return null;
  }
  const { data, error } = await supabase
    .from('coaching_notes')
    .upsert({ track_id: trackId, body }, { onConflict: 'track_id' })
    .select('body, updated_at, updated_by')
    .single();
  if (error) throw error;
  return data as GeneralNote;
}

// ---------------------------------------------------------------------
// Notes par bloc
// ---------------------------------------------------------------------

/** Notes privées des blocs donnés. null : migration absente. */
export async function loadBlockNotes(trackId: string, blockIds: string[]): Promise<Map<string, string> | null> {
  const q = supabase.from('block_coach_notes').select('block_id, body').eq('track_id', trackId);
  const { data, error } = await (blockIds.length ? q.in('block_id', blockIds) : q.limit(0));
  if (error) return null;
  return new Map((data || []).map((r) => [r.block_id as string, r.body as string]));
}

/** Enregistre la note d'un bloc ; vide, elle est supprimée. */
export async function saveBlockNote(blockId: string, draft: string) {
  const body = draft.trim();
  const { error } = body
    ? await supabase.from('block_coach_notes').upsert({ block_id: blockId, body }, { onConflict: 'block_id' })
    : await supabase.from('block_coach_notes').delete().eq('block_id', blockId);
  if (error) throw error;
}

// ---------------------------------------------------------------------
// Retours et scores de l'adhérent
// ---------------------------------------------------------------------

/** Ce que l'adhérent a laissé sur un bloc : son retour et son score. */
export interface BlockResult {
  feedback: Feedback | null;
  score: { level: Level; value: number; is_private: boolean } | null;
}

/** Retours et scores de l'adhérent sur les blocs donnés (l'équipe les lit sur les blocs qu'elle voit). */
export async function loadBlockResults(userId: string, blockIds: string[]): Promise<Map<string, BlockResult>> {
  const out = new Map<string, BlockResult>();
  if (!blockIds.length) return out;
  const [f, s] = await Promise.all([
    supabase.from('feedbacks').select(FEEDBACK_COLUMNS).eq('user_id', userId).in('block_id', blockIds),
    supabase.from('scores').select('block_id, level, value, is_private').eq('user_id', userId).in('block_id', blockIds),
  ]);
  if (f.error) throw f.error;
  if (s.error) throw s.error;
  const at = (id: string) => out.get(id) ?? { feedback: null, score: null };
  for (const r of (f.data || []) as Feedback[]) out.set(r.block_id, { ...at(r.block_id), feedback: r });
  for (const r of s.data || []) {
    const id = r.block_id as string;
    out.set(id, { ...at(id), score: { level: r.level as Level, value: r.value as number, is_private: Boolean(r.is_private) } });
  }
  return out;
}

/** Séance du dernier retour de l'adhérent, perso ou collective. */
export interface LastFeedback {
  day: string;
  track_id: string;
  created_at: string;
}

export async function loadLastFeedback(boxId: string, userId: string): Promise<LastFeedback | null> {
  const { data, error } = await supabase
    .from('feedbacks')
    .select('created_at, block:blocks(day:workout_days(day, track_id))')
    .eq('box_id', boxId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw error;
  type Row = { created_at: string; block: { day: { day: string; track_id: string } | null } | null };
  // Le bloc d'un retour peut avoir été supprimé : le plus récent encore rattaché à une séance.
  const row = ((data || []) as unknown as Row[]).find((r) => r.block?.day);
  return row ? { day: row.block!.day!.day, track_id: row.block!.day!.track_id, created_at: row.created_at } : null;
}
