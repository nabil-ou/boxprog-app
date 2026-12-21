import { pad, todayIso } from '@/lib/dates';
import { supabase } from '@/lib/supabase';

export type SessionStatus = 'available' | 'full' | 'booked' | 'waitlist';

/** Un créneau daté, tel que l'adhérent le voit : compteurs, pas les noms des autres. */
export type Session = {
  id: string;
  day: string;
  type: string;
  /** Piste liée au créneau (pour ouvrir la bonne prog depuis une réservation). */
  trackId: string | null;
  start: string;
  end: string;
  booked: number;
  waitlist: number;
  capacity: number | null;
  status: SessionStatus;
  coachName: string;
  coachAvatarUrl: string | null;
  hasProgramming: boolean;
  /** Résultat de l’appel staff (historique) ; null tant que l’appel n’est pas fait. */
  attendance: AttendanceState | null;
};

type SessionRow = {
  id: string;
  day: string;
  track_name: string;
  track_id?: string | null;
  start_time: string;
  end_time: string;
  capacity: number | null;
  booked: number;
  waitlist: number;
  my_status: 'booked' | 'waitlist' | null;
  coach_name: string | null;
  coach_avatar_url: string | null;
  has_programming: boolean;
  attendance?: string | null;
};

const hm = (t: string) => t.slice(0, 5);

/** Durée en minutes à partir de HH:MM. */
export function sessionDurationMin(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  return eh * 60 + em - (sh * 60 + sm);
}

/** True si le créneau n’a pas encore commencé (jours futurs inclus). */
export function isSessionUpcoming(day: string, start: string, now = new Date()): boolean {
  const today = todayIso();
  if (day > today) return true;
  if (day < today) return false;
  const nowHm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return start >= nowHm;
}

function toSession(r: SessionRow, trackId: string | null = null): Session {
  const capacity = r.capacity;
  const booked = Number(r.booked) || 0;
  const waitlist = Number(r.waitlist) || 0;
  let status: SessionStatus = 'available';
  if (r.my_status === 'booked') status = 'booked';
  else if (r.my_status === 'waitlist') status = 'waitlist';
  else if (capacity != null && booked >= capacity) status = 'full';
  return {
    id: r.id,
    day: String(r.day).slice(0, 10),
    type: r.track_name,
    trackId: r.track_id ?? trackId,
    start: hm(r.start_time),
    end: hm(r.end_time),
    booked,
    waitlist,
    capacity,
    status,
    coachName: r.coach_name?.trim() || '',
    coachAvatarUrl: r.coach_avatar_url,
    hasProgramming: Boolean(r.has_programming),
    attendance: r.attendance === 'present' || r.attendance === 'absent' ? r.attendance : null,
  };
}

/** Les RPC exposent le libellé affiché, pas toujours le track_id — on le complète via class_slots. */
async function attachTrackIds(list: SessionRow[]): Promise<Session[]> {
  const missing = [...new Set(list.filter((r) => !r.track_id).map((r) => r.id))];
  const byId = new Map<string, string>();
  if (missing.length) {
    const { data } = await supabase.from('class_slots').select('id, track_id').in('id', missing);
    for (const row of data || []) {
      if (row.track_id) byId.set(row.id, row.track_id);
    }
  }
  return list.map((r) => toSession(r, r.track_id ?? byId.get(r.id) ?? null));
}

async function rows(call: PromiseLike<{ data: unknown; error: { message?: string } | null }>): Promise<Session[]> {
  const { data, error } = await call;
  if (error) throw error;
  return attachTrackIds((data || []) as SessionRow[]);
}

export function loadSessions(boxId: string, day: string) {
  return rows(supabase.rpc('sessions_for_day', { p_box: boxId, p_day: day }));
}

export function loadMyBookings(boxId: string) {
  return rows(supabase.rpc('my_bookings', { p_box: boxId }));
}

/** Réservations dont la séance a commencé, de la plus récente à la plus ancienne. */
export function loadMyBookingHistory(boxId: string) {
  return rows(supabase.rpc('my_booking_history', { p_box: boxId }));
}

export async function bookClass(slotId: string, day: string): Promise<'booked' | 'waitlist'> {
  const { data, error } = await supabase.rpc('book_class', { p_slot: slotId, p_day: day });
  if (error) throw error;
  return data === 'waitlist' ? 'waitlist' : 'booked';
}

export async function cancelClass(slotId: string, day: string) {
  const { error } = await supabase.rpc('cancel_booking', { p_slot: slotId, p_day: day });
  if (error) throw error;
}

export type RosterStatus = 'booked' | 'waitlist';

export type AttendanceState = 'present' | 'absent';

export type RosterEntry = {
  /** Null pour un essai (pas d’appel). */
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  status: RosterStatus;
  attendance: AttendanceState | null;
};

type RosterRow = {
  user_id: string | null;
  display_name: string | null;
  avatar_url: string | null;
  status: string;
  attendance: string | null;
};

/** Liste des inscrits et de la liste d’attente — réservée au staff (RPC session_roster). */
export async function loadRoster(slotId: string, day: string): Promise<RosterEntry[]> {
  const { data, error } = await supabase.rpc('session_roster', { p_slot: slotId, p_day: day });
  if (error) throw error;
  return ((data || []) as RosterRow[])
    .map((r) => {
      const status = r.status === 'waitlist' ? 'waitlist' : r.status === 'booked' ? 'booked' : null;
      if (!status) return null;
      const attendance =
        r.attendance === 'present' || r.attendance === 'absent' ? r.attendance : null;
      return {
        userId: r.user_id,
        displayName: r.display_name?.trim() || 'Adhérent',
        avatarUrl: r.avatar_url,
        status,
        attendance,
      } satisfies RosterEntry;
    })
    .filter((r): r is RosterEntry => r != null);
}

/** Appel staff : marque un inscrit présent ou absent. */
export async function markAttendance(
  slotId: string,
  day: string,
  userId: string,
  state: AttendanceState,
) {
  const { error } = await supabase.rpc('mark_attendance', {
    p_slot: slotId,
    p_day: day,
    p_user: userId,
    p_state: state,
  });
  if (error) throw error;
}

/**
 * Appel staff : inscrit un adhérent de la box au cours (du jour ou à venir), sans les règles de sa formule.
 * Cours complet : il passe en liste d’attente. Migration 20270130090000_staff_book_member.sql.
 */
export async function staffBookMember(
  slotId: string,
  day: string,
  userId: string,
): Promise<'booked' | 'waitlist'> {
  const { data, error } = await supabase.rpc('staff_book_member', {
    p_slot: slotId,
    p_day: day,
    p_user: userId,
  });
  if (error) throw error;
  return data === 'waitlist' ? 'waitlist' : 'booked';
}

/** Fait entrer un adhérent de la liste d’attente (booked + present) s’il reste une place. */
export async function admitFromWaitlist(slotId: string, day: string, userId: string) {
  const { error } = await supabase.rpc('admit_from_waitlist', {
    p_slot: slotId,
    p_day: day,
    p_user: userId,
  });
  if (error) throw error;
}
