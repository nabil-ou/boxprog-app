import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, PanResponder, StyleSheet, View,
  type GestureResponderEvent, type LayoutChangeEvent, type PanResponderGestureState, type StyleProp, type ViewStyle,
} from 'react-native';
import * as THREE from 'three';
import { Canvas } from './fiber';
import { BadgeStage, createMotion, flipMotion, spinInMotion, type BadgeMotion } from './BadgeScene';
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
  onFlip?: (face: BadgeFace) => void;
  onError?: (error: Error) => void;
  /** affiché pendant le téléchargement (par défaut : un indicateur discret) */
  loader?: React.ReactNode;
}

export interface Badge3DHandle {
  flip: (direction?: 1 | -1) => void;
  /** revient sur le recto */
  showFront: () => void;
}

const TAP_MAX_DISTANCE = 6;
const TAP_MAX_MS = 400;

/**
 * Badge 3D qu'on peut retourner : tap = demi-tour (du côté touché), glisser = rotation libre,
 * lancer = se retourne tout seul, relâcher = se recale sur la face la plus proche.
 */
export const Badge3D = forwardRef<Badge3DHandle, Badge3DProps>(function Badge3D(
  { id, height = 340, style, interactive = true, intro = true, onFlip, onError, loader },
  ref,
) {
  const motion = useRef<BadgeMotion>(createMotion(false));
  const width = useRef(1);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<Error | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const interactiveRef = useRef(interactive);
  interactiveRef.current = interactive;

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  // nouveau badge : on réaffiche le chargement (état dérivé, pas d'effet pour éviter une course avec onReady)
  const [shownId, setShownId] = useState(id);
  if (shownId !== id) { setShownId(id); setReady(false); setFailed(null); }

  const handleReady = useCallback(() => {
    setReady(true);
    if (intro && !reduceMotion) spinInMotion(motion.current);
  }, [intro, reduceMotion]);

  useImperativeHandle(ref, () => ({
    flip: (direction = 1) => flipMotion(motion.current, direction),
    showFront: () => {
      const m = motion.current;
      m.intro = false;
      m.tYaw = Math.round(m.yaw / (Math.PI * 2)) * Math.PI * 2;
    },
  }), []);

  const pan = useMemo(() => {
    let last = { dx: 0, dy: 0 };
    let start = 0;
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
      onStartShouldSetPanResponder: () => interactiveRef.current,
      onMoveShouldSetPanResponder: () => interactiveRef.current,
      onPanResponderGrant: () => {
        const m = motion.current;
        m.dragging = true; m.intro = false;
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
      accessibilityHint="Touchez deux fois pour retourner le badge"
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => flipMotion(motion.current, 1)}
      {...pan.panHandlers}
    >
      {/* le Canvas ne reçoit pas les touches : c'est cette vue qui gère les gestes */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <CanvasErrorBoundary onError={err => { setFailed(err); onError?.(err); }}>
          <Canvas
            camera={{ fov: 28, near: 0.1, far: 50, position: [0, 0.5, 7] }}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.NeutralToneMapping;
              gl.toneMappingExposure = 1.05;
              gl.setClearColor(0x000000, 0);
            }}
          >
            <BadgeStage id={id} motion={motion} reduceMotion={reduceMotion} onReady={handleReady} onFace={onFlip} />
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
