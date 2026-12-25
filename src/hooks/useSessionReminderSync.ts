import { useEffect } from 'react';
import { AppState } from 'react-native';

import { syncSessionReminders } from '@/lib/reminders';

/**
 * Reprogramme les rappels de séance à l’ouverture et à chaque retour dans l’app :
 * une réservation faite sur le web ou une place libérée en liste d’attente est prise en compte.
 */
export function useSessionReminderSync(boxId: string, boxName: string, enabled = true) {
  useEffect(() => {
    // Client coaché hors box : pas de réservations, donc pas de rappels.
    if (!enabled) return;
    const sync = () => {
      syncSessionReminders(boxId, boxName).catch(() => {});
    };
    sync();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => sub.remove();
  }, [boxId, boxName, enabled]);
}
