import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FormError } from '@/components/FormError';
import { membersOnly } from '@/components/MembersOnly';
import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { loadAthlete } from '@/lib/athlete';
import { mySharing, updateMyMembership, type Sharing } from '@/lib/membership';
import { errMsg } from '@/lib/supabase';
import { FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBox, useBrand } from '@/providers/BoxProvider';

const COLUMNS = { photo: 'share_photo', records: 'share_records', collection: 'share_collection' } as const;

function VisibilityScreen() {
  const { session } = useAuth();
  const { reload } = useBox();
  const box = useActiveBox();
  const c = useBrand();
  const [sharing, setSharing] = useState<Sharing>(() => mySharing(box));
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const userId = session?.user.id;

  const { my_profile_public, my_share_photo, my_share_records, my_share_collection } = box;
  useEffect(
    () => setSharing(mySharing({ my_profile_public, my_share_photo, my_share_records, my_share_collection })),
    [my_profile_public, my_share_photo, my_share_records, my_share_collection],
  );

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    loadAthlete(userId)
      .then((athlete) => {
        if (!cancelled) setAvatarUrl(athlete.avatarUrl);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const choose = async (key: keyof Sharing, next: boolean) => {
    if (!userId || sharing[key] === next) return;
    setSharing((current) => ({ ...current, [key]: next }));
    setError(null);
    try {
      await updateMyMembership(box.id, userId, { [COLUMNS[key]]: next });
      reload();
    } catch (err) {
      setSharing((current) => ({ ...current, [key]: !next }));
      setError(errMsg(err));
    }
  };

  const toggle = (key: keyof Sharing, label: string) => (
    <SettingsItem
      label={label}
      right={
        <Switch
          accessibilityLabel={label}
          value={sharing[key]}
          onValueChange={(next) => choose(key, next)}
          trackColor={{ false: c.border, true: c.accent }}
          thumbColor="#FFFFFF"
        />
      }
    />
  );

  const name = box.my_display_name?.trim() || 'Adhérent';
  const shown = [sharing.records && 'ses PR', sharing.collection && 'sa collection'].filter(Boolean).join(' et ');

  return (
    <SettingsPage title="Visibilité du profil">
      <SettingsSection title="Ce que voient les adhérents">
        <View style={styles.preview}>
          <Avatar name={name} uri={sharing.photo ? avatarUrl : null} size={52} />
          <View style={styles.previewText}>
            <Text style={[styles.previewName, { color: c.text }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[styles.previewHint, { color: c.muted }]}>
              {shown ? `Avec ${shown}` : 'Nom seulement'}
            </Text>
          </View>
        </View>
      </SettingsSection>

      <SettingsSection
        title="Partager avec la box"
        footer="Ta collection montre tes trophées, sans le détail de tes PR. Sans photo partagée, les autres adhérents voient un cercle avec tes initiales. Les coachs et les admins de la box voient toujours ta photo.">
        {toggle('photo', 'Ma photo')}
        {toggle('records', 'Mes PR')}
        {toggle('collection', 'Ma collection')}
      </SettingsSection>

      <FormError message={error} />
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    padding: Spacing.M,
  },
  previewText: { flex: 1, gap: 2 },
  previewName: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  previewHint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
});

export default membersOnly(VisibilityScreen);
