import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSegments } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import { ChartNoAxesColumn, Dumbbell, House, Timer, User } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { AppIcon } from '@/components/AppIcon';
import { PressableScale } from '@/components/PressableScale';
import { Spacing } from '@/lib/theme';
import { useBrand, useIsCoachingClient } from '@/providers/BoxProvider';

const PILL_HEIGHT = 56;
/** Dépassement du disque Chrono au-dessus de la pastille. */
const LIFT = 24;
const DOCK_HEIGHT = PILL_HEIGHT + LIFT;
const ICON_SIZE = 24;
const CHRONO_RING = 64;
const CHRONO_DISC = 52;
const ITEM_WIDTH = 44;
const ITEM_GAP = 4;
const SIDE_INSET = Spacing.M;

function dockBottom(bottomInset: number) {
  // Android : la barre de navigation système (gestes ou boutons) reste libre, la pastille se pose au-dessus.
  if (Platform.OS === 'android') return bottomInset + Spacing.XS;
  // iOS : la pastille empiète un peu sur la zone de l’indicateur d’accueil.
  return bottomInset > 0 ? Math.max(bottomInset - 8, Spacing.S) : Spacing.M;
}

/** Espace à réserver sous le contenu pour que la barre flottante ne le recouvre pas. */
export function tabBarInset(bottomInset: number) {
  return dockBottom(bottomInset) + DOCK_HEIGHT + Spacing.S;
}

/** Espace sous le contenu d’une page sans barre (sous-pages des onglets, pages hors onglets). */
export function pageBottomInset(bottomInset: number) {
  return Math.max(bottomInset, Spacing.M) + Spacing.L;
}

/** Onglets dont la page d’accueil affiche la barre (l’accueil est la racine de « (tabs) »). */
const TAB_ROOTS = new Set(['wod', 'chrono', 'communaute', 'profil']);

/**
 * La barre ne s’affiche que sur la page d’accueil d’un onglet. Les sous-pages (PR, collection,
 * statistiques, réglages, réserver, planning, chrono personnalisé…) la masquent.
 */
export function useTabBarVisible() {
  const segments: readonly string[] = useSegments();
  if (segments[0] !== '(tabs)') return false;
  const rest = segments.slice(1).filter((s) => s !== 'index');
  return rest.length === 0 || (rest.length === 1 && TAB_ROOTS.has(rest[0]));
}

/** Onglets visibles, dans l’ordre d’affichage. Les autres routes de (tabs) restent navigables mais hors barre. */
const TABS: { name: string; label: string; icon: LucideIcon; center?: boolean }[] = [
  { name: 'index', label: 'Accueil', icon: House },
  { name: 'wod', label: 'WOD', icon: Dumbbell },
  { name: 'chrono', label: 'Chrono', icon: Timer, center: true },
  { name: 'communaute', label: 'Leaderboard', icon: ChartNoAxesColumn },
  { name: 'profil', label: 'Profil', icon: User },
];

/** Client coaché hors box : sa programmation, le chrono et son profil. */
const COACHING_TABS = TABS.filter((tab) => ['wod', 'chrono', 'profil'].includes(tab.name));

const barWidth = (tabs: typeof TABS) =>
  tabs.reduce((w, tab) => w + (tab.center ? CHRONO_RING : ITEM_WIDTH), 0) +
  (tabs.length - 1) * ITEM_GAP +
  Spacing.S * 2;

/** Largeur de la pastille, pour aligner d’autres barres flottantes dessus. */
export const TAB_BAR_WIDTH = barWidth(TABS);

/** Largeur de la pastille affichée (plus courte pour le client coaché hors box). */
export function useTabBarWidth() {
  return useIsCoachingClient() ? barWidth(COACHING_TABS) : TAB_BAR_WIDTH;
}

