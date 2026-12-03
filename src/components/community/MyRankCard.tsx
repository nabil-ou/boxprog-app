import { StyleSheet, Text, View } from 'react-native';

import { rankLabel, sessionsLabel, type RankEntry } from '@/lib/bookingStats';
import { BorderRadius, FontSize, FontWeight, Height, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

export function MyRankCard({ entry }: { entry: RankEntry }) {
  const c = useBrand();
  const ranked = entry.sessions > 0;

  return (
    <View
      style={[styles.bar, { backgroundColor: c.surface, borderColor: c.border }]}
      accessible
      accessibilityLabel={
        ranked
          ? `Ta position : ${rankLabel(entry.rank)}, ${sessionsLabel(entry.sessions)}`
          : 'Ta position : aucune séance'
      }>
      <View style={[styles.label, { backgroundColor: c.neutral }]}>
        <Text style={[styles.labelText, { color: c.text }]} numberOfLines={1}>
          Ta position
        </Text>
      </View>
      <View style={styles.cell}>
        <View style={styles.rankRow}>
          <Text style={[styles.rank, { color: c.text }]}>{ranked ? entry.rank : '—'}</Text>
          {ranked ? <Text style={[styles.rankSup, { color: c.text }]}>{entry.rank === 1 ? 'er' : 'e'}</Text> : null}
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: c.border }]} />
      <View style={styles.cell}>
        <Text style={[styles.sessions, { color: c.secondary }]} numberOfLines={1}>
          {sessionsLabel(entry.sessions)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    minHeight: Height.INPUT_S,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    overflow: 'hidden',
  },
  label: {
    width: '36%',
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.S,
  },
  labelText: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  cell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.XS,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  rank: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.BOLD,
    fontVariant: ['tabular-nums'],
  },
  rankSup: {
    marginTop: 2,
    marginLeft: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.XS - 1,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  divider: {
    width: StyleSheet.hairlineWidth * 2,
    marginVertical: Spacing.S,
  },
  sessions: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
});
