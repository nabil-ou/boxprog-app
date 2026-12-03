import * as THREE from 'three';
import { useLoader } from './fiber';
import { badgeFileUrl } from './config';
import type { BadgeShape } from './geometry';

const shapes = new Map<string, Promise<BadgeShape>>();

/** Contour du badge (mis en cache ; une promesse stable par id, utilisable avec React.use). */
export function loadBadgeShape(id: string): Promise<BadgeShape> {
  let p = shapes.get(id);
  if (!p) {
    p = fetch(badgeFileUrl(id, 'shape.json')).then(r => {
      if (!r.ok) throw new Error(`[badges] ${id} : contour introuvable (HTTP ${r.status})`);
      return r.json() as Promise<BadgeShape>;
    });
    p.catch(() => shapes.delete(id)); // autorise un nouvel essai
    shapes.set(id, p);
  }
  return p;
}

/** [couleur, relief, métal/rugosité] : 3 atlas recto + verso. */
export const badgeTextureUrls = (id: string): string[] => [
  badgeFileUrl(id, 'color.jpg'),
  badgeFileUrl(id, 'normal.jpg'),
  badgeFileUrl(id, 'mr.jpg'),
];

/**
 * Télécharge un badge à l'avance (ex. les 4 niveaux du mouvement affiché).
 * Les textures ne sont demandées qu'une fois le contour reçu : expo-asset, qui les télécharge
 * pour react-three-fiber, ne vérifie pas le code HTTP et garderait sur le disque, pour toujours,
 * la réponse d'erreur d'un fichier pas encore en ligne à la place de l'image.
 */
export function preloadBadge(id: string) {
  loadBadgeShape(id)
    .then(() => useLoader.preload(THREE.TextureLoader, badgeTextureUrls(id)))
    .catch(() => {});
}
