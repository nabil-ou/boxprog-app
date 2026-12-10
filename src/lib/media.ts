import { supabase } from '@/lib/supabase';

const BUCKET = 'box-media';

/** Média de la médiathèque de la box, rattaché à un bloc par `blocks.media_ids`. */
export interface BoxMedia {
  id: string;
  title: string;
  kind: 'youtube' | 'link' | 'image' | 'video';
  /** Lien (YouTube ou autre) ; null pour une photo ou une vidéo importée. */
  url: string | null;
  youtube_id: string | null;
  /** Fichier importé (bucket privé box-media) et image d'aperçu d'une vidéo. */
  path?: string | null;
  poster_path?: string | null;
  duration_ms?: number | null;
  /** URLs signées (1 h) du fichier et de l'aperçu, ajoutées au chargement. */
  fileUrl?: string;
  posterUrl?: string;
}

export const youtubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** Nom de domaine lisible d'un lien (« vimeo.com »). */
export function mediaHost(url: string): string {
  const m = /^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(url);
  return m ? m[1] : url;
}

export const mediaCount = (n: number) => `${n} média${n > 1 ? 's' : ''}`;

export function fmtMediaDuration(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** « YouTube », « vimeo.com », « Photo », « Vidéo · 0:42 ». */
export function mediaSub(m: BoxMedia): string {
  if (m.kind === 'youtube') return 'YouTube';
  if (m.kind === 'link') return mediaHost(m.url ?? '');
  if (m.kind === 'image') return 'Photo';
  return m.duration_ms ? `Vidéo · ${fmtMediaDuration(m.duration_ms)}` : 'Vidéo';
}

/** Image de la vignette : miniature YouTube, photo, ou aperçu de la vidéo. */
export function mediaThumb(m: BoxMedia): string | undefined {
  if (m.kind === 'youtube' && m.youtube_id) return youtubeThumb(m.youtube_id);
  if (m.kind === 'image') return m.fileUrl;
  if (m.kind === 'video') return m.posterUrl;
  return undefined;
}

/** Médias d'un bloc, dans l'ordre choisi par le coach, avec les URLs signées des fichiers ; un média supprimé est ignoré. */
export async function fetchBlockMedia(ids: string[]): Promise<BoxMedia[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from('box_media').select('*').in('id', ids);
  if (error) throw error;
  const byId = new Map(((data as BoxMedia[]) || []).map((m) => [m.id, m]));
  const items = ids.map((id) => byId.get(id)).filter((m): m is BoxMedia => Boolean(m));
  const paths = items.flatMap((m) => [m.path, m.poster_path]).filter((p): p is string => Boolean(p));
  if (paths.length) {
    const { data: signed, error: signError } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
    if (signError) throw signError;
    const urls = new Map<string, string>();
    for (const s of signed || []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
    for (const m of items) {
      if (m.path) m.fileUrl = urls.get(m.path);
      if (m.poster_path) m.posterUrl = urls.get(m.poster_path);
    }
  }
  return items;
}
