import { addDays, dayNum, mediumDate, parse } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

/** Retour de my_subscription : l'abonnement de l'adhérent, ses demandes et les règles de la box. */
export interface MySubscription {
  today: string;
  contract: {
    plan_name: string;
    plan_category: 'mensuel' | 'pass';
    commitment: '12m' | 'none' | null;
    /** Fin d'engagement (exclue). */
    commitment_ends: string | null;
    price_cents: number;
    payment_method: string;
    billing: 'monthly' | 'once' | 'installments';
    start_date: string;
  } | null;
  usage: {
    none?: boolean;
    not_started?: string;
    ends_on?: string | null;
    session_limit?: number | null;
    limit_period?: 'week' | 'month' | 'total' | null;
    used?: number | null;
    terminated_on?: string | null;
    paused_from?: string | null;
    paused_until?: string | null;
  };
  /** Premier jour sans abonnement si l'adhérent résiliait aujourd'hui (mensuel seulement). */
  termination_date: string | null;
  requests: SubscriptionRequest[];
  policy: {
    notice_months: number;
    termination_policy: string | null;
    member_terminations: boolean;
    auto_approve_terminations: boolean;
    member_pauses: boolean;
    auto_approve_pauses: boolean;
    pause_fee_cents: number;
    pause_min_days: number;
    pause_max_days: number;
    pause_policy: string | null;
  };
}

export interface SubscriptionRequest {
  id: string;
  kind: 'termination' | 'pause';
  status: 'pending' | 'approved' | 'refused' | 'cancelled';
  effective_on: string;
  resumes_on: string | null;
  fee_cents: number;
  note: string | null;
  reply: string | null;
  created_at: string;
}

export const PAYMENT_LABEL: Record<string, string> = {
  sepa: 'Prélèvement SEPA',
  card: 'Carte bancaire',
  cash: 'Espèces',
  check: 'Chèque',
  transfer: 'Virement',
  ancv: 'Chèques-Vacances / Coupons Sport',
};
export const STATUS_LABEL: Record<SubscriptionRequest['status'], string> = {
  pending: 'En attente',
  approved: 'Acceptée',
  refused: 'Refusée',
  cancelled: 'Retirée',
};

export const euros = (cents: number) => (cents / 100).toFixed(2).replace('.', ',').replace(/,00$/, '') + ' €';
/** Dernier jour d'une période dont on connaît le premier jour suivant. */
export const lastDayOf = (exclusiveEnd: string) => mediumDate(addDays(exclusiveEnd, -1));

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 12 déc. » */
export const shortDay = (s: string) => `${dayNum(s)} ${MONTHS_SHORT[parse(s).getMonth()]}`;

/** Une demande en une ligne courte : « Pause du 12 au 18 déc. », « Résiliation · dernier jour 31 janv. 2027 ». */
export function requestText(r: Pick<SubscriptionRequest, 'kind' | 'effective_on' | 'resumes_on'>): string {
  if (r.kind === 'termination') return `Résiliation · dernier jour ${lastDayOf(r.effective_on)}`;
  const last = addDays(r.resumes_on!, -1);
  return parse(r.effective_on).getMonth() === parse(last).getMonth()
    ? `Pause du ${dayNum(r.effective_on)} au ${shortDay(last)}`
    : `Pause du ${shortDay(r.effective_on)} au ${shortDay(last)}`;
}

export async function fetchMySubscription(boxId: string): Promise<MySubscription> {
  const { data, error } = await supabase.rpc('my_subscription', { p_box: boxId });
  if (error) throw error;
  return data as MySubscription;
}

export async function requestPause(boxId: string, from: string, until: string, note?: string): Promise<SubscriptionRequest> {
  const { data, error } = await supabase.rpc('request_pause', { p_box: boxId, p_from: from, p_until: until, p_note: note || null });
  if (error) throw error;
  return data as SubscriptionRequest;
}

export async function requestTermination(boxId: string, note?: string): Promise<SubscriptionRequest> {
  const { data, error } = await supabase.rpc('request_termination', { p_box: boxId, p_note: note || null });
  if (error) throw error;
  return data as SubscriptionRequest;
}

export async function cancelMyRequest(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_my_request', { p_id: id });
  if (error) throw error;
}
