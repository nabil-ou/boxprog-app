import { Check, ChevronRight } from 'lucide-react-native';
import { Children, Fragment, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE, AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

/** Page de paramètres : bandeau avec retour, puis sections groupées. */
export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title={title} back />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: pageBottomInset(insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  );
}

/** Carte de lignes séparées par un filet, avec titre et note facultatifs. */
export function SettingsSection({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const c = useBrand();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.section}>
      {title ? (
        <Text style={[styles.sectionTitle, { color: c.muted }]} accessibilityRole="header">
          {title.toUpperCase()}
        </Text>
      ) : null}
      {rows.length ? (
        <View style={[styles.card, softShadow, { backgroundColor: c.surface }]}>
          {rows.map((row, i) => (
            <Fragment key={i}>
              {i > 0 ? <View style={[styles.rule, { backgroundColor: c.border }]} /> : null}
              {row}
            </Fragment>
          ))}
        </View>
      ) : null}
      {footer ? <Text style={[styles.footer, { color: c.muted }]}>{footer}</Text> : null}
    </View>
  );
}

/**
 * Ligne de paramètres. Avec `onPress` seul : chevron. Avec `checked` : choix dans une liste.
 * `right` remplace l’accessoire (interrupteur, champ…).
 */
export function SettingsItem({
  label,
  value,
  onPress,
  checked,
  destructive,
  busy,
  right,
}: {
  label: string;
  value?: string;
  onPress?: () => void;
  checked?: boolean;
  destructive?: boolean;
  busy?: boolean;
  right?: ReactNode;
}) {
  const c = useBrand();
  const choice = checked !== undefined;
  const chevron = Boolean(onPress) && !choice && !destructive && !right;

  const body = (
    <View style={styles.row}>
      <Text style={[styles.label, { color: destructive ? c.danger : c.text }]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={[styles.value, { color: c.muted }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {busy ? <ActivityIndicator color={c.muted} /> : null}
      {right}
      {choice && checked ? <AppIcon icon={Check} size={20} color={c.link} strokeWidth={2.5} /> : null}
      {chevron && !busy ? <ChevronRight size={20} color={c.muted} strokeWidth={APP_ICON_STROKE} /> : null}
    </View>
  );

  if (!onPress) return body;
  return (
    <HapticPressable
      accessibilityRole={choice ? 'radio' : 'button'}
      accessibilityState={choice ? { selected: checked } : busy ? { busy: true } : undefined}
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => ({ backgroundColor: pressed ? c.raised : 'transparent' })}>
      {body}
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: Spacing.M, paddingTop: Spacing.L, gap: Spacing.L },
  section: { gap: Spacing.XS },
  sectionTitle: {
    marginLeft: Spacing.M,
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.3,
  },
  card: {
    borderRadius: BorderRadius.M,
    overflow: 'hidden',
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginLeft: Spacing.M,
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    paddingHorizontal: Spacing.M,
    paddingVertical: Spacing.S,
  },
  label: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: FontSize.M,
    fontWeight: FontWeight.NORMAL,
  },
  value: {
    flexShrink: 1,
    maxWidth: '68%',
    fontFamily: font.regular,
    fontSize: FontSize.M,
  },
  footer: {
    marginHorizontal: Spacing.M,
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 18,
  },
});
