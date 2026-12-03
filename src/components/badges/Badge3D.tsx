import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, PanResponder, Platform, StyleSheet, View,
  type GestureResponderEvent, type LayoutChangeEvent, type PanResponderGestureState, type StyleProp, type ViewStyle,
} from 'react-native';
import * as THREE from 'three';
import { Canvas, snapshotCanvas } from './fiber';
import {
  BadgeStage,
  armLoadingSettle,
  createMotion,
  flipMotion,
  spinInMotion,
  startLoadingSpin,
  type BadgeMotion,
} from './BadgeScene';
import { getBadge } from './catalog';
import { BadgeThumb } from './BadgeThumb';

export type BadgeFace = 'front' | 'back';

export interface Badge3DProps {
  /** id du badge, ex. "ring-dip-gold" (voir catalog.ts) */
  id: string;
  /** hauteur de la vue en points (la largeur suit `style`, pleine largeur par défaut) */
  height?: number;
  style?: StyleProp<ViewStyle>;
  /** gestes actifs (tap pour retourner, glisser pour tourner) — true par défaut */
  interactive?: boolean;
  /** petit tour d'entrée à l'apparition et à chaque changement de badge — true par défaut */
  intro?: boolean;
  /** nombre de tours du tour d'entrée (0.85 par défaut ; plus pour une apparition spectaculaire) */
  introTurns?: number;
  onFlip?: (face: BadgeFace) => void;
  /** un badge vient d'apparaître (premier affichage, ou nouveau badge au milieu du tour) */
  onShown?: (id: string) => void;
  onError?: (error: Error) => void;
  /** affiché pendant le premier chargement (par défaut : un indicateur discret) */
  loader?: React.ReactNode;
  /**
   * Badges vers lesquels on risque de passer (ex. les autres paliers) : téléchargés et préparés
   * sur le GPU pendant que le badge affiché est au repos, pour un changement sans à-coup.
   */
  warmIds?: readonly string[];
}

export interface Badge3DHandle {
  flip: (direction?: 1 | -1) => void;
  /** revient sur le recto */
  showFront: () => void;
  /** image PNG (fond transparent) du trophée tel qu'il est affiché ; null si indisponible */
  snapshot: () => Promise<string | null>;
}

const TAP_MAX_DISTANCE = 6;

/** Seuls réglages de pixelStorei que gère expo-gl : UNPACK_FLIP_Y_WEBGL et UNPACK_ALIGNMENT. */
const EXGL_PIXEL_STORE = new Set([0x9240, 0x0cf5]);

/**
 * expo-gl ignore les autres réglages de pixelStorei (ceux que three envoie, à leur valeur par
 * défaut) mais affiche « EXGL: gl.pixelStorei() doesn't support this parameter yet! » à chaque
 * fois. On ne lui transmet que ceux qu'il gère : même rendu, sans le message.
 */
function quietPixelStorei(ctx: WebGLRenderingContext | WebGL2RenderingContext) {
  const original = ctx.pixelStorei.bind(ctx);
  try {
    ctx.pixelStorei = (pname: number, param: number | boolean) => {
      if (EXGL_PIXEL_STORE.has(pname)) original(pname, param as number);
    };
  } catch {
    /* contexte non modifiable : on garde le comportement d'origine */
  }
}
const TAP_MAX_MS = 400;

/**
 * Badge 3D qu'on peut retourner : tap = demi-tour (du côté touché), glisser = rotation libre,
 * lancer = se retourne tout seul, relâcher = se recale sur la face la plus proche.
 *
 * Changement de palier : le badge actuel tourne vite pendant le chargement, puis le nouveau
 * arrive aussi en tournant — pas de flash de vignette 2D.
 */
