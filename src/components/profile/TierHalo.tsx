import { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { LOCKED_LOOK, TIER_LOOKS, type TierLook } from '@/components/profile/badgeTierLook';

const FADE_MS = 520;
const LOOKS: readonly TierLook[] = [...TIER_LOOKS, LOCKED_LOOK];

function HaloLayer({
  look,
  active,
  size,
  strength,
}: {
  look: TierLook;
  active: boolean;
  size: number;
  strength: number;
}) {
  const gradientId = `halo-${useId().replace(/:/g, '')}`;
  const opacity = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    opacity.value = withTiming(active ? 1 : 0, { duration: FADE_MS });
  }, [active, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={gradientId} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={look.glow} stopOpacity={0.62 * strength} />
            <Stop offset="0.38" stopColor={look.metal} stopOpacity={0.3 * strength} />
            <Stop offset="0.7" stopColor={look.metal} stopOpacity={0.08 * strength} />
            <Stop offset="1" stopColor={look.metal} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={size} height={size} fill={`url(#${gradientId})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Lueur ronde derrière le badge, à la couleur du palier (bronze → diamant, gris si verrouillé).
 * Passe d'une couleur à l'autre en fondu.
 */
export function TierHalo({
  tierIndex,
  size,
  dark = false,
}: {
  /** 0 bronze … 3 diamant ; -1 verrouillé */
  tierIndex: number;
  size: number;
  /** un peu plus intense sur fond sombre */
  dark?: boolean;
}) {
  const activeIndex = tierIndex >= 0 && tierIndex < TIER_LOOKS.length ? tierIndex : TIER_LOOKS.length;
  const strength = activeIndex === TIER_LOOKS.length ? 0.45 : dark ? 1.15 : 1;

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      {LOOKS.map((look, i) => (
        <HaloLayer key={look.label} look={look} active={i === activeIndex} size={size} strength={strength} />
      ))}
    </View>
  );
}
