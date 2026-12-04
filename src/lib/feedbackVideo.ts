import { Directory, File, Paths } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { errMsg, supabase } from '@/lib/supabase';
import { FEEDBACK_COLUMNS, type Feedback } from '@/lib/types';

const BUCKET = 'feedback-videos';
const MB = 1024 * 1024;

/** Limite du bucket (même valeur que le web). */
export const FEEDBACK_VIDEO_MAX_BYTES = 20 * MB;
/** Au-delà, le débit qui tient dans 20 Mo devient trop faible pour lire un mouvement. */
export const FEEDBACK_VIDEO_MAX_SECONDS = 180;

/** Taille visée après compression : marge sous la limite, l’encodeur dépasse parfois un peu son débit. */
const TARGET_BYTES = 17 * MB;
/** Piste son AAC imposée par le compresseur. */
const AUDIO_BPS = 128_000;
/** 720p à 1,5 Mbit/s suffit pour juger un mouvement ; au-delà, on stocke pour rien. */
const VIDEO_BPS_MAX = 1_500_000;
const VIDEO_BPS_MIN = 450_000;

const UNAVAILABLE = 'L’ajout de vidéo sera disponible après la prochaine mise à jour de l’app.';

export const videoSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export interface PickedVideo {
  uri: string;
  durationMs: number | null;
  bytes: number | null;
}

export interface CompressedVideo {
  uri: string;
  bytes: number;
}

/** Chargé à la demande : un binaire sans le module natif lève une erreur dès l’import. */
async function compressor() {
  try {
    return await import('react-native-compressor');
  } catch {
    throw new Error(UNAVAILABLE);
  }
}

function fileUri(path: string) {
  return path.startsWith('file://') ? path : `file://${path}`;
}

/**
 * Débit et grand côté de sortie. Le débit est calé sur la durée pour tenir dans TARGET_BYTES,
 * plafonné à VIDEO_BPS_MAX et jamais au-dessus de la source ; la résolution baisse avec lui
 * pour garder une image propre (720p, 540p puis 360p).
 */
export function encodingPlan(durationS: number, sourceBytes: number | null) {
  const seconds = Math.max(durationS, 1);
  let bitrate = Math.min(VIDEO_BPS_MAX, (TARGET_BYTES * 8) / seconds - AUDIO_BPS);
  if (sourceBytes) bitrate = Math.min(bitrate, ((sourceBytes * 8) / seconds - AUDIO_BPS) * 0.95);
  return withMaxSize(bitrate);
}

function withMaxSize(bitrate: number) {
  const bps = Math.round(Math.max(VIDEO_BPS_MIN, bitrate));
  return { bitrate: bps, maxSize: bps >= 1_100_000 ? 1280 : bps >= 750_000 ? 960 : 640 };
}

/** Charge les modules natifs avant le premier appui (évite l’attente à l’ouverture de la galerie). */
export function preloadFeedbackVideo() {
  if (!videoSupported) return;
  compressor().catch(() => {});
  import('expo-image-picker').catch(() => {});
}

/**
 * Galerie uniquement : filmer depuis l’app demanderait l’accès au micro.
 * iOS : export 720p par le système plutôt que la copie brute (passthrough). La copie brute
 * passe par la photothèque et déclenche la demande d’accès à toutes les photos ; l’export
 * convertit aussi proprement les vidéos HDR des iPhone en SDR.
 */
export async function pickFeedbackVideo(): Promise<PickedVideo | null> {
  if (!requireOptionalNativeModule('ExponentImagePicker')) throw new Error(UNAVAILABLE);
  await compressor();
  const ImagePicker = await import('expo-image-picker');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  if (asset.duration && asset.duration > FEEDBACK_VIDEO_MAX_SECONDS * 1000) {
    discardPickedVideo(asset.uri);
    throw new Error(
      `Vidéo trop longue : ${FEEDBACK_VIDEO_MAX_SECONDS / 60} min maximum. Coupe-la dans ta galerie puis réessaie.`,
    );
  }
  return { uri: asset.uri, durationMs: asset.duration ?? null, bytes: asset.fileSize ?? null };
}

