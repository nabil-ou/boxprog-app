import type { MixBlock } from '@/lib/chrono/types';
import type { BookingRules } from '@/lib/boxRules';
import type { ScoreOrder, ScoreType } from './scoreFormat';

export type Role = 'owner' | 'admin' | 'coach' | 'member';
export type MemberStatus = 'active' | 'pending' | 'blocked';
export type Level = 'Elite' | 'RX' | 'Inter' | 'Scaled';
export type TimerFormat = '' | 'amrap' | 'emom' | 'fortime' | 'tabata' | 'custom';
export type TimerPhaseKind = 'amrap' | 'emom' | 'fortime' | 'effort' | 'rest';
export interface TimerPhase {
  kind: TimerPhaseKind;
  seconds: number;
  label?: string;
}
export type { ScoreOrder, ScoreType };
/** Type par défaut ou type personnalisé de la box. */
export type BlockKind = string;
export type PublishMode = 'now' | 'eve' | 'sunday';
/** closing : suppression demandée, effacement après 30 jours. unpaid : abonnement impayé ou résilié. */
export type BoxStatus = 'active' | 'suspended' | 'closing' | 'unpaid';

export type KindColors = Partial<Record<BlockKind, string>>;

/** Retour de la RPC box_public(slug) */
export interface BoxPublic {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  logo_url: string | null;
  primary_color: string;
  accent_color: string;
  kind_colors: KindColors | null;
  custom_kinds: string[] | null;
  feedback_kinds?: string[] | null;
  /** Niveau Elite proposé au-dessus de RX. Absent tant que la migration n'est pas appliquée. */
  elite_level?: boolean;
  training_days: number[];
  status: BoxStatus;
  require_approval: boolean;
  publish_mode: PublishMode;
  publish_hour: number;
  timezone: string;
  my_role: Role | null;
  my_status: MemberStatus | null;
  /**
   * Client coaché hors box relié au compte, accès ouvert : id de sa fiche, qui est aussi le member_id de sa piste.
   * Il n'a pas d'adhésion (my_role et my_status nuls). Absent tant que la migration n'est pas appliquée.
   */
  my_coaching?: string | null;
  my_display_name: string | null;
  my_sex: 'F' | 'H' | null;
  my_level: Level | null;
  my_premium: boolean | null;
  /** Absent tant que la migration n'est pas appliquée : public. */
  my_profile_public?: boolean | null;
  /** Partage avec les adhérents de la box. Absents tant que la migration n'est pas appliquée. */
  my_share_photo?: boolean | null;
  my_share_records?: boolean | null;
  my_share_collection?: boolean | null;
  /** Règles de réservation de la box. Absentes tant que la migration des règles n'est pas appliquée. */
  rules?: BookingRules | null;
}

export type CycleMode = 'general' | 'own' | 'none';

export interface Track {
  id: string;
  name: string;
  color: string;
  is_default: boolean;
  position: number;
  member_id?: string | null;
  cycle_mode?: CycleMode;
  /** false : simple type de cours du planning, sans programmation (absent avant la migration course_types). */
  programmed?: boolean;
  /** Coaching perso : début, fin prévue, pause et fin à la main (absents avant la migration coaching_lifecycle). */
  coaching_start?: string | null;
  coaching_ends_on?: string | null;
  coaching_paused_on?: string | null;
  coaching_resume_on?: string | null;
  coaching_ended_at?: string | null;
}

/**
 * Coaching perso terminé (à la main, ou après sa date de fin) : l'adhérent garde ses anciennes séances
 * mais retombe sur la programmation générale. Une pause sans date de reprise repousse la fin.
 */
export function coachingEnded(t: Track, today: string): boolean {
  if (!t.member_id) return false;
  if (t.coaching_ended_at) return true;
  const openPause = !!t.coaching_paused_on && !t.coaching_resume_on && t.coaching_paused_on <= today;
  return !!t.coaching_ends_on && !openPause && t.coaching_ends_on < today;
}

/**
 * Coaching perso en cours aujourd'hui : commencé, ni en pause ni terminé (mêmes règles que coaching_status en base).
 * Le WOD ne s'ouvre d'office sur la programmation perso que dans ce cas ; en pause, avant le début ou après la fin,
 * il s'ouvre sur la programmation de la box et la piste perso reste dans le sélecteur.
 */
export function coachingRunning(t: Track, today: string): boolean {
  if (!t.member_id || coachingEnded(t, today)) return false;
  const paused = !!t.coaching_paused_on && t.coaching_paused_on <= today
    && (!t.coaching_resume_on || t.coaching_resume_on > today);
  const upcoming = !!t.coaching_start && t.coaching_start > today;
  return !paused && !upcoming;
}

