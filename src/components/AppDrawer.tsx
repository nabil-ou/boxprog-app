import { router } from 'expo-router';
import { CalendarDays, User } from 'lucide-react-native';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { BorderRadius, FontSize, FontWeight, Spacing, font, textStyles } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const STAFF_ROLES = new Set(['owner', 'admin', 'coach']);

export function AppDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useBrand();
  const t = textStyles(c);
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const isStaff = Boolean(box.my_role && STAFF_ROLES.has(box.my_role));

  const go = (href: '/(tabs)/planning' | '/(tabs)/profil') => {
    onClose();
    router.push(href);
  };

  return (
    <Modal visible={open} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.root}>
        <HapticPressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
        <View
          style={[
            styles.panel,
            {
              backgroundColor: c.surface,
              paddingTop: insets.top + Spacing.M,
              paddingBottom: Math.max(insets.bottom, Spacing.L),
              borderRightColor: c.border,
            },
          ]}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}>
          <Text style={t.titleSection}>Menu</Text>
          <View style={styles.list}>
            {isStaff ? (
              <HapticPressable
                accessibilityRole="button"
                onPress={() => go('/(tabs)/planning')}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? c.raised : 'transparent', opacity: pressed ? 0.9 : 1 },
                ]}>
                <AppIcon icon={CalendarDays} size={18} color={c.primary} />
                <Text style={[styles.name, { color: c.text }]}>Planning</Text>
              </HapticPressable>
            ) : null}
            <HapticPressable
              accessibilityRole="button"
              onPress={() => go('/(tabs)/profil')}
              style={({ pressed }) => [
                styles.row,
                { backgroundColor: pressed ? c.raised : 'transparent', opacity: pressed ? 0.9 : 1 },
              ]}>
              <AppIcon icon={User} size={18} color={c.primary} />
              <Text style={[styles.name, { color: c.text }]}>Profil</Text>
            </HapticPressable>
          </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  panel: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '78%',
    maxWidth: 320,
    paddingHorizontal: Spacing.M,
    borderRightWidth: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    gap: Spacing.XS,
  },
  list: {
    gap: Spacing.XXS,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderRadius: BorderRadius.M,
    minHeight: 48,
  },
  name: {
    flex: 1,
    fontSize: FontSize.S,
    fontWeight: FontWeight.NORMAL,
    fontFamily: font.regular,
  },
});
