import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { HapticPressable, type HapticPressableProps } from '@/components/HapticPressable';

const PRESS = { duration: 120, easing: Easing.bezier(0.23, 1, 0.32, 1), reduceMotion: ReduceMotion.System };

/** Pressable haptique qui se tasse légèrement sous le doigt. */
export function PressableScale({
  style,
  children,
  scale = 0.97,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<HapticPressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  scale?: number;
}) {
  const current = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: current.get() }] }));

  return (
    <HapticPressable
      pressRetentionOffset={16}
      {...rest}
      onPressIn={(e) => {
        current.set(withTiming(scale, PRESS));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        current.set(withTiming(1, PRESS));
        onPressOut?.(e);
      }}>
      <Animated.View style={[style, animated]}>{children}</Animated.View>
    </HapticPressable>
  );
}
