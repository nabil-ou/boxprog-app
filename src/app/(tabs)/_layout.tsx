import { Tabs } from 'expo-router';

import { AppTabBar } from '@/components/AppTabBar';
import { useSessionReminderSync } from '@/hooks/useSessionReminderSync';
import { tapLight } from '@/lib/haptics';
import { FontSize, FontWeight, font } from '@/lib/theme';
import { BadgeObjectivesProvider } from '@/providers/BadgeObjectivesProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

export default function TabLayout() {
  const box = useActiveBox();
  const c = useBrand();
  useSessionReminderSync(box.id, box.name);

  return (
    <BadgeObjectivesProvider>
      <Tabs
        tabBar={(props) => <AppTabBar {...props} />}
        screenListeners={{
          tabPress: () => {
            tapLight();
          },
        }}
        screenOptions={{
          headerShown: false,
          headerTitle: box.name,
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerTitleStyle: {
            fontFamily: font.semibold,
            fontWeight: FontWeight.SEMI_BOLD,
            fontSize: FontSize.L,
          },
          headerShadowVisible: false,
        }}>
        <Tabs.Screen name="index" options={{ title: 'Accueil' }} />
        <Tabs.Screen name="wod" options={{ title: 'WOD' }} />
        <Tabs.Screen name="chrono" options={{ title: 'Chrono' }} />
        <Tabs.Screen name="communaute" options={{ title: 'Leaderboard' }} />
        <Tabs.Screen name="profil" options={{ title: 'Profil' }} />
        <Tabs.Screen name="records" options={{ href: null, title: 'PR' }} />
        <Tabs.Screen name="reserver" options={{ href: null }} />
        <Tabs.Screen name="planning" options={{ href: null }} />
      </Tabs>
    </BadgeObjectivesProvider>
  );
}
