import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RunStage } from '@/components/chrono/RunStage';
import { LED } from '@/lib/chrono/display';
import { useChronoConfig } from '@/providers/ChronoProvider';
import { useChronoRun, useChronoSnap } from '@/providers/ChronoRunProvider';

/**
 * The app stays portrait: the LED board is drawn rotated 90° clockwise,
 * so no system rotation ever happens.
 */
export default function ChronoRunScreen() {
  const { wodBrief, home } = useChronoConfig();
  const { begin, reset, togglePause, skip, isRunning, setMinimized } = useChronoRun();
  const snap = useChronoSnap();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setMinimized(false);
    // Coming back from the mini bar: the session is still running, don't restart it.
    if (!isRunning() && !begin()) router.back();
  }, [begin, isRunning, setMinimized]);

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/chrono');
  };

  const onClose = () => {
    reset();
    leave();
  };

  const onMinimize = () => {
    setMinimized(true);
    // navigate would push a WOD screen inside this modal, hiding the mini bar behind it.
    // A chrono started outside the tabs (a coachee's page) goes back to that page instead of the WOD.
    router.dismissTo(home ?? '/(tabs)/wod');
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
          brief={wodBrief}
          onClose={onClose}
          onMinimize={onMinimize}
          onTogglePause={togglePause}
          onSkip={skip}
        />
      </View>
    </View>
  );
}
