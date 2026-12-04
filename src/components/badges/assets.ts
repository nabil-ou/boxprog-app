import * as THREE from 'three';
// Sur iOS / Android, react-three-fiber remplace au chargement TextureLoader par une version
// qui passe par expo-asset et expo-gl : on l'importe avant de créer le moindre loader.
import './fiber';
import { badgeFileUrl } from './config';
import type { BadgeShape } from './geometry';

const shapes = new Map<string, Promise<BadgeShape>>();

/** Contour du badge (mis en cache ; une promesse stable par id). */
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

/** Tout ce qu'il faut pour dessiner un badge. */
export interface BadgeAssets {
  shape: BadgeShape;
  map: THREE.Texture;
  normalMap: THREE.Texture;
  mr: THREE.Texture;
}

const textureLoader = new THREE.TextureLoader();
const loaded = new Map<string, BadgeAssets>();
const pending = new Map<string, Promise<BadgeAssets>>();

/** Badge déjà téléchargé (contour et textures), sinon undefined. */
export function peekBadgeAssets(id: string): BadgeAssets | undefined {
  return loaded.get(id);
}

/**
 * Contour puis textures d'un badge, mis en cache pour la session (textures partagées entre
 * les affichages). Les textures ne sont demandées qu'une fois le contour reçu : expo-asset,
 * qui les télécharge, ne vérifie pas le code HTTP et garderait sur le disque, pour toujours,
 * la réponse d'erreur d'un fichier pas encore en ligne à la place de l'image.
 *
 * Chargé hors de la scène 3D, et pas avec Suspense : voir BadgeLayer dans BadgeScene.tsx.
 */
export function loadBadgeAssets(id: string): Promise<BadgeAssets> {
  let p = pending.get(id);
  if (!p) {
    p = loadBadgeShape(id).then(async shape => {
      const [map, normalMap, mr] = await Promise.all(
        badgeTextureUrls(id).map(url =>
          textureLoader.loadAsync(url).catch((e: unknown) => {
            throw new Error(`[badges] ${id} : texture introuvable (${url}) ${e instanceof Error ? e.message : ''}`);
          }),
        ),
      );
      const assets: BadgeAssets = { shape, map, normalMap, mr };
      loaded.set(id, assets);
      return assets;
    });
    p.catch(() => pending.delete(id)); // autorise un nouvel essai
    pending.set(id, p);
  }
  return p;
}

/** Télécharge un badge à l'avance (ex. les 4 niveaux du mouvement affiché). */
export function preloadBadge(id: string) {
  loadBadgeAssets(id).catch(() => {});
}
