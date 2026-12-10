import { useCallback, useEffect, useRef, useState } from 'react';

import {
  FEEDBACK_VIDEO_MAX_SECONDS,
  cancelFeedbackVideoCompression,
  compressFeedbackPhoto,
  compressFeedbackVideo,
  discardLocalFile,
  discardPickerCache,
  feedbackVideoThumbnail,
  pickFeedbackMedia,
  preloadFeedbackMedia,
  type PickedMedia,
} from '@/lib/feedbackMedia';

export type MediaDraft = {
  key: string;
  kind: 'image' | 'video';
  thumb: string | null;
  durationMs: number | null;
} & (
  | { status: 'queued' }
  /** progress null : photo, ou vidéo dont la compression démarre. */
  | { status: 'compressing'; progress: number | null }
  | { status: 'ready'; uri: string; bytes: number }
);

interface Job {
  source: PickedMedia;
  thumb: string | null;
  out: string | null;
}

let seq = 0;

/**
 * Photos et vidéos choisies mais pas encore envoyées. Elles sont préparées une par une dès le
 * choix (photo réduite en JPEG, vidéo compressée), pendant que l’adhérent écrit son retour.
 * Retirer un média ou fermer la feuille annule son traitement et supprime ses fichiers
 * temporaires.
 */
export function useFeedbackMediaDraft() {
  const [drafts, setDrafts] = useState<MediaDraft[]>([]);
  /** La galerie est ouverte, ou iOS exporte encore les fichiers choisis. */
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobs = useRef(new Map<string, Job>());
  const order = useRef<string[]>([]);
  const running = useRef<string | null>(null);
  const cancelId = useRef<string | null>(null);
  const alive = useRef(true);
  /** Galerie ouverte : son dossier de cache reçoit les fichiers choisis, on n’y touche pas. */
  const inPicker = useRef(false);

  const patch = useCallback((key: string, next: Partial<MediaDraft>) => {
    setDrafts((list) => list.map((d) => (d.key === key ? ({ ...d, ...next } as MediaDraft) : d)));
  }, []);

  const discardJob = useCallback((key: string) => {
    const job = jobs.current.get(key);
    jobs.current.delete(key);
    order.current = order.current.filter((k) => k !== key);
    if (!job) return;
    discardLocalFile(job.source.uri);
    discardLocalFile(job.thumb);
    discardLocalFile(job.out);
  }, []);

  /** Traite la file, un média à la fois. */
  const run = useCallback(async () => {
    if (running.current) return;
    while (alive.current) {
      const key = order.current.find((k) => !jobs.current.get(k)?.out);
      if (!key) break;
      const job = jobs.current.get(key)!;
      const current = () => jobs.current.get(key) === job;
      running.current = key;
      patch(key, { status: 'compressing', progress: null });

      if (job.source.kind === 'video' && !job.thumb) {
        const thumb = await feedbackVideoThumbnail(job.source.uri);
        if (current()) {
          job.thumb = thumb;
          patch(key, { thumb });
        } else {
          discardLocalFile(thumb);
          continue;
        }
      }

      try {
        let percent = -1;
        const out =
          job.source.kind === 'image'
            ? await compressFeedbackPhoto(job.source)
            : await compressFeedbackVideo(
                job.source,
                (p) => {
                  const next = Math.min(99, Math.round(p * 100));
                  if (next === percent || !current()) return;
                  percent = next;
                  patch(key, { progress: next });
                },
                (id) => {
                  cancelId.current = id;
                },
              );
        cancelId.current = null;
        if (!current()) {
          discardLocalFile(out.uri);
          continue;
        }
        job.out = out.uri;
        // L’original ne sert plus ; une photo prend sa version réduite comme miniature.
        discardLocalFile(job.source.uri);
        if (job.source.kind === 'image') job.thumb = out.uri;
        patch(key, { status: 'ready', uri: out.uri, bytes: out.bytes, thumb: job.thumb });
      } catch (e) {
        cancelId.current = null;
        if (!current()) continue;
        discardJob(key);
        setDrafts((list) => list.filter((d) => d.key !== key));
        setError(e instanceof Error && e.message ? e.message : 'La préparation du média a échoué');
      }
    }
    running.current = null;
    if (alive.current && !inPicker.current) discardPickerCache();
  }, [discardJob, patch]);

  useEffect(() => {
    alive.current = true;
    preloadFeedbackMedia();
    const all = jobs.current;
    return () => {
      alive.current = false;
      if (cancelId.current) cancelFeedbackVideoCompression(cancelId.current);
      cancelId.current = null;
      for (const key of [...all.keys()]) discardJob(key);
      discardPickerCache();
    };
  }, [discardJob]);

  /** Ouvre la galerie pour `room` médias au plus. */
  const pick = useCallback(
    async (room: number) => {
      if (room <= 0) return;
      setError(null);
      setPicking(true);
      inPicker.current = true;
      let result;
      try {
        result = await pickFeedbackMedia(room);
      } catch (e) {
        inPicker.current = false;
        if (alive.current) {
          setPicking(false);
          setError(e instanceof Error ? e.message : 'Impossible d’ouvrir la galerie');
        }
        return;
      }
      inPicker.current = false;
      if (!alive.current) {
        for (const p of result.picked) discardLocalFile(p.uri);
        return;
      }
      setPicking(false);
      if (result.tooLong) {
        setError(
          result.tooLong > 1
            ? `${result.tooLong} vidéos de plus de ${FEEDBACK_VIDEO_MAX_SECONDS} s non ajoutées. Coupe-les dans ta galerie puis réessaie.`
            : `Vidéo de plus de ${FEEDBACK_VIDEO_MAX_SECONDS} s non ajoutée. Coupe-la dans ta galerie puis réessaie.`,
        );
      }
      if (!result.picked.length) {
        if (!running.current) discardPickerCache();
        return;
      }
      const added: MediaDraft[] = result.picked.map((source) => {
        const key = `m${++seq}`;
        const thumb = source.kind === 'image' ? source.uri : null;
        jobs.current.set(key, { source, thumb, out: null });
        order.current.push(key);
        return { key, kind: source.kind, thumb, durationMs: source.durationMs, status: 'queued' };
      });
      setDrafts((list) => [...list, ...added]);
      run();
    },
    [run],
  );

  /** Retire un média choisi (ou envoyé) et supprime ses fichiers locaux. */
  const remove = useCallback(
    (key: string) => {
      if (running.current === key && cancelId.current) {
        cancelFeedbackVideoCompression(cancelId.current);
        cancelId.current = null;
      }
      discardJob(key);
      setDrafts((list) => list.filter((d) => d.key !== key));
    },
    [discardJob],
  );

  const clear = useCallback(() => {
    if (cancelId.current) cancelFeedbackVideoCompression(cancelId.current);
    cancelId.current = null;
    for (const key of [...jobs.current.keys()]) discardJob(key);
    setDrafts([]);
    setError(null);
  }, [discardJob]);

  const clearError = useCallback(() => setError(null), []);

  return { drafts, picking, error, pick, remove, clear, clearError };
}
