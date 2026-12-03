import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { Badge3D, preloadBadge, type Badge3DHandle } from '@/components/badges';
import { Button } from '@/components/Button';
import { BadgeThumb } from '@/components/profile/BadgeThumb';
import { tierLook, tierShades } from '@/components/profile/badgeTierLook';
import { shareTrophy } from '@/components/profile/shareTrophy';
import { TierPill } from '@/components/profile/TierPill';
import {
  UnlockBurst,
  UNLOCK_ACTIONS_DELAY_MS,
  UNLOCK_CHARGE_MS,
  UNLOCK_COPY_DELAY_MS,
} from '@/components/profile/UnlockBurst';
import {
  badgeArtId,
  formatTierLabel,
  statusFromBest,
  tierGoalLabel,
  tierName,
  type BadgeDef,
  type BadgeUnlock,
  type BadgeWithStatus,
} from '@/lib/badges';
import { BorderRadius, FontSize, FontWeight, Spacing, font, luminance, softShadow } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

/** Zone d'éclat (UnlockBurst) : le trophée 3D l'occupe entièrement. */
const BADGE_3D_SIZE = 340;
/** Tours du trophée à son apparition. */
const INTRO_TURNS = 2;
const CLOSE_BUTTON = 40;

export function BadgeUnlockModal({
  badge,
  unlock,
  onClose,
}: {
  badge: BadgeDef;
  unlock: BadgeUnlock;
  onClose: () => void;
}) {
  const c = useBrand();
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const dark = luminance(c.background) < 0.2;
  const shades = tierShades(tierLook(unlock.tierIndex), c.surface, dark);
  const [canDismiss, setCanDismiss] = useState(false);
  const artId = badgeArtId(badge.movementId, unlock.tierIndex);
  // Le 3D est monté au flash pour que son tour d'entrée se voie ; il se télécharge pendant la charge.
  const [show3d, setShow3d] = useState(false);
  const [art3dFailed, setArt3dFailed] = useState(false);
  const has3d = artId != null && !art3dFailed;
  const trophy3d = useRef<Badge3DHandle>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!artId) return;
    preloadBadge(artId);
    const timer = setTimeout(() => setShow3d(true), UNLOCK_CHARGE_MS);
    return () => clearTimeout(timer);
  }, [artId]);

  const display = useMemo((): BadgeWithStatus => {
    const status = statusFromBest(unlock.target, badge.tiers, badge.unit);
    return {
      ...badge,
      ...status,
      tierIndex: unlock.tierIndex,
      best: unlock.target,
    };
  }, [badge, unlock]);

  const actions = useSharedValue(0);
  const copy = useSharedValue(0);

  // Les vibrations sont jouées par UnlockBurst, calées sur chaque étape de l'animation.
  useEffect(() => {
    copy.value = withDelay(UNLOCK_COPY_DELAY_MS, withTiming(1, { duration: 420 }));
    actions.value = withDelay(UNLOCK_ACTIONS_DELAY_MS, withTiming(1, { duration: 300 }));

    const timer = setTimeout(() => setCanDismiss(true), UNLOCK_ACTIONS_DELAY_MS);
    return () => clearTimeout(timer);
  }, [actions, copy]);

  const actionsStyle = useAnimatedStyle(() => ({
    opacity: actions.value,
    transform: [{ translateY: interpolate(actions.value, [0, 1], [10, 0]) }],
  }));

  const copyStyle = useAnimatedStyle(() => ({
    opacity: copy.value,
    transform: [{ translateY: interpolate(copy.value, [0, 1], [10, 0]) }],
  }));

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    await shareTrophy({
      message: `Nouveau trophée débloqué sur ${box.name} : ${badge.name}, niveau ${tierName(unlock.tierIndex)} (${formatTierLabel(unlock.target, badge.unit)}) 💪`,
      artId,
      snapshot: has3d ? () => trophy3d.current?.snapshot() ?? Promise.resolve(null) : undefined,
    });
    setSharing(false);
  };

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={() => {
        if (canDismiss) onClose();
      }}>
      <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top + Spacing.XS }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />

        <Animated.View style={[styles.closeRow, actionsStyle]} pointerEvents={canDismiss ? 'box-none' : 'none'}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeBtn,
              softShadow,
              { backgroundColor: c.surface, opacity: pressed ? 0.75 : 1 },
            ]}>
            <X size={20} color={c.text} strokeWidth={APP_ICON_STROKE} />
          </Pressable>
        </Animated.View>

        <View style={styles.center}>
          <Animated.View style={[styles.eyebrowRow, copyStyle]}>
            <View style={[styles.eyebrowLine, { backgroundColor: shades.border }]} />
            <Text style={[styles.eyebrow, { color: shades.ink }]}>NOUVEAU TROPHÉE</Text>
            <View style={[styles.eyebrowLine, { backgroundColor: shades.border }]} />
          </Animated.View>

          <UnlockBurst tierIndex={unlock.tierIndex} dark={dark} spinContent={!has3d}>
            {artId && has3d ? (
              <View style={styles.badge3d}>
                {show3d ? (
                  <Badge3D
                    ref={trophy3d}
                    id={artId}
                    height={BADGE_3D_SIZE}
                    style={styles.badge3d}
                    introTurns={INTRO_TURNS}
                    onError={() => setArt3dFailed(true)}
                    // pas d'indicateur : il gâcherait l'explosion (le trophée est préchargé)
                    loader={<View />}
                  />
                ) : null}
              </View>
            ) : (
              <BadgeThumb badge={display} size={180} showLabel={false} />
            )}
          </UnlockBurst>

          <Animated.View style={[styles.copy, copyStyle]}>
            <TierPill tierIndex={unlock.tierIndex} unlocked />
            <Text style={[styles.name, { color: c.text }]}>{badge.name}</Text>
            <Text style={[styles.goal, { color: c.secondary }]}>
              {tierGoalLabel(unlock.target, badge.unit)}
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.M },
            actionsStyle,
          ]}
          pointerEvents={canDismiss ? 'auto' : 'none'}>
          <Button
            label="Partager"
            busy={sharing}
            onPress={() => void share()}
            style={styles.shareBtn}
          />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  badge3d: {
    width: BADGE_3D_SIZE,
    height: BADGE_3D_SIZE,
  },
  closeRow: {
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.M,
  },
  closeBtn: {
    width: CLOSE_BUTTON,
    height: CLOSE_BUTTON,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.L,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.S,
    paddingHorizontal: Spacing.XL,
    marginBottom: -Spacing.S,
  },
  eyebrowLine: {
    flex: 1,
    maxWidth: 64,
    height: StyleSheet.hairlineWidth,
  },
  eyebrow: {
    fontFamily: font.bold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: 2.4,
  },
  copy: {
    alignItems: 'center',
    gap: Spacing.S,
    marginTop: -Spacing.M,
  },
  name: {
    fontFamily: font.bold,
    fontSize: FontSize.XXXL,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: -0.6,
    lineHeight: 38,
    textAlign: 'center',
  },
  goal: {
    fontFamily: font.regular,
    fontSize: FontSize.M,
    textAlign: 'center',
    marginTop: -Spacing.XS,
  },
  footer: {
    paddingHorizontal: Spacing.L,
    gap: Spacing.S,
  },
  shareBtn: {
    width: '100%',
  },
});
