import { router, useFocusEffect } from 'expo-router';
import { Calendar, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { SessionDetailSheet } from '@/components/booking/SessionDetailSheet';
import { SessionSlotRow } from '@/components/booking/SessionSlotRow';
import { bookClass, cancelClass, loadMyBookings, type Session } from '@/lib/booking';
import { addDays, longDate, todayIso } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, textStyles } from '@/lib/theme';
import { useBox, useBrand } from '@/providers/BoxProvider';

function dayHeading(day: string, today: string): string {
  if (day === today) return 'Aujourd’hui';
  if (day === addDays(today, 1)) return 'Demain';
  return longDate(day);
}

export default function ReservationsScreen() {
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { box, access } = useBox();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selected, setSelected] = useState<Session | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const byDay = useMemo(() => {
    const sorted = [...sessions].sort((a, b) =>
      a.day === b.day ? a.start.localeCompare(b.start) : a.day.localeCompare(b.day),
    );
    const groups: { day: string; items: Session[] }[] = [];
    for (const session of sorted) {
      const last = groups[groups.length - 1];
      if (last?.day === session.day) last.items.push(session);
      else groups.push({ day: session.day, items: [session] });
    }
    return groups;
  }, [sessions]);

  const today = todayIso();

  const reload = useCallback(async () => {
    if (access === 'loading') return;
    if (!box || access !== 'active') {
      setSessions([]);
      setLoading(false);
      return;
    }
    try {
      setSessions(await loadMyBookings(box.id));
      setError('');
    } catch (e) {
      setSessions([]);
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
      ? sessions.find((s) => s.id === selected.id && s.day === selected.day) ?? selected
      : null;

  const onBooked = async (session: Session) => {
    try {
      const status = await bookClass(session.id, session.day);
      await reload();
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
      return true;
    } catch (e) {
      Alert.alert('Réservation impossible', errMsg(e));
      return false;
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      {loading ? (
        <ActivityIndicator color={c.primary} style={styles.spinner} />
      ) : (
        <ScrollView
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.L },
          ]}
          showsVerticalScrollIndicator={false}>
          {error ? (
            <Text style={[t.body, styles.message, { color: c.muted }]}>{error}</Text>
          ) : byDay.length === 0 ? (
            <Text style={[t.body, styles.message, { color: c.muted }]}>
              Aucune réservation à venir.
            </Text>
          ) : (
            byDay.map(({ day, items }) => (
              <View key={day} style={styles.dayGroup}>
                <Text style={t.titleSection}>{dayHeading(day, today)}</Text>
                {items.map((item) => (
                  <SessionSlotRow
                    key={`${item.id}-${item.day}`}
                    item={item}
                    onPress={() => setSelected(item)}
                  />
                ))}
              </View>
            ))
          )}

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
        </ScrollView>
      )}

      {open ? (
        <SessionDetailSheet
          key={`${open.id}-${open.day}`}
          session={open}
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
    marginTop: Spacing.XS,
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
