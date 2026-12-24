import { router, useFocusEffect } from 'expo-router';
import { CalendarDays, Info } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarInset } from '@/components/AppTabBar';
import { HapticPressable } from '@/components/HapticPressable';
import { AppIcon } from '@/components/AppIcon';
import { membersOnly } from '@/components/MembersOnly';
import { BookingRanking } from '@/components/community/BookingRanking';
import { MyRankCard } from '@/components/community/MyRankCard';
import { RankPodium } from '@/components/community/RankPodium';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { SelectMenu } from '@/components/SelectMenu';
import { useTvBarSpace } from '@/components/tv/TvMiniBar';
import {
  loadRanks,
  loadSessionStats,
  monthOptions,
  podiumTitle,
  yearOptions,
  type RankEntry,
  type RankPeriod,
} from '@/lib/bookingStats';
import { errMsg } from '@/lib/supabase';
import { Spacing, textStyles } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

type Kind = RankPeriod['kind'];

const KINDS: { value: Kind; label: string }[] = [
  { value: 'month', label: 'Mois' },
  { value: 'year', label: 'Année' },
  { value: 'all', label: 'Depuis toujours' },
];

function CommunityScreen() {
  const box = useActiveBox();
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  // Barre « Sur la TV » (coachs) : le bas du contenu reste visible au-dessus.
  const tvBar = useTvBarSpace();

  const now = new Date();
  const [kind, setKind] = useState<Kind>('month');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [since, setSince] = useState<string | null>(null);
  const [rows, setRows] = useState<RankEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);

  const period = useMemo<RankPeriod>(
    () => (kind === 'all' ? { kind } : kind === 'year' ? { kind, year } : { kind, year, month }),
    [kind, year, month],
  );

  const load = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await loadRanks(box.id, period);
      if (id !== request.current) return;
      setRows(next);
      setError(null);
    } catch (e) {
      if (id === request.current) setError(errMsg(e));
    }
  }, [box.id, period]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useFocusEffect(
    useCallback(() => {
      loadSessionStats(box.id).then(
        (s) => setSince(s.since),
        () => undefined,
      );
    }, [box.id]),
  );

  const reset = () => {
    setRows(null);
    setError(null);
  };

  const changeKind = (next: Kind) => {
    const today = new Date();
    reset();
    setKind(next);
    setYear(today.getFullYear());
    setMonth(today.getMonth() + 1);
  };

  const months = useMemo(() => monthOptions(since), [since]);
  const years = useMemo(() => yearOptions(since), [since]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const showInfo = () =>
    Alert.alert(
      'Comment c’est compté',
      'Une séance compte quand ta réservation est confirmée et que le cours a commencé. La liste d’attente ne compte pas.',
    );

  const podiumCount = rows ? Math.min(3, rows.filter((r) => r.sessions > 0).length) : 0;
  const top = rows ? [0, 1, 2].map((i) => (i < podiumCount ? rows[i] : null)) : [];
  const rest = rows ? rows.slice(podiumCount) : [];
  const me = rows?.find((r) => r.isMe);

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader
        title="Leaderboard"
        logo
        right={
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Comment c’est compté"
            hitSlop={10}
            onPress={showInfo}>
            <AppIcon icon={Info} size={26} color={c.onPrimary} />
          </HapticPressable>
        }>
        <View style={styles.filters}>
          {kind === 'month' ? (
            <SelectMenu
              tone="primary"
              icon={CalendarDays}
              title="Mois"
              label={months.find((m) => m.year === year && m.month === month)?.label ?? ''}
              options={months.map((m) => ({ value: `${m.year}-${m.month}`, label: m.label }))}
              value={`${year}-${month}`}
              onChange={(v) => {
                const [y, m] = v.split('-').map(Number);
                reset();
                setYear(y);
                setMonth(m);
              }}
            />
          ) : kind === 'year' ? (
            <SelectMenu
              tone="primary"
              icon={CalendarDays}
              title="Année"
              label={String(year)}
              options={years.map((y) => ({ value: String(y), label: String(y) }))}
              value={String(year)}
              onChange={(v) => {
                reset();
                setYear(Number(v));
              }}
            />
          ) : null}
          <SelectMenu
            tone="primary"
            title="Période"
            label={KINDS.find((k) => k.value === kind)?.label ?? ''}
            options={KINDS}
            value={kind}
            onChange={changeKind}
          />
        </View>
      </PrimaryHeader>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabBarInset(insets.bottom) + tvBar }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.link} />}
        showsVerticalScrollIndicator={false}>
        {error ? (
          <Text style={[t.body, styles.center, { color: c.danger }]}>{error}</Text>
        ) : !rows ? (
          <ActivityIndicator color={c.link} style={{ marginTop: Spacing.L }} />
        ) : (
          <>
            <RankPodium
              title={podiumTitle(period)}
              top={top}
              onSelect={(entry) => {
                if (entry.userId) router.push(`/adherent/${entry.userId}`);
              }}
            />
            {me ? <MyRankCard entry={me} /> : null}
            <BookingRanking
              rows={rest}
              onSelect={(entry) => {
                if (entry.userId) router.push(`/adherent/${entry.userId}`);
              }}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    paddingHorizontal: Spacing.M,
    paddingTop: Spacing.L,
    gap: Spacing.XL,
  },
  filters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  center: {
    marginTop: Spacing.M,
    textAlign: 'center',
  },
});

export default membersOnly(CommunityScreen);
