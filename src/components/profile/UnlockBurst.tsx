import * as Haptics from 'expo-haptics';
import { useEffect, useId, useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  cancelAnimation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { tierLook } from '@/components/profile/badgeTierLook';
import { TierHalo } from '@/components/profile/TierHalo';
import { mix } from '@/lib/theme';

/** Timeline (ms) : charge → explosion → trophée qui arrive en tournant → textes → actions. */
export const UNLOCK_CHARGE_MS = 950;
export const UNLOCK_BURST_MS = 520;
export const UNLOCK_BADGE_DELAY_MS = UNLOCK_CHARGE_MS + 40;
export const UNLOCK_COPY_DELAY_MS = UNLOCK_BADGE_DELAY_MS + 620;
export const UNLOCK_ACTIONS_DELAY_MS = UNLOCK_BADGE_DELAY_MS + 1250;
/** Le trophée se pose sur son recto (fin de son tour d'entrée). */
export const UNLOCK_LAND_MS = UNLOCK_BADGE_DELAY_MS + 1000;

const { Light, Medium, Heavy, Soft, Rigid } = Haptics.ImpactFeedbackStyle;

/** Battements de la charge : de plus en plus rapprochés et forts. Chacun fait aussi pulser la lumière. */
const CHARGE_BEATS: { at: number; style: Haptics.ImpactFeedbackStyle }[] = [
  { at: 0, style: Light },
  { at: 380, style: Light },
  { at: 640, style: Medium },
  { at: 800, style: Medium },
  { at: 890, style: Rigid },
];
/** Secousses après l'explosion, qui s'éteignent (décalages depuis le flash). */
const RUMBLE: { at: number; style: Haptics.ImpactFeedbackStyle }[] = [
  { at: 70, style: Rigid },
  { at: 150, style: Medium },
  { at: 260, style: Soft },
  { at: 390, style: Soft },
];

const SIZE = 340;
const CX = SIZE / 2;
const CY = SIZE / 2;
const HALO_SIZE = 440;
const FLASH_SIZE = 760;
const FLARE_LENGTH = 640;
const RAY_COUNT = 16;
const SPARK_COUNT = 22;
const GLITTER_COUNT = 16;
const GATHER_COUNT = 14;
const SPARKS_MS = 1150;
const GLITTER_MS = 1800;

const AnimatedLine = Animated.createAnimatedComponent(Line);

function impact(style: Haptics.ImpactFeedbackStyle) {
  void Haptics.impactAsync(style).catch(() => undefined);
}

/** Pseudo-aléatoire stable (même dessin à chaque rendu). */
function rand(i: number, k: number): number {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Rayons qui convergent (charge) puis jaillissent (explosion). */
function Ray({
  index,
  color,
  charge,
  burst,
}: {
  index: number;
  color: string;
  charge: SharedValue<number>;
  burst: SharedValue<number>;
}) {
  const angle = (index / RAY_COUNT) * Math.PI * 2 - Math.PI / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const long = index % 2 === 0;

  const animatedProps = useAnimatedProps(() => {
    const c = charge.value;
    const b = burst.value;

    if (b < 0.02) {
      const outer = interpolate(c, [0, 1], [158, 54]);
      const inner = interpolate(c, [0, 1], [124, 30]);
      return {
        x1: CX + cos * inner,
        y1: CY + sin * inner,
        x2: CX + cos * outer,
        y2: CY + sin * outer,
        opacity: interpolate(c, [0, 0.2, 1], [0, 0.5, 0.95]),
        strokeWidth: interpolate(c, [0, 1], [1.2, 2.8]),
      };
    }

    const inner = interpolate(b, [0, 1], [26, long ? 96 : 76]);
    const outer = interpolate(b, [0, 1], [52, long ? 176 : 144]);
    return {
      x1: CX + cos * inner,
      y1: CY + sin * inner,
      x2: CX + cos * outer,
      y2: CY + sin * outer,
      opacity: interpolate(b, [0, 0.15, 1], [1, 0.9, 0]),
      strokeWidth: interpolate(b, [0, 1], [long ? 4 : 3, 1]),
    };
  });

  return (
    <AnimatedLine
      animatedProps={animatedProps}
      stroke={color}
      strokeLinecap="round"
      x1={CX}
      y1={CY}
      x2={CX}
      y2={CY}
      strokeWidth={2}
    />
  );
}

interface SparkSpec {
  dx: number;
  dy: number;
  size: number;
  /** part de l'animation avant le départ */
  delay: number;
  /** retombée en fin de course (px) */
  fall: number;
  color: string;
}

/** Étincelle projetée par l'explosion : file vers l'extérieur, retombe et s'éteint. */
function Spark({ spec, progress }: { spec: SparkSpec; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = interpolate(progress.value, [spec.delay, 1], [0, 1], Extrapolation.CLAMP);
    const travel = 1 - Math.pow(1 - t, 3);
    return {
      opacity: progress.value <= spec.delay ? 0 : interpolate(t, [0, 0.12, 0.7, 1], [0, 1, 0.8, 0]),
      transform: [
        { translateX: spec.dx * travel },
        { translateY: spec.dy * travel + spec.fall * t * t },
        { scale: interpolate(t, [0, 1], [1, 0.35]) },
      ],
    };
  });

  return <Animated.View pointerEvents="none" style={[styles.dot, dotStyle(spec), style]} />;
}

/** Particule aspirée vers le centre pendant la charge. */
function Gather({ spec, progress }: { spec: SparkSpec; progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const t = interpolate(progress.value, [spec.delay, spec.delay + 0.4], [0, 1], Extrapolation.CLAMP);
    const left = 1 - t * t;
    return {
      opacity: interpolate(t, [0, 0.2, 0.85, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: spec.dx * left },
        { translateY: spec.dy * left },
        { scale: interpolate(t, [0, 1], [0.6, 1.1]) },
      ],
    };
  });

  return <Animated.View pointerEvents="none" style={[styles.dot, dotStyle(spec), style]} />;
}

