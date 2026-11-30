import { Check, Clock } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import type { MockReservation } from '@/components/home/mock';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, tint } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';
const WAITING = '#EA580C';

export function ReservationCard({ item, onPress }: { item: MockReservation; onPress?: () => void }) {
  const c = useBrand();
  const confirmed = item.status === 'Confirmé';
  const statusColor = confirmed ? SUCCESS : WAITING;
  const statusIcon = confirmed ? Check : Clock;
  return (
    <HapticPressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        softShadow,
        {
          backgroundColor: confirmed ? c.surface : tint(WAITING, 0.92, c.surface),
          borderColor: confirmed ? c.border : tint(WAITING, 0.7, c.border),
          borderLeftColor: statusColor,
          opacity: pressed ? 0.92 : 1,
        },
      ]}>
      <View style={styles.topRow}>
        <View style={[styles.tag, { backgroundColor: c.primary }]}>
          <Text style={[styles.tagText, { color: c.onPrimary }]}>{item.tag}</Text>
        </View>
        <View style={styles.status}>
          <AppIcon icon={statusIcon} size={14} color={statusColor} />
          <Text style={[styles.statusText, { color: statusColor }]}>{item.status}</Text>
        </View>
      </View>

      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: c.text }]}>{item.title}</Text>
        <Text style={[styles.time, { color: c.text }]}>{item.time}</Text>
      </View>
      <Text style={[styles.meta, { color: c.muted }]}>{item.meta}</Text>
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 260,
    borderRadius: BorderRadius.L,
    borderWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: 3,
    padding: Spacing.M,
    gap: Spacing.XS,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.XS,
  },
  tag: {
    paddingHorizontal: Spacing.XS,
    paddingVertical: 3,
    borderRadius: BorderRadius.XS,
  },
  tagText: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.4,
  },
  status: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    minWidth: 0,
  },
  statusText: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.MEDIUM,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.S,
    marginTop: Spacing.XXS,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.XL,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  time: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
});
