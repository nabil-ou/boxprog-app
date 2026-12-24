import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

import { useIsCoachingClient } from '@/providers/BoxProvider';

/**
 * Écran réservé aux membres de la box (réservations, leaderboard, abonnement, badges…). Le client coaché hors box
 * n'a que sa programmation : il est renvoyé au WOD, même par un lien profond. La base lui refuse de toute façon
 * ces données ; on évite seulement d'afficher des erreurs.
 */
export function membersOnly<P extends object>(Screen: ComponentType<P>) {
  function MembersOnlyScreen(props: P) {
    if (useIsCoachingClient()) return <Redirect href="/(tabs)/wod" />;
    return <Screen {...props} />;
  }
  MembersOnlyScreen.displayName = `membersOnly(${Screen.displayName || Screen.name || 'Screen'})`;
  return MembersOnlyScreen;
}
