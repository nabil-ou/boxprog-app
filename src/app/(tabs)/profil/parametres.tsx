import Constants from 'expo-constants';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { FontSize, font } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useBrand, useIsCoachingClient } from '@/providers/BoxProvider';
import { THEME_LABELS, useTheme } from '@/providers/ThemeProvider';

export default function SettingsScreen() {
  const { signOut } = useAuth();
  const { preference } = useTheme();
  const c = useBrand();
  // Client coaché hors box : pas d'adhésion (abonnement, fiche, visibilité) ni de rappels de séance.
  const coaching = useIsCoachingClient();
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SettingsPage title="Paramètres">
      {coaching ? (
        <SettingsSection title="Compte">
          <SettingsItem label="Mot de passe" onPress={() => router.push('/(tabs)/profil/mot-de-passe')} />
          <SettingsItem label="Supprimer mon compte" destructive onPress={() => router.push('/(tabs)/profil/supprimer')} />
        </SettingsSection>
      ) : (
        <SettingsSection title="Compte">
          <SettingsItem label="Mon abonnement" onPress={() => router.push('/(tabs)/profil/abonnement')} />
          <SettingsItem label="Informations personnelles" onPress={() => router.push('/(tabs)/profil/informations')} />
          <SettingsItem label="Mot de passe" onPress={() => router.push('/(tabs)/profil/mot-de-passe')} />
          <SettingsItem label="Visibilité du profil" onPress={() => router.push('/(tabs)/profil/visibilite')} />
        </SettingsSection>
      )}

      <SettingsSection title="Préférences">
        <SettingsItem
          label="Apparence"
          value={THEME_LABELS[preference]}
          onPress={() => router.push('/(tabs)/profil/apparence')}
        />
        {coaching ? null : (
          <SettingsItem label="Notifications" onPress={() => router.push('/(tabs)/profil/notifications')} />
        )}
      </SettingsSection>

      <SettingsSection>
        <SettingsItem label="Se déconnecter" destructive onPress={signOut} />
      </SettingsSection>

      <Text style={[styles.version, { color: c.muted }]}>Version {version}</Text>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  version: {
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
});
