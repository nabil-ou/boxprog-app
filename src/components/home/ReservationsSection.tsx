import { router, useFocusEffect } from 'expo-router';
import { Calendar, ChevronRight } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { SessionDetailSheet } from '@/components/booking/SessionDetailSheet';
import { ReservationCard } from '@/components/home/ReservationCard';
import { reservationFromSession } from '@/components/home/mock';
import { bookClass, cancelClass, isSessionUpcoming, loadMyBookings, type Session } from '@/lib/booking';
import { longDate } from '@/lib/dates';
import { onBookingsChanged } from '@/lib/reminders';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, textStyles } from '@/lib/theme';
import { useBox, useBrand } from '@/providers/BoxProvider';

export function ReservationsSection() {
  const c = useBrand();
  const t = textStyles(c);
  const { box, access } = useBox();
  const openList = () => router.push('/reservations');
  const openBooking = () => router.push('/(tabs)/reserver');
  const [sessions, setSessions] = useState<Session[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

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

  const upcoming = useMemo(
    () => sessions.filter((s) => isSessionUpcoming(s.day, s.start)),
    [sessions],
  );
  const cards = useMemo(() => upcoming.map(reservationFromSession), [upcoming]);
  const selected = upcoming.find((s) => `${s.id}-${s.day}` === selectedId) ?? null;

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

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={t.titleSection}>Mes réservations</Text>
        <HapticPressable accessibilityRole="button" hitSlop={8} style={styles.seeAll} onPress={openList}>
          <Text style={[styles.seeAllText, { color: c.accent }]}>Tout voir</Text>
          <AppIcon icon={ChevronRight} size={14} color={c.accent} />
        </HapticPressable>
      </View>

      {loading ? null : error ? (
        <Text style={[styles.empty, { color: c.muted }]}>{error}</Text>
      ) : cards.length === 0 ? (
        <Text style={[styles.empty, { color: c.muted }]}>Aucune réservation à venir.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carousel}>
          {cards.map((item) => (
            <ReservationCard key={item.id} item={item} onPress={() => setSelectedId(item.id)} />
          ))}
        </ScrollView>
      )}

      <HapticPressable
        accessibilityRole="button"
        onPress={openBooking}
        style={({ pressed }) => [
          styles.cta,
          softShadow,
          { backgroundColor: c.primary, opacity: pressed ? 0.9 : 1 },
        ]}>
        <AppIcon icon={Calendar} size={18} color={c.accent} />
        <Text style={[styles.ctaLabel, { color: c.onPrimary }]}>Réserver une séance</Text>
        <AppIcon icon={ChevronRight} size={18} color={c.onPrimary} />
      </HapticPressable>

      {selected ? (
        <SessionDetailSheet
          key={`${selected.id}-${selected.day}`}
          session={selected}
          onClose={() => setSelectedId(null)}
          onBooked={onBooked}
          onCancel={onCancel}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: Spacing.M,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.M,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  carousel: {
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  empty: {
    paddingHorizontal: Spacing.M,
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  cta: {
    marginHorizontal: Spacing.M,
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
