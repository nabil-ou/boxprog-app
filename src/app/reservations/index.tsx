import { router, useFocusEffect } from 'expo-router';
import { Calendar, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { SessionDetailSheet } from '@/components/booking/SessionDetailSheet';
import { SessionSlotRow } from '@/components/booking/SessionSlotRow';
import {
  bookClass,
  cancelClass,
  isSessionUpcoming,
  loadMyBookingHistory,
  loadMyBookings,
  type Session,
} from '@/lib/booking';
import { addDays, longDate, todayIso } from '@/lib/dates';
import { onBookingsChanged } from '@/lib/reminders';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, textStyles } from '@/lib/theme';
import { useBox, useBrand } from '@/providers/BoxProvider';

type DayGroup = { day: string; items: Session[] };

function dayHeading(day: string, today: string): string {
  if (day === today) return 'Aujourd’hui';
  if (day === addDays(today, 1)) return 'Demain';
  if (day === addDays(today, -1)) return 'Hier';
  const label = longDate(day);
  return day.slice(0, 4) === today.slice(0, 4) ? label : `${label} ${day.slice(0, 4)}`;
}

/** Regroupe par jour en gardant l’ordre de la liste reçue. */
function groupByDay(list: Session[]): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const session of list) {
    const last = groups[groups.length - 1];
    if (last?.day === session.day) last.items.push(session);
    else groups.push({ day: session.day, items: [session] });
  }
  return groups;
}

const sameSlot = (a: Session, b: Session) => a.id === b.id && a.day === b.day;

export default function ReservationsScreen() {
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { box, access } = useBox();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [history, setHistory] = useState<Session[]>([]);
  const [selected, setSelected] = useState<{ session: Session; past: boolean } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const upcoming = useMemo(
    () =>
      sessions
        .filter((s) => isSessionUpcoming(s.day, s.start))
        .sort((a, b) =>
          a.day === b.day ? a.start.localeCompare(b.start) : a.day.localeCompare(b.day),
        ),
    [sessions],
  );

  const upcomingByDay = useMemo(() => groupByDay(upcoming), [upcoming]);
  const historyByDay = useMemo(() => groupByDay(history), [history]);

  const today = todayIso();

  const reload = useCallback(async () => {
    if (access === 'loading') return;
    if (!box || access !== 'active') {
      setSessions([]);
      setHistory([]);
      setLoading(false);
      return;
    }
    try {
      const [next, past] = await Promise.all([loadMyBookings(box.id), loadMyBookingHistory(box.id)]);
      setSessions(next);
      setHistory(past);
      setError('');
    } catch (e) {
      setSessions([]);
      setHistory([]);
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [box, access]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const open =
    selected != null
      ? (selected.past ? history : upcoming).find((s) => sameSlot(s, selected.session)) ??
        selected.session
      : null;

  const onBooked = async (session: Session) => {
    try {
      const status = await bookClass(session.id, session.day);
      await reload();
      if (box) await onBookingsChanged(box.id, box.name, status === 'booked');
      if (status === 'waitlist') {
        Alert.alert(
          'Inscrit sur la liste d’attente',
          `Tu es inscrit sur la liste d’attente pour ${session.type} le ${longDate(session.day)} à ${session.start}. Tu n’as pas encore de place : tu seras confirmé si une place se libère.`,
        );
      } else {
        Alert.alert(
          'Réservation confirmée',
          `${session.type} le ${longDate(session.day)} à ${session.start}.`,
        );
      }
      return true;
    } catch (e) {
      Alert.alert('Réservation impossible', errMsg(e));
      return false;
    }
  };

  const onCancel = async (session: Session) => {
    try {
      await cancelClass(session.id, session.day);
      await reload();
      if (box) void onBookingsChanged(box.id, box.name, false);
      return true;
    } catch (e) {
      Alert.alert('Réservation impossible', errMsg(e));
      return false;
    }
  };

  const renderGroups = (groups: DayGroup[], past: boolean) =>
    groups.map(({ day, items }) => (
      <View key={day} style={styles.dayGroup}>
        <Text style={[t.label, { color: c.muted }]}>{dayHeading(day, today)}</Text>
        {items.map((item) => (
          <SessionSlotRow
            key={`${item.id}-${item.day}`}
            item={item}
            variant={past ? 'history' : 'member'}
            onPress={() => setSelected({ session: item, past })}
          />
        ))}
      </View>
    ));

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      {loading ? (
        <ActivityIndicator color={c.link} style={styles.spinner} />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.L },
          ]}
          showsVerticalScrollIndicator={false}>
          {error ? (
            <Text style={[t.body, styles.message, { color: c.muted }]}>{error}</Text>
          ) : (
            <>
              <View style={styles.section}>
                <Text style={t.titleSection}>À venir</Text>
                {upcomingByDay.length === 0 ? (
                  <Text style={[t.body, { color: c.muted }]}>Aucune réservation à venir.</Text>
                ) : (
                  renderGroups(upcomingByDay, false)
                )}
              </View>

              <HapticPressable
                accessibilityRole="button"
                onPress={() => router.push('/(tabs)/reserver')}
                style={({ pressed }) => [
                  styles.cta,
                  softShadow,
                  { backgroundColor: c.primary, opacity: pressed ? 0.9 : 1 },
                ]}>
                <AppIcon icon={Calendar} size={18} color={c.accent} />
                <Text style={[styles.ctaLabel, { color: c.onPrimary }]}>Réserver une séance</Text>
                <AppIcon icon={ChevronRight} size={18} color={c.onPrimary} />
              </HapticPressable>

              <View style={styles.section}>
                <Text style={t.titleSection}>Historique</Text>
                {historyByDay.length === 0 ? (
                  <Text style={[t.body, { color: c.muted }]}>Aucune séance passée pour l’instant.</Text>
                ) : (
                  renderGroups(historyByDay, true)
                )}
              </View>
            </>
          )}
        </ScrollView>
      )}

      {open && selected ? (
        <SessionDetailSheet
          key={`${open.id}-${open.day}`}
          session={open}
          readOnly={selected.past}
          onClose={() => setSelected(null)}
          onBooked={onBooked}
          onCancel={onCancel}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  spinner: { marginTop: Spacing.XXL },
  list: {
    padding: Spacing.M,
    gap: Spacing.L,
  },
  section: {
    gap: Spacing.M,
  },
  dayGroup: {
    gap: Spacing.S,
  },
  message: {
    marginTop: Spacing.XL,
    marginBottom: Spacing.M,
    textAlign: 'center',
    paddingHorizontal: Spacing.M,
  },
  cta: {
    minHeight: 52,
    borderRadius: BorderRadius.L,
    paddingHorizontal: Spacing.M,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  ctaLabel: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
});
