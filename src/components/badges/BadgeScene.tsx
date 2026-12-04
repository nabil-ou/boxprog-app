import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useFrame, useThree } from './fiber';
import { loadBadgeAssets, peekBadgeAssets, type BadgeAssets } from './assets';
import { BADGE_HEIGHT, buildBadgeGeometry } from './geometry';
import { getBadge, TIERS, type Tier } from './catalog';

/* ------------------------------------------------------------------ */
/* État du mouvement, partagé entre les gestes (Badge3D) et le rendu.  */
/* ------------------------------------------------------------------ */
export interface BadgeMotion {
  yaw: number; vYaw: number; tYaw: number;
  pitch: number; vPitch: number; tPitch: number;
  dragging: boolean;
  /** ressort plus souple pendant le tour d'entrée */
  intro: boolean;
  /** tour rapide pendant le chargement du palier suivant */
  loading: boolean;
  /**
   * Après le swap : rester en tour rapide encore un moment,
   * sinon le ressort d'intro freine dès que le nouveau badge est visible.
   */
  settleWhenSide: boolean;
  /** yaw au moment où le nouveau mesh devient visible */
  settleFrom: number;
  /** même ressort rapide que `loading`, mais avec une cible (le recto) */
  settling: boolean;
  pop: number; vPop: number;
}

export function createMotion(intro: boolean): BadgeMotion {
  return {
    yaw: intro ? -Math.PI * 2 - 0.4 : 0, vYaw: 0, tYaw: 0,
    pitch: 0, vPitch: 0, tPitch: 0,
    dragging: false, intro, loading: false, settleWhenSide: false, settleFrom: 0, settling: false, pop: 1, vPop: 0,
  };
}

/** Retourne le badge d'un demi-tour (dir = 1 vers la droite, -1 vers la gauche). */
export function flipMotion(m: BadgeMotion, dir: 1 | -1 = 1) {
  m.intro = false;
  m.loading = false;
  m.settleWhenSide = false;
  m.settling = false;
  m.tYaw = Math.round(m.tYaw / Math.PI) * Math.PI + dir * Math.PI;
  m.vYaw += dir * 2.5;
}

/** Tour d'entrée (apparition ou changement de badge), qui se termine sur le recto. */
export function spinInMotion(m: BadgeMotion, turns = 0.85) {
  m.loading = false;
  m.settleWhenSide = false;
  m.settling = false;
  m.tYaw = Math.round(m.yaw / (Math.PI * 2)) * Math.PI * 2;
  m.yaw = m.tYaw - Math.PI * 2 * turns;
  // plus de tours = départ plus rapide, pour que l'entrée dure à peu près pareil
  m.vYaw = 6 * Math.max(1, turns / 0.85); m.intro = true; m.pop = 0.82; m.vPop = 0;
}

/** Tour rapide du badge encore affiché, le temps que le suivant soit prêt. */
export function startLoadingSpin(m: BadgeMotion) {
  m.dragging = false;
  m.intro = false;
  m.loading = true;
  m.settleWhenSide = false;
  m.settling = false;
  m.tPitch = 0;
  m.vPitch = 0;
  m.vYaw = 14;
  m.tYaw = m.yaw + Math.PI * 4;
}

/** Nouveau mesh prêt : on continue le tour jusqu'au profil, puis finishLoadingSpin. */
export function armLoadingSettle(m: BadgeMotion) {
  m.dragging = false;
  m.intro = false;
  m.loading = true;
  m.settleWhenSide = true;
  m.settling = false;
  m.settleFrom = m.yaw;
  m.vYaw = Math.max(Math.abs(m.vYaw), 14);
}

/**
 * Enchaîne vers le recto depuis un angle de profil, avec au moins ~1 tour devant.
 */
export function finishLoadingSpin(m: BadgeMotion) {
  m.loading = false;
  m.settleWhenSide = false;
  m.settling = true;
  m.dragging = false;
  const twoPi = Math.PI * 2;
  m.tYaw = Math.ceil(m.yaw / twoPi + 0.75) * twoPi;
  m.vYaw = Math.max(Math.abs(m.vYaw), 12);
  m.intro = true;
  m.pop = 0.92;
  m.vPop = 0;
}

