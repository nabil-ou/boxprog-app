import { useMemo } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polyline, Stop } from 'react-native-svg';

import type { MonthBucket } from '@/lib/profileStats';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const PAD = { top: 16, right: 12, bottom: 8, left: 12 };
const CHART_H = 140;

export function SessionsTrend({ buckets }: { buckets: MonthBucket[] }) {
  const c = useBrand();
  const { width: winW } = useWindowDimensions();
  const width = winW - Spacing.M * 2 - Spacing.M * 2;

  const model = useMemo(() => {
    const plotW = width - PAD.left - PAD.right;
    const plotH = CHART_H - PAD.top - PAD.bottom;
    if (!buckets.length) return null;

    const vals = buckets.map((b) => b.count);
    const maxV = Math.max(1, ...vals);
    const points = buckets.map((bucket, i) => {
      const x = PAD.left + (buckets.length === 1 ? plotW / 2 : (i / (buckets.length - 1)) * plotW);
      const y = PAD.top + plotH - (bucket.count / maxV) * plotH;
      return { x, y, bucket };
    });
    const linePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
    const area =
      `M ${points[0].x} ${PAD.top + plotH} ` +
      points.map((p) => `L ${p.x} ${p.y}`).join(' ') +
      ` L ${points[points.length - 1].x} ${PAD.top + plotH} Z`;

    return { points, linePoints, area, plotH };
  }, [buckets, width]);

  return (
    <View style={[styles.card, softShadow, { backgroundColor: c.surface }]}>
      <Text style={[styles.title, { color: c.text }]}>Sur les 6 derniers mois</Text>
      <Text style={[styles.sub, { color: c.muted }]}>Séances par mois</Text>
      {!model ? (
        <Text style={[styles.empty, { color: c.muted }]}>Pas encore de séances</Text>
      ) : (
        <>
          <Svg width={width} height={CHART_H}>
            <Defs>
              <LinearGradient id="sessionsFill" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.primary} stopOpacity="0.28" />
                <Stop offset="1" stopColor={c.primary} stopOpacity="0.02" />
              </LinearGradient>
            </Defs>
            <Path d={model.area} fill="url(#sessionsFill)" />
            <Polyline
              points={model.linePoints}
              fill="none"
              stroke={c.primary}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {model.points.map((p) => (
              <Circle
                key={p.bucket.key}
                cx={p.x}
                cy={p.y}
                r={5}
                fill={c.surface}
                stroke={c.primary}
                strokeWidth={2.5}
              />
            ))}
          </Svg>
          <View style={[styles.xRow, { paddingLeft: PAD.left, paddingRight: PAD.right }]}>
            {buckets.map((b) => (
              <Text key={b.key} style={[styles.xLabel, { color: c.muted }]}>
                {b.label}
              </Text>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.XL,
    padding: Spacing.M,
    gap: Spacing.XXS,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  sub: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    marginBottom: Spacing.S,
  },
  empty: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    paddingVertical: Spacing.L,
    textAlign: 'center',
  },
  xRow: {
    flexDirection: 'row',
  },
  xLabel: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: FontSize.XXS,
    textAlign: 'center',
  },
});
