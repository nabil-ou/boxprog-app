import { useCallback, useEffect, useState } from 'react';
import { AppState, Switch } from 'react-native';

import { membersOnly } from '@/components/MembersOnly';
import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { openAppSettings } from '@/lib/avatar';
import {
  REMINDER_DELAYS,
  formatDelay,
  loadSessionReminder,
  notificationPermission,
  requestNotificationPermission,
  saveSessionReminder,
  syncSessionReminders,
  type NotificationPermission,
  type SessionReminderPref,
} from '@/lib/reminders';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

function NotificationsScreen() {
  const box = useActiveBox();
  const c = useBrand();
  const [pref, setPref] = useState<SessionReminderPref>(loadSessionReminder);
  const [permission, setPermission] = useState<NotificationPermission | null>(null);

  const refreshPermission = useCallback(() => {
    notificationPermission().then(setPermission);
  }, []);

  // Relu au retour des réglages du téléphone.
  useEffect(() => {
    refreshPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermission();
    });
    return () => sub.remove();
  }, [refreshPermission]);

  const apply = (next: SessionReminderPref) => {
    setPref(next);
    saveSessionReminder(next);
    syncSessionReminders(box.id, box.name).catch(() => {});
  };

  const allow = async () => {
    const next = await requestNotificationPermission();
    setPermission(next);
    if (next === 'granted') syncSessionReminders(box.id, box.name).catch(() => {});
  };

  const toggle = async (enabled: boolean) => {
    apply({ ...pref, enabled });
    if (enabled && permission === 'undetermined') await allow();
  };

  const permissionNote =
    permission === 'blocked'
      ? 'Les notifications sont désactivées pour l’app dans les réglages du téléphone.'
      : permission === 'undetermined'
        ? 'Autorise les notifications pour recevoir tes rappels.'
        : permission === 'unavailable'
          ? 'Les rappels seront disponibles après la prochaine mise à jour de l’app.'
          : null;

  return (
    <SettingsPage title="Notifications">
      <SettingsSection
        title="Rappels de séance"
        footer="Une notification avant chaque séance où tu es inscrit. Pas de rappel en liste d’attente tant que ta place n’est pas confirmée.">
        <SettingsItem
          label="Rappel avant mes séances"
          right={
            <Switch
              accessibilityLabel="Rappel avant mes séances"
              value={pref.enabled}
              onValueChange={toggle}
              trackColor={{ false: c.border, true: c.accent }}
              thumbColor="#FFFFFF"
            />
          }
        />
      </SettingsSection>

      {pref.enabled ? (
        <SettingsSection title="Me prévenir">
          {REMINDER_DELAYS.map((minutes) => (
            <SettingsItem
              key={minutes}
              label={`${formatDelay(minutes)} avant`}
              checked={pref.minutesBefore === minutes}
              onPress={() => apply({ ...pref, minutesBefore: minutes })}
            />
          ))}
        </SettingsSection>
      ) : null}

      {pref.enabled && permissionNote ? (
        <SettingsSection footer={permissionNote}>
          {permission === 'blocked' ? (
            <SettingsItem label="Ouvrir les réglages du téléphone" onPress={() => openAppSettings()} />
          ) : permission === 'undetermined' ? (
            <SettingsItem label="Autoriser les notifications" onPress={allow} />
          ) : null}
        </SettingsSection>
      ) : null}
    </SettingsPage>
  );
}

export default membersOnly(NotificationsScreen);
