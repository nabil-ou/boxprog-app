import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormError } from '@/components/FormError';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { PrProgressChart } from '@/components/records/PrProgressChart';
import { asPersonalRecords, loadMemberProfile, peekMemberProfile, type MemberProfile } from '@/lib/memberProfile';
import { entriesFor, formatPrDate, formatPrValue, historyTitle } from '@/lib/records';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';
import { usePersonalRecords } from '@/providers/RecordsProvider';

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function MemberPrScreen() {
  const { userId: rawUser, movementId: rawMovement } = useLocalSearchParams<{ userId: string; movementId: string }>();
  const userId = param(rawUser) ?? '';
  const movementId = param(rawMovement) ?? '';
  const { session } = useAuth();
  const box = useActiveBox();
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const { findMovement } = usePersonalRecords();
  const movement = useMemo(() => (movementId ? findMovement(movementId) : undefined), [movementId, findMovement]);
  const [profile, setProfile] = useState<MemberProfile | null>(() => (userId ? peekMemberProfile(box.id, userId) : null));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      setProfile(null);
      setError('Adhérent introuvable');
      return;
    }
    setProfile(peekMemberProfile(box.id, userId));
    setError(null);
  }, [box.id, userId]);

  const load = useCallback(() => {
    if (!userId) return;
    loadMemberProfile(box.id, userId).then(
      (next) => {
        setProfile(next);
        setError(null);
      },
      (err: unknown) => setError(err instanceof Error ? err.message : 'Impossible de charger le PR'),
    );
  }, [box.id, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const history = useMemo(() => {
    if (!profile || !movement) return [];
    return entriesFor(asPersonalRecords(profile.records, movement.id), movement.unit);
  }, [profile, movement]);

  if (!movement) {
    return (
      <View style={[styles.root, { backgroundColor: c.background }]}>
        <PrimaryHeader title="PR" back />
        <Text style={[styles.missing, { color: c.muted }]}>Mouvement introuvable</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title={movement.name} back />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.L }]}
        showsVerticalScrollIndicator={false}>
        {error && !profile ? <FormError message={error} /> : null}
        {!profile && !error ? <ActivityIndicator color={c.link} style={styles.spinner} /> : null}
        {profile && !profile.shareRecords && userId !== session?.user.id ? (
          <Text style={[styles.missing, { color: c.muted }]}>Ses PR ne sont pas partagés.</Text>
        ) : profile ? (
          <>
            <PrProgressChart entries={history} unit={movement.unit} />
            <Text style={[styles.section, { color: c.text }]}>{historyTitle(movement.unit)}</Text>
            <View style={[styles.history, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
              {history.length === 0 ? (
                <Text style={[styles.empty, { color: c.muted }]}>Aucune perf enregistrée</Text>
              ) : (
                history.map((entry, index) => (
                  <View
                    key={entry.id}
                    style={[
                      styles.row,
                      index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
                    ]}>
                    <Text style={[styles.date, { color: c.muted }]}>{formatPrDate(entry.date)}</Text>
                    <View style={styles.right}>
                      <Text style={[styles.value, { color: c.text }]}>{formatPrValue(entry.value, movement.unit)}</Text>
                      {entry.isPr ? (
                        <View style={[styles.badge, { backgroundColor: c.accent }]}>
                          <Text style={[styles.badgeText, { color: c.onAccent }]}>PR</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: Spacing.M,
    gap: Spacing.M,
  },
  spinner: {
    marginTop: Spacing.XL,
  },
  missing: {
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: FontSize.S,
    marginTop: Spacing.L,
  },
  section: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  history: {
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.S,
    paddingHorizontal: Spacing.M,
    paddingVertical: Spacing.S,
    minHeight: 48,
  },
  date: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  value: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
    fontVariant: ['tabular-nums'],
  },
  badge: {
    paddingHorizontal: Spacing.XS + 2,
    paddingVertical: 2,
    borderRadius: BorderRadius.FULL,
  },
  badgeText: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  empty: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    textAlign: 'center',
    padding: Spacing.L,
  },
});
