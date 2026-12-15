import { router } from 'expo-router';

import { ChronoSetupScreen } from '@/components/chrono/ChronoSetupScreen';

/**
 * Réglage du chrono d'un bloc ouvert hors des onglets (fiche d'un coaché) : la page s'empile au-dessus
 * de celle du bloc, si bien que le retour y ramène sans passer par l'onglet Chrono.
 */
export default function ChronoSetupOutsideTabs() {
  return (
    <ChronoSetupScreen
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/chrono');
      }}
    />
  );
}
