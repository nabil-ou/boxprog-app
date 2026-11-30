import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import type { LucideIcon } from 'lucide-react-native';
import { Dumbbell, House, Medal, Timer, Users } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { PressableScale } from '@/components/PressableScale';
import { FontSize, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

export const TAB_BAR_CONTENT = 56;

const CHRONO_RING = 64;
const CHRONO_DISC = 56;

/** Onglets visibles, dans l’ordre d’affichage. Les autres routes de (tabs) restent navigables mais hors barre. */
const TABS: { name: string; label: string; icon: LucideIcon; center?: boolean }[] = [
  { name: 'index', label: 'Accueil', icon: House },
  { name: 'wod', label: 'WOD', icon: Dumbbell },
  { name: 'chrono', label: 'Chrono', icon: Timer, center: true },
  { name: 'communaute', label: 'Leaderboard', icon: Users },
  { name: 'records', label: 'PR', icon: Medal },
];

const SLOT_WIDTH = `${100 / TABS.length}%` as const;

export function AppTabBar({ state, navigation }: BottomTabBarProps) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const focusedName = state.routes[state.index]?.name;

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: insets.bottom },
      ]}>
      {TABS.map((tab) => {
        const route = state.routes.find((r) => r.name === tab.name);
        if (!route) return null;
        const focused = focusedName === tab.name;
        const color = focused ? c.link : c.muted;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        };
        const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

        const label = (
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1.2}
            style={[styles.label, { color: focused ? c.link : c.muted }]}>
            {tab.label}
          </Text>
        );

        if (tab.center) {
          return (
            <View key={tab.name} style={styles.slot}>
              <PressableScale
                haptic="none"
                scale={0.94}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: focused }}
                onPress={onPress}
                onLongPress={onLongPress}
                style={styles.centerItem}>
                <View style={[styles.ring, { backgroundColor: c.surface }]}>
                  <View style={[styles.disc, { backgroundColor: c.primary }]}>
                    <AppIcon icon={tab.icon} size={26} color={c.onPrimary} />
                  </View>
                </View>
                {label}
              </PressableScale>
            </View>
          );
        }

        return (
          <Pressable
            key={tab.name}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            onLongPress={onLongPress}
            style={styles.item}>
            <View style={styles.iconBox}>
              <AppIcon icon={tab.icon} size={24} color={color} />
            </View>
            {label}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  item: {
    width: SLOT_WIDTH,
    height: TAB_BAR_CONTENT,
    alignItems: 'center',
    paddingTop: Spacing.XS,
    gap: Spacing.XXS,
  },
  slot: {
    width: SLOT_WIDTH,
  },
  centerItem: {
    height: TAB_BAR_CONTENT,
    alignItems: 'center',
    paddingTop: Spacing.XS,
    gap: Spacing.XXS,
  },
  iconBox: {
    height: 28,
    justifyContent: 'center',
  },
  // Le disque déborde au-dessus de la barre ; son bas s’aligne sur celui des autres icônes.
  ring: {
    width: CHRONO_RING,
    height: CHRONO_RING,
    borderRadius: CHRONO_RING / 2,
    marginTop: -(CHRONO_RING - 28),
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  disc: {
    width: CHRONO_DISC,
    height: CHRONO_DISC,
    borderRadius: CHRONO_DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: font.medium,
    fontSize: FontSize.XXS + 1,
    lineHeight: 14,
  },
});
