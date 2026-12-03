import React from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';
import { badgeFileUrl } from './config';
import { getBadge } from './catalog';

export interface BadgeThumbProps {
  id: string;
  /** côté en points (images de 256 px : net jusqu'à ~85 pt en @3x) */
  size?: number;
  /** version grisée pour un badge pas encore débloqué */
  locked?: boolean;
  style?: StyleProp<ImageStyle>;
}

/** Vignette 2D détourée, légère : à utiliser dans les listes et grilles (pas de 3D). */
export function BadgeThumb({ id, size = 64, locked = false, style }: BadgeThumbProps) {
  const name = getBadge(id)?.name ?? id;
  return (
    <Image
      source={{ uri: badgeFileUrl(id, locked ? 'thumb_locked.png' : 'thumb.png') }}
      style={[{ width: size, height: size }, style]}
      resizeMode="contain"
      accessibilityLabel={locked ? `${name} (verrouillé)` : name}
    />
  );
}
