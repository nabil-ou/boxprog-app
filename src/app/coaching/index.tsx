import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { Avatar } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { PrSearch } from '@/components/records/PrSearch';
import {
  byActivity,
  isAdmin,
  isStaff,
  loadCoachingClients,
  memberName,
  norm,
  type CoachingClient,
} from '@/lib/coaching';
import { dayNum, parse } from '@/lib/dates';
import { BorderRadius, FontSize, FontWeight, Spacing, font, tint } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

/** Espace Coaching : les clients suivis en programmation perso que l'on peut programmer, adhérents et hors box. */
export default function CoachingScreen() {
  const c = useBrand();
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const staff = isStaff(box.my_role);
  const admin = isAdmin(box.my_role);
  // undefined : chargement ; null : migration absente.
  const [clients, setClients] = useState<CoachingClient[] | null | undefined>(undefined);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!staff) router.back();
  }, [staff]);

  const load = useCallback(async () => {
    setClients(await loadCoachingClients(box.id));
  }, [box.id]);

  // Au retour d'une fiche ou d'un nouveau suivi, la liste se met à jour.
  useFocusEffect(
    useCallback(() => {
      if (staff) void load();
    }, [staff, load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const list = (clients || [])
    .filter((x) => !q.trim() || norm(`${memberName(x)} ${x.display_name}`).includes(norm(q.trim())))
    .sort(byActivity);

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Coaching" back />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: pageBottomInset(insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.muted} />}>
        {clients === undefined ? (
          <ActivityIndicator color={c.link} style={styles.spinner} />
        ) : clients === null ? (
          <EmptyState
            icon={Users}
            title="Coaching indisponible"
            body="Le suivi des adhérents en programmation perso n’est pas encore activé pour cette box."
          />
        ) : !clients.length ? (
          <EmptyState
            icon={Users}
            title="Aucun client coaché"
            body={
              admin
                ? 'Les suivis en programmation perso se créent depuis le site.'
                : 'Aucun adhérent coaché ne t’a été confié pour l’instant.'
            }
          />
        ) : (
          <>
            <Text style={[styles.intro, { color: c.muted }]}>
              {clients.length} client{clients.length > 1 ? 's' : ''} suivi{clients.length > 1 ? 's' : ''} en programmation
              perso
            </Text>
            {clients.length > 6 ? (
              <PrSearch value={q} onChangeText={setQ} placeholder="Chercher un client" />
            ) : null}
            {!list.length ? (
              <Text style={[styles.empty, { color: c.muted }]}>Aucun client ne correspond.</Text>
            ) : (
              list.map((x) => {
                const name = memberName(x);
                return (
                  <HapticPressable
                    key={x.user_id}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    onPress={() => router.push({ pathname: '/coaching/[userId]', params: { userId: x.user_id } })}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.9 : 1 },
                    ]}>
                    <Avatar name={name} uri={x.avatar_url} size={40} />
                    <View style={styles.cardText}>
                      <View style={styles.nameRow}>
                        <Text style={[styles.name, styles.nameText, { color: c.text }]} numberOfLines={1}>
                          {name}
                        </Text>
                        {x.external ? (
                          <View style={[styles.tag, { backgroundColor: tint(c.muted, 0.88, c.background) }]}>
                            <Text style={[styles.tagText, { color: c.muted }]}>Hors box</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>
                        {x.coaching_status === 'paused' ? 'En pause · ' : ''}
                        {x.last_day ? `Programmé jusqu’au ${shortDate(x.last_day)}` : 'Rien de programmé'}
                      </Text>
                    </View>
                    {x.feedbacks_7d > 0 ? (
                      <View
                        style={[styles.count, { backgroundColor: c.accent }]}
                        accessibilityLabel={`${x.feedbacks_7d} retour${x.feedbacks_7d > 1 ? 's' : ''} cette semaine`}>
                        <Text style={[styles.countText, { color: c.onAccent }]}>{x.feedbacks_7d}</Text>
                      </View>
                    ) : null}
                    <AppIcon icon={ChevronRight} size={18} color={c.muted} />
                  </HapticPressable>
                );
              })
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
/** « 14 déc. » */
const shortDate = (d: string) => `${dayNum(d)} ${MONTHS_SHORT[parse(d).getMonth()]}`;

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: {
    padding: Spacing.M,
    gap: Spacing.S,
  },
  spinner: {
    marginTop: Spacing.XXL,
  },
  intro: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    marginBottom: Spacing.XXS,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.L,
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    padding: Spacing.S,
    paddingRight: Spacing.M,
    borderRadius: BorderRadius.L,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardText: {
    flex: 1,
    gap: 2,
  },
  count: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontFamily: font.semibold,
    fontSize: 12,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  nameText: {
    flexShrink: 1,
  },
  tag: {
    paddingHorizontal: Spacing.XS,
    paddingVertical: 2,
    borderRadius: BorderRadius.FULL,
  },
  tagText: {
    fontFamily: font.medium,
    fontSize: 11,
    fontWeight: FontWeight.MEDIUM,
  },
  name: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  sub: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
});
