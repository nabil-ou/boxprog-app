import { addDays, dayNum, iso, isoDow, parse } from '@/lib/dates';

/**
 * Règles de réservation de la box (clé `rules` de box_public, migration 20261224090000_box_rules.sql côté web).
 * Le serveur les applique ; l'app s'en sert pour prévenir avant d'agir (date d'ouverture, délai de désinscription).
 */
export type CancelMode = 'anytime' | 'hours' | 'eve' | 'staff';

/** Ouverture des réservations : dès la publication, X jours avant, chaque semaine ou chaque mois à heure fixe. */
export type OpenMode = 'always' | 'days' | 'weeks' | 'month';

export interface BookingRules {
  /** Absent tant que la migration 20261225090000_booking_window.sql n'est pas appliquée (= X jours avant si fixé). */
  book_open_mode?: OpenMode;
  book_ahead_days: number | null;
  book_open_weeks?: number;
  /** 1 = lundi … 7 = dimanche. */
  book_open_dow?: number;
  book_open_hour?: number;
  book_open_monthday?: number;
  daily_booking_limit: number | null;
  daily_limit_exempt: string[] | null;
  book_after_start: boolean;
  cancel_mode: CancelMode;
  cancel_hours: number;
  cancel_eve_hour: number;
  waitlist_max: number | null;
}

const at = (day: string, hhmm: string) => {
  const d = parse(day);
  const [h, m] = hhmm.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
};
const DOW_SHORT = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Dernier instant pour se désinscrire d'une place confirmée (null : seule la box désinscrit). */
export function cancelDeadline(session: { day: string; start: string }, r: BookingRules): Date | null {
  const start = at(session.day, session.start);
  switch (r.cancel_mode) {
    case 'hours': return new Date(start.getTime() - r.cancel_hours * 3600_000);
    case 'eve': {
      const d = parse(addDays(session.day, -1));
      d.setHours(r.cancel_eve_hour, 0, 0, 0);
      return d;
    }
    case 'staff': return null;
    default: return start;
  }
}

/** Le délai de la box, par rapport au début de la séance : « jusqu’à 2 h avant le début de la séance ». */
function cancelWindow(r: BookingRules): string {
  switch (r.cancel_mode) {
    case 'hours': return `jusqu’à ${r.cancel_hours} h avant le début de la séance`;
    case 'eve': return r.cancel_eve_hour >= 24
      ? 'jusqu’à la veille de la séance, minuit'
      : `jusqu’à la veille de la séance, ${r.cancel_eve_hour} h`;
    default: return 'jusqu’au début de la séance';
  }
}

/** La règle de désinscription de la box : « Désinscription possible jusqu’à 2 h avant le début de la séance. » */
export function cancelInfo(session: { day: string; start: string }, r: BookingRules | null | undefined, waitlisted = false): string {
  if (!r) return 'Les conditions d’annulation sont précisées par la box.';
  if (waitlisted) return 'Tu peux quitter la liste d’attente à tout moment.';
  if (r.cancel_mode === 'staff') return 'Pour te désinscrire, demande à ta box de libérer ta place.';
  const d = cancelDeadline(session, r)!;
  if (d.getTime() <= Date.now()) {
    return r.cancel_mode === 'anytime'
      ? 'La séance a commencé : tu ne peux plus te désinscrire.'
      : `La désinscription était possible ${cancelWindow(r)}. Pour libérer ta place, préviens ta box.`;
  }
  return `Désinscription possible ${cancelWindow(r)}.`;
}

/** Moment où un cours de ce jour devient réservable (null : dès sa publication). Même calcul que booking_opens_at. */
export function opensAt(day: string, r: BookingRules): Date | null {
  const hourOf = (d: string, h: number) => {
    const x = parse(d);
    x.setHours(h, 0, 0, 0);
    return x;
  };
  const mode = r.book_open_mode ?? (r.book_ahead_days ? 'days' : 'always');
  const hour = r.book_open_hour ?? 18;
  switch (mode) {
    case 'days': return r.book_ahead_days ? hourOf(addDays(day, -r.book_ahead_days), 0) : null;
    case 'weeks': {
      const monday = addDays(day, 1 - isoDow(day));
      return hourOf(addDays(monday, -7 * (r.book_open_weeks ?? 1) + (r.book_open_dow ?? 7) - 1), hour);
    }
    case 'month': {
      const d = parse(day);
      return new Date(d.getFullYear(), d.getMonth() - 1, r.book_open_monthday ?? 25, hour);
    }
    default: return null;
  }
}

/** Ouverture à venir de ce cours, en court (« dim. 13 déc. à 18 h », « 13 déc. » à minuit), sinon null. */
export function opensOn(day: string, r: BookingRules | null | undefined): string | null {
  if (!r) return null;
  const d = opensAt(day, r);
  if (!d || d.getTime() <= Date.now()) return null;
  return `${DOW_SHORT[d.getDay()]} ${dayNum(iso(d))} ${MONTHS_SHORT[d.getMonth()]}` + (d.getHours() ? ` à ${d.getHours()} h` : '');
}

/** Plus de liste d'attente sur ce cours : la box n'en propose pas, ou elle est pleine. */
export function waitlistClosed(waiting: number, r: BookingRules | null | undefined): boolean {
  return r?.waitlist_max != null && waiting >= r.waitlist_max;
}
