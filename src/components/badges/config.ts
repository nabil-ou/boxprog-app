/**
 * Où l'app va chercher les fichiers des badges.
 * Par défaut : le bucket public « badges » de ton projet Supabase
 *   https://<ref>.supabase.co/storage/v1/object/public/badges/<id>_<fichier>
 */
export const BADGES_BUCKET = 'badges';

/**
 * À incrémenter si tu remplaces des fichiers déjà en ligne (évite les vieux caches).
 * v2 : expo-asset garde sur le disque une réponse d'erreur comme si c'était l'image (fichier
 * demandé avant son envoi) ; changer d'URL force un nouveau téléchargement.
 */
export const BADGES_ASSETS_VERSION = 2;

const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
let baseUrl = `${supabaseUrl}/storage/v1/object/public/${BADGES_BUCKET}`;

/** Pour pointer ailleurs (autre bucket, CDN, serveur local en dev). */
export function setBadgesBaseUrl(url: string) {
  baseUrl = url.replace(/\/$/, '');
}

export type BadgeFile = 'shape.json' | 'color.jpg' | 'normal.jpg' | 'mr.jpg' | 'thumb.png' | 'thumb_locked.png';

export function badgeFileUrl(id: string, file: BadgeFile): string {
  if (__DEV__ && !supabaseUrl && baseUrl.startsWith('/storage')) {
    console.warn('[badges] EXPO_PUBLIC_SUPABASE_URL manquant : appelle setBadgesBaseUrl() ou définis la variable.');
  }
  return `${baseUrl}/${id}_${file}?v=${BADGES_ASSETS_VERSION}`;
}