const spring = (x: number, v: number, target: number, k: number, c: number, dt: number): [number, number] => {
  v += (k * (target - x) - c * v) * dt;
  return [x + v * dt, v];
};

/* ------------------------------------------------------------------ */
/* Le badge lui-même                                                   */
/* ------------------------------------------------------------------ */
function makeMaterials(tier: Tier, map: THREE.Texture, normalMap: THREE.Texture, mr: THREE.Texture) {
  const irid = tier.iridescence
    ? { iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520 }
    : {};
  const front = new THREE.MeshPhysicalMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1,
    clearcoat: 0.4, clearcoatRoughness: 0.2,
    ...(tier.iridescence ? { ...irid, iridescenceMap: mr, iridescence: 0.65 } : {}),
  });
  const back = new THREE.MeshPhysicalMaterial({
    map, normalMap, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1,
    ...(tier.iridescence ? { ...irid, iridescenceMap: mr } : {}),
  });
  const side = new THREE.MeshPhysicalMaterial({ color: tier.metal, metalness: 1, roughness: 0.24, ...irid });
  return { front, back, side };
}

/**
 * Couche d'un badge : rien tant que ses fichiers ne sont pas arrivés, puis le badge d'un coup.
 *
 * Pas de Suspense (ni `use`, ni `useLoader`) dans la scène 3D. Quand un badge suspendu finit
 * de charger, React reprend le rendu de la scène par petits morceaux et rend la main entre deux,
 * avec les contextes de l'app recopiés dans la scène (navigation, thème…) encore posés.
 * React Native et react-three-fiber rangent ces valeurs au même endroit : pendant cette pause,
 * l'app lisait celles de la scène, et la navigation se croyait imbriquée dans une autre
 * (« nested NavigationContainer »). Avec un simple état, la scène se rend d'un seul tenant.
 */
function BadgeLayer({
  id,
  onCommit,
}: {
  id: string;
  onCommit: (id: string, alive: boolean) => void;
}) {
  const [assets, setAssets] = useState<BadgeAssets | null>(() => peekBadgeAssets(id) ?? null);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (assets) return;
    let alive = true;
    loadBadgeAssets(id).then(
      a => { if (alive) setAssets(a); },
      (e: unknown) => { if (alive) setError(e instanceof Error ? e : new Error(String(e))); },
    );
    return () => { alive = false; };
  }, [id, assets]);

  if (error) throw error; // pris par LayerBoundary
  return assets ? <BadgeMesh id={id} assets={assets} onCommit={onCommit} /> : null;
}

function BadgeMesh({
  id,
  assets: { shape, map, normalMap, mr },
  onCommit,
}: {
  id: string;
  assets: BadgeAssets;
  onCommit: (id: string, alive: boolean) => void;
}) {
  const tier = getBadge(id)?.tier ?? TIERS[0];
  const maxAniso = useThree(s => s.gl.capabilities.getMaxAnisotropy());

  const geo = useMemo(() => buildBadgeGeometry(shape), [shape]);
  const mats = useMemo(() => {
    // Textures partagées via le cache de loadBadgeAssets : needsUpdate seulement si un réglage change.
    // Sinon chaque montage renvoie (et redécode) les 3 grandes images au GPU.
    if (map.colorSpace !== THREE.SRGBColorSpace) {
      map.colorSpace = THREE.SRGBColorSpace;
      map.needsUpdate = true;
    }
    const aniso = Math.min(8, maxAniso);
    for (const t of [map, normalMap, mr]) {
      if (t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
    }
    return makeMaterials(tier, map, normalMap, mr);
  }, [tier, map, normalMap, mr, maxAniso]);

  useEffect(() => () => {
    geo.front.dispose(); geo.back.dispose(); geo.side.dispose();
    mats.front.dispose(); mats.back.dispose(); mats.side.dispose();
  }, [geo, mats]);

  useLayoutEffect(() => {
    onCommit(id, true);
    return () => onCommit(id, false);
  }, [id, onCommit]);

  return (
    <group>
      <mesh geometry={geo.front} material={mats.front} />
      <mesh geometry={geo.back} material={mats.back} />
      <mesh geometry={geo.side} material={mats.side} />
    </group>
  );
}

/** Une couche qui échoue (réseau, fichier manquant) ne doit pas emporter toute la scène. */
class LayerBoundary extends React.Component<
  { id: string; onError: (id: string, error: Error) => void; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { this.props.onError(this.props.id, error); }
  render() { return this.state.failed ? null : this.props.children; }
}

/* ------------------------------------------------------------------ */
/* Lumière : environnement « studio » pour les reflets métalliques     */
/* ------------------------------------------------------------------ */
function StudioEnvironment({ intensity = 1.15 }: { intensity?: number }) {
  const gl = useThree(s => s.gl);
  const scene = useThree(s => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.03).texture;
    room.dispose();
    scene.environment = env;
    scene.environmentIntensity = intensity;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene, intensity]);
  return null;
}

