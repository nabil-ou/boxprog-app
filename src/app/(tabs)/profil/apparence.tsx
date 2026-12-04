import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { THEME_LABELS, useTheme, type ThemePreference } from '@/providers/ThemeProvider';

const ORDER: ThemePreference[] = ['light', 'dark', 'system'];

export default function AppearanceScreen() {
  const { preference, setPreference } = useTheme();

  return (
    <SettingsPage title="Apparence">
      <SettingsSection footer="Automatique suit le réglage de ton téléphone.">
        {ORDER.map((value) => (
          <SettingsItem
            key={value}
            label={THEME_LABELS[value]}
            checked={preference === value}
            onPress={() => setPreference(value)}
          />
        ))}
      </SettingsSection>
    </SettingsPage>
  );
}
