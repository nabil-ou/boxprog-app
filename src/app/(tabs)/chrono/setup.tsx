import { router, useLocalSearchParams } from 'expo-router';

import { ChronoSetupScreen } from '@/components/chrono/ChronoSetupScreen';

export default function ChronoSetupRoute() {
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();

  return (
    <ChronoSetupScreen
      onBack={() => {
        // Depuis un bloc WOD, le push cross-tab casse l’historique : revenir explicitement.
        if (returnTo === 'wod') {
          router.navigate('/(tabs)/wod');
          return;
        }
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/chrono');
      }}
    />
  );
}
