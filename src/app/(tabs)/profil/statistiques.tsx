import { router, useFocusEffect } from 'expo-router';
import { CalendarCheck, ChevronLeft, ChevronRight, History } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { membersOnly } from '@/components/MembersOnly';
import { SessionDetailSheet } from '@/components/booking/SessionDetailSheet';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { RegularityHeatmap } from '@/components/profile/RegularityHeatmap';
import { SessionsTrend } from '@/components/profile/SessionsTrend';
import { loadMyBookingHistory, type Session } from '@/lib/booking';
import { loadSessionStats } from '@/lib/bookingStats';
import {
  canShiftPeriod,
  completedSessions,
  currentPeriod,
  heatmapRange,
  lastSixMonthBuckets,
  newPrCount,
  periodLabel,
  relativeSessionDay,
  sessionsByDay,
  sessionsInPeriod,
  shiftPeriod,
  type StatsKind,
  type StatsPeriod,
} from '@/lib/profileStats';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';
import { usePersonalRecords } from '@/providers/RecordsProvider';

const KINDS: { value: StatsKind; label: string }[] = [
  { value: 'month', label: 'Mois' },
  { value: 'year', label: 'Année' },
  { value: 'all', label: 'Tout' },
];

function StatistiquesScreen() {
  const box = useActiveBox();
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const { rows: prRows } = usePersonalRecords();

  const [period, setPeriod] = useState<StatsPeriod>(() => currentPeriod('month'));
  const [since, setSince] = useState<string | null>(null);
  const [history, setHistory] = useState<Session[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Session | null>(null);

  const reload = useCallback(async () => {
    try {
      const [past, stats] = await Promise.all([
        loadMyBookingHistory(box.id),
        loadSessionStats(box.id),
      ]);
      setHistory(past);
      setSince(stats.since);
      setError(null);
    } catch (e) {
      setHistory([]);
      setError(errMsg(e));
    }
  }, [box.id]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const kind: StatsKind = period.kind;

  const changeKind = (next: StatsKind) => {
    setPeriod(next === 'all' ? { kind: 'all' } : currentPeriod(next));
  };

  const periodSessions = useMemo(
    () => (history ? sessionsInPeriod(history, period) : []),
    [history, period],
  );
  const sessionCount = periodSessions.length;
  const prCount = useMemo(() => newPrCount(prRows ?? [], period), [prRows, period]);
  const byDay = useMemo(() => sessionsByDay(history ?? []), [history]);
  const heatRange = useMemo(() => heatmapRange(period, since), [period, since]);
  const trend = useMemo(() => lastSixMonthBuckets(history ?? []), [history]);
  const lastSession = useMemo(() => completedSessions(history ?? [])[0] ?? null, [history]);

  const canPrev = canShiftPeriod(period, -1, since);
  const canNext = canShiftPeriod(period, 1, since);

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Statistiques" back />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: pageBottomInset(insets.bottom) }]}
        showsVerticalScrollIndicator={false}>
        <View style={[styles.segments, { backgroundColor: c.raised }]}>
          {KINDS.map((item) => {
            const active = kind === item.value;
            return (
              <HapticPressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => changeKind(item.value)}
                style={[
                  styles.segment,
                  active && { backgroundColor: c.primary },
                ]}>
                <Text style={[styles.segmentLabel, { color: active ? c.onPrimary : c.muted }]}>
                  {item.label}
                </Text>
              </HapticPressable>
            );
          })}
        </View>

        {period.kind !== 'all' ? (
          <View style={styles.nav}>
            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel="Période précédente"
              disabled={!canPrev}
              hitSlop={8}
              onPress={() => setPeriod((p) => shiftPeriod(p, -1, since))}
              style={{ opacity: canPrev ? 1 : 0.3 }}>
              <AppIcon icon={ChevronLeft} size={20} color={c.text} />
            </HapticPressable>
            <Text style={[styles.navLabel, { color: c.text }]}>{periodLabel(period)}</Text>
            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel="Période suivante"
              disabled={!canNext}
              hitSlop={8}
              onPress={() => setPeriod((p) => shiftPeriod(p, 1, since))}
              style={{ opacity: canNext ? 1 : 0.3 }}>
              <AppIcon icon={ChevronRight} size={20} color={c.text} />
            </HapticPressable>
          </View>
        ) : null}

        {error && !history ? (
          <Text style={[styles.error, { color: c.danger }]}>{error}</Text>
        ) : history == null ? (
          <ActivityIndicator color={c.link} style={{ marginTop: Spacing.XL }} />
        ) : (
          <>
            <View style={[styles.kpi, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiValue, { color: c.link }]}>{sessionCount}</Text>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Séances réalisées</Text>
              </View>
              <View style={[styles.kpiDivider, { backgroundColor: c.border }]} />
              <View style={styles.kpiCell}>
                <Text style={[styles.kpiValue, { color: c.link }]}>{prCount}</Text>
                <Text style={[styles.kpiLabel, { color: c.muted }]}>Nouveaux PR</Text>
              </View>
            </View>

            <RegularityHeatmap
              from={heatRange.from}
              to={heatRange.to}
              byDay={byDay}
              calendar={period.kind === 'month'}
              showMonths={period.kind !== 'month'}
              yearLabels={period.kind === 'all'}
              onOpenSession={setDetail}
            />
            <SessionsTrend buckets={trend} />

            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel="Historique des séances"
              onPress={() => router.push('/reservations')}
              style={({ pressed }) => [
                styles.linkRow,
                softShadow,
                { backgroundColor: c.surface, opacity: pressed ? 0.9 : 1 },
              ]}>
              <View style={[styles.linkIcon, { backgroundColor: c.raised }]}>
                <AppIcon icon={History} size={18} color={c.accent} />
              </View>
              <Text style={[styles.linkLabel, { color: c.text }]}>Historique des séances</Text>
              <AppIcon icon={ChevronRight} size={18} color={c.muted} />
            </HapticPressable>

            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel="Dernière séance"
              disabled={!lastSession}
              onPress={() => lastSession && setDetail(lastSession)}
              style={({ pressed }) => [
                styles.linkRow,
                softShadow,
                {
                  backgroundColor: c.surface,
                  opacity: !lastSession ? 0.55 : pressed ? 0.9 : 1,
                },
              ]}>
              <View style={[styles.linkIcon, { backgroundColor: c.raised }]}>
                <AppIcon icon={CalendarCheck} size={18} color={c.accent} />
              </View>
              <Text style={[styles.linkLabel, { color: c.text }]}>Dernière séance</Text>
              <Text style={[styles.linkMeta, { color: c.muted }]} numberOfLines={1}>
                {lastSession
                  ? `${relativeSessionDay(lastSession.day)} · ${lastSession.type}`
                  : '—'}
              </Text>
              <AppIcon icon={ChevronRight} size={18} color={c.muted} />
            </HapticPressable>
          </>
        )}
      </ScrollView>

      {detail ? (
        <SessionDetailSheet session={detail} onClose={() => setDetail(null)} readOnly />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: Spacing.M,
    gap: Spacing.M,
  },
  segments: {
    flexDirection: 'row',
    borderRadius: BorderRadius.FULL,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.S,
    borderRadius: BorderRadius.FULL,
  },
  segmentLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.L,
  },
  navLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
    minWidth: 160,
    textAlign: 'center',
  },
  kpi: {
    flexDirection: 'row',
    borderRadius: BorderRadius.XL,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.L,
  },
  kpiCell: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.XXS,
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  kpiValue: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXL,
    fontWeight: FontWeight.SEMI_BOLD,
    fontVariant: ['tabular-nums'],
  },
  kpiLabel: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    borderRadius: BorderRadius.XL,
    padding: Spacing.M,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.M,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkLabel: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  linkMeta: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    maxWidth: '40%',
  },
  error: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    marginTop: Spacing.M,
  },
});

export default membersOnly(StatistiquesScreen);
