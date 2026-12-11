import { useCallback, useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';
import type { Track } from '@/lib/types';

/**
 * Programmations collectives de la box, plus la programmation perso de l'adhérent connecté. Les simples types de
 * cours du planning (programmed = false) n'ont pas de séances : ils restent hors du sélecteur de WOD.
 */
export function useTracks(boxId: string, userId?: string | null) {
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    let query = supabase
      .from('tracks')
      .select('*')
      .eq('box_id', boxId);
    query = userId
      ? query.or(`member_id.is.null,member_id.eq.${userId}`)
      : query.is('member_id', null);
    const { data, error } = await query.order('position').order('name');
    if (error) {
      setError(error.message);
      setTracks(null);
      return;
    }
    setError(null);
    setTracks((data as Track[]).filter((t) => t.programmed !== false));
  }, [boxId, userId]);

  useEffect(() => {
    setTracks(null);
    load();
  }, [load]);

  return { tracks, error, reload: load };
}

const trackKey = (boxId: string) => `boxprog.track.${boxId}`;

export function readStoredTrackId(boxId: string): string | null {
  try {
    return localStorage.getItem(trackKey(boxId));
  } catch {
    return null;
  }
}

export function storeTrackId(boxId: string, trackId: string) {
  try {
    localStorage.setItem(trackKey(boxId), trackId);
  } catch {
    /* ignore */
  }
}
