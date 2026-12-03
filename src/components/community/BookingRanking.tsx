import { StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { HapticPressable } from '@/components/HapticPressable';
import type { RankEntry } from '@/lib/bookingStats';
import { FontSize, FontWeight, Spacing, font, textStyles } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

/** Classement hors podium. */
export function BookingRanking({ rows, onSelect }: { rows: RankEntry[]; onSelect?: (entry: RankEntry) => void }) {
  const c = useBrand();
  const t = textStyles(c);
  if (!rows.length) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={t.titleSection}>Classement</Text>
        <Text style={[styles.column, { color: c.secondary }]}>Séances</Text>
      </View>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
        {rows.map((r, i) => {
          const ranked = r.sessions > 0;
          const open = r.userId && onSelect ? () => onSelect(r) : undefined;
          return (
            <HapticPressable
              key={r.userId || `${r.rank}-${r.displayName}-${i}`}
              accessibilityRole={open ? 'button' : undefined}
              accessibilityLabel={open ? `Voir le profil de ${r.displayName}` : undefined}
              disabled={!open}
              onPress={open}
              style={({ pressed }) => [
                styles.row,
                { borderBottomColor: c.border },
                r.isMe && { backgroundColor: c.surface },
                pressed && { opacity: 0.7 },
              ]}>
              <Text style={[styles.rank, { color: ranked ? c.text : c.secondary }]}>{ranked ? r.rank : '—'}</Text>
              <Avatar name={r.displayName} uri={r.avatarUrl} size={36} />
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                {r.displayName}
                {r.isMe ? ' (toi)' : ''}
              </Text>
              <Text style={[styles.value, { color: c.text }]}>{r.sessions}</Text>
            </HapticPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.M,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  column: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.M,
    minHeight: 58,
    paddingVertical: Spacing.XS,
    paddingRight: Spacing.S,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rank: {
    width: 36,
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
    fontVariant: ['tabular-nums'],
  },
  name: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.regular,
    fontSize: FontSize.M,
  },
  value: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
    fontVariant: ['tabular-nums'],
  },
});