export const Badge3D = forwardRef<Badge3DHandle, Badge3DProps>(function Badge3D(
  {
    id, height = 340, style, interactive = true, intro = true, introTurns, onFlip, onShown, onError, loader,
    warmIds,
  },
  ref,
) {
  const motion = useRef<BadgeMotion>(createMotion(false));
  const renderer = useRef<THREE.WebGLRenderer | null>(null);
  const width = useRef(1);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<Error | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  /** le prochain onReady est l'arrivée d'un nouveau badge (pas la première apparition) */
  const pendingSpinIn = useRef(false);
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onShownRef = useRef(onShown);
  onShownRef.current = onShown;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // Changement de badge : l'actuel tourne vite pendant que la scène prépare le suivant
  // (téléchargement + GPU), puis la scène le remplace de profil et appelle handleReady.
  const lastId = useRef(id);
  useEffect(() => {
    if (id === lastId.current) return;
    lastId.current = id;
    if (!ready || reduceMotion) return;
    startLoadingSpin(motion.current);
    pendingSpinIn.current = true;
  }, [id, ready, reduceMotion]);

  const handleReady = useCallback((shownId: string) => {
    onShownRef.current?.(shownId);
    const m = motion.current;
    if (pendingSpinIn.current) {
      pendingSpinIn.current = false;
      // Le nouveau badge arrive en plein tour : on garde l'élan, puis il se pose sur le recto.
      if (!reduceMotion) armLoadingSettle(m);
      else { m.loading = false; m.settleWhenSide = false; m.settling = false; }
    } else if (intro && !ready && !reduceMotion) {
      spinInMotion(m, introTurns);
    } else {
      m.loading = false;
    }
    setReady(true);
  }, [intro, introTurns, ready, reduceMotion]);

  const handleError = useCallback((error: Error) => {
    const m = motion.current;
    m.loading = false; m.settleWhenSide = false; m.settling = false;
    pendingSpinIn.current = false;
    setFailed(error);
    onErrorRef.current?.(error);
  }, []);

  useImperativeHandle(ref, () => ({
    flip: (direction = 1) => flipMotion(motion.current, direction),
    snapshot: async () => (renderer.current ? snapshotCanvas(renderer.current) : null),
    showFront: () => {
      const m = motion.current;
      m.intro = false;
      m.loading = false;
      m.settleWhenSide = false;
      m.settling = false;
      m.tYaw = Math.round(m.yaw / (Math.PI * 2)) * Math.PI * 2;
    },
  }), []);

  const pan = useMemo(() => {
    let last = { dx: 0, dy: 0 };
    let start = 0;
    const canDrag = () => interactiveRef.current && !motion.current.loading;
    const release = (e: GestureResponderEvent | null, g: PanResponderGestureState) => {
      const m = motion.current;
      m.dragging = false;
      const isTap = e && Math.hypot(g.dx, g.dy) < TAP_MAX_DISTANCE && Date.now() - start < TAP_MAX_MS;
      if (isTap) {
        m.tYaw = Math.round(m.yaw / Math.PI) * Math.PI;
        flipMotion(m, e.nativeEvent.locationX > width.current / 2 ? 1 : -1);
        return;
      }
      const k = 5 / Math.min(width.current, 900);
      const vYaw = g.vx * 1000 * k; // px/ms → rad/s
      m.vYaw = vYaw;
      m.vPitch = g.vy * 1000 * k * 0.6;
      m.tYaw = Math.round((m.yaw + vYaw * 0.22) / Math.PI) * Math.PI;
      m.tPitch = 0;
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => canDrag(),
      onMoveShouldSetPanResponder: () => canDrag(),
      onPanResponderGrant: () => {
        const m = motion.current;
        m.dragging = true; m.intro = false; m.loading = false; m.settling = false;
        last = { dx: 0, dy: 0 }; start = Date.now();
      },
      onPanResponderMove: (_e, g) => {
        const m = motion.current;
        const k = 5 / Math.min(width.current, 900);
        m.yaw += (g.dx - last.dx) * k;
        m.pitch = THREE.MathUtils.clamp(m.pitch + (g.dy - last.dy) * k * 0.6, -0.55, 0.55);
        last = { dx: g.dx, dy: g.dy };
      },
      onPanResponderRelease: (e, g) => release(e, g),
      onPanResponderTerminate: (_e, g) => release(null, g),
      // laisse un ScrollView parent reprendre un geste clairement vertical
      onPanResponderTerminationRequest: (_e, g) => Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
    });
  }, []);

  const name = getBadge(id)?.name ?? id;

  if (failed) {
    // repli 2D si le modèle 3D ne se charge pas (réseau, fichier manquant…)
    return (
      <View style={[styles.root, { height }, style, styles.center]}>
        <BadgeThumb id={id} size={Math.min(height * 0.8, 260)} />
      </View>
    );
  }

  return (
    <View
      style={[styles.root, { height }, style]}
      onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; }}
      accessible
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityHint="Touchez deux fois pour retourner le trophée"
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => flipMotion(motion.current, 1)}
      {...pan.panHandlers}
    >
      {/* le Canvas ne reçoit pas les touches : c'est cette vue qui gère les gestes */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <CanvasErrorBoundary onError={handleError}>
          <Canvas
            camera={{ fov: 28, near: 0.1, far: 50, position: [0, 0.5, 7] }}
            onCreated={({ gl }) => {
              renderer.current = gl;
              gl.toneMapping = THREE.NeutralToneMapping;
              gl.toneMappingExposure = 1.05;
              gl.setClearColor(0x000000, 0);
              // expo-gl n'a pas WEBGL_lose_context : au démontage, react-three-fiber appelle
              // forceContextLoss() et three avertit pour rien (expo-gl libère déjà le contexte).
              if (Platform.OS !== 'web') {
                gl.forceContextLoss = () => {};
                quietPixelStorei(gl.getContext());
              }
            }}
          >
            <BadgeStage
              id={id}
              warmIds={warmIds}
              motion={motion}
              reduceMotion={reduceMotion}
              onReady={handleReady}
              onError={handleError}
              onFace={onFlip}
            />
          </Canvas>
        </CanvasErrorBoundary>
      </View>
      {!ready && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
          {loader ?? <ActivityIndicator color="rgba(255,255,255,0.6)" />}
        </View>
      )}
    </View>
  );
});

class CanvasErrorBoundary extends React.Component<
  { onError: (e: Error) => void; children: React.ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch(error: Error) { this.props.onError(error); }
  render() { return this.state.error ? null : this.props.children; }
}

const styles = StyleSheet.create({
  root: { width: '100%', overflow: 'visible' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
