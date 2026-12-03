import { File, Paths } from 'expo-file-system';
import { Platform, Share } from 'react-native';

import { badgeFileUrl } from '@/components/badges/config';

/** Vignette 2D du trophée en cache local (téléchargée une fois). */
async function thumbFile(artId: string): Promise<string> {
  const file = new File(Paths.cache, `trophee-${artId}.png`);
  if (!file.exists) {
    await File.downloadFileAsync(badgeFileUrl(artId, 'thumb.png'), file, { idempotent: true });
  }
  return file.uri;
}

/**
 * Partage un trophée : le message, plus une image du trophée.
 * Image : capture du rendu 3D si possible, sinon la vignette 2D.
 * Android : le partage natif de React Native n'envoie que le texte.
 */
export async function shareTrophy({
  message,
  artId,
  snapshot,
}: {
  message: string;
  /** id du visuel (ex. « ring-dip-gold ») ; null pour un trophée sans image */
  artId: string | null;
  /** capture du trophée 3D affiché (Badge3DHandle.snapshot) */
  snapshot?: () => Promise<string | null>;
}): Promise<void> {
  let url: string | null = null;
  if (Platform.OS === 'ios') {
    url = (await snapshot?.().catch(() => null)) ?? null;
    if (!url && artId) url = await thumbFile(artId).catch(() => null);
  }
  try {
    await Share.share(url ? { message, url } : { message });
  } catch {
    /* partage annulé */
  }
}
