import { StatusBar } from 'expo-status-bar';
import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { BoxLogoButton } from '@/components/BoxLogoButton';
import { GoBackButton } from '@/components/GoBackButton';
import { FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

/** Header bandeau primary — logo de la box / retour / icône + titre centré + slot droit optionnel, et contenu sous le titre. */
export function PrimaryHeader({
  title,
  subtitle,
  icon: Icon,
  right,
  back,
  logo,
  children,
}: {
  title: string;
  /** Petite ligne sous le titre (date d'un cours…). */
  subtitle?: string;
  icon?: LucideIcon;
  right?: ReactNode;
  /** `true` : retour par défaut ; une fonction remplace ce comportement. */
  back?: boolean | (() => void);
  /** Affiche le logo de la box (menu staff) à gauche. */
  logo?: boolean;
  /** Affiché sous la ligne de titre, dans le bandeau (filtres…). */
  children?: ReactNode;
}) {
  const c = useBrand();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { backgroundColor: c.primary, paddingTop: insets.top + Spacing.S }]}>
      <StatusBar style={c.onPrimary === '#FFFFFF' ? 'light' : 'dark'} />
      <View style={styles.row}>
        <View style={styles.side}>
          {logo ? (
            <BoxLogoButton />
          ) : back ? (
            <GoBackButton color={c.onPrimary} onPress={typeof back === 'function' ? back : undefined} />
          ) : Icon ? (
            <Icon size={22} color={c.accent} strokeWidth={APP_ICON_STROKE} />
          ) : (
            <View style={styles.spacer} />
          )}
        </View>
        <View style={styles.titleWrap}>
          <Text
            style={[styles.title, { color: c.onPrimary }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: c.onPrimaryMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <View style={[styles.side, styles.sideRight]}>{right ?? <View style={styles.spacer} />}</View>
      </View>
      {children ? <View style={styles.below}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: Spacing.M,
    paddingBottom: Spacing.M,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  below: {
    marginTop: Spacing.M,
  },
  side: {
    minWidth: 36,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sideRight: {
    alignItems: 'flex-end',
  },
  titleWrap: { flex: 1 },
  title: {
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  subtitle: {
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    marginTop: 1,
  },
  spacer: { width: 22, height: 22 },
});
