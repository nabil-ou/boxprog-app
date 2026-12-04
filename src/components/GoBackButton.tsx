import { router, type Href } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { StyleSheet } from 'react-native';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { useBrand } from '@/providers/BoxProvider';

/** Bouton retour unique : chevron seul, revient en arrière ou vers `fallback` sans historique. */
export function GoBackButton({
  color,
  onPress,
  fallback = '/(tabs)',
}: {
  color?: string;
  onPress?: () => void;
  fallback?: Href;
}) {
  const c = useBrand();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(fallback);
  };

  return (
    <HapticPressable
      accessibilityRole="button"
      accessibilityLabel="Retour"
      haptic="light"
      hitSlop={8}
      onPress={onPress ?? goBack}
      style={styles.btn}>
      <ChevronLeft size={22} color={color ?? c.text} strokeWidth={APP_ICON_STROKE} />
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