/** Point lumineux centré sur l'éclat, à la taille et couleur de la particule. */
function dotStyle(spec: SparkSpec) {
  return {
    left: CX - spec.size / 2,
    top: CY - spec.size / 2,
    width: spec.size,
    height: spec.size,
    borderRadius: spec.size / 2,
    backgroundColor: spec.color,
    shadowColor: spec.color,
  };
}

/** Lumière plein cadre au moment de l'explosion, à la couleur du niveau. */
function Flash({ core, glow, progress }: { core: string; glow: string; progress: SharedValue<number> }) {
  const gradientId = `flash-${useId().replace(/:/g, '')}`;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.1, 1], [0, 1, 0]),
    transform: [{ scale: interpolate(progress.value, [0, 1], [0.25, 1.25]) }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.flash, style]}>
      <Svg width={FLASH_SIZE} height={FLASH_SIZE}>
        <Defs>
          <RadialGradient id={gradientId} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={core} stopOpacity={1} />
            <Stop offset="0.22" stopColor={glow} stopOpacity={0.75} />
            <Stop offset="0.55" stopColor={glow} stopOpacity={0.18} />
            <Stop offset="1" stopColor={glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={FLASH_SIZE} height={FLASH_SIZE} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  );
}

/** Traînée de lumière (reflet d'objectif) qui s'étire puis s'efface. */
function Flare({
  color,
  progress,
  vertical = false,
}: {
  color: string;
  progress: SharedValue<number>;
  vertical?: boolean;
}) {
  const gradientId = `flare-${useId().replace(/:/g, '')}`;
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.12, 1], [0, 1, 0]),
    transform: [
      { rotate: vertical ? '90deg' : '0deg' },
      { scaleX: interpolate(progress.value, [0, 1], [0.1, vertical ? 0.75 : 1.15]) },
    ],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.flare, style]}>
      <Svg width={FLARE_LENGTH} height={10}>
        <Defs>
          <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.5" stopColor={color} stopOpacity={1} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={3} width={FLARE_LENGTH} height={4} rx={2} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  );
}

/** Petite étoile qui scintille autour du trophée une fois posé. */
function Twinkle({ x, y, size, color, delay }: { x: number; y: number; size: number; color: string; delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 480, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 900 }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(v);
  }, [delay, v]);
  const style = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ scale: 0.3 + 0.7 * v.value }, { rotate: `${v.value * 45}deg` }],
  }));
  const h = size / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.twinkle, { left: x - h, top: y - h, width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Path
          d={`M${h} 0 Q${h} ${h} ${size} ${h} Q${h} ${h} ${h} ${size} Q${h} ${h} 0 ${h} Q${h} ${h} ${h} 0 Z`}
          fill={color}
        />
      </Svg>
    </Animated.View>
  );
}

