import { Stack } from 'expo-router';

import { useBrand } from '@/providers/BoxProvider';

export default function MemberLayout() {
  const c = useBrand();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: c.background },
      }}
    />
  );
}
