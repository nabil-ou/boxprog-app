import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { TrophyDetail } from '@/components/profile/TrophyDetail';
import { badgePrMovementId } from '@/lib/badges';
import { loadMemberProfile, memberBadges, peekMemberProfile, toPersonalRecords, type MemberProfile } from '@/lib/memberProfile';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Trophée d'un autre adhérent, en grand et en lecture seule. */
export default function MemberTrophyScreen() {
  const { userId: rawUser, badgeId: rawBadge } = useLocalSearchParams<{ userId: string; badgeId: string }>();
  const userId = param(rawUser) ?? '';
  const badgeId = param(rawBadge) ?? '';
  const { session } = useAuth();
  const box = useActiveBox();
  const c = useBrand();
  // Déjà en cache quand on arrive depuis la fiche de l'adhérent.
  const [profile, setProfile] = useState<MemberProfile | null>(() => (userId ? peekMemberProfile(box.id, userId) : null));
  const [failed, setFailed] = useState(!userId);

  useEffect(() => {
    if (!userId || profile) return;
    loadMemberProfile(box.id, userId).then(setProfile, () => setFailed(true));
  }, [box.id, userId, profile]);

  const rows = useMemo(() => (profile ? toPersonalRecords(profile.records) : null), [profile]);
  const badge = useMemo(
    () => (profile ? memberBadges(profile.records, profile.sex).find((b) => b.id === badgeId) : undefined),
    [profile, badgeId],
  );

  if (!profile && !failed) {
    return (
      <View style={[styles.loading, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.link} />
      </View>
    );
  }

  return (
    <TrophyDetail
      badge={badge}
      rows={rows}
      owner="member"
      showRecords={userId === session?.user.id || Boolean(profile?.shareRecords)}
      onOpenPr={() => {
        if (badge) router.push(`/adherent/${userId}/${badgePrMovementId(badge, badge.nextTarget)}`);
      }}
    />
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
