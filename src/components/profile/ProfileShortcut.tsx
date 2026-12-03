import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

export function ProfileShortcut({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
}) {
  const c = useBrand();

  return (
    <HapticPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        softShadow,
        { backgroundColor: c.surface, opacity: pressed ? 0.9 : 1 },
      ]}>
      <View style={[styles.iconWrap, { backgroundColor: c.raised }]}>
        <AppIcon icon={icon} size={18} color={c.accent} />
      </View>
      <Text style={[styles.label, { color: c.text }]} numberOfLines={1}>
        {label}
      </Text>
      <AppIcon icon={ChevronRight} size={16} color={c.muted} />
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    borderRadius: BorderRadius.XL,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.M,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
});