export async function feedbackVideoThumbnail(uri: string): Promise<string | null> {
  try {
    const { createVideoThumbnail } = await compressor();
    const thumb = await createVideoThumbnail(uri, { quality: 0.6 });
    return fileUri(thumb.path);
  } catch {
    return null;
  }
}

/**
 * Réencode en H.264/MP4 sur le téléphone, sans les métadonnées de la source
 * (position GPS, date, modèle d’appareil).
 */
export async function compressFeedbackVideo(
  video: PickedVideo,
  onProgress: (progress: number) => void,
  onCancelId: (id: string) => void,
): Promise<CompressedVideo> {
  const { Video } = await compressor();
  const run = async (plan: { bitrate: number; maxSize: number }) => {
    try {
      const out = fileUri(
        await Video.compress(
          video.uri,
          { compressionMethod: 'manual', ...plan, preserveMetadata: false, getCancellationId: onCancelId },
          onProgress,
        ),
      );
      return { uri: out, bytes: new File(out).size ?? 0 };
    } catch {
      throw new Error('Impossible de compresser cette vidéo. Essaie avec une autre.');
    }
  };

  const plan = encodingPlan(video.durationMs ? video.durationMs / 1000 : FEEDBACK_VIDEO_MAX_SECONDS, video.bytes);
  // iOS laisse finir quelques dizaines de secondes si l’app passe en arrière-plan.
  const background =
    Platform.OS === 'ios' &&
    (await Video.activateBackgroundTask().then(
      () => true,
      () => false,
    ));
  try {
    let out = await run(plan);
    // Le débit demandé n’est qu’une moyenne visée : sur une image très chargée l’encodeur
    // le dépasse. Seconde passe recalée sur le poids obtenu.
    if (out.bytes > FEEDBACK_VIDEO_MAX_BYTES) {
      discardLocalFile(out.uri);
      out = await run(withMaxSize(plan.bitrate * (TARGET_BYTES / out.bytes) * 0.9));
    }
    if (out.bytes > FEEDBACK_VIDEO_MAX_BYTES) {
      discardLocalFile(out.uri);
      throw new Error('Vidéo encore trop lourde après compression (20 Mo max). Raccourcis-la puis réessaie.');
    }
    return out;
  } finally {
    if (background) Video.deactivateBackgroundTask().catch(() => {});
  }
}

export async function cancelFeedbackVideoCompression(id: string) {
  try {
    const { Video } = await compressor();
    Video.cancelCompression(id);
  } catch {
    // Rien à annuler si le module manque.
  }
}

/** Fichiers temporaires (copie de la galerie, vidéo compressée, miniature). */
export function discardLocalFile(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Le cache système finira par le vider.
  }
}

/**
 * Supprime la vidéo rendue par la galerie et les copies que le sélecteur laisse dans son
 * dossier de cache : sur iOS, l’export 720p garde à côté la copie intégrale de l’original.
 */
export function discardPickedVideo(uri: string | null | undefined) {
  discardLocalFile(uri);
  try {
    const dir = new Directory(Paths.cache, 'ImagePicker');
    if (!dir.exists) return;
    for (const item of dir.list()) {
      if (item instanceof File && /\.(mov|mp4|m4v|3gp|webm)$/i.test(item.name)) item.delete();
    }
  } catch {
    // Le cache système finira par le vider.
  }
}

/** Même chemin que le web : <box_id>/<user_id>/<feedback_id>.mp4, remplacé s’il existe. */
export async function uploadFeedbackVideo(boxId: string, userId: string, feedbackId: string, uri: string) {
  const path = `${boxId}/${userId}/${feedbackId}.mp4`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'video/mp4', upsert: true });
  if (error) {
    if (/maximum allowed size|too large|413/i.test(error.message)) throw new Error('Vidéo trop lourde (20 Mo maximum)');
    throw new Error(errMsg(error));
  }
  return path;
}