export function AppTabBar({ state, navigation, insets }: BottomTabBarProps) {
  const c = useBrand();
  const tabs = useIsCoachingClient() ? COACHING_TABS : TABS;
  const focusedName = state.routes[state.index]?.name;
  const visible = useTabBarVisible();
  const bottom = dockBottom(insets.bottom);
  const shown = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    shown.value = withTiming(visible ? 1 : 0, { duration: 220 });
  }, [visible, shown]);

  // Glisse sous l’écran pendant que la sous-page arrive, revient au retour.
  const slide = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [{ translateY: (1 - shown.value) * (DOCK_HEIGHT + bottom) }],
  }));

  return (
    <Animated.View pointerEvents={visible ? 'box-none' : 'none'} style={[styles.frame, { bottom }, slide]}>
      <View pointerEvents="box-none" style={styles.dock}>
        <View
          pointerEvents="none"
          style={[styles.pill, { backgroundColor: c.surface, borderColor: c.border }]}
        />
        <View pointerEvents="box-none" style={styles.row}>
          {tabs.map((tab) => {
            const route = state.routes.find((r) => r.name === tab.name);
            if (!route) return null;
            const focused = focusedName === tab.name;
            const color = focused ? c.link : c.muted;

            const onPress = () => {
              const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (focused || event.defaultPrevented) return;
              // La barre n’est visible que sur la page d’accueil d’un onglet : un onglet resté sur une
              // sous-page (chrono préréglé ouvert depuis un bloc WOD, puis retour au WOD…) rouvre son accueil.
              const nested = route.state;
              const top = nested?.routes[nested.index ?? nested.routes.length - 1];
              if (nested?.key && top && top.name !== 'index') {
                navigation.dispatch({
                  type: 'RESET',
                  payload: { index: 0, routes: [{ name: 'index' }] },
                  target: nested.key,
                });
                // Sans les paramètres de la navigation imbriquée (ex. { screen: 'setup' }),
                // qui renverraient sur la sous-page.
                navigation.navigate(route.name);
                return;
              }
              navigation.navigate(route.name, route.params);
            };
            const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });

            if (tab.center) {
              return (
                <View key={tab.name} style={styles.slot}>
                  <PressableScale
                    scale={0.94}
                    accessibilityRole="tab"
                    accessibilityLabel={tab.label}
                    accessibilityState={{ selected: focused }}
                    onPress={onPress}
                    onLongPress={onLongPress}
                    style={styles.centerItem}>
                    <View style={[styles.ring, { backgroundColor: c.surface, borderColor: c.border }]}>
                      <View style={[styles.disc, { backgroundColor: c.primary }]}>
                        <AppIcon icon={tab.icon} size={26} color={c.onPrimary} />
                      </View>
                    </View>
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
                <View style={styles.active}>
                  {/* Fond toujours peint et masqué par l’opacité : sur Android, passer le fond de
                      « transparent » à une couleur fait perdre l’arrondi (fond carré). */}
                  <View
                    pointerEvents="none"
                    style={[styles.highlight, { backgroundColor: c.neutral, opacity: focused ? 1 : 0 }]}
                  />
                  <AppIcon icon={tab.icon} size={ICON_SIZE} color={color} />
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    left: SIDE_INSET,
    right: SIDE_INSET,
    alignItems: 'center',
  },
  dock: {
    height: DOCK_HEIGHT,
  },
  pill: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: LIFT,
    height: PILL_HEIGHT,
    borderRadius: PILL_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  row: {
    height: DOCK_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: ITEM_GAP,
    paddingHorizontal: Spacing.S,
  },
  item: {
    width: ITEM_WIDTH,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  active: {
    width: 40,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 18,
  },
  slot: {
    width: CHRONO_RING,
    height: DOCK_HEIGHT,
    alignItems: 'center',
  },
  centerItem: {
    height: DOCK_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  ring: {
    width: CHRONO_RING,
    height: CHRONO_RING,
    borderRadius: CHRONO_RING / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: CHRONO_DISC,
    height: CHRONO_DISC,
    borderRadius: CHRONO_DISC / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
