import { Pressable, type PressableProps } from 'react-native';

import { tapLight, tapMedium } from '@/lib/haptics';

export type HapticPressableProps = PressableProps & {
  /**
   * Sans vibration par défaut : seuls le bouton retour (GoBackButton) et la barre d'onglets
   * vibrent au toucher.
   */
  haptic?: 'light' | 'medium' | 'none';
};

export function HapticPressable({
  haptic = 'none',
  disabled,
  onPressIn,
  ...rest
}: HapticPressableProps) {
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled && haptic !== 'none') {
          if (haptic === 'medium') tapMedium();
          else tapLight();
        }
        onPressIn?.(e);
      }}
    />
  );
}
