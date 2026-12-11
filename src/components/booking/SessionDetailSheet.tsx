import { Check, ChevronRight, Clock, Dumbbell, Hourglass, Info, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { Avatar } from '@/components/Avatar';
import { SessionContentPanel } from '@/components/booking/SessionContentPanel';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import { sessionDurationMin, type Session } from '@/lib/booking';
import { longDate } from '@/lib/dates';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  font,
  softShadow,
  textStyles,
  tint,
} from '@/lib/theme';
import { cancelDeadline, cancelInfo, opensOn, waitlistClosed } from '@/lib/boxRules';
import { useBox, useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';
const WAITING = '#EA580C';

type Done = (session: Session) => void | boolean | Promise<void | boolean>;

export function SessionDetailSheet({
  session,
  onClose,
  onBooked,
  onCancel,
  readOnly = false,
}: {
  session: Session;
  onClose: () => void;
  onBooked?: Done;
  onCancel?: Done;
  /** Séance passée : consultation seule, sans réserver ni se désinscrire. */
  readOnly?: boolean;
}) {
  const c = useBrand();
  const { box } = useBox();
  const rules = box?.rules;
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  const contentProgress = useSharedValue(0);
  const [contentOpen, setContentOpen] = useState(false);

  const duration = sessionDurationMin(session.start, session.end);
  const remaining = session.capacity == null ? null : Math.max(0, session.capacity - session.booked);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 280 });
  }, [progress]);

  const close = () => {
    progress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };
  const { dragY, dragProps } = useSheetDrag(close);

  const finish = (fn?: Done) => {
    void Promise.resolve(fn?.(session)).then((ok) => {
      if (ok !== false) close();
    });
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * (1 - Math.min(dragY.value / height, 1)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height + dragY.value }],
  }));

  const confirmBook = () => {
    Alert.alert(
      'Confirmer la réservation',
      `Réserver ${session.type} le ${longDate(session.day)} à ${session.start} ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: () => finish(onBooked),
        },
      ],
    );
  };

  const confirmWaitlist = () => {
    Alert.alert(
      'Liste d’attente',
      `Rejoindre la liste d’attente pour ${session.type} à ${session.start} ?`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Rejoindre',
          onPress: () => finish(onBooked),
        },
      ],
    );
  };

  const confirmCancel = () => {
    Alert.alert(
      'Annuler ma participation',
      `Te désinscrire de ${session.type} le ${longDate(session.day)} à ${session.start} ?`,
      [
        { text: 'Garder ma place', style: 'cancel' },
        {
          text: 'Me désinscrire',
          style: 'destructive',
          onPress: () => finish(onCancel),
        },
      ],
    );
  };

  const openContent = () => {
    setContentOpen(true);
    contentProgress.value = withTiming(1, { duration: 280 });
  };

  const closeContent = () => {
    contentProgress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(setContentOpen)(false);
    });
  };

  const onRequestClose = () => {
    if (contentOpen) closeContent();
    else close();
  };

  // Règles de la box : désinscription fermée, liste d'attente pleine, réservations pas encore ouvertes.
  const deadline = rules && session.status === 'booked' ? cancelDeadline(session, rules) : undefined;
  const cancelClosed = session.status === 'booked' && rules != null && (deadline === null || deadline!.getTime() <= Date.now());
  const opens = session.status === 'available' || session.status === 'full' ? opensOn(session.day, rules) : null;
  const cta =
    session.status === 'booked' || session.status === 'waitlist'
      ? {
          label: cancelClosed ? (deadline === null ? 'Désinscription par la box' : 'Désinscription fermée') : 'Me désinscrire',
          onPress: confirmCancel,
          disabled: cancelClosed,
          danger: !cancelClosed,
        }
      : opens
        ? {
            label: `Réservable dès ${opens}`,
            onPress: confirmBook,
            disabled: true,
            danger: false,
          }
        : session.status === 'full'
          ? waitlistClosed(session.waitlist, rules)
            ? {
                label: 'Complet',
                onPress: confirmWaitlist,
                disabled: true,
                danger: false,
              }
            : {
                label: 'Rejoindre la liste d’attente',
                onPress: confirmWaitlist,
                disabled: false,
                danger: false,
              }
          : {
              label: 'Réserver ma place',
              onPress: confirmBook,
              disabled: false,
              danger: false,
            };

  const ctaButton = readOnly ? null : (
    <HapticPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: cta.disabled }}
      disabled={cta.disabled}
      onPress={cta.onPress}
      style={({ pressed }) => [
        styles.cta,
        softShadow,
        cta.danger
          ? {
              backgroundColor: c.surface,
              borderWidth: 1.5,
              borderColor: c.danger,
              opacity: pressed ? 0.9 : 1,
            }
          : {
              backgroundColor: cta.disabled ? c.raised : c.primary,
              borderWidth: 0,
              opacity: cta.disabled ? 1 : pressed ? 0.9 : 1,
            },
      ]}>
      <Text
        style={[
          styles.ctaLabel,
          { color: cta.danger ? c.danger : cta.disabled ? c.muted : c.onPrimary },
        ]}>
        {cta.label}
      </Text>
      {!cta.disabled && !cta.danger ? (
        <AppIcon icon={ChevronRight} size={18} color={c.onPrimary} />
      ) : null}
    </HapticPressable>
  );

  return (
    <Modal visible animationType="none" transparent statusBarTranslucent onRequestClose={onRequestClose}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <HapticPressable style={styles.fill} onPress={close} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            {
              backgroundColor: c.surface,
              paddingBottom: Math.max(insets.bottom, Spacing.M),
            },
          ]}>
          <View style={styles.grab} {...dragProps}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />

            <View style={styles.head}>
              <View style={styles.headText}>
                <Text style={[styles.eyebrow, { color: c.accent }]}>SÉANCE</Text>
                <Text style={[styles.title, { color: c.text }]}>{session.type}</Text>
                <Text style={[t.body, { color: c.muted }]}>{longDate(session.day)}</Text>
              </View>
              <HapticPressable
                onPress={close}
                hitSlop={12}
                accessibilityLabel="Fermer"
                style={[styles.closeBtn, softShadow, { backgroundColor: c.raised, borderColor: c.border }]}>
                <AppIcon icon={X} size={18} color={c.muted} />
              </HapticPressable>
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}>
            <View style={styles.metaRow}>
              <AppIcon icon={Clock} size={18} color={c.muted} />
              <Text style={[styles.metaTime, { color: c.text }]}>
                {session.start} — {session.end}
              </Text>
              <View style={[styles.durationPill, { backgroundColor: tint(c.accent, 0.85, c.raised) }]}>
                <Text style={[styles.durationText, { color: c.ink }]}>{duration} min</Text>
              </View>
            </View>

            {session.coachName ? (
              <View style={styles.coachRow}>
                <Avatar name={session.coachName} uri={session.coachAvatarUrl} size={40} />
                <View style={styles.coachText}>
                  <Text style={[styles.coachName, { color: c.text }]}>{session.coachName}</Text>
                  <Text style={[styles.coachRole, { color: c.muted }]}>Coach</Text>
                </View>
              </View>
            ) : null}

            <View style={[styles.divider, { backgroundColor: c.border }]} />

            {readOnly ? null : session.status === 'booked' ? (
              <View style={[styles.myStatus, { backgroundColor: tint(SUCCESS, 0.88, c.raised) }]}>
                <AppIcon icon={Check} size={18} color={SUCCESS} />
                <View style={styles.myStatusText}>
                  <Text style={[styles.myStatusTitle, { color: SUCCESS }]}>Tu es inscrit</Text>
                  <Text style={[styles.myStatusBody, { color: c.muted }]}>Ta place est confirmée pour cette séance.</Text>
                </View>
              </View>
            ) : session.status === 'waitlist' ? (
              <View style={[styles.myStatus, { backgroundColor: tint(WAITING, 0.88, c.raised) }]}>
                <AppIcon icon={Hourglass} size={18} color={WAITING} />
                <View style={styles.myStatusText}>
                  <Text style={[styles.myStatusTitle, { color: WAITING }]}>Tu es inscrit sur la liste d’attente</Text>
                  <Text style={[styles.myStatusBody, { color: c.muted }]}>
                    Tu n’as pas encore de place. Tu seras inscrit si une place se libère.
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.capacityBlock}>
              <View style={styles.participantsHead}>
                <Text style={[styles.sectionLabel, { color: c.text }]}>Inscrits</Text>
                <Text style={[styles.capacity, { color: c.text }]}>
                  {session.capacity == null ? session.booked : `${session.booked} / ${session.capacity}`}
                </Text>
              </View>
              {readOnly || session.status === 'booked' || session.status === 'waitlist' ? null : session.status === 'full' ? (
                <Text style={[styles.spotsWarn, { color: WAITING }]}>Complet · liste d’attente</Text>
              ) : remaining == null ? (
                <Text style={[styles.spotsOk, { color: SUCCESS }]}>Ouvert</Text>
              ) : (
                <Text style={[styles.spotsOk, { color: SUCCESS }]}>
                  {remaining} place{remaining > 1 ? 's' : ''} disponible{remaining > 1 ? 's' : ''}
                </Text>
              )}
              {readOnly ? null : session.waitlist > 0 && session.status !== 'waitlist' ? (
                <Text style={[styles.spotsWarn, { color: c.muted }]}>
                  {session.waitlist} en liste d’attente
                </Text>
              ) : session.status === 'waitlist' && session.waitlist > 0 ? (
                <Text style={[styles.spotsWarn, { color: c.muted }]}>
                  {session.waitlist} personne{session.waitlist > 1 ? 's' : ''} sur la liste d’attente
                </Text>
              ) : null}
            </View>

            {session.hasProgramming ? (
              <HapticPressable
                accessibilityRole="button"
                onPress={openContent}
                style={({ pressed }) => [
                  styles.wodLink,
                  { borderColor: c.border, backgroundColor: c.raised, opacity: pressed ? 0.9 : 1 },
                ]}>
                <AppIcon icon={Dumbbell} size={18} color={c.link} />
                <Text style={[styles.wodLinkText, { color: c.text }]}>Voir le contenu de la séance</Text>
                <AppIcon icon={ChevronRight} size={18} color={c.muted} />
              </HapticPressable>
            ) : null}

            {readOnly ? null : (
              <View style={styles.infoRow}>
                <AppIcon icon={Info} size={16} color={c.muted} />
                <Text style={[styles.infoText, { color: c.muted }]}>
                  {cancelInfo(session, rules, session.status === 'waitlist')}
                </Text>
              </View>
            )}
          </ScrollView>

          {ctaButton}
        </Animated.View>

        {contentOpen ? (
          <SessionContentPanel
            session={session}
            progress={contentProgress}
            sheetProgress={progress}
            footer={ctaButton}
            onClose={closeContent}
          />
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  fill: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.XXL,
    borderTopRightRadius: BorderRadius.XXL,
    maxHeight: '88%',
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  grab: {
    gap: Spacing.S,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: Spacing.S,
    marginBottom: Spacing.XS,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.S,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXL,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: -0.5,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  body: {
    gap: Spacing.M,
    paddingBottom: Spacing.S,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  metaTime: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  durationPill: {
    paddingHorizontal: Spacing.S,
    paddingVertical: 4,
    borderRadius: BorderRadius.FULL,
  },
  durationText: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.MEDIUM,
  },
  coachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  coachText: { gap: 2 },
  coachName: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  coachRole: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  myStatus: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.M,
    borderRadius: BorderRadius.L,
  },
  myStatusText: {
    flex: 1,
    gap: 2,
  },
  myStatusTitle: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  myStatusBody: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 18,
  },
  capacityBlock: {
    gap: Spacing.XS,
  },
  participantsHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  capacity: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  spotsOk: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  spotsWarn: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  wodLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.M,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    minHeight: 48,
  },
  wodLinkText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.XS,
  },
  infoText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: FontSize.XXS + 1,
    lineHeight: 16,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.XS,
    minHeight: 52,
    borderRadius: BorderRadius.L,
    paddingHorizontal: Spacing.M,
  },
  ctaLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
});
