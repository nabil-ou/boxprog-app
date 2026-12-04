import { useCallback, useEffect, useRef, useState } from 'react';

import {
  cancelFeedbackVideoCompression,
  compressFeedbackVideo,
  discardLocalFile,
  discardPickedVideo,
  feedbackVideoThumbnail,
  pickFeedbackVideo,
  preloadFeedbackVideo,
} from '@/lib/feedbackVideo';

export type VideoDraft =
  /** progress null : la galerie est ouverte ou iOS prépare encore le fichier. */
  | { status: 'compressing'; thumb: string | null; durationMs: number | null; progress: number | null }
  | { status: 'ready'; thumb: string | null; durationMs: number | null; uri: string; bytes: number };

const PREPARING = { status: 'compressing', thumb: null, durationMs: null, progress: null } as const satisfies VideoDraft;

/**
 * Vidéo choisie mais pas encore envoyée. La compression démarre dès le choix, pendant que
 * l’adhérent écrit son retour ; choisir une autre vidéo, la retirer ou fermer la feuille
 * annule la compression en cours et supprime les fichiers temporaires.
 */
export function useFeedbackVideoDraft() {
  const [draft, setDraft] = useState<VideoDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<VideoDraft | null>(null);
  const job = useRef(0);
  const cancelId = useRef<string | null>(null);
  const files = useRef<{ video: string | null; thumb: string | null }>({ video: null, thumb: null });

  useEffect(() => {
    current.current = draft;
  }, [draft]);

  const drop = useCallback(() => {
    job.current += 1;
    if (cancelId.current) cancelFeedbackVideoCompression(cancelId.current);
    cancelId.current = null;
    discardLocalFile(files.current.video);
    discardLocalFile(files.current.thumb);
    files.current = { video: null, thumb: null };
  }, []);

  useEffect(() => {
    preloadFeedbackVideo();
    return drop;
  }, [drop]);

  const pick = useCallback(async () => {
    setError(null);
    const before = current.current;
    const opened = job.current;
    // Affiché dès la fermeture de la galerie : sur iOS, l’export du fichier prend quelques secondes.
    setDraft(PREPARING);
    let picked;
    try {
      picked = await pickFeedbackVideo();
    } catch (e) {
      if (job.current === opened) {
        setDraft(before);
        setError(e instanceof Error ? e.message : 'Impossible d’ouvrir la galerie');
      }
      return;
    }
    if (job.current !== opened) {
      discardPickedVideo(picked?.uri);
      return;
    }
    if (!picked) {
      setDraft(before);
      return;
    }

    drop();
    const id = job.current;
    setDraft({ ...PREPARING, durationMs: picked.durationMs, progress: 0 });

    const thumb = await feedbackVideoThumbnail(picked.uri);
    if (job.current !== id) {
      discardLocalFile(thumb);
      discardPickedVideo(picked.uri);
      return;
    }
    files.current.thumb = thumb;
    setDraft((d) => (d?.status === 'compressing' ? { ...d, thumb } : d));

    let percent = 0;
    try {
      const out = await compressFeedbackVideo(
        picked,
        (p) => {
          const next = Math.min(99, Math.round(p * 100));
          if (job.current !== id || next === percent) return;
          percent = next;
          setDraft((d) => (d?.status === 'compressing' ? { ...d, progress: next } : d));
        },
        (cid) => {
          cancelId.current = cid;
        },
      );
      if (job.current !== id) {
        discardLocalFile(out.uri);
        return;
      }
      cancelId.current = null;
      files.current.video = out.uri;
      setDraft({ status: 'ready', thumb, durationMs: picked.durationMs, uri: out.uri, bytes: out.bytes });
    } catch (e) {
      if (job.current !== id) return;
      cancelId.current = null;
      discardLocalFile(thumb);
      files.current.thumb = null;
      setDraft(null);
      setError(e instanceof Error && e.message ? e.message : 'La compression de la vidéo a échoué');
    } finally {
      discardPickedVideo(picked.uri);
    }
  }, [drop]);

  const clear = useCallback(() => {
    drop();
    setDraft(null);
    setError(null);
  }, [drop]);

  return { draft, error, pick, clear };
}