export interface WorkoutDay {
  id: string;
  box_id: string;
  day: string; // YYYY-MM-DD
  publish_at: string | null;
  blocks: Block[];
}

export interface Block {
  id: string;
  day_id: string;
  box_id: string;
  position: number;
  title: string;
  kind: BlockKind;
  timer_format: TimerFormat;
  minutes: number;
  /** Mix du chrono personnalisé, ou ancien plan { kind, seconds } tant que la ligne n'est pas migrée. */
  timer_plan?: Array<TimerPhase | MixBlock>;
  /** Absent tant que la migration n'est pas appliquée. */
  elite?: string;
  rx: string;
  scaled: string;
  beginner: string;
  tip: string;
  score_type: ScoreType;
  /** Sens du classement d'une durée (desc : la plus longue gagne). Absent tant que la migration n'est pas appliquée. */
  score_order?: ScoreOrder;
  premium: boolean;
  /** Programmation perso : séance en présentiel cachée au client ; seule l'équipe reçoit ces blocs. Absent avant la migration. */
  hidden?: boolean;
  feedback?: boolean | null;
  /** Médias de la médiathèque (vidéos d'exercices), dans l'ordre du coach. Absent avant la migration. */
  media_ids?: string[];
}

export interface Feedback {
  id: string;
  block_id: string;
  user_id: string;
  body: string;
  /** Photos et vidéos jointes (bucket feedback-videos), purgées après 6 mois. */
  media?: FeedbackMedia[];
  created_at: string;
  updated_at: string;
}

/** Photo ou vidéo jointe à un retour. */
export interface FeedbackMedia {
  id: string;
  kind: 'image' | 'video';
  path: string;
  duration_ms: number | null;
  created_at: string;
}

export const FEEDBACK_MAX = 1000;

export const FEEDBACK_MEDIA_COLUMNS = 'id, kind, path, duration_ms, created_at';
export const FEEDBACK_COLUMNS = `id, block_id, user_id, body, created_at, updated_at, media:feedback_media(${FEEDBACK_MEDIA_COLUMNS})`;

/** true forcé / false coupé / sinon selon feedback_kinds de la box. */
export const feedbackOn = (b: Pick<Block, 'kind' | 'feedback'>, box: Pick<BoxPublic, 'feedback_kinds'>) =>
  b.feedback ?? (box.feedback_kinds || []).includes(b.kind);

export interface Communication {
  id: string;
  box_id: string;
  title: string;
  body: string;
  cover_url: string | null;
  happens_on: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScoreRow {
  id: string;
  block_id: string;
  user_id: string;
  level: Level;
  value: number;
  /** Chrono arrêté par le time cap : value est alors le nombre de reps. Absent tant que la migration n'est pas appliquée. */
  capped?: boolean;
  /** Hors classement : seuls l'adhérent et l'équipe de la box le voient. */
  is_private: boolean;
  membership: { display_name: string; sex: 'F' | 'H' | null } | null;
  bumps: { user_id: string }[];
}

export const LEVELS: Level[] = ['RX', 'Inter', 'Scaled'];
const ELITE_LEVELS: Level[] = ['Elite', ...LEVELS];

/** Niveaux proposés par la box : Elite seulement si elle l'a activé. */
export const boxLevels = (box: Pick<BoxPublic, 'elite_level'>) => (box.elite_level ? ELITE_LEVELS : LEVELS);
/** Niveau tel que la box le connaît : Elite redevient RX quand la box n'a pas ce niveau. */
export const boxLevel = (box: Pick<BoxPublic, 'elite_level'>, l: Level | null | undefined): Level =>
  !l || (l === 'Elite' && !box.elite_level) ? 'RX' : l;

/** Ces types sont identiques pour tous : un seul texte, stocké dans rx. */
const SINGLE_LEVEL_KINDS = ['Warm-up', 'Mobilité', 'Force', 'Cool down'];
export const singleLevelKind = (kind: string) => SINGLE_LEVEL_KINDS.includes(kind);

/** Couleurs par défaut des types de blocs ; une box peut les remplacer (boxes.kind_colors). */
export const KIND_COLORS: KindColors = {
  'Warm-up': '#CA8A04',
  'Mobilité': '#0D9488',
  Skill: '#7C3AED',
  Force: '#DC2626',
  'Haltérophilie': '#2563EB',
  Gymnastique: '#0891B2',
  WOD: '#DB2777',
  Accessoire: '#16A34A',
  'Développement athlétique': '#EA580C',
  'Cool down': '#64748B',
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Propriétaire', admin: 'Admin', coach: 'Coach', member: 'Adhérent',
};
