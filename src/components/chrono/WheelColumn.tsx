import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { tapSelection } from '@/lib/haptics';
import { BorderRadius } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const DIGIT = 'BarlowCondensed_700Bold';
export const WHEEL_ITEM_HEIGHT = 44;
const VISIBLE = 5;
const PAD = ((VISIBLE - 1) / 2) * WHEEL_ITEM_HEIGHT;

/** One snapping wheel. Items outside `minIndex`…`maxIndex` are dimmed and snap back. */
export function WheelColumn({
  items,
  selected,
  minIndex = 0,
  maxIndex = items.length - 1,
  onChange,
  accessibilityLabel,
  width = 72,
}: {
  items: string[];
  selected: number;
  minIndex?: number;
  maxIndex?: number;
  onChange: (index: number) => void;
  accessibilityLabel: string;
  width?: number;
}) {
  const c = useBrand();
  const ref = useRef<ScrollView>(null);
  const [current, setCurrent] = useState(selected);
  const currentRef = useRef(selected);
  const dragging = useRef(false);
  const laidOut = useRef(false);

  const clamp = (i: number) => Math.min(maxIndex, Math.max(minIndex, i));
  const indexAt = (y: number) =>
    Math.min(items.length - 1, Math.max(0, Math.round(y / WHEEL_ITEM_HEIGHT)));

  const scrollTo = (i: number, animated: boolean) =>
    ref.current?.scrollTo({ y: i * WHEEL_ITEM_HEIGHT, animated });

  // Parent-driven changes (e.g. seconds re-clamped after the minutes moved).
  useEffect(() => {
    if (selected === currentRef.current || dragging.current) return;
    currentRef.current = selected;
    setCurrent(selected);
    ref.current?.scrollTo({ y: selected * WHEEL_ITEM_HEIGHT, animated: true });
  }, [selected]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = indexAt(e.nativeEvent.contentOffset.y);
    if (i === currentRef.current) return;
    currentRef.current = i;
    setCurrent(i);
    tapSelection();
  };

  const settle = (y: number) => {
    dragging.current = false;
    const i = indexAt(y);
    const target = clamp(i);
    if (target !== i) scrollTo(target, true);
    currentRef.current = target;
    setCurrent(target);
    onChange(target);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: items[current] }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const next = clamp(current + (e.nativeEvent.actionName === 'increment' ? 1 : -1));
        scrollTo(next, true);
        settle(next * WHEEL_ITEM_HEIGHT);
      }}
      style={[styles.wrap, { width }]}>
      <View
        pointerEvents="none"
        style={[styles.band, { backgroundColor: c.raised, borderColor: c.border }]}
      />
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ITEM_HEIGHT}
        decelerationRate="fast"
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        onLayout={() => {
          if (laidOut.current) return;
          laidOut.current = true;
          scrollTo(currentRef.current, false);
        }}
        onScroll={onScroll}
        onScrollBeginDrag={() => {
          dragging.current = true;
        }}
        onScrollEndDrag={(e) => {
          const vy = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(vy) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
        onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}>
        {items.map((label, i) => {
          const disabled = i < minIndex || i > maxIndex;
          return (
            <Pressable
              key={i}
              accessible={false}
              disabled={disabled}
              onPress={() => {
                scrollTo(i, true);
                settle(i * WHEEL_ITEM_HEIGHT);
              }}
              style={styles.item}>
              <Text
                style={[
                  styles.text,
                  {
                    color: i === current ? c.text : c.muted,
                    opacity: disabled ? 0.3 : 1,
                  },
                ]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: WHEEL_ITEM_HEIGHT * VISIBLE,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PAD,
    height: WHEEL_ITEM_HEIGHT,
    borderRadius: BorderRadius.S,
    borderWidth: StyleSheet.hairlineWidth,
  },
  content: {
    paddingVertical: PAD,
  },
  item: {
    height: WHEEL_ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontFamily: DIGIT,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
  },
});
