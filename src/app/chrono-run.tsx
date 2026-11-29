import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RunStage } from '@/components/chrono/RunStage';
import { useChronoRunner } from '@/hooks/useChronoRunner';
import { LED } from '@/lib/chrono/display';
import { useChronoConfig } from '@/providers/ChronoProvider';

/**
 * The app stays portrait: the LED board is drawn rotated 90° clockwise,
 * so no system rotation ever happens.
 */
export default function ChronoRunScreen() {
  const { cfg } = useChronoConfig();
  const { snap, begin, reset, togglePause } = useChronoRunner(cfg);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!begin()) router.back();
  }, [begin]);

  const onClose = () => {
    reset();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/chrono');
  };

  const portrait = height > width;
  const boardW = portrait ? height : width;
  const boardH = portrait ? width : height;
  // After a 90° clockwise turn: board top = device right, board left = device top.
  const boardInsets = portrait
    ? { top: insets.right, right: insets.bottom, bottom: insets.left, left: insets.top }
    : insets;

  return (
    <View style={{ flex: 1, backgroundColor: LED.bg, overflow: 'hidden' }}>
      <StatusBar style="light" hidden />
      <View
        style={{
          position: 'absolute',
          width: boardW,
          height: boardH,
          left: (width - boardW) / 2,
          top: (height - boardH) / 2,
          transform: portrait ? [{ rotate: '90deg' }] : [],
        }}>
        <RunStage
          snap={snap}
          width={boardW}
          height={boardH}
          insets={boardInsets}
          onClose={onClose}
          onTogglePause={togglePause}
        />
      </View>
    </View>
  );
}
