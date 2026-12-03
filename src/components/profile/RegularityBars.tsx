import { StyleSheet, Text, View } from 'react-native';

import { WEEKDAY_LETTERS } from '@/lib/profileStats';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const BAR_MAX = 120;

export function RegularityBars({ counts }: { counts: number[] }) {
  const c = useBrand();
  const max = Math.max(1, ...counts);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: c.text }]}>Ta régularité</Text>
      <View style={styles.row}>
        {WEEKDAY_LETTERS.map((letter, i) => {
          const value = counts[i] ?? 0;
          const height = Math.max(8, (value / max) * BAR_MAX);
          const fill = i % 2 === 0 ? c.accent : c.primary;
          return (
            <View key={`${letter}-${i}`} style={styles.col}>
              <View style={[styles.track, { height: BAR_MAX }]}>
                <View style={[styles.bar, { height, backgroundColor: fill }]} />
              </View>
              <Text style={[styles.label, { color: c.muted }]}>{letter}</Text>
            </View>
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
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: Spacing.XS,
  },
  col: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.XS,
  },
  track: {
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '70%',
    maxWidth: 28,
    borderRadius: BorderRadius.S,
  },
  label: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
});
