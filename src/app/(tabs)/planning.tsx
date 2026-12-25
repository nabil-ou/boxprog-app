import { router, useFocusEffect } from 'expo-router';
import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { HapticPressable } from '@/components/HapticPressable';
import { membersOnly } from '@/components/MembersOnly';
import { SessionRosterSheet } from '@/components/booking/SessionRosterSheet';
import { SessionSlotRow } from '@/components/booking/SessionSlotRow';
import { SessionTypeChips } from '@/components/booking/SessionTypeChips';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { DateScroller } from '@/components/today/DateScroller';
import { useTvBarSpace } from '@/components/tv/TvMiniBar';
import { loadSessions, type Session } from '@/lib/booking';
import { longDate, todayIso } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, textStyles } from '@/lib/theme';
import type { Role } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const STAFF_ROLES = new Set<Role>(['owner', 'admin', 'coach']);

const rowKey = (s: Session) => `${s.id}-${s.day}`;

/**
 * Heure où se place le planning du jour : l'heure en cours jusqu'à la demie, la suivante après
 * (19:15 → 19:00, 19:40 → 20:00).
 */
function targetHour(now = new Date()): string {
  const h = now.getHours() + (now.getMinutes() >= 30 ? 1 : 0);
  return `${String(h).padStart(2, '0')}:00`;
}

