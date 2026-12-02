import { Stack } from 'expo-router';

import { GoBackButton } from '@/components/GoBackButton';
import { FontSize, FontWeight, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

export default function CommunicationsLayout() {
  const c = useBrand();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.text,
        headerShadowVisible: false,
        headerTitleStyle: {
          fontFamily: font.semibold,
          fontWeight: FontWeight.SEMI_BOLD,
          fontSize: FontSize.L,
        },
        contentStyle: { backgroundColor: c.background },
        // Stack racine a headerShown: false → pas de chevron auto. Retour explicite.
        headerLeft: () => <GoBackButton />,
      }}>
      <Stack.Screen name="index" options={{ title: 'À la une' }} />
      <Stack.Screen name="[id]" options={{ title: 'Communication' }} />
    </Stack>
  );
}
