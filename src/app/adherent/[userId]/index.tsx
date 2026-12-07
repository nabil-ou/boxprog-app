import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { Avatar } from '@/components/Avatar';
import { FormError } from '@/components/FormError';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { BadgeThumb } from '@/components/profile/BadgeThumb';
import { PrCategoryRow } from '@/components/records/PrCategoryRow';
import { PrRecordList } from '@/components/records/PrRecordList';
import {
  bestValues,
  loadMemberProfile,
  memberTrophies,
  peekMemberProfile,
  prGroups,
  type MemberProfile,
} from '@/lib/memberProfile';
import { mySharing } from '@/lib/membership';
import { type PrCategory } from '@/lib/records';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';
import { usePersonalRecords } from '@/providers/RecordsProvider';

type Tab = 'badges' | 'pr';

const TABS: { id: Tab; label: string }[] = [
  { id: 'badges', label: 'Collection' },
  { id: 'pr', label: 'PR' },
];

/** « a, b et c » */
function joinList(items: string[]) {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}` : (items[0] ?? '');
}

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default function MemberProfileScreen() {
  const { userId: rawId } = useLocalSearchParams<{ userId: string }>();
  const userId = param(rawId) ?? '';
  const { session } = useAuth();
  const box = useActiveBox();
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState<MemberProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('badges');
  const [category, setCategory] = useState<PrCategory>('lift');
  const { boxMovements } = usePersonalRecords();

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
      (err: unknown) => setError(err instanceof Error ? err.message : 'Impossible de charger le profil'),
    );
  }, [box.id, userId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const isMine = userId === session?.user.id;
  const canBadges = isMine || Boolean(profile?.shareCollection);
  const canPr = isMine || Boolean(profile?.shareRecords);
  const tabs = TABS.filter((item) => (item.id === 'badges' ? canBadges : canPr));
  const current: Tab | undefined = tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id;
  const sharing = mySharing(box);
  const hiddenFromOthers = [
    !sharing.photo && 'ta photo',
    profile && !profile.shareRecords && 'tes PR',
    profile && !profile.shareCollection && 'ta collection',
  ].filter(Boolean) as string[];
  const notShared =
    tabs.length === 1
      ? current === 'badges'
        ? 'Ses PR ne sont pas partagés.'
        : 'Sa collection n’est pas partagée.'
      : null;
  const values = useMemo(() => bestValues(profile?.records ?? [], boxMovements), [profile, boxMovements]);
  const groups = useMemo(
    () => prGroups(profile?.records ?? [], category, boxMovements),
    [profile, category, boxMovements],
  );
  const trophies = useMemo(() => memberTrophies(profile?.records ?? [], profile?.sex ?? null), [profile]);

  const openPr = (movementId: string) => {
    if (!userId) return;
    router.push(`/adherent/${userId}/${movementId}`);
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Profil" back />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.L }]}
        showsVerticalScrollIndicator={false}>
        {error && !profile ? <FormError message={error} /> : null}
        {!profile && !error ? <ActivityIndicator color={c.link} style={styles.spinner} /> : null}
        {profile ? (
          <>
            <View style={[styles.identity, softShadow, { backgroundColor: c.surface }]}>
              <Avatar name={profile.displayName} uri={profile.avatarUrl} size={96} />
              <Text style={[styles.name, { color: c.text }]}>{profile.displayName}</Text>
              {isMine && hiddenFromOthers.length ? (
                <Text style={[styles.note, { color: c.muted }]}>
                  Les autres adhérents ne voient pas {joinList(hiddenFromOthers)}.
                </Text>
              ) : null}
            </View>

            {!tabs.length ? (
              <View style={[styles.private, softShadow, { backgroundColor: c.surface }]}>
                <AppIcon icon={Lock} size={24} color={c.muted} />
                <Text style={[styles.privateTitle, { color: c.text }]}>Profil privé</Text>
                <Text style={[styles.note, { color: c.muted }]}>
                  {profile.displayName} a choisi de ne pas montrer sa collection et ses PR.
                </Text>
              </View>
            ) : (
              <>
                {tabs.length > 1 ? (
                  <View style={styles.tabs} accessibilityRole="tablist">
                    {tabs.map((item) => {
                      const on = current === item.id;
                      return (
                        <HapticPressable
                          key={item.id}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: on }}
                          onPress={() => setTab(item.id)}
                          style={styles.tab}>
                          <Text
                            style={[
                              styles.tabLabel,
                              { color: on ? c.text : c.muted, fontFamily: on ? font.semibold : font.medium },
                            ]}>
                            {item.label}
                          </Text>
                          <View style={[styles.underline, { backgroundColor: on ? c.accent : 'transparent' }]} />
                        </HapticPressable>
                      );
                    })}
                  </View>
                ) : null}

                {current === 'badges' ? (
                  <View style={[styles.badges, softShadow, { backgroundColor: c.surface }]}>
                    {trophies.length ? (
                      <>
                        <Text style={[styles.count, { color: c.muted }]}>
                          {trophies.length > 1 ? `${trophies.length} trophées débloqués` : '1 trophée débloqué'}
                        </Text>
                        <View style={styles.grid}>
                          {trophies.map((badge) => (
                            <View key={badge.id} style={styles.cell}>
                              <BadgeThumb
                                badge={badge}
                                size={80}
                                onPress={() => router.push(`/adherent/${userId}/trophee/${badge.id}`)}
                              />
                            </View>
                          ))}
                        </View>
                      </>
                    ) : (
                      <Text style={[styles.empty, { color: c.muted }]}>Aucun trophée pour l’instant.</Text>
                    )}
                  </View>
                ) : (
                  <>
                    <PrCategoryRow value={category} onChange={setCategory} />
                    {groups.length ? (
                      <PrRecordList title="Records" groups={groups} values={values} onOpen={openPr} />
                    ) : (
                      <Text style={[styles.empty, { color: c.muted }]}>Aucun PR dans cette catégorie.</Text>
                    )}
                  </>
                )}
                {notShared ? <Text style={[styles.note, { color: c.muted }]}>{notShared}</Text> : null}
              </>
            )}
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
  identity: {
    alignItems: 'center',
    gap: Spacing.S,
    borderRadius: BorderRadius.XL,
    padding: Spacing.L,
  },
  name: {
    fontFamily: font.semibold,
    fontSize: FontSize.XL,
    fontWeight: FontWeight.SEMI_BOLD,
    textAlign: 'center',
  },
  tabs: {
    flexDirection: 'row',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.XS,
  },
  tabLabel: {
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  underline: {
    alignSelf: 'stretch',
    marginHorizontal: Spacing.L,
    height: 3,
    borderRadius: 2,
  },
  badges: {
    borderRadius: BorderRadius.XL,
    paddingVertical: Spacing.M,
    paddingHorizontal: Spacing.S,
  },
  count: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: Spacing.XS,
  },
  cell: {
    width: '33.333%',
    paddingHorizontal: Spacing.XS,
    paddingVertical: Spacing.S,
    alignItems: 'center',
  },
  private: {
    alignItems: 'center',
    gap: Spacing.XS,
    borderRadius: BorderRadius.XL,
    padding: Spacing.L,
  },
  privateTitle: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  note: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    textAlign: 'center',
  },
  empty: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    textAlign: 'center',
    padding: Spacing.L,
  },
});
