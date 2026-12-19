import { Stack } from 'expo-router';

import { useBrand } from '@/providers/BoxProvider';

export default function TvLayout() {
  const c = useBrand();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: c.background },
      }}>
      {/* Tableau blanc : plein écran, sans retour par glissement (on dessine jusqu'au bord). */}
      <Stack.Screen
        name="tableau"
        options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }}
      />
    </Stack>
  );
}
