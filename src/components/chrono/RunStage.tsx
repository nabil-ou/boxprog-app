import { Check, Minimize2, PanelRightClose, PanelRightOpen, SkipForward, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import type { EdgeInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { StyledText } from '@/components/StyledText';
import { SegmentColon, SegmentDisplay, segmentWidth } from '@/components/chrono/SevenSegment';
import { CHRONO_LOGO } from '@/config/box';
import {
  LED,
  clockValue,
  hasRounds,
  phaseColor,
  roundOfTotalValue,
  roundValue,
} from '@/lib/chrono/display';
import type { RunSnapshot } from '@/lib/chrono/types';
import { BorderRadius, FontSize, Height, Spacing, font } from '@/lib/theme';
import type { WodBrief } from '@/providers/ChronoProvider';

const ROUNDS_SCALE = 0.6;
const STACK_GAP = 0.12;
/** Largeur réservée au bouton Passer / Terminer, à gauche de la barre du haut. */
const SKIP_W = 132;

/** Lays out a landscape board of `width` × `height`; the caller handles any rotation. */
export function RunStage({
  snap,
  width,
  height,
  insets,
  brief,
  onClose,
  onMinimize,
  onTogglePause,
  onSkip,
}: {
  snap: RunSnapshot;
  width: number;
  height: number;
  insets: EdgeInsets;
  brief?: WodBrief | null;
  onClose: () => void;
  onMinimize: () => void;
  onTogglePause: () => void;
  onSkip: () => void;
}) {

  const done = snap.phase === 'done';
  const paused = snap.phase === 'pause';
  const showRounds = hasRounds(snap);
  const hasBrief = Boolean(brief && (brief.body || brief.tip));
  const [splitPref, setSplitPref] = useState(false);
  const split = hasBrief && splitPref;

  const rounds = roundValue(snap);
  const clock = clockValue(snap);
  const color = phaseColor(snap.displayPhase);

  const padL = Math.max(insets.left, Spacing.L);
  const padR = Math.max(insets.right, Spacing.L);
  const padT = Math.max(insets.top, Spacing.S);
  const padB = Math.max(insets.bottom, Spacing.S);
  const innerW = width - padL - padR;
  const availW = split ? (innerW - Spacing.L) / 2 : innerW;
  const availH = height - padT - padB - Height.PRESSABLE_M;
  // Split board is too narrow for `rounds:clock` on one line: stack rounds (with total) above the clock.
  const stacked = split && showRounds;
  const roundsOfTotal = roundOfTotalValue(snap);
  const rowFactor = segmentWidth(showRounds && !stacked ? `${rounds}:${clock}` : clock, 1);
  const digitH = Math.max(
    40,
    stacked
      ? Math.min(
          (availW * 0.95) / rowFactor,
          (availW * 0.95) / (segmentWidth(roundsOfTotal, 1) * ROUNDS_SCALE),
          availH / (1.1 + ROUNDS_SCALE + STACK_GAP),
        )
      : Math.min((availW * 0.95) / rowFactor, availH / (split ? 1.1 : 1.5)),
  );
  const logoW = digitH * 1.15;
  const logoH = logoW / 2;

  const reduceMotion = useReducedMotion();
  const blink = useSharedValue(1);
  useEffect(() => {
    if (paused && !reduceMotion) {
      blink.value = withRepeat(withTiming(0.25, { duration: 600 }), -1, true);
    } else {
      cancelAnimation(blink);
      blink.value = 1;
    }
  }, [paused, reduceMotion, blink]);
  const blinkStyle = useAnimatedStyle(() => ({ opacity: blink.value }));

  // Où on en est : nom du bloc, et sa place parmi les blocs de travail (les repos ne comptent pas).
  const showCount = !done && snap.blockTotal > 1 && snap.mode !== 'down';
  const titleLabel = showCount
    ? `${snap.title}, bloc ${snap.blockIndex} sur ${snap.blockTotal}`
    : snap.title;
  // Les deux côtés de la barre ont la même largeur : le titre reste au centre du tableau.
  const iconCount = hasBrief ? 3 : 2;
  const sideW = Math.max(SKIP_W, iconCount * Height.PRESSABLE_M + (iconCount - 1) * Spacing.XS);

  // Toujours là pendant la séance : passe à la partie suivante, ou termine à la dernière.
  const canSkip = snap.phase === 'cd' || snap.phase === 'run' || snap.phase === 'pause';
  const SkipIcon = snap.skipEnds ? Check : SkipForward;

  return (
    <View
      style={[
        styles.root,
        { paddingLeft: padL, paddingRight: padR, paddingTop: padT, paddingBottom: padB },
      ]}>
      <HapticPressable
        // Keep the top buttons individually reachable by VoiceOver.
        accessible={false}
        disabled={done}
        onPress={onTogglePause}
        style={[styles.stage, { paddingTop: Height.PRESSABLE_M }]}>
        {stacked ? (
          <View style={[styles.stack, { gap: digitH * STACK_GAP }]}>
            <SegmentDisplay
              value={roundsOfTotal}
              height={digitH * ROUNDS_SCALE}
              on={LED.rounds}
              off={LED.off}
            />
            <Animated.View style={blinkStyle}>
              <SegmentDisplay value={clock} height={digitH} on={color} off={LED.off} />
            </Animated.View>
          </View>
        ) : (
          <View style={[styles.row, !split && { marginBottom: logoH * 0.85 }]}>
            {showRounds ? (
              <>
                <SegmentDisplay value={rounds} height={digitH} on={LED.rounds} off={LED.off} />
                <View style={{ marginHorizontal: digitH * 0.05 }}>
                  <SegmentColon height={digitH} color={LED.colon} />
                </View>
              </>
            ) : null}
            <Animated.View style={blinkStyle}>
              <SegmentDisplay value={clock} height={digitH} on={color} off={LED.off} />
            </Animated.View>
            {!split ? (
              <Image
                source={CHRONO_LOGO}
                accessibilityIgnoresInvertColors
                resizeMode="contain"
                style={[styles.logo, { top: digitH * 0.98, width: logoW, height: logoH }]}
              />
            ) : null}
          </View>
        )}
      </HapticPressable>

      {split && brief ? (
        <View style={[styles.panel, { marginTop: Height.PRESSABLE_M }]}>
          <ScrollView contentContainerStyle={styles.panelBody} showsVerticalScrollIndicator={false}>
            <Text style={styles.panelTitle}>{brief.title}</Text>
            {brief.level ? <Text style={styles.panelLevel}>{brief.level}</Text> : null}
            {brief.body ? <StyledText text={brief.body} style={styles.panelText} ground={LED.bg} /> : null}
            {brief.tip ? (
              <View style={styles.tip}>
                <Text style={styles.panelLevel}>Coach tip</Text>
                <StyledText text={brief.tip} style={[styles.panelText, styles.tipText]} ground={LED.bg} />
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      <View style={[styles.bar, { top: padT, left: padL, right: padR }]}>
        <View style={[styles.side, { minWidth: sideW }]}>
          {canSkip ? (
            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel={snap.skipEnds ? 'Terminer la séance' : 'Passer à la suite'}
              onPress={onSkip}
              hitSlop={8}
              style={({ pressed }) => [styles.skip, { opacity: pressed ? 0.6 : 1 }]}>
              <SkipIcon
                size={20}
                color={LED.text}
                fill={snap.skipEnds ? 'none' : LED.text}
                strokeWidth={APP_ICON_STROKE}
              />
              <Text style={styles.skipText}>{snap.skipEnds ? 'Terminer' : 'Passer'}</Text>
            </HapticPressable>
          ) : null}
        </View>

        <View style={styles.center}>
          {snap.title ? (
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={titleLabel}
              style={styles.title}>
              <Text style={styles.titleText} numberOfLines={1}>
                {snap.title}
              </Text>
              {showCount ? (
                <Text style={styles.titleCount} numberOfLines={1}>
                  Bloc {snap.blockIndex}/{snap.blockTotal}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={[styles.side, styles.sideEnd, { minWidth: sideW }]}>
          {hasBrief ? (
            <HapticPressable
              accessibilityRole="button"
              accessibilityLabel={split ? 'Masquer le WOD' : 'Afficher le WOD'}
              onPress={() => setSplitPref((v) => !v)}
              hitSlop={14}
              style={({ pressed }) => [styles.topBtn, { opacity: pressed ? 0.6 : 1 }]}>
              {split ? (
                <PanelRightClose size={30} color={LED.text} strokeWidth={APP_ICON_STROKE} />
              ) : (
                <PanelRightOpen size={30} color={LED.text} strokeWidth={APP_ICON_STROKE} />
              )}
            </HapticPressable>
          ) : null}
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Réduire le chrono"
            onPress={onMinimize}
            hitSlop={14}
            style={({ pressed }) => [styles.topBtn, { opacity: pressed ? 0.6 : 1 }]}>
            <Minimize2 size={30} color={LED.text} strokeWidth={APP_ICON_STROKE} />
          </HapticPressable>
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Fermer le chrono"
            onPress={onClose}
            hitSlop={14}
            style={({ pressed }) => [styles.topBtn, { opacity: pressed ? 0.6 : 1 }]}>
            <X size={34} color={LED.text} strokeWidth={APP_ICON_STROKE} />
          </HapticPressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.L,
    backgroundColor: LED.bg,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    position: 'absolute',
    height: Height.PRESSABLE_M,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.M,
  },
  side: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  sideEnd: {
    justifyContent: 'flex-end',
  },
  center: {
    flex: 1,
    alignItems: 'center',
  },
  topBtn: {
    width: Height.PRESSABLE_M,
    height: Height.PRESSABLE_M,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.XS,
  },
  titleText: {
    flexShrink: 1,
    fontFamily: font.bold,
    fontSize: FontSize.XL,
    letterSpacing: 1,
    color: LED.text,
  },
  titleCount: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: LED.muted,
  },
  skip: {
    height: Height.PRESSABLE_S,
    paddingLeft: Spacing.S,
    paddingRight: Spacing.M,
    borderRadius: Height.PRESSABLE_S / 2,
    backgroundColor: '#1F1F1F',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#2A2A2A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  skipText: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    color: LED.text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stack: {
    alignItems: 'center',
  },
  logo: {
    position: 'absolute',
    left: 0,
  },
  panel: {
    flex: 1,
    backgroundColor: '#141414',
    borderRadius: BorderRadius.L,
    overflow: 'hidden',
  },
  panelBody: {
    padding: Spacing.M,
    gap: Spacing.XS,
  },
  panelTitle: {
    fontFamily: font.bold,
    fontSize: FontSize.XL,
    color: LED.text,
  },
  panelLevel: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    color: LED.muted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  panelText: {
    fontFamily: font.regular,
    fontSize: FontSize.L,
    lineHeight: 28,
    color: LED.text,
  },
  tip: {
    marginTop: Spacing.S,
    gap: Spacing.XXS,
  },
  tipText: {
    fontSize: FontSize.M,
    lineHeight: 22,
    color: LED.muted,
  },
});
