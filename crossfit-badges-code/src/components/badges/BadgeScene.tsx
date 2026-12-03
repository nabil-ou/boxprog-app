import React, { Suspense, use, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useFrame, useLoader, useThree } from './fiber';
import { badgeTextureUrls, loadBadgeShape } from './assets';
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
  pop: number; vPop: number;
}

export function createMotion(intro: boolean): BadgeMotion {
  return { yaw: intro ? -Math.PI * 2 - 0.4 : 0, vYaw: 0, tYaw: 0, pitch: 0, vPitch: 0, tPitch: 0, dragging: false, intro, pop: 1, vPop: 0 };
}

/** Retourne le badge d'un demi-tour (dir = 1 vers la droite, -1 vers la gauche). */
export function flipMotion(m: BadgeMotion, dir: 1 | -1 = 1) {
  m.intro = false;
  m.tYaw = Math.round(m.tYaw / Math.PI) * Math.PI + dir * Math.PI;
  m.vYaw += dir * 2.5;
}

/** Petit tour d'entrée (apparition ou changement de badge), qui se termine sur le recto. */
export function spinInMotion(m: BadgeMotion) {
  m.tYaw = Math.round(m.yaw / (Math.PI * 2)) * Math.PI * 2;
  m.yaw = m.tYaw - Math.PI * 2 * 0.85;
  m.vYaw = 6; m.intro = true; m.pop = 0.82; m.vPop = 0;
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

function BadgeMesh({ id, onReady }: { id: string; onReady?: () => void }) {
  const tier = getBadge(id)?.tier ?? TIERS[0];
  const shape = use(loadBadgeShape(id));
  const [map, normalMap, mr] = useLoader(THREE.TextureLoader, badgeTextureUrls(id));
  const maxAniso = useThree(s => s.gl.capabilities.getMaxAnisotropy());

  const geo = useMemo(() => buildBadgeGeometry(shape), [shape]);
  const mats = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    for (const t of [map, normalMap, mr]) { t.anisotropy = Math.min(8, maxAniso); t.needsUpdate = true; }
    return makeMaterials(tier, map, normalMap, mr);
  }, [tier, map, normalMap, mr, maxAniso]);

  useEffect(() => () => {
    geo.front.dispose(); geo.back.dispose(); geo.side.dispose();
    mats.front.dispose(); mats.back.dispose(); mats.side.dispose();
  }, [geo, mats]);

  useLayoutEffect(() => { onReady?.(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <group>
      <mesh geometry={geo.front} material={mats.front} />
      <mesh geometry={geo.back} material={mats.back} />
      <mesh geometry={geo.side} material={mats.side} />
    </group>
  );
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
/* Scène : caméra cadrée, ressorts, flottement, ombre                  */
/* ------------------------------------------------------------------ */
export interface BadgeStageProps {
  id: string;
  motion: React.MutableRefObject<BadgeMotion>;
  reduceMotion?: boolean;
  onReady?: () => void;
  onFace?: (face: 'front' | 'back') => void;
}

export function BadgeStage({ id, motion, reduceMotion = false, onReady, onFace }: BadgeStageProps) {
  const pivot = useRef<THREE.Group>(null);
  const spinGroup = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const camera = useThree(s => s.camera) as THREE.PerspectiveCamera;
  const size = useThree(s => s.size);
  const scene = useThree(s => s.scene);
  const shadowMap = useShadowTexture();
  const face = useRef<'front' | 'back'>('front');
  const onFaceRef = useRef(onFace);
  onFaceRef.current = onFace;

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
    if (!m.dragging) {
      [m.yaw, m.vYaw] = spring(m.yaw, m.vYaw, m.tYaw, m.intro ? 22 : 70, m.intro ? 7 : 10.5, dt);
      [m.pitch, m.vPitch] = spring(m.pitch, m.vPitch, m.tPitch, 60, 11, dt);
      if (m.intro && Math.abs(m.yaw - m.tYaw) < 0.02) m.intro = false;
    }
    [m.pop, m.vPop] = spring(m.pop, m.vPop, 1, 120, 12, dt);

    const bob = reduceMotion ? 0 : Math.sin(time * 1.3) * 0.045;
    const sway = reduceMotion || m.dragging ? 0 : Math.sin(time * 0.7) * 0.06;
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
  });

  return (
    <>
      <StudioEnvironment />
      <directionalLight position={[-3, 4, 5]} intensity={1.6} color="#fff0dd" />
      <directionalLight position={[4, 1.5, -3]} intensity={1.4} color="#9db6ff" />
      <group ref={pivot}>
        <group ref={spinGroup}>
          <Suspense fallback={null}>
            <BadgeMesh key={id} id={id} onReady={onReady} />
          </Suspense>
        </group>
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[0, -BADGE_HEIGHT / 2 - 0.38, 0]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={shadowMap} transparent depthWrite={false} color="black" />
      </mesh>
    </>
  );
}
