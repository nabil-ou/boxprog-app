import { X } from 'lucide-react-native';
import { useMemo, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { BlockCard } from '@/components/today/BlockCard';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { useWeek } from '@/hooks/useWeek';
import type { Session } from '@/lib/booking';
import { longDate, mondayOf } from '@/lib/dates';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, textStyles } from '@/lib/theme';
import { boxLevel } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

/** Programmation du créneau, affichée par-dessus la fiche dans la même Modal. */
export function SessionContentPanel({
  session,
  progress,
  sheetProgress,
  footer,
  onClose,
}: {
  session: Session;
  progress: SharedValue<number>;
  sheetProgress: SharedValue<number>;
  footer: ReactNode;
  onClose: () => void;
}) {
  const box = useActiveBox();
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const memberLevel = boxLevel(box, box.my_level);

  const { days, loading, error } = useWeek(box.id, mondayOf(session.day), session.trackId);
  const blocks = useMemo(() => days?.find((d) => d.day === session.day)?.blocks ?? [], [days, session.day]);

  const { dragY, dragProps } = useSheetDrag(onClose);
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - Math.min(progress.value, sheetProgress.value)) * height + dragY.value }],
  }));

  return (
    <Animated.View
      style={[
        styles.panel,
        panelStyle,
        {
          top: insets.top + Spacing.S,
          backgroundColor: c.background,
          paddingBottom: Math.max(insets.bottom, Spacing.M),
        },
      ]}>
      <View style={styles.grab} {...dragProps}>
        <View style={[styles.handle, { backgroundColor: c.border }]} />

        <View style={styles.head}>
          <View style={styles.headText}>
            <Text style={[styles.eyebrow, { color: c.accent }]}>SÉANCE</Text>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>
              {session.type}
            </Text>
            <Text style={[t.body, { color: c.muted }]}>
              {longDate(session.day)} · {session.start} — {session.end}
            </Text>
          </View>
          <HapticPressable
            onPress={onClose}
            hitSlop={12}
            accessibilityLabel="Fermer le contenu"
            style={[styles.closeBtn, softShadow, { backgroundColor: c.raised, borderColor: c.border }]}>
            <AppIcon icon={X} size={18} color={c.muted} />
          </HapticPressable>
        </View>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {loading && !days ? (
          <ActivityIndicator color={c.primary} style={styles.spinner} />
        ) : error ? (
          <Text style={[t.body, styles.empty, { color: c.danger }]}>{error}</Text>
        ) : !blocks.length ? (
          <Text style={[t.body, styles.empty]}>Pas de programmation publiée pour ce jour.</Text>
        ) : (
          blocks.map((b) => (
            <BlockCard
              key={b.id}
              block={b}
              memberLevel={memberLevel}
              kindColors={box.kind_colors}
              box={box}
              preview
            />
          ))
        )}
      </ScrollView>

      <View style={styles.footer}>{footer}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: BorderRadius.XXL,
    borderTopRightRadius: BorderRadius.XXL,
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  grab: {
    gap: Spacing.S,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: Spacing.S,
    marginBottom: Spacing.XS,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.S,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXL,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: -0.5,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flex: 1 },
  body: {
    gap: Spacing.S,
    paddingVertical: Spacing.S,
  },
  spinner: {
    marginTop: Spacing.XXL,
  },
  empty: {
    marginTop: Spacing.XL,
    textAlign: 'center',
    paddingHorizontal: Spacing.S,
  },
  footer: {
    paddingTop: Spacing.XS,
  },
});