/** Pose ou retire la vidéo du retour ; un trigger supprime l’ancien fichier quand le chemin change. */
export async function setFeedbackVideo(feedbackId: string, path: string | null): Promise<Feedback> {
  const { data, error } = await supabase
    .from('feedbacks')
    .update({ video_path: path, video_uploaded_at: path ? new Date().toISOString() : null })
    .eq('id', feedbackId)
    .select(FEEDBACK_COLUMNS)
    .single();
  if (error) throw new Error(errMsg(error));
  return data as Feedback;
}

/**
 * Télécharge la vidéo d’un retour dans le cache pour la lire dans l’app. Une version
 * (chemin + date d’envoi) n’est téléchargée qu’une fois ; remplacer la vidéo garde le même
 * chemin, d’où la date dans le nom du fichier.
 */
export async function downloadFeedbackVideo(path: string, uploadedAt: string | null): Promise<string> {
  if (unplayable(path)) {
    throw new Error('Cette vidéo (WebM) ne peut pas être lue sur iPhone. Ouvre-la depuis le site.');
  }
  const cached = cacheEntry('feedback-videos', path, uploadedAt);
  if (cached.file.exists && cached.file.size > 0) return cached.file.uri;

  cached.dropOtherVersions();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
  if (error) throw new Error(errMsg(error));
  try {
    return (await File.downloadFileAsync(data.signedUrl, cached.file, { idempotent: true })).uri;
  } catch {
    discardLocalFile(cached.file.uri);
    throw new Error('Impossible de télécharger la vidéo. Vérifie ta connexion.');
  }
}

/**
 * Image de la vidéo envoyée, pour la tuile du retour. Tirée du fichier déjà téléchargé s’il
 * est en cache, sinon de l’URL signée (le lecteur ne lit que le début du fichier), puis gardée
 * en cache pour cette version. null si l’image ne peut pas être produite.
 */
export async function feedbackVideoPoster(path: string, uploadedAt: string | null): Promise<string | null> {
  if (unplayable(path)) return null;
  try {
    const poster = cacheEntry('feedback-video-posters', path, uploadedAt, '.jpg');
    if (poster.file.exists && poster.file.size > 0) return poster.file.uri;

    const video = cacheEntry('feedback-videos', path, uploadedAt).file;
    let source = video.exists && video.size > 0 ? video.uri : null;
    if (!source) {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 600);
      if (error) return null;
      source = data.signedUrl;
    }
    const { createVideoThumbnail } = await compressor();
    const thumb = await createVideoThumbnail(source, { quality: 0.7 });
    poster.dropOtherVersions();
    new File(fileUri(thumb.path)).move(poster.file);
    return poster.file.uri;
  } catch {
    return null;
  }
}

/** AVPlayer ne lit pas le WebM (envoyable depuis le web). */
function unplayable(path: string) {
  return Platform.OS === 'ios' && path.toLowerCase().endsWith('.webm');
}

/**
 * Fichier de cache d’une version de vidéo : remplacer la vidéo garde le même chemin Storage,
 * d’où la date d’envoi dans le nom.
 */
function cacheEntry(dirName: string, path: string, uploadedAt: string | null, ext = '') {
  const dir = new Directory(Paths.cache, dirName);
  if (!dir.exists) dir.create();
  const key = `${path.replace(/[^\w.-]/g, '_')}${ext}`;
  const file = new File(dir, `${Date.parse(uploadedAt ?? '') || 0}-${key}`);
  return {
    file,
    /** Les versions précédentes de ce retour ne servent plus. */
    dropOtherVersions() {
      for (const item of dir.list()) {
        if (item instanceof File && item.name.endsWith(key) && item.uri !== file.uri) discardLocalFile(item.uri);
      }
    },
  };
}

export function fmtVideoSize(bytes: number) {
  return `${(bytes / MB).toFixed(1).replace('.', ',')} Mo`;
}

export function fmtVideoDuration(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
