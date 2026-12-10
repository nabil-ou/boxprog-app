import { useEffect, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { WHEEL_ITEM_HEIGHT, WheelColumn } from '@/components/chrono/WheelColumn';
import { clampField, type FieldLimits } from '@/lib/chrono/defaults';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const pad2 = (n: number) => String(n).padStart(2, '0');
const MINUTES = Array.from({ length: 100 }, (_, i) => pad2(i));
const SECONDS = Array.from({ length: 60 }, (_, i) => pad2(i));
const COUNTS = Array.from({ length: 100 }, (_, i) => String(i));

/** Wheel picker for a chrono field: minutes + seconds for a duration, a single wheel for rounds. */
export function ValuePickerSheet({
  open,
  title,
  value,
  limits,
  zeroLabel,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  /** Seconds for a duration, rounds for a count. */
  value: number;
  limits: FieldLimits;
  /** Shown when the chosen duration is 0 (e.g. no time cap). */
  zeroLabel?: string;
  onSelect: (value: number) => void;
  onClose: () => void;
}) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) setDraft(value);
  }, [open, value]);

  const { min, max, kind, allowZero } = limits;
  const clamp = (v: number) => clampField(limits, v);

  const minutes = Math.floor(draft / 60);
  const seconds = draft % 60;
  // With 0 allowed, the floor is 00:00 and 1…min-1 s are greyed out on the seconds wheel.
  const floor = allowZero ? 0 : min;
  const minMinute = Math.floor(floor / 60);
  const maxMinute = Math.floor(max / 60);
  const secRange = useMemo(
    () => ({
      lo: minutes === minMinute ? floor % 60 : 0,
      hi: minutes === maxMinute ? max % 60 : 59,
    }),
    [minutes, minMinute, maxMinute, floor, max],
  );
  const secondAllowed = (s: number) => {
    const total = minutes * 60 + s;
    return total >= min || (allowZero === true && total === 0);
  };

  if (!open) return null;

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.root}>
        <HapticPressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              borderColor: c.border,
              paddingBottom: Math.max(insets.bottom, Spacing.M),
            },
          ]}>
          <Text style={[styles.title, { color: c.text }]}>{title}</Text>

          {kind === 'duration' ? (
            <View style={styles.wheels}>
              <View style={styles.column}>
                <Text style={[styles.unit, { color: c.muted }]}>min</Text>
                <WheelColumn
                  items={MINUTES}
                  selected={minutes}
                  minIndex={minMinute}
                  maxIndex={maxMinute}
                  accessibilityLabel="Minutes"
                  onChange={(m) => setDraft(clamp(m * 60 + seconds))}
                />
              </View>
              <Text style={[styles.colon, { color: c.text }]}>:</Text>
              <View style={styles.column}>
                <Text style={[styles.unit, { color: c.muted }]}>s</Text>
                <WheelColumn
                  items={SECONDS}
                  selected={seconds}
                  minIndex={secRange.lo}
                  maxIndex={secRange.hi}
                  isAllowed={secondAllowed}
                  accessibilityLabel="Secondes"
                  onChange={(s) => setDraft(clamp(minutes * 60 + s))}
                />
              </View>
            </View>
          ) : (
            <View style={styles.wheels}>
              <View style={styles.column}>
                <Text style={[styles.unit, { color: c.muted }]}>tours</Text>
                <WheelColumn
                  items={COUNTS}
                  selected={draft}
                  minIndex={min}
                  maxIndex={max}
                  accessibilityLabel="Tours"
                  onChange={(n) => setDraft(clamp(n))}
                />
              </View>
            </View>
          )}

          <Text style={[styles.hint, { color: c.muted }]}>
            {draft === 0 && zeroLabel ? zeroLabel : ' '}
          </Text>

          <View style={styles.actions}>
            <Button label="Annuler" variant="outline" onPress={onClose} style={styles.flex} />
            <Button
              label="Valider"
              onPress={() => {
                onSelect(clamp(draft));
                onClose();
              }}
              style={styles.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.XL,
    borderTopRightRadius: BorderRadius.XL,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.M,
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
    textAlign: 'center',
  },
  wheels: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: Spacing.XS,
  },
  column: {
    alignItems: 'center',
    gap: Spacing.XXS,
  },
  unit: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
  },
  colon: {
    fontFamily: 'BarlowCondensed_700Bold',
    fontSize: 28,
    height: WHEEL_ITEM_HEIGHT * 5,
    lineHeight: WHEEL_ITEM_HEIGHT * 5,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.S,
  },
  flex: { flex: 1 },
});
