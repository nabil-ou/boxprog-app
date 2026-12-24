import { router, useLocalSearchParams } from 'expo-router';

import { membersOnly } from '@/components/MembersOnly';
import { TrophyDetail } from '@/components/profile/TrophyDetail';
import { useBadges } from '@/hooks/useBadges';
import { badgePrMovementId } from '@/lib/badges';
import { usePersonalRecords } from '@/providers/RecordsProvider';

function BadgeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { rows } = usePersonalRecords();
  const { get, isObjective, setObjective } = useBadges();
  const badge = id ? get(id) : undefined;

  return (
    <TrophyDetail
      badge={badge}
      rows={rows}
      objective={badge ? { pinned: isObjective(badge.id), onChange: (on) => setObjective(badge.id, on) } : undefined}
      onOpenPr={() => {
        if (badge) router.push(`/(tabs)/records/${badgePrMovementId(badge, badge.nextTarget)}`);
      }}
    />
  );
}

export default membersOnly(BadgeDetailScreen);
