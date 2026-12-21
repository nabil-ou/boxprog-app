import { router, useSegments } from 'expo-router';
import { ChevronRight, Tv, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { TAB_BAR_WIDTH, tabBarInset, useTabBarVisible } from '@/components/AppTabBar';
import { CHRONO_MINI_BAR_HEIGHT } from '@/components/chrono/ChronoMiniBar';
import { HapticPressable } from '@/components/HapticPressable';
import { isStaff } from '@/lib/coaching';
import { FontSize, FontWeight, Spacing, font, withAlpha } from '@/lib/theme';
import { setTvShortcut, tvShortcutExpired, useTvShortcut, type TvShortcut } from '@/lib/tvShortcut';
import { useBox, useBrand } from '@/providers/BoxProvider';
import { useChronoRun } from '@/providers/ChronoRunProvider';

export const TV_BAR_HEIGHT = 52;
const LIVE = '#EF4444';

/**
 * Raccourci à afficher sur cette page : la séance sur la TV, pour un coach de la box, hors de la télécommande et
 * jusqu'à une demi-heure après la fin de la séance.
 */
function useShownShortcut(): TvShortcut | null {
  const shortcut = useTvShortcut();
  const { box } = useBox();
  const segments: readonly string[] = useSegments();
  // Relecture de l'heure chaque minute : la barre s'en va seule après la séance.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!shortcut) return;
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, [shortcut]);

  if (!shortcut || !box || shortcut.boxId !== box.id || !isStaff(box.my_role)) return null;
  if (segments[0] === 'tv' || tvShortcutExpired(shortcut)) return null;
  return shortcut;
}

/** Place à garder sous le contenu d'une page pour que la barre TV ne le recouvre pas. */
export function useTvBarSpace() {
  return useShownShortcut() ? TV_BAR_HEIGHT + Spacing.S : 0;
}

/**
 * Barre flottante « Sur la TV » : une fois une séance affichée sur la TV, elle suit le coach dans l'app et le ramène
 * en un appui à la télécommande de cette séance. Au-dessus de la barre des onglets (et du chrono réduit), comme
 * ChronoMiniBar ; la croix la masque.
 */
export function TvMiniBar() {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const tabBarVisible = useTabBarVisible();
  const { minimized } = useChronoRun();
  const stored = useTvShortcut();
  const shortcut = useShownShortcut();

  // Séance finie depuis longtemps (app rouverte le lendemain) : on oublie le raccourci.
  useEffect(() => {
    if (stored && tvShortcutExpired(stored)) setTvShortcut(null);
  }, [stored]);

  if (!shortcut) return null;
  const { session } = shortcut;
  // Court, pour tenir dans la largeur de la barre des onglets.
  const title = `${session.type} · ${session.start}`;
  const bottom =
    (tabBarVisible ? tabBarInset(insets.bottom) : Math.max(insets.bottom, Spacing.M)) +
    (minimized ? CHRONO_MINI_BAR_HEIGHT + Spacing.S : 0);

  return (
    <View pointerEvents="box-none" style={[styles.frame, { bottom }]}>
      <View style={[styles.bar, { backgroundColor: c.primary }]}>
        <HapticPressable
          onPress={() => router.push({ pathname: '/tv', params: { session: JSON.stringify(session) } })}
          accessibilityRole="button"
          accessibilityLabel={`${title}, sur la TV`}
          accessibilityHint="Ouvre la télécommande de cette séance"
          style={({ pressed }) => [styles.main, { opacity: pressed ? 0.75 : 1 }]}>
          <View style={[styles.icon, { backgroundColor: withAlpha(c.onPrimary, 0.14) }]}>
            <AppIcon icon={Tv} size={18} color={c.onPrimary} />
            <View style={[styles.live, { borderColor: c.primary }]} />
          </View>
          <View style={styles.texts}>
            <Text style={[styles.kicker, { color: c.onPrimaryMuted }]}>SUR LA TV</Text>
            <Text style={[styles.title, { color: c.onPrimary }]} numberOfLines={1}>
              {title}
            </Text>
          </View>
          <AppIcon icon={ChevronRight} size={18} color={c.onPrimaryMuted} />
        </HapticPressable>
        <View style={[styles.sep, { backgroundColor: withAlpha(c.onPrimary, 0.18) }]} />
        <HapticPressable
          onPress={() => setTvShortcut(null)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Masquer le raccourci vers la TV"
          style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }]}>
          <AppIcon icon={X} size={16} color={c.onPrimaryMuted} />
        </HapticPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    width: TAB_BAR_WIDTH,
    height: TV_BAR_HEIGHT,
    borderRadius: TV_BAR_HEIGHT / 2,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  main: { flex: 1, height: TV_BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 10, paddingRight: 6 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  live: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    backgroundColor: LIVE,
  },
  texts: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: font.bold, fontSize: 10, fontWeight: FontWeight.EXTRA_BOLD, letterSpacing: 0.8 },
  title: { fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  sep: { width: 1, height: 24 },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
