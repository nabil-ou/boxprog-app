import { Directory, File, Paths } from 'expo-file-system';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

import { errMsg, supabase } from '@/lib/supabase';
import { FEEDBACK_MEDIA_COLUMNS, type FeedbackMedia } from '@/lib/types';

const BUCKET = 'feedback-videos';
const MB = 1024 * 1024;

/** Médias par retour (même valeur que le web et la base). */
export const FEEDBACK_MEDIA_MAX = 10;
/** Limite du bucket (même valeur que le web). */
export const FEEDBACK_VIDEO_MAX_BYTES = 20 * MB;
/** Petites vidéos uniquement pour l’instant (contrôlé aussi en base). */
export const FEEDBACK_VIDEO_MAX_SECONDS = 30;
/** Marge d’arrondi : une vidéo « de 30 s » dure souvent 30,2 s. */
const VIDEO_MAX_MS = FEEDBACK_VIDEO_MAX_SECONDS * 1000 + 500;
/** Grand côté des photos envoyées : assez pour lire une position, léger à stocker. */
const PHOTO_MAX_SIDE = 1600;

/** Taille visée après compression : marge sous la limite, l’encodeur dépasse parfois un peu son débit. */
const TARGET_BYTES = 17 * MB;
/** Piste son AAC imposée par le compresseur. */
const AUDIO_BPS = 128_000;
/** 720p à 1,5 Mbit/s suffit pour juger un mouvement ; au-delà, on stocke pour rien. */
const VIDEO_BPS_MAX = 1_500_000;
const VIDEO_BPS_MIN = 450_000;

const UNAVAILABLE = 'L’ajout de photos et vidéos sera disponible après la prochaine mise à jour de l’app.';

export const mediaSupported = Platform.OS === 'ios' || Platform.OS === 'android';

export interface PickedMedia {
  kind: 'image' | 'video';
  uri: string;
  durationMs: number | null;
  bytes: number | null;
  width: number;
  height: number;
}

export interface CompressedMedia {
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
export function preloadFeedbackMedia() {
  if (!mediaSupported) return;
  compressor().catch(() => {});
  import('expo-image-picker').catch(() => {});
  import('expo-image-manipulator').catch(() => {});
}

/**
 * Galerie uniquement, plusieurs photos et vidéos d’un coup (`limit` au plus) : filmer depuis
 * l’app demanderait l’accès au micro. Les vidéos de plus de 30 s sont écartées (`tooLong`).
 * iOS : export 720p par le système plutôt que la copie brute (passthrough). La copie brute
 * passe par la photothèque et déclenche la demande d’accès à toutes les photos ; l’export
 * convertit aussi proprement les vidéos HDR des iPhone en SDR.
 */
export async function pickFeedbackMedia(limit: number): Promise<{ picked: PickedMedia[]; tooLong: number }> {
  if (!requireOptionalNativeModule('ExponentImagePicker') || !requireOptionalNativeModule('ExpoImageManipulator')) {
    throw new Error(UNAVAILABLE);
  }
  await compressor();
  const ImagePicker = await import('expo-image-picker');
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images', 'videos'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    orderedSelection: true,
    quality: 1,
    videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
  });
  if (result.canceled) return { picked: [], tooLong: 0 };
  const picked: PickedMedia[] = [];
  let tooLong = 0;
  for (const asset of result.assets.slice(0, limit)) {
    const kind = asset.type === 'video' || asset.type === 'pairedVideo' ? 'video' : 'image';
    if (kind === 'video' && asset.duration && asset.duration > VIDEO_MAX_MS) {
      discardLocalFile(asset.uri);
      tooLong += 1;
      continue;
    }
    picked.push({
      kind,
      uri: asset.uri,
      durationMs: kind === 'video' ? (asset.duration ?? null) : null,
      bytes: asset.fileSize ?? null,
      width: asset.width,
      height: asset.height,
    });
  }
  return { picked, tooLong };
}

/**
 * Photo réencodée en JPEG, 1600 px au plus sur le grand côté. Le nouveau fichier ne garde
 * aucune métadonnée de l’original (position GPS, date, appareil).
 */
