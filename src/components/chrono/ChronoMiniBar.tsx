import { router } from 'expo-router';
import { Pause, Play, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { tabBarInset, useTabBarVisible, useTabBarWidth } from '@/components/AppTabBar';
import { HapticPressable } from '@/components/HapticPressable';
import { SegmentColon, SegmentDisplay } from '@/components/chrono/SevenSegment';
import { LED, clockValue, hasRounds, phaseColor, roundValue } from '@/lib/chrono/display';
import { Spacing } from '@/lib/theme';
import { useChronoRun, useChronoSnap } from '@/providers/ChronoRunProvider';

export const CHRONO_MINI_BAR_HEIGHT = 56;
const BAR_HEIGHT = CHRONO_MINI_BAR_HEIGHT;
const DIGIT_HEIGHT = 30;
const BUTTON = 44;

/** Floating bar shown while a minimized chrono keeps running; tap it to go back full screen. */
export function ChronoMiniBar() {
  const { minimized, setMinimized, togglePause, reset } = useChronoRun();
  const snap = useChronoSnap();
  const tabBarVisible = useTabBarVisible();
  const width = useTabBarWidth();
  const insets = useSafeAreaInsets();

  if (!minimized || snap.phase === 'idle') return null;

  const done = snap.phase === 'done';
  const paused = snap.phase === 'pause';
  const clock = clockValue(snap);
  const color = phaseColor(snap.displayPhase);
  const bottom = tabBarVisible ? tabBarInset(insets.bottom) : Math.max(insets.bottom, Spacing.M);

  const expand = () => {
    setMinimized(false);
    router.push('/chrono-run');
  };

  const onAction = () => {
    if (!done) {
      togglePause();
      return;
    }
    reset();
    setMinimized(false);
  };

  return (
    <View pointerEvents="box-none" style={[styles.frame, { bottom }]}>
      <View style={[styles.bar, { width }]}>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel={`Chrono ${clock}. Ouvrir en plein écran`}
          onPress={expand}
          style={({ pressed }) => [styles.display, { opacity: pressed ? 0.7 : 1 }]}>
          {hasRounds(snap) ? (
            <>
              <SegmentDisplay value={roundValue(snap)} height={DIGIT_HEIGHT} on={LED.rounds} off={LED.off} />
              <View style={styles.colon}>
                <SegmentColon height={DIGIT_HEIGHT} color={LED.colon} />
              </View>
            </>
          ) : null}
          <View style={{ opacity: paused ? 0.4 : 1 }}>
            <SegmentDisplay value={clock} height={DIGIT_HEIGHT} on={color} off={LED.off} />
          </View>
        </HapticPressable>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel={done ? 'Fermer le chrono' : paused ? 'Reprendre' : 'Pause'}
          onPress={onAction}
          hitSlop={8}
          style={({ pressed }) => [styles.action, { opacity: pressed ? 0.7 : 1 }]}>
          {done ? (
            <X size={22} color={LED.text} strokeWidth={APP_ICON_STROKE} />
          ) : paused ? (
            <Play size={22} color={LED.text} fill={LED.text} strokeWidth={APP_ICON_STROKE} />
          ) : (
            <Pause size={22} color={LED.text} fill={LED.text} strokeWidth={APP_ICON_STROKE} />
          )}
        </HapticPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    backgroundColor: LED.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#2A2A2A',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Spacing.L,
    paddingRight: (BAR_HEIGHT - BUTTON) / 2,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  display: {
    flex: 1,
    height: BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
  },
  colon: {
    marginHorizontal: DIGIT_HEIGHT * 0.05,
  },
  action: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: BUTTON / 2,
    backgroundColor: '#1F1F1F',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