function PlanningScreen() {
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  // Barre « Sur la TV » (coachs) : le bas du contenu reste visible au-dessus.
  const tvBar = useTvBarSpace();
  const box = useActiveBox();
  const today = todayIso();
  const [day, setDay] = useState(today);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [type, setType] = useState('all');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Session | null>(null);

  // Chaque entrée dans le planning (il reste monté entre deux visites, comme un onglet) : aujourd'hui, placé une fois à
  // l'heure actuelle ; un retour sur aujourd'hui par le bandeau des jours aussi. Ensuite le coach défile comme il veut.
  const listRef = useRef<ScrollView>(null);
  const autoScroll = useRef(true);
  const [visit, setVisit] = useState(0);
  // Position de chaque séance dans la liste, relevée à la mise en page.
  const rowY = useRef(new Map<string, number>());
  const listH = useRef(0);
  const contentH = useRef(0);
  useEffect(() => {
    autoScroll.current = day === today;
  }, [day, today]);
  useFocusEffect(
    useCallback(() => {
      setDay(todayIso());
      setVisit((v) => v + 1);
      autoScroll.current = true;
    }, []),
  );

  const isStaff = Boolean(box.my_role && STAFF_ROLES.has(box.my_role));

  useEffect(() => {
    if (!isStaff) router.back();
  }, [isStaff]);

  const reload = useCallback(async () => {
    rowY.current.clear();
    setLoading(true);
    try {
      setSessions(await loadSessions(box.id, day));
      setError('');
    } catch (e) {
      setSessions([]);
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [box.id, day]);

  useEffect(() => {
    if (!isStaff) return;
    void reload();
  }, [isStaff, reload]);

  // Après un changement dans l'appel (absent, entrée, ajout) : les compteurs se mettent à jour sans recharger la liste.
  const refresh = useCallback(async () => {
    try {
      setSessions(await loadSessions(box.id, day));
    } catch {
      // Compteurs à jour au prochain chargement.
    }
  }, [box.id, day]);

  useEffect(() => {
    if (type !== 'all' && !sessions.some((s) => s.type === type)) setType('all');
  }, [sessions, type]);

  const filters = useMemo(() => {
    const names = [...new Set(sessions.map((s) => s.type))];
    return [{ value: 'all', label: 'Tous' }, ...names.map((name) => ({ value: name, label: name }))];
  }, [sessions]);

  const shown = type === 'all' ? sessions : sessions.filter((s) => s.type === type);
  const dayLabel = day === today ? 'Aujourd’hui' : longDate(day);
  const open = selected ? shown.find((s) => s.id === selected.id && s.day === selected.day) ?? selected : null;

  // Première séance à l'heure visée ou après ; aucune : la dernière de la journée.
  let nowKey: string | null = null;
  if (day === today && shown.length) {
    const at = targetHour();
    const s = shown.find((x) => x.start >= at) ?? shown[shown.length - 1];
    nowKey = rowKey(s);
  }
  const scrollToRow = useCallback((y: number) => {
    if (!autoScroll.current) return;
    autoScroll.current = false;
    // Après la mise en page : hauteurs de la liste et de son contenu à jour, pour ne pas défiler au-delà du bas.
    requestAnimationFrame(() => {
      const max = Math.max(0, contentH.current - listH.current);
      listRef.current?.scrollTo({ y: Math.min(y, max), animated: false });
    });
  }, []);
  // Retour dans le planning déjà affiché : la liste ne bouge pas, on reprend la position relevée.
  useEffect(() => {
    if (loading || !nowKey) return;
    const y = rowY.current.get(nowKey);
    if (y != null) scrollToRow(y);
  }, [visit, loading, nowKey, scrollToRow]);

  if (!isStaff) {
    return <View style={[styles.root, { backgroundColor: c.background }]} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Planning" back />

      <View style={[styles.scrollerBand, { backgroundColor: c.primary }]}>
        <DateScroller value={day} today={today} onChange={setDay} />
      </View>

      <View style={styles.dayRow}>
        <Text style={[t.titleSection, styles.dayTitle]} numberOfLines={1}>
          {dayLabel}
        </Text>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel="Filtres"
          accessibilityState={{ expanded: filtersOpen }}
          onPress={() => setFiltersOpen((v) => !v)}
          style={({ pressed }) => [
            styles.filterBtn,
            {
              backgroundColor: filtersOpen ? c.primary : c.surface,
              borderColor: filtersOpen ? c.accent : c.border,
              opacity: pressed ? 0.85 : 1,
            },
          ]}>
          <AppIcon icon={SlidersHorizontal} size={18} color={filtersOpen ? c.onPrimary : c.text} />
        </HapticPressable>
      </View>

      {filtersOpen && filters.length > 1 ? (
        <View style={styles.chips}>
          <SessionTypeChips value={type} options={filters} onChange={setType} />
        </View>
      ) : null}

      <ScrollView
        ref={listRef}
        onLayout={(e) => (listH.current = e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => (contentH.current = h)}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: pageBottomInset(insets.bottom) + tvBar },
        ]}
        showsVerticalScrollIndicator={false}>
        {loading ? (
          <Text style={[t.body, styles.empty]}>Chargement…</Text>
        ) : error ? (
          <Text style={[t.body, styles.empty]}>{error}</Text>
        ) : shown.length === 0 ? (
          <Text style={[t.body, styles.empty]}>Aucune séance pour ce jour.</Text>
        ) : (
          shown.map((item) => (
            <View
              key={rowKey(item)}
              onLayout={(e) => {
                const k = rowKey(item);
                rowY.current.set(k, e.nativeEvent.layout.y);
                if (k === nowKey) scrollToRow(e.nativeEvent.layout.y);
              }}>
              <SessionSlotRow item={item} variant="staff" onPress={() => setSelected(item)} />
            </View>
          ))
        )}
      </ScrollView>

      {open ? (
        <SessionRosterSheet
          key={`${open.id}-${open.day}`}
          session={open}
          onClose={() => setSelected(null)}
          onChanged={() => void refresh()}
          onTv={() => {
            // La fiche est une Modal : on la ferme avant d'ouvrir la télécommande, sinon elle resterait par-dessus.
            setSelected(null);
            router.push({ pathname: '/tv', params: { session: JSON.stringify(open) } });
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollerBand: {
    paddingTop: Spacing.XS,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    paddingHorizontal: Spacing.M,
    paddingTop: Spacing.L,
    paddingBottom: Spacing.S,
  },
  dayTitle: {
    flex: 1,
  },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.M,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    paddingBottom: Spacing.S,
  },
  list: {
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.XL,
    fontFamily: font.regular,
    fontSize: FontSize.S,
    fontWeight: FontWeight.NORMAL,
  },
});

export default membersOnly(PlanningScreen);
