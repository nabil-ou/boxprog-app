import { SlidersHorizontal } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { HapticPressable } from '@/components/HapticPressable';
import { membersOnly } from '@/components/MembersOnly';
import { SessionDetailSheet } from '@/components/booking/SessionDetailSheet';
import { SessionSlotRow } from '@/components/booking/SessionSlotRow';
import { SessionTypeChips } from '@/components/booking/SessionTypeChips';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { DateScroller } from '@/components/today/DateScroller';
import { bookClass, cancelClass, isSessionUpcoming, loadSessions, type Session } from '@/lib/booking';
import { longDate, todayIso } from '@/lib/dates';
import { onBookingsChanged } from '@/lib/reminders';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, textStyles } from '@/lib/theme';
import { useBox, useBrand } from '@/providers/BoxProvider';

function BookSessionScreen() {
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { box } = useBox();
  const today = todayIso();
  const [day, setDay] = useState(today);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [type, setType] = useState('all');
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Session | null>(null);

  const reload = useCallback(async () => {
    if (!box) {
      setSessions([]);
      setLoading(false);
      return;
    }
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
  }, [box, day]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const upcoming = useMemo(
    () => sessions.filter((s) => isSessionUpcoming(s.day, s.start)),
    [sessions],
  );

  useEffect(() => {
    if (type !== 'all' && !upcoming.some((s) => s.type === type)) setType('all');
  }, [upcoming, type]);

  const filters = useMemo(() => {
    const names = [...new Set(upcoming.map((s) => s.type))];
    return [{ value: 'all', label: 'Tous' }, ...names.map((name) => ({ value: name, label: name }))];
  }, [upcoming]);

  const shown = type === 'all' ? upcoming : upcoming.filter((s) => s.type === type);
  const dayLabel = day === today ? 'Aujourd’hui' : longDate(day);
  const open = selected ? shown.find((s) => s.id === selected.id && s.day === selected.day) ?? selected : null;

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
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Réserver une séance" back />

      <View style={[styles.scrollerBand, { backgroundColor: c.primary }]}>
        <DateScroller value={day} today={today} minDate={today} onChange={setDay} />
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
        contentContainerStyle={[
          styles.list,
          { paddingBottom: pageBottomInset(insets.bottom) },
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
            <SessionSlotRow key={`${item.id}-${item.day}`} item={item} onPress={() => setSelected(item)} />
          ))
        )}
      </ScrollView>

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

export default membersOnly(BookSessionScreen);