function useShadowTexture() {
  return useMemo(() => {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = Math.hypot((x + 0.5) / n - 0.5, (y + 0.5) / n - 0.5) * 2;
      const a = d >= 1 ? 0 : d < 0.45 ? 0.75 - 0.4 * (d / 0.45) * 0.88 : 0.35 * (1 - (d - 0.45) / 0.55) ** 1.5;
      data[(y * n + x) * 4 + 3] = Math.round(a * 255);
    }
    const t = new THREE.DataTexture(data, n, n);
    t.needsUpdate = true;
    return t;
  }, []);
}

/* ------------------------------------------------------------------ */
/* Préparation GPU                                                     */
/* ------------------------------------------------------------------ */
// Sur iOS / Android, react-three-fiber ne décode pas les JPEG au téléchargement : il garde le
// chemin du fichier, et expo-gl décode + envoie l'image au GPU au premier rendu où le badge est
// visible, en même temps que la compilation des shaders. Ce rendu-là bloque : le badge se fige.
// On fait donc ce travail avant de l'afficher, par petites étapes (une texture par image).

interface WarmState { textures: THREE.Texture[]; step: number; done: boolean }

function collectTextures(root: THREE.Object3D): THREE.Texture[] {
  const found = new Set<THREE.Texture>();
  root.traverse(o => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      for (const v of Object.values(m)) {
        if ((v as THREE.Texture | null)?.isTexture) found.add(v as THREE.Texture);
      }
    }
  });
  return [...found];
}

/** Images entre deux étapes de préparation en tâche de fond (badge au repos). */
const IDLE_WARM_EVERY = 4;
/** |sin(yaw)| au-delà duquel le badge est de profil : on change de badge sans que ça se voie. */
const SWAP_EDGE = 0.72;
/** Rotation minimale (rad) de l'ancien badge avant le changement, même si le nouveau est prêt. */
const MIN_SPIN_TRAVEL = 0.9;

/* ------------------------------------------------------------------ */
/* Scène : caméra cadrée, ressorts, flottement, ombre                  */
/* ------------------------------------------------------------------ */
export interface BadgeStageProps {
  /** badge demandé ; l'ancien reste affiché (et tourne) tant que celui-ci n'est pas prêt */
  id: string;
  /** autres badges à préparer pendant que le badge affiché est au repos (ex. les autres paliers) */
  warmIds?: readonly string[];
  motion: React.MutableRefObject<BadgeMotion>;
  reduceMotion?: boolean;
  /** `id` vient d'apparaître à l'écran */
  onReady?: (id: string) => void;
  /** `id` n'a pas pu être chargé */
  onError?: (error: Error) => void;
  onFace?: (face: 'front' | 'back') => void;
}

