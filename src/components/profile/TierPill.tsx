import { Check, Lock } from 'lucide-react-native';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { tierLook, tierShades } from '@/components/profile/badgeTierLook';
import { BorderRadius, FontSize, FontWeight, Spacing, font, luminance } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

/** Pastille « NIVEAU OR · DÉBLOQUÉ », aux couleurs du niveau (grise s'il reste à débloquer). */
export function TierPill({
  tierIndex,
  unlocked,
  style,
}: {
  tierIndex: number;
  unlocked: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useBrand();
  const look = tierLook(tierIndex);
  const shades = tierShades(look, c.surface, luminance(c.background) < 0.2);

  return (
    <View
      style={[
        styles.pill,
        unlocked
          ? { backgroundColor: shades.soft, borderColor: shades.border }
          : { backgroundColor: c.raised, borderColor: c.border },
        style,
      ]}>
      <View style={[styles.icon, { backgroundColor: unlocked ? shades.ink : c.border }]}>
        {unlocked ? (
          <Check size={11} color={shades.soft} strokeWidth={3.2} />
        ) : (
          <Lock size={10} color={c.muted} strokeWidth={2.6} />
        )}
      </View>
      <Text style={[styles.txt, { color: unlocked ? shades.ink : c.muted }]}>
        NIVEAU {look.label.toUpperCase()} · {unlocked ? 'DÉBLOQUÉ' : 'À DÉBLOQUER'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    paddingLeft: Spacing.XS,
    paddingRight: Spacing.M,
    paddingVertical: Spacing.XS,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
  },
  icon: {
    width: 20,
    height: 20,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txt: {
    fontFamily: font.bold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: 0.6,
  },
});
