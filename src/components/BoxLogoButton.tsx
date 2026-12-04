import { router } from 'expo-router';
import { CalendarDays } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, Modal, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { initials } from '@/components/Avatar';
import { HapticPressable } from '@/components/HapticPressable';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import type { Role } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const STAFF_ROLES = new Set<Role>(['owner', 'admin', 'coach']);
const MENU_WIDTH = 200;

/** Logo de la box dans les bandeaux. Pour le staff, il ouvre un petit menu (Planning). */
export function BoxLogoButton() {
  const box = useActiveBox();
  const c = useBrand();
  const isStaff = Boolean(box.my_role && STAFF_ROLES.has(box.my_role));
  const triggerRef = useRef<View>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);

  const logo = box.logo_url ? (
    <Image source={{ uri: box.logo_url }} style={styles.logo} />
  ) : (
    <View style={[styles.logo, styles.monogram, { backgroundColor: c.accent }]}>
      <Text style={[styles.monogramText, { color: c.onAccent }]}>{initials(box.name)}</Text>
    </View>
  );
  const frame = [styles.iconBtn, softShadow, { backgroundColor: c.surface, borderColor: c.border }];

  if (!isStaff) return <View style={frame}>{logo}</View>;

  const open = () => {
    triggerRef.current?.measureInWindow((x, y, _w, h) => setAnchor({ x, y: y + h + Spacing.XS }));
  };
  const close = () => setAnchor(null);
  const go = () => {
    close();
    router.push('/(tabs)/planning');
  };

  return (
    <>
      <View ref={triggerRef} collapsable={false}>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel="Ouvrir le menu"
          accessibilityState={{ expanded: anchor !== null }}
          onPress={open}
          style={({ pressed }) => [frame, { opacity: pressed ? 0.85 : 1 }]}>
          {logo}
        </HapticPressable>
      </View>

      <Modal visible={anchor !== null} animationType="fade" transparent statusBarTranslucent onRequestClose={close}>
        <View style={styles.root}>
          <HapticPressable style={styles.backdrop} onPress={close} accessibilityLabel="Fermer" />
          {anchor ? (
            <View
              style={[
                styles.menu,
                { top: anchor.y, left: anchor.x, backgroundColor: c.surface, borderColor: c.border },
              ]}>
              <HapticPressable
                accessibilityRole="button"
                onPress={go}
                style={({ pressed }) => [
                  styles.row,
                  { backgroundColor: pressed ? c.raised : 'transparent', opacity: pressed ? 0.9 : 1 },
                ]}>
                <AppIcon icon={CalendarDays} size={18} color={c.link} />
                <Text style={[styles.name, { color: c.text }]}>Planning</Text>
              </HapticPressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 36,
    height: 36,
  },
  monogram: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  monogramText: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    padding: Spacing.XS,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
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
