import { X } from 'lucide-react-native';
import { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { SegmentColon, SegmentDisplay, segmentWidth } from '@/components/chrono/SevenSegment';
import { CHRONO_LOGO } from '@/config/box';
import { LED, clockValue, hasRounds, phaseColor, roundValue } from '@/lib/chrono/display';
import type { RunSnapshot } from '@/lib/chrono/types';
import { Height, Spacing } from '@/lib/theme';

/** Lays out a landscape board of `width` × `height`; the caller handles any rotation. */
export function RunStage({
  snap,
  width,
  height,
  insets,
  onClose,
  onTogglePause,
}: {
  snap: RunSnapshot;
  width: number;
  height: number;
  insets: EdgeInsets;
  onClose: () => void;
  onTogglePause: () => void;
}) {

  const done = snap.phase === 'done';
  const paused = snap.phase === 'pause';
  const showRounds = hasRounds(snap);

  const rounds = roundValue(snap);
  const clock = clockValue(snap);
  const color = phaseColor(snap.displayPhase);

  const padL = Math.max(insets.left, Spacing.L);
  const padR = Math.max(insets.right, Spacing.L);
  const padT = Math.max(insets.top, Spacing.S);
  const padB = Math.max(insets.bottom, Spacing.S);
  const availW = width - padL - padR;
  const availH = height - padT - padB - Height.PRESSABLE_M;
  const rowFactor = segmentWidth(showRounds ? `${rounds}:${clock}` : clock, 1);
  const digitH = Math.max(40, Math.min((availW * 0.95) / rowFactor, availH / 1.5));
  const logoW = digitH * 1.15;
  const logoH = logoW / 2;

  const reduceMotion = useReducedMotion();
  const blink = useSharedValue(1);
  useEffect(() => {
    if (paused && !reduceMotion) {
      blink.value = withRepeat(withTiming(0.25, { duration: 600 }), -1, true);
    } else {
      cancelAnimation(blink);
      blink.value = 1;
    }
  }, [paused, reduceMotion, blink]);
  const blinkStyle = useAnimatedStyle(() => ({ opacity: blink.value }));

  return (
    <HapticPressable
      // Keep the close button individually reachable by VoiceOver.
      accessible={false}
      disabled={done}
      onPress={onTogglePause}
      style={[
        styles.root,
        { paddingLeft: padL, paddingRight: padR, paddingTop: padT, paddingBottom: padB },
      ]}>
      <View style={styles.top}>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel="Fermer le chrono"
          onPress={onClose}
          hitSlop={14}
          style={({ pressed }) => [styles.closeBtn, { opacity: pressed ? 0.6 : 1 }]}>
          <X size={34} color={LED.text} strokeWidth={APP_ICON_STROKE} />
        </HapticPressable>
      </View>

      <View style={styles.center}>
        <View style={[styles.row, { marginBottom: logoH * 0.85 }]}>
          {showRounds ? (
            <>
              <SegmentDisplay value={rounds} height={digitH} on={LED.rounds} off={LED.off} />
              <View style={{ marginHorizontal: digitH * 0.05 }}>
                <SegmentColon height={digitH} color={LED.colon} />
              </View>
            </>
          ) : null}
          <Animated.View style={blinkStyle}>
            <SegmentDisplay value={clock} height={digitH} on={color} off={LED.off} />
          </Animated.View>
          <Image
            source={CHRONO_LOGO}
            accessibilityIgnoresInvertColors
            resizeMode="contain"
            style={[styles.logo, { top: digitH * 0.98, width: logoW, height: logoH }]}
          />
        </View>
      </View>
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: LED.bg,
  },
  top: {
    height: Height.PRESSABLE_M,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  closeBtn: {
    width: Height.PRESSABLE_M,
    height: Height.PRESSABLE_M,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logo: {
    position: 'absolute',
    left: 0,
  },
});
