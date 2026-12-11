import { Stack } from 'expo-router';

import { useBrand } from '@/providers/BoxProvider';

export default function ProfileLayout() {
  const c = useBrand();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: c.background },
      }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="statistiques" />
      <Stack.Screen name="parametres" />
      <Stack.Screen name="informations" />
      <Stack.Screen name="abonnement" />
      <Stack.Screen name="visibilite" />
      <Stack.Screen name="apparence" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="mot-de-passe" />
      <Stack.Screen name="supprimer" />
      <Stack.Screen name="badges" />
    </Stack>
  );
}
