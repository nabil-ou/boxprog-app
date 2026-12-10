import { requireOptionalNativeModule } from 'expo';
import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Barre à 3 boutons : environ 48 dp. Navigation par gestes : 16 à 24 dp. */
const BUTTON_NAV_MIN_INSET = 32;

/**
 * Module natif d'expo-navigation-bar, absent des builds antérieurs à son ajout : on le charge
 * sans planter, et les boutons gardent alors leur couleur par défaut.
 */
const NavigationBar =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<{ setButtonStyleAsync(style: 'light' | 'dark'): Promise<void> }>(
        'ExpoNavigationBar',
      )
    : null;

/**
 * Android à 3 boutons : en affichage bord à bord, la barre système est transparente et l'app
 * se voit à travers. On peint un fond noir dessous et on passe les boutons en blanc. Le voile
 * gris qu'Android ajoute d'office est retiré par `androidNavigationBar.enforceContrast: false`
 * (app.json, réglage natif). La navigation par gestes garde son affichage bord à bord.
 */
export function SystemNavBarBackdrop() {
  const { bottom } = useSafeAreaInsets();
  const buttons = Platform.OS === 'android' && bottom >= BUTTON_NAV_MIN_INSET;

  useEffect(() => {
    if (buttons) void NavigationBar?.setButtonStyleAsync('light').catch(() => {});
  }, [buttons]);

  if (!buttons) return null;
  return <View pointerEvents="none" style={[styles.bar, { height: bottom }]} />;
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
  },
});
