import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Contenu de <id>_shape.json. */
export interface BadgeShape {
  /** largeur / hauteur du badge */
  aspect: number;
  /** contours (u, v dans [0, 1], v vers le haut), un par morceau du badge */
  pieces: [number, number][][];
  /** disposition de l'atlas : [recto | marge | verso] */
  atlas: { faceWidth: number; gap: number; width: number; height: number };
}

export const BADGE_HEIGHT = 2.2;
const DEPTH = 0.075;
const BEVEL_THICKNESS = 0.034;
const BEVEL_SIZE = 0.022;

export interface BadgeGeometry {
  front: THREE.BufferGeometry;
  back: THREE.BufferGeometry;
  side: THREE.BufferGeometry;
  width: number;
}

/** Extrude le contour du badge : recto et verso texturés depuis l'atlas, tranche lisse en métal. */
export function buildBadgeGeometry(shape: BadgeShape): BadgeGeometry {
  const H = BADGE_HEIGHT;
  const W = shape.aspect * H;
  const shapes = shape.pieces.map(
    piece => new THREE.Shape(piece.map(([u, v]) => new THREE.Vector2((u - 0.5) * W, (v - 0.5) * H))),
  );
  const ex = new THREE.ExtrudeGeometry(shapes, {
    depth: DEPTH,
    steps: 1,
    curveSegments: 1,
    bevelEnabled: true,
    bevelThickness: BEVEL_THICKNESS,
    bevelSize: BEVEL_SIZE,
    bevelSegments: 5,
  });
  ex.translate(0, 0, -DEPTH / 2);

  const p = ex.getAttribute('position').array as ArrayLike<number>;
  const front: number[] = [];
  const back: number[] = [];
  const side: number[] = [];
  for (const g of ex.groups) {
    for (let t = g.start; t < g.start + g.count; t += 3) {
      const dst = g.materialIndex === 1 ? side : p[t * 3 + 2] > 0 ? front : back;
      for (let k = 0; k < 9; k++) dst.push(p[t * 3 + k]);
    }
  }
  ex.dispose();

  const { faceWidth, gap, width: atlasWidth } = shape.atlas;
  const cap = (arr: number[], nz: number, isBack: boolean) => {
    const n = arr.length / 3;
    const normal = new Float32Array(arr.length);
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      normal[i * 3 + 2] = nz;
      const u = arr[i * 3] / W + 0.5;
      // verso : miroir horizontal pour que la gravure se lise une fois le badge retourné
      uv[i * 2] = isBack ? (faceWidth + gap + (1 - u) * faceWidth) / atlasWidth : (u * faceWidth) / atlasWidth;
      uv[i * 2 + 1] = arr[i * 3 + 1] / H + 0.5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  };

  let sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(side, 3));
  sideGeo = mergeVertices(sideGeo, 1e-4);
  sideGeo.computeVertexNormals();

  return { front: cap(front, 1, false), back: cap(back, -1, true), side: sideGeo, width: W };
}