export function BadgeStage({
  id, warmIds, motion, reduceMotion = false, onReady, onError, onFace,
}: BadgeStageProps) {
  const pivot = useRef<THREE.Group>(null);
  const spinGroup = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const gl = useThree(s => s.gl);
  const camera = useThree(s => s.camera) as THREE.PerspectiveCamera;
  const size = useThree(s => s.size);
  const scene = useThree(s => s.scene);
  const shadowMap = useShadowTexture();
  const face = useRef<'front' | 'back'>('front');
  const onFaceRef = useRef(onFace);
  onFaceRef.current = onFace;
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const committed = useRef(new Set<string>());
  const groups = useRef(new Map<string, THREE.Group>());
  const warm = useRef(new Map<string, WarmState>());
  const failedIds = useRef(new Set<string>());
  const frame = useRef(0);
  /** yaw quand `id` a été demandé, pour garantir un peu de rotation de l'ancien badge */
  const request = useRef<{ id: string; yaw: number } | null>(null);
  /** `id` a changé depuis le dernier onReady (y compris un retour au badge déjà affiché) */
  const announce = useRef(true);
  useLayoutEffect(() => { announce.current = true; }, [id]);
  /**
   * Badge visible. Les autres couches restent montées mais cachées : changer de palier revient
   * à basculer `visible`, sans remonter de mesh, ni recharger les fichiers, ni renvoyer au GPU.
   */
  const [shownId, setShownId] = useState<string | null>(null);
  const shownRef = useRef(shownId);
  /** Badges de `warmIds` montés jusqu'ici, un par un, pendant que le badge est au repos. */
  const [warmMounted, setWarmMounted] = useState<readonly string[]>([]);
  const warmMountedRef = useRef(warmMounted);

  const layerIds = useMemo(() => {
    const keep = new Set(warmIds ?? []);
    return [...new Set([shownId, id, ...warmMounted.filter(w => keep.has(w))])]
      .filter((x): x is string => x != null);
  }, [shownId, id, warmMounted, warmIds]);

  const onCommit = useCallback((meshId: string, alive: boolean) => {
    if (alive) committed.current.add(meshId);
    else {
      committed.current.delete(meshId);
      warm.current.delete(meshId);
    }
  }, []);

  const onLayerError = useCallback((layerId: string, error: Error) => {
    failedIds.current.add(layerId);
    if (layerId === id) onErrorRef.current?.(error);
  }, [id]);

  /** Une étape de préparation GPU ; true quand le badge peut s'afficher sans à-coup. */
  const warmStep = (meshId: string): boolean => {
    const group = groups.current.get(meshId);
    if (!group || !committed.current.has(meshId)) return false;
    let w = warm.current.get(meshId);
    if (!w) {
      w = { textures: collectTextures(group), step: 0, done: false };
      warm.current.set(meshId, w);
    }
    if (w.done) return true;
    if (w.step < w.textures.length) {
      gl.initTexture(w.textures[w.step++]);
      return false;
    }
    // compile() parcourt aussi les objets cachés ; `scene` fournit lumières et environnement.
    gl.compile(group, camera, scene);
    w.done = true;
    return true;
  };

  // cadre le badge (avec la marge du flottement) quelle que soit la taille de la vue
  useLayoutEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fitH = (BADGE_HEIGHT * 1.22) / 2 / t;
    const fitW = (BADGE_HEIGHT * 1.2) / 2 / t / aspect;
    const d = Math.max(fitH, fitW);
    camera.position.set(0, d * 0.07, d);
    camera.lookAt(0, -0.05, 0);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  useFrame((state, delta) => {
    const m = motion.current;
    const dt = Math.min(delta, 1 / 30);
    const time = state.clock.elapsedTime;
    if (m.loading && !m.dragging) {
      // Garde une avance constante : le badge tourne vite sans s'arrêter sur une face.
      m.tYaw = m.yaw + Math.PI * 2;
      m.vYaw = Math.max(m.vYaw, 12);
      m.tPitch = 0;
      // Après le changement : garder le tour rapide un moment, puis viser le recto.
      if (m.settleWhenSide && m.yaw - m.settleFrom > Math.PI * 0.85) finishLoadingSpin(m);
    }
    const fastSpin = m.loading || m.settling;
    if (!m.dragging) {
      [m.yaw, m.vYaw] = spring(
        m.yaw, m.vYaw, m.tYaw,
        fastSpin ? 18 : m.intro ? 22 : 70,
        fastSpin ? 4 : m.intro ? 7 : 10.5,
        dt,
      );
      [m.pitch, m.vPitch] = spring(m.pitch, m.vPitch, m.tPitch, 60, 11, dt);
      if (m.intro && Math.abs(m.yaw - m.tYaw) < 0.02) m.intro = false;
      if (m.settling && Math.abs(m.tYaw - m.yaw) < 0.35) m.settling = false;
    }
    [m.pop, m.vPop] = spring(m.pop, m.vPop, 1, 120, 12, dt);

    const bob = reduceMotion || fastSpin ? 0 : Math.sin(time * 1.3) * 0.045;
    const sway = reduceMotion || m.dragging || fastSpin ? 0 : Math.sin(time * 0.7) * 0.06;
    const edge = Math.abs(Math.sin(m.yaw));
    const lift = bob + edge * 0.06;
    if (spinGroup.current) {
      spinGroup.current.rotation.set(m.pitch, m.yaw + sway, reduceMotion ? 0 : Math.sin(time * 0.9) * 0.012);
      spinGroup.current.scale.setScalar(m.pop);
    }
    pivot.current?.position.set(0, lift, edge * 0.35);
    scene.environmentRotation.y = 0.9 + (reduceMotion ? 0 : Math.sin(time * 0.22) * 0.45);
    if (shadow.current) {
      shadow.current.scale.set(2.3 * (0.25 + 0.75 * Math.abs(Math.cos(m.yaw))) * (1 - lift * 0.8) * m.pop, 0.75 * (1 - lift * 0.8), 1);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.85 - lift * 2;
    }
    const f = Math.cos(m.yaw) >= 0 ? 'front' : 'back';
    if (f !== face.current) { face.current = f; onFaceRef.current?.(f); }

    // Badge demandé : préparé pas à pas pendant que l'ancien tourne, puis affiché de profil.
    if (shownRef.current !== id) {
      if (request.current?.id !== id) request.current = { id, yaw: m.yaw };
      if (!warmStep(id)) return;
      const first = shownRef.current === null;
      const hidden = first || !m.loading || (
        edge > SWAP_EDGE && Math.abs(m.yaw - request.current.yaw) > MIN_SPIN_TRAVEL
      );
      if (!hidden) return;
      shownRef.current = id;
      setShownId(id);
      announce.current = false;
      onReadyRef.current?.(id);
      return;
    }
    if (announce.current) {
      // retour au badge encore affiché avant la fin du changement : pas de bascule à faire
      announce.current = false;
      onReadyRef.current?.(id);
    }

    // Au repos : prépare les autres badges un par un (petit coût, réparti dans le temps).
    if (fastSpin || m.intro || m.dragging || ++frame.current % IDLE_WARM_EVERY !== 0) return;
    const next = (warmIds ?? []).find(w => !failedIds.current.has(w) && !warm.current.get(w)?.done);
    if (!next) return;
    if (!warmMountedRef.current.includes(next)) {
      warmMountedRef.current = [...warmMountedRef.current, next];
      setWarmMounted(warmMountedRef.current);
      return;
    }
    warmStep(next);
  });

  return (
    <>
      <StudioEnvironment />
      <directionalLight position={[-3, 4, 5]} intensity={1.6} color="#fff0dd" />
      <directionalLight position={[4, 1.5, -3]} intensity={1.4} color="#9db6ff" />
      <group ref={pivot}>
        <group ref={spinGroup}>
          {layerIds.map(layerId => (
            <LayerBoundary key={layerId} id={layerId} onError={onLayerError}>
              <group
                visible={layerId === shownId}
                ref={g => {
                  if (g) groups.current.set(layerId, g);
                  else groups.current.delete(layerId);
                }}
              >
                <BadgeLayer id={layerId} onCommit={onCommit} />
              </group>
            </LayerBoundary>
          ))}
        </group>
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[0, -BADGE_HEIGHT / 2 - 0.38, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowMap} transparent depthWrite={false} color="black" />
      </mesh>
    </>
  );
}