/** Onde de choc : un anneau qui s'élargit en s'effaçant. */
function useRingStyle(v: SharedValue<number>, from: number, to: number, max: number) {
  return useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - v.value) * max,
    transform: [{ scale: interpolate(v.value, [0, 1], [from, to]) }],
  }));
}

/**
 * Déblocage d'un trophée, en lumière et en vibrations synchronisées : l'énergie converge par
 * battements, explose à la couleur du niveau (flash, traînées, ondes, rayons, étincelles,
 * secousse), puis le trophée apparaît en tournant, se pose, et scintille devant son halo.
 */
export function UnlockBurst({
  tierIndex,
  dark = false,
  spinContent = false,
  children,
  onBurst,
}: {
  /** 0 bronze … 3 diamant : couleur du halo et de l'explosion */
  tierIndex: number;
  /** fond sombre : cœur de l'explosion blanc et halo plus intense */
  dark?: boolean;
  /** fait tourner le contenu à l'apparition (vignette 2D ; le trophée 3D tourne tout seul) */
  spinContent?: boolean;
  children: React.ReactNode;
  /** appelé au moment du flash */
  onBurst?: () => void;
}) {
  const look = tierLook(tierIndex);
  /** « Réduire les animations » : pas d'explosion ni de scintillement en boucle. */
  const [calm, setCalm] = useState(false);
  // Sur fond clair, le blanc disparaît : on reste dans les teintes du métal.
  const core = dark ? '#FFFFFF' : mix(look.glow, '#FFFFFF', 0.35);
  const accent = dark ? mix(look.glow, '#FFFFFF', 0.45) : mix(look.metal, '#000000', 0.12);

  const charge = useSharedValue(0);
  const gather = useSharedValue(0);
  const pulse = useSharedValue(0);
  const burst = useSharedValue(0);
  const orb = useSharedValue(0);
  const flash = useSharedValue(0);
  const flare = useSharedValue(0);
  const ringA = useSharedValue(0);
  const ringB = useSharedValue(0);
  const ringC = useSharedValue(0);
  const sparks = useSharedValue(0);
  const glitter = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const shakeY = useSharedValue(0);
  const halo = useSharedValue(0);
  const land = useSharedValue(0);
  const breath = useSharedValue(0);
  const content = useSharedValue(0);
  const spin = useSharedValue(0);
  const raysSpin = useSharedValue(0);

  const { sparkSpecs, glitterSpecs, gatherSpecs } = useMemo(() => {
    const colors = [look.glow, look.metal, accent];
    const ring = (count: number, k: number, min: number, spread: number) =>
      Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2 + (rand(i + k, 1) - 0.5) * 0.55;
        const dist = min + rand(i + k, 2) * spread;
        return { angle, dist, i };
      });
    return {
      sparkSpecs: ring(SPARK_COUNT, 0, 120, 150).map(({ angle, dist, i }) => ({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 4 + Math.round(rand(i, 3) * 6),
        delay: rand(i, 4) * 0.18,
        fall: 46,
        color: colors[i % colors.length],
      })),
      glitterSpecs: ring(GLITTER_COUNT, 40, 90, 140).map(({ angle, dist, i }) => ({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist * 0.8,
        size: 2 + Math.round(rand(i + 40, 3) * 2),
        delay: 0.05 + rand(i + 40, 4) * 0.25,
        fall: 120,
        color: colors[(i + 1) % colors.length],
      })),
      gatherSpecs: ring(GATHER_COUNT, 80, 150, 50).map(({ angle, dist, i }) => ({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 3 + Math.round(rand(i + 80, 3) * 3),
        delay: rand(i + 80, 4) * 0.6,
        fall: 0,
        color: colors[i % colors.length],
      })),
    };
  }, [look.glow, look.metal, accent]);

  const twinkles = useMemo(
    () =>
      [-60, 20, 140, 200, 300].map((deg, i) => {
        const a = (deg * Math.PI) / 180;
        const r = 128 + rand(i + 120, 1) * 34;
        return {
          x: CX + Math.cos(a) * r,
          y: CY + Math.sin(a) * r,
          size: 12 + Math.round(rand(i + 120, 2) * 9),
          color: i % 2 === 0 ? accent : look.glow,
          delay: UNLOCK_LAND_MS + i * 350,
        };
      }),
    [accent, look.glow],
  );

  useEffect(() => {
    let cancelled = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) =>
      timers.push(setTimeout(() => !cancelled && fn(), ms));

    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (cancelled) return;
      if (reduced) {
        // Pas d'explosion : le trophée et son halo apparaissent, une seule vibration.
        setCalm(true);
        charge.value = 1;
        burst.value = 1;
        halo.value = withTiming(1, { duration: 300 });
        content.value = withTiming(1, { duration: 300 });
        spin.value = 1;
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        onBurst?.();
        return;
      }

      // 1) Charge : rayons qui convergent, particules aspirées, lumière qui bat avec les vibrations.
      charge.value = withTiming(1, { duration: UNLOCK_CHARGE_MS, easing: Easing.in(Easing.cubic) });
      gather.value = withTiming(1, { duration: UNLOCK_CHARGE_MS, easing: Easing.linear });
      raysSpin.value = withTiming(1, {
        duration: UNLOCK_CHARGE_MS + UNLOCK_BURST_MS,
        easing: Easing.linear,
      });
      orb.value = withSequence(
        withTiming(1, { duration: UNLOCK_CHARGE_MS, easing: Easing.inOut(Easing.quad) }),
        withTiming(1.4, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) }),
      );
      halo.value = withSequence(
        withTiming(0.35, { duration: UNLOCK_CHARGE_MS, easing: Easing.in(Easing.quad) }),
        withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) }),
      );
      CHARGE_BEATS.forEach((beat, i) =>
        at(beat.at, () => {
          impact(beat.style);
          const amp = 0.45 + (0.55 * i) / (CHARGE_BEATS.length - 1);
          pulse.value = withSequence(
            withTiming(amp, { duration: 60, easing: Easing.out(Easing.quad) }),
            withTiming(0, { duration: 240, easing: Easing.in(Easing.quad) }),
          );
        }),
      );

      // 2) Explosion : flash, traînées, ondes, rayons, étincelles, secousse et grosse vibration.
      at(UNLOCK_CHARGE_MS, () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        impact(Heavy);
        onBurst?.();
        const boom = (delay: number, duration: number) =>
          withDelay(delay, withTiming(1, { duration, easing: Easing.out(Easing.cubic) }));
        flash.value = withTiming(1, { duration: 760, easing: Easing.out(Easing.quad) });
        flare.value = withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) });
        burst.value = boom(0, UNLOCK_BURST_MS);
        ringA.value = boom(0, 700);
        ringB.value = boom(80, 820);
        ringC.value = boom(180, 980);
        sparks.value = withTiming(1, { duration: SPARKS_MS, easing: Easing.linear });
        glitter.value = withTiming(1, { duration: GLITTER_MS, easing: Easing.linear });
        shakeX.value = withSequence(
          withTiming(-7, { duration: 35 }),
          withTiming(6, { duration: 45 }),
          withTiming(-4, { duration: 45 }),
          withTiming(3, { duration: 50 }),
          withTiming(-1.5, { duration: 55 }),
          withTiming(0, { duration: 60 }),
        );
        shakeY.value = withSequence(
          withTiming(5, { duration: 40 }),
          withTiming(-4, { duration: 45 }),
          withTiming(3, { duration: 50 }),
          withTiming(-1, { duration: 55 }),
          withTiming(0, { duration: 60 }),
        );
      });
      RUMBLE.forEach((r) => at(UNLOCK_CHARGE_MS + r.at, () => impact(r.style)));

      // 3) Le trophée sort du flash en grandissant (et en tournant s'il est en 2D).
      content.value = withDelay(
        UNLOCK_BADGE_DELAY_MS,
        withTiming(1, { duration: 700, easing: Easing.out(Easing.back(1.3)) }),
      );
      spin.value = withDelay(
        UNLOCK_BADGE_DELAY_MS,
        withTiming(1, { duration: 1150, easing: Easing.out(Easing.cubic) }),
      );

      // 4) Il se pose : petite vibration, le halo s'embrase puis respire doucement.
      at(UNLOCK_LAND_MS, () => {
        impact(Soft);
        land.value = withSequence(
          withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 700, easing: Easing.inOut(Easing.quad) }),
        );
        breath.value = withRepeat(
          withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
          -1,
          true,
        );
      });
    });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      cancelAnimation(breath);
    };
  }, [
    breath, burst, charge, content, flare, flash, gather, glitter, halo, land, onBurst, orb, pulse,
    raysSpin, ringA, ringB, ringC, shakeX, shakeY, sparks, spin,
  ]);

  const rootStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }, { translateY: shakeY.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, halo.value + pulse.value * 0.25),
    transform: [
      {
        scale:
          interpolate(halo.value, [0, 1], [0.6, 1]) *
          interpolate(breath.value, [0, 1], [1, 1.06]) *
          (1 + land.value * 0.08 + pulse.value * 0.06),
      },
    ],
  }));

  const orbStyle = useAnimatedStyle(() => {
    const o = orb.value;
    const exploding = burst.value >= 0.02;
    return {
      opacity: exploding
        ? interpolate(o, [0, 0.5, 1.4], [0, 0.7, 1])
        : Math.min(1, interpolate(o, [0, 0.3, 1], [0, 0.45, 0.95]) + pulse.value * 0.2),
      transform: [
        {
          scale: exploding
            ? interpolate(o, [0, 1, 1.4], [0.2, 1, 2.6])
            : interpolate(o, [0, 1], [0.15, 0.92]) * (1 + pulse.value * 0.3),
        },
      ],
    };
  });

  const ringAStyle = useRingStyle(ringA, 0.4, 2.4, 0.95);
  const ringBStyle = useRingStyle(ringB, 0.5, 2.8, 0.6);
  const ringCStyle = useRingStyle(ringC, 0.6, 3.3, 0.35);

  const raysStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${raysSpin.value * 28}deg` }],
  }));

  const contentStyle = useAnimatedStyle(() => ({
    opacity: interpolate(content.value, [0, 0.4, 1], [0, 1, 1]),
    transform: [
      { perspective: 900 },
      { scale: interpolate(content.value, [0, 1], [0.3, 1]) },
      ...(spinContent ? [{ rotateY: `${(1 - spin.value) * 720}deg` }] : []),
    ],
  }));

  return (
    <Animated.View style={[styles.root, rootStyle]} pointerEvents="box-none">
      <View style={styles.layer} pointerEvents="none">
        <Animated.View style={[styles.halo, haloStyle]}>
          <TierHalo tierIndex={tierIndex} size={HALO_SIZE} dark={dark} />
        </Animated.View>
        <Flash core={core} glow={look.glow} progress={flash} />
        <Flare color={core} progress={flare} />
        <Flare color={core} progress={flare} vertical />
        <Animated.View style={[styles.ring, { borderColor: look.metal }, ringAStyle]} />
        <Animated.View style={[styles.ring, { borderColor: look.glow }, ringBStyle]} />
        <Animated.View style={[styles.ring, styles.ringThin, { borderColor: accent }, ringCStyle]} />
        <Animated.View
          style={[styles.orb, { backgroundColor: core, shadowColor: look.glow }, orbStyle]}
        />
        <Animated.View style={[styles.rays, raysStyle]}>
          <Svg width={SIZE} height={SIZE}>
            {Array.from({ length: RAY_COUNT }, (_, i) => (
              <Ray
                key={i}
                index={i}
                color={i % 2 === 0 ? look.metal : look.glow}
                charge={charge}
                burst={burst}
              />
            ))}
          </Svg>
        </Animated.View>
        {gatherSpecs.map((spec, i) => (
          <Gather key={`g${i}`} spec={spec} progress={gather} />
        ))}
        {sparkSpecs.map((spec, i) => (
          <Spark key={`s${i}`} spec={spec} progress={sparks} />
        ))}
        {glitterSpecs.map((spec, i) => (
          <Spark key={`l${i}`} spec={spec} progress={glitter} />
        ))}
      </View>
      <Animated.View style={contentStyle}>{children}</Animated.View>
      {calm ? null : twinkles.map((t, i) => <Twinkle key={i} {...t} />)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: SIZE,
    height: SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: HALO_SIZE,
    height: HALO_SIZE,
  },
  flash: {
    position: 'absolute',
    width: FLASH_SIZE,
    height: FLASH_SIZE,
  },
  flare: {
    position: 'absolute',
    width: FLARE_LENGTH,
    height: 10,
  },
  orb: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 999,
    shadowOpacity: 0.95,
    shadowRadius: 34,
    shadowOffset: { width: 0, height: 0 },
  },
  ring: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 999,
    borderWidth: 3,
  },
  ringThin: {
    borderWidth: 1.5,
  },
  rays: {
    position: 'absolute',
    width: SIZE,
    height: SIZE,
  },
  dot: {
    position: 'absolute',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  twinkle: {
    position: 'absolute',
  },
});
