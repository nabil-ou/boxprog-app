import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';

import type { Session } from '@/lib/booking';

/**
 * Raccourci vers la télécommande : la séance qu'une TV de la box affiche, retenue quand le coach la pilote. Hors de la
 * télécommande, une barre flottante y ramène en un appui (TvMiniBar). Gardé sur le téléphone : il survit à la
 * fermeture de l'app et disparaît une demi-heure après la fin de la séance.
 */
export interface TvShortcut {
  boxId: string;
  session: Session;
}

const KEY = 'tv-shortcut';
/** La barre reste encore … ms après la fin de la séance (leaderboard, scores). */
const GRACE_MS = 30 * 60 * 1000;

function read(): TvShortcut | null {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as TvShortcut) : null;
    return v && typeof v.boxId === 'string' && typeof v.session?.id === 'string' ? v : null;
  } catch {
    return null;
  }
}

let current = read();
const listeners = new Set<() => void>();

const sameSession = (a: Session, b: Session) => a.id === b.id && a.day === b.day;

export function getTvShortcut() {
  return current;
}

export function setTvShortcut(next: TvShortcut | null) {
  if (next && current && next.boxId === current.boxId && sameSession(next.session, current.session)) return;
  if (!next && !current) return;
  current = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    // Stockage indisponible : le raccourci vaut pour cette ouverture de l'app.
  }
  listeners.forEach((l) => l());
}

/** Plus de raccourci pour cette séance (la TV en affiche une autre). */
export function clearTvShortcut(session: Session) {
  if (current && sameSession(current.session, session)) setTvShortcut(null);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useTvShortcut() {
  return useSyncExternalStore(subscribe, getTvShortcut);
}

/** Séance terminée depuis plus d'une demi-heure : le raccourci n'a plus lieu d'être. */
export function tvShortcutExpired(s: TvShortcut, now = Date.now()): boolean {
  const [y, m, d] = s.session.day.split('-').map(Number);
  const [h, min] = (s.session.end || '23:59').split(':').map(Number);
  return now > new Date(y, m - 1, d, h, min).getTime() + GRACE_MS;
}