export async function compressFeedbackPhoto(photo: PickedMedia): Promise<CompressedMedia> {
  try {
    const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
    const context = ImageManipulator.manipulate(photo.uri);
    const long = Math.max(photo.width, photo.height);
    if (long > PHOTO_MAX_SIDE) {
      context.resize(photo.width >= photo.height ? { width: PHOTO_MAX_SIDE } : { height: PHOTO_MAX_SIDE });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    const uri = fileUri(saved.uri);
    return { uri, bytes: new File(uri).size ?? 0 };
  } catch {
    throw new Error('Impossible de préparer cette photo. Essaie avec une autre.');
  }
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
  video: PickedMedia,
  onProgress: (progress: number) => void,
  onCancelId: (id: string) => void,
): Promise<CompressedMedia> {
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
 * Vide le dossier de cache du sélecteur, une fois tous les médias choisis traités : sur iOS,
 * l’export 720p garde à côté la copie intégrale de l’original.
 */
export function discardPickerCache() {
  try {
    const dir = new Directory(Paths.cache, 'ImagePicker');
    if (!dir.exists) return;
    for (const item of dir.list()) {
      if (item instanceof File && /\.(mov|mp4|m4v|3gp|webm|jpe?g|png|heic|heif|webp|gif)$/i.test(item.name)) item.delete();
    }
  } catch {
    // Le cache système finira par le vider.
  }
}

function randomName() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Envoie le fichier puis l’attache au retour : <box_id>/<user_id>/<feedback_id>/<nom>.{jpg|mp4},
 * comme le web. Le fichier est retiré si l’attache échoue.
 */
export async function uploadFeedbackMedia(
  boxId: string,
  userId: string,
  feedbackId: string,
  media: { kind: 'image' | 'video'; uri: string; durationMs: number | null },
): Promise<FeedbackMedia> {
  const video = media.kind === 'video';
  const path = `${boxId}/${userId}/${feedbackId}/${randomName()}.${video ? 'mp4' : 'jpg'}`;
  const body = await (await fetch(media.uri)).arrayBuffer();
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, body, { contentType: video ? 'video/mp4' : 'image/jpeg' });
  if (error) {
    if (/maximum allowed size|too large|413/i.test(error.message)) throw new Error('Fichier trop lourd (20 Mo maximum)');
    throw new Error(errMsg(error));
  }
  const { data, error: insertError } = await supabase
    .from('feedback_media')
    .insert({
      feedback_id: feedbackId,
      kind: media.kind,
      path,
      duration_ms: video && media.durationMs != null ? Math.round(media.durationMs) : null,
    })
    .select(FEEDBACK_MEDIA_COLUMNS)
    .single();
  if (insertError) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(errMsg(insertError));
  }
  return data as FeedbackMedia;
}

/**
 * Supprime tout de suite des fichiers de l’adhérent. Sans gravité en cas d’échec : la base les a
 * mis à la corbeille, vidée chaque nuit (storage-purge).
 */
export async function discardFeedbackFiles(paths: string[]) {
  if (!paths.length) return;
  try {
    await supabase.storage.from(BUCKET).remove(paths);
  } catch {
    // Rattrapé par la corbeille.
  }
}

/** Retire un média et son fichier. */
export async function removeFeedbackMedia(media: Pick<FeedbackMedia, 'id' | 'path'>) {
  const { error } = await supabase.from('feedback_media').delete().eq('id', media.id);
  if (error) throw new Error(errMsg(error));
  await discardFeedbackFiles([media.path]);
}

/** Ordre d’envoi. */
export function sortMedia(media?: FeedbackMedia[] | null): FeedbackMedia[] {
  return [...(media ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

/**
 * Télécharge un média d’un retour dans le cache pour l’afficher dans l’app. Une version
 * (chemin + date d’envoi) n’est téléchargée qu’une fois ; les vidéos des anciennes versions de
 * l’app gardaient le même chemin en cas de remplacement, d’où la date dans le nom du fichier.
 */
export async function downloadFeedbackMedia(path: string, uploadedAt: string | null): Promise<string> {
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
    throw new Error('Impossible de télécharger le média. Vérifie ta connexion.');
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

export function fmtVideoDuration(ms: number) {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
