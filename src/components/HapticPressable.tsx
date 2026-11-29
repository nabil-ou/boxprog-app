import { Pressable, type PressableProps } from 'react-native';

import { tapLight, tapMedium } from '@/lib/haptics';

export type HapticPressableProps = PressableProps & {
  /** Default `light`. Use `none` to opt out (e.g. nested press handlers). */
  haptic?: 'light' | 'medium' | 'none';
};

export function HapticPressable({
  haptic = 'light',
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
