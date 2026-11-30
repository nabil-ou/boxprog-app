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
import { RewardsList } from '@/components/profile/RewardsList';
import { PrCategoryRow } from '@/components/records/PrCategoryRow';
import { PrRecordList } from '@/components/records/PrRecordList';
import { bestValues, loadMemberProfile, peekMemberProfile, prGroups, type MemberProfile } from '@/lib/memberProfile';
import { type PrCategory } from '@/lib/records';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

type Tab = 'pr' | 'badges';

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
  const [tab, setTab] = useState<Tab>('pr');
  const [category, setCategory] = useState<PrCategory>('lift');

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
  const hidden = profile ? !profile.isPublic && !isMine : false;
  const values = useMemo(() => bestValues(profile?.records ?? []), [profile]);
  const groups = useMemo(() => prGroups(profile?.records ?? [], category), [profile, category]);

  const openPr = (movementId: string) => {
    if (!userId) return;
    router.push(`/adherent/${userId}/${movementId}`);
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Profil" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.L }]}
        showsVerticalScrollIndicator={false}>
        {error && !profile ? <FormError message={error} /> : null}
        {!profile && !error ? <ActivityIndicator color={c.primary} style={styles.spinner} /> : null}
        {profile ? (
          <>
            <View style={[styles.identity, softShadow, { backgroundColor: c.surface }]}>
              <Avatar name={profile.displayName} uri={profile.avatarUrl} size={96} />
              <Text style={[styles.name, { color: c.text }]}>{profile.displayName}</Text>
              {!profile.isPublic && isMine ? (
                <Text style={[styles.note, { color: c.muted }]}>Ton profil est privé : les autres ne voient que ton nom et ta photo.</Text>
              ) : null}
            </View>

            {hidden ? (
              <View style={[styles.private, softShadow, { backgroundColor: c.surface }]}>
                <AppIcon icon={Lock} size={24} color={c.muted} />
                <Text style={[styles.privateTitle, { color: c.text }]}>Profil privé</Text>
                <Text style={[styles.note, { color: c.muted }]}>
                  {profile.displayName} a choisi de ne pas montrer ses PR et ses badges.
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.tabs} accessibilityRole="tablist">
                  {(
                    [
                      { id: 'pr' as const, label: 'PR' },
                      { id: 'badges' as const, label: 'Badges' },
                    ] as const
                  ).map((item) => {
                    const on = tab === item.id;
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

                {tab === 'pr' ? (
                  <>
                    <PrCategoryRow value={category} onChange={setCategory} />
                    {groups.length ? (
                      <PrRecordList title="Records" groups={groups} values={values} onOpen={openPr} />
                    ) : (
                      <Text style={[styles.empty, { color: c.muted }]}>Aucun PR dans cette catégorie.</Text>
                    )}
                  </>
                ) : (
                  <View style={[styles.badges, softShadow, { backgroundColor: c.surface }]}>
                    {profile.badges === null ? (
                      <Text style={[styles.empty, { color: c.muted }]}>Les badges ne sont pas encore disponibles.</Text>
                    ) : profile.badges.length ? (
                      <RewardsList rewards={profile.badges} total={0} error={null} />
                    ) : (
                      <Text style={[styles.empty, { color: c.muted }]}>Aucun badge pour l’instant.</Text>
                    )}
                  </View>
                )}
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
    overflow: 'hidden',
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
