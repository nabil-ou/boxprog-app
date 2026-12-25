import { router, type Href } from "expo-router";
import {
  ChevronDown,
  ChevronRight,
  CirclePlus,
  Eye,
  EyeOff,
  Lightbulb,
  Crown,
  PlayCircle,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { HapticPressable } from '@/components/HapticPressable';
import Animated, {
  Easing,
  ReduceMotion,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { AppIcon } from "@/components/AppIcon";
import { BlockMediaSheet } from "@/components/today/BlockMediaSheet";
import { StyledText } from "@/components/StyledText";
import { mapBlockToSetup, setupParamsToQuery } from "@/lib/chrono/mapBlock";
import { mediaCount } from "@/lib/media";
import { resolvePrShortcodes } from "@/lib/records";
import { blockSubtitle, blockTitle, levelOwnText, levelText } from "@/lib/scoring";
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Height,
  Spacing,
  font,
  kindColor,
  mix,
  primaryInk,
  primaryWash,
  softShadow,
  tint,
} from "@/lib/theme";
import {
  boxLevels,
  singleLevelKind,
  feedbackOn,
  type Block,
  type BoxPublic,
  type Feedback,
  type KindColors,
  type Level,
} from "@/lib/types";
import { useBrand } from "@/providers/BoxProvider";
import { useChronoConfig } from "@/providers/ChronoProvider";
import { usePersonalRecords } from "@/providers/RecordsProvider";

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const TIP_MS = 220;
const BLOCK_TOGGLE = { duration: 220, easing: EASE_OUT, reduceMotion: ReduceMotion.System };

function Disclosure({
  label,
  body,
  initiallyOpen,
  resetKey,
  tone,
  icon,
}: {
  label: string;
  body: string;
  initiallyOpen: boolean;
  resetKey: string;
  tone: "tip" | "level";
  icon?: LucideIcon;
}) {
  const c = useBrand();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(initiallyOpen);
  const [height, setHeight] = useState(0);
  const measured = useSharedValue(0);
  const progress = useSharedValue(initiallyOpen ? 1 : 0);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setOpen(initiallyOpen);
    progress.set(initiallyOpen ? 1 : 0);
  }, [resetKey, initiallyOpen, progress]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    const to = next ? 1 : 0;
    progress.set(reduced ? to : withTiming(to, { duration: TIP_MS, easing: EASE_OUT }));
  };

  const bodyStyle = useAnimatedStyle(() => ({
    height: progress.get() * measured.get(),
    opacity: progress.get(),
    transform: [{ translateY: interpolate(progress.get(), [0, 1], [-4, 0]) }],
    overflow: "hidden" as const,
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(progress.get(), [0, 1], [0, 180])}deg` }],
  }));

  const tip = tone === "tip";
  const ink = tip ? primaryInk(c.primary, c.background) : c.muted;
  const textStyle = [tip ? styles.tipBody : styles.levelBody, { color: mix(c.text, c.muted, 0.5) }];

  return (
    <HapticPressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [
        tip ? styles.tip : styles.level,
        tip
          ? {
              backgroundColor: tint(c.primary, 0.92, c.background),
              borderColor: tint(c.primary, 0.78, c.background),
            }
          : { borderColor: c.border },
        { transform: [{ scale: pressed ? 0.985 : 1 }] },
      ]}
    >
      <View style={styles.disclosureRow}>
        {icon ? (
          <View style={[styles.tipIcon, { backgroundColor: primaryWash(c.primary, c.background) }]}>
            <AppIcon icon={icon} size={13} color={ink} />
          </View>
        ) : null}
        <Text style={[styles.disclosureLabel, { color: c.text }]}>{label}</Text>
        <Animated.View style={chevronStyle}>
          <AppIcon icon={ChevronDown} size={14} color={ink} />
        </Animated.View>
      </View>
      <View>
        <View
          style={styles.measure}
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          onLayout={(e) => {
            const next = Math.ceil(e.nativeEvent.layout.height);
            measured.set(next);
            setHeight((current) => (current === next ? current : next));
          }}
        >
          <StyledText text={body} style={textStyle} />
        </View>
        {open && height === 0 ? (
          <StyledText text={body} style={textStyle} />
        ) : (
          <Animated.View style={bodyStyle}>
            <StyledText text={body} style={textStyle} />
          </Animated.View>
        )}
      </View>
    </HapticPressable>
  );
}

/** Tirets du rail hachuré (assez pour la plus haute carte, le surplus est coupé). */
const HATCH = Array.from({ length: 80 }, (_, i) => i);

export function BlockCard({
  block,
  memberLevel,
  kindColors,
  box,
  myScore,
  scoreCount,
  myFeedback,
  onNote,
  onScores,
  preview = false,
  focus,
  records,
  actions,
  chronoHome,
}: {
  block: Block;
  memberLevel: Level;
  kindColors?: KindColors | null;
  box: Pick<BoxPublic, "feedback_kinds" | "elite_level">;
  myScore?: number;
  scoreCount?: number;
  myFeedback?: Feedback;
  onNote?: () => void;
  onScores?: () => void;
  /** Lecture seule (dans une Modal) : pas de chrono (sauf avec `chronoHome`) ni d’actions qui naviguent ou ouvrent une autre Modal. */
  preview?: boolean;
  /** Chaque nouvelle demande ouvre le bloc `id` et replie les autres. */
  focus?: { id: string } | null;
  /** PR qui calculent les charges `@mouvement:70%`. Par défaut ceux de l’utilisateur ; `{}` laisse le pourcentage. */
  records?: Record<string, number>;
  /** Remplace les boutons Noter / scores en bas du bloc (ex. note de coaching côté staff). */
  actions?: ReactNode;
  /**
   * Page hors des onglets qui affiche le bloc (fiche d'un coaché) : le chrono s'y ouvre, même en aperçu,
   * et son retour comme sa réduction y ramènent au lieu de l'onglet WOD.
   */
  chronoHome?: Href;
}) {
  const c = useBrand();
  const copy = mix(c.text, c.muted, 0.5);
  const subtitle = blockSubtitle(block);
  const { bestByMovement: myRecords } = usePersonalRecords();
  const bestByMovement = records ?? myRecords;
  const { setWodBrief, setHome } = useChronoConfig();
  const versions = singleLevelKind(block.kind)
    ? [
        {
          level: memberLevel,
          text: resolvePrShortcodes(levelText(block, memberLevel), bestByMovement).trim(),
        },
      ].filter((section) => section.text)
    : boxLevels(box)
        .map((level) => ({
          level,
          text: resolvePrShortcodes(levelOwnText(block, level), bestByMovement).trim(),
        }))
        .filter((section) => section.text);
  const plain = versions.length === 1 ? versions[0].text : "";
  const sections = versions.length > 1 ? versions : [];
  const defaultLevel = sections.some((section) => section.level === memberLevel)
    ? memberLevel
    : sections.some((section) => section.level === "RX")
      ? "RX"
      : (sections[0]?.level ?? null);
  const tip = block.tip ? resolvePrShortcodes(block.tip, bestByMovement) : "";
  const kind = kindColor(block.kind, kindColors);
  const withFeedback = feedbackOn(block, box);
  const scored = Boolean(block.score_type);
  const canNote = !preview && (scored || withFeedback);
  // Un retour sans score compte aussi : le score est facultatif quand le bloc accepte un retour.
  const noteDone = (scored && myScore !== undefined) || (withFeedback && Boolean(myFeedback));
  const noteLabel = noteDone ? "Consulter" : "Noter";
  // Pas de média dans un aperçu : il vit déjà dans une Modal, on n'en ouvre pas une autre.
  const mediaN = preview ? 0 : (block.media_ids?.length ?? 0);
  const [showMedia, setShowMedia] = useState(false);
  const hasDetails = Boolean(plain || sections.length || tip || canNote || mediaN || actions);
  const [open, setOpen] = useState(true);
  const [phase, setPhase] = useState<"idle" | "animating">("idle");
  const measured = useSharedValue(0);
  const progress = useSharedValue(1);
  const resting = open && phase === "idle";

  const finishToggle = useCallback(() => {
    setPhase("idle");
  }, []);

  const animateOpen = (next: boolean) => {
    setOpen(next);
    setPhase("animating");
    progress.set(
      withTiming(next ? 1 : 0, BLOCK_TOGGLE, (finished) => {
        if (finished) scheduleOnRN(finishToggle);
      }),
    );
  };

  const toggle = () => {
    if (!hasDetails) return;
    animateOpen(!open);
  };

  useEffect(() => {
    if (!focus || !hasDetails) return;
    const next = focus.id === block.id;
    if (next !== open) animateOpen(next);
    // Only a new focus request should open/close the card, not later manual toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const onContentLayout = (e: LayoutChangeEvent) => {
    const next = Math.ceil(e.nativeEvent.layout.height);
    if (next > 0 && Math.abs(next - measured.get()) > 1) measured.set(next);
  };

  const clipStyle = useAnimatedStyle(() => ({
    height: progress.get() * measured.get(),
    overflow: "hidden" as const,
  }));

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${interpolate(progress.get(), [0, 1], [0, 180])}deg` }],
  }));

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.surface, borderColor: c.border },
      ]}
    >
      {block.hidden ? (
        // Séance en présentiel cachée au client : rail hachuré, comme dans l'éditeur du site.
        <View style={styles.rail}>
          {/* Hors du flux : les tirets remplissent le rail sans imposer leur hauteur à la carte. */}
          <View style={[StyleSheet.absoluteFill, styles.railHatched]}>
            {HATCH.map((i) => <View key={i} style={[styles.hatch, { backgroundColor: kind }]} />)}
          </View>
        </View>
      ) : (
        <View style={[styles.rail, { backgroundColor: kind }]} />
      )}
      <View style={styles.inner}>
        <View style={[styles.head, block.premium && styles.headPremium]}>
          <HapticPressable
            accessibilityRole={hasDetails ? "button" : undefined}
            accessibilityState={hasDetails ? { expanded: open } : undefined}
            accessibilityLabel={blockTitle(block)}
            accessibilityHint={hasDetails ? "Affiche ou masque le contenu du bloc" : undefined}
            disabled={!hasDetails}
            onPress={toggle}>
            <View style={styles.titleRow}>
              <Text style={[styles.title, { color: c.text, flex: 1 }]}>
                {blockTitle(block)}
              </Text>
              {hasDetails ? (
                <Animated.View style={[styles.chevron, chevronStyle]}>
                  <AppIcon icon={ChevronDown} size={18} color={c.muted} />
                </Animated.View>
              ) : null}
            </View>
          </HapticPressable>
          {/* Séance en présentiel (programmation perso) : visible ici par l'équipe seulement, la base la cache au client. */}
          {block.hidden ? (
            <View style={styles.hiddenRow} accessibilityLabel="Séance en présentiel, cachée au client">
              <AppIcon icon={EyeOff} size={14} color={c.muted} />
              <Text style={[styles.hiddenText, { color: c.muted }]}>Présentiel · cachée au client</Text>
            </View>
          ) : null}
          {subtitle ? (
            <View style={styles.metaRow}>
              <HapticPressable
                accessibilityRole={hasDetails ? "button" : undefined}
                accessibilityState={hasDetails ? { expanded: open } : undefined}
                disabled={!hasDetails}
                onPress={toggle}
                style={styles.metaTap}>
                <Text style={[styles.meta, { color: c.text }]}>{subtitle}</Text>
              </HapticPressable>
              {block.timer_format && (!preview || chronoHome) ? (
                <HapticPressable
                  accessibilityRole="button"
                  accessibilityLabel="Lancer le chrono"
                  hitSlop={10}
                  onPress={() => {
                    const mapped = mapBlockToSetup(block.timer_format, block.minutes, block.timer_plan);
                    if (!mapped) return;
                    const shown = sections.find((section) => section.level === defaultLevel);
                    setWodBrief({
                      blockId: block.id,
                      title: blockTitle(block),
                      level: shown?.level ?? null,
                      body: plain || shown?.text || "",
                      tip,
                    });
                    setHome(chronoHome ?? null);
                    const setup = {
                      ...setupParamsToQuery(mapped),
                      ...(mapped.mix ? { name: blockTitle(block) } : {}),
                    };
                    if (chronoHome) router.push({ pathname: "/chrono-setup", params: setup });
                    else
                      router.push({
                        pathname: "/(tabs)/chrono/setup",
                        params: { ...setup, returnTo: "wod" },
                      });
                  }}
                  style={({ pressed }) => [
                    styles.timerBtn,
                    {
                      backgroundColor: tint(c.accent, 0.82, c.surface),
                      borderColor: tint(c.accent, 0.5, c.surface),
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}>
                  <AppIcon icon={Timer} size={16} color={c.accent} />
                </HapticPressable>
              ) : null}
            </View>
          ) : null}
        </View>
        {block.premium ? (
          <View style={styles.crown} accessibilityLabel="Premium">
            <AppIcon icon={Crown} size={16} color={c.accent} />
          </View>
        ) : null}
        {hasDetails ? (
          <Animated.View style={resting ? undefined : clipStyle} pointerEvents={open ? "auto" : "none"}>
            <View onLayout={onContentLayout} style={[styles.details, !resting && styles.detailsFloat]}>
        {plain ? (
          <StyledText text={plain} style={[styles.body, { color: copy }]} />
        ) : null}
        {sections.map((section) => (
          <Disclosure
            key={section.level}
            label={section.level}
            body={section.text}
            initiallyOpen={section.level === defaultLevel}
            resetKey={block.id}
            tone="level"
          />
        ))}

        {tip ? (
          <Disclosure
            label="Coach tip"
            body={tip}
            initiallyOpen={false}
            resetKey={block.id}
            tone="tip"
            icon={Lightbulb}
          />
        ) : null}

        {mediaN ? (
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel={`Médias, ${mediaCount(mediaN)}`}
            accessibilityHint="Ouvre les vidéos de l’exercice"
            onPress={() => setShowMedia(true)}
            style={({ pressed }) => [
              styles.tip,
              {
                backgroundColor: tint(c.primary, 0.92, c.background),
                borderColor: tint(c.primary, 0.78, c.background),
                transform: [{ scale: pressed ? 0.985 : 1 }],
              },
            ]}
          >
            <View style={styles.disclosureRow}>
              <View style={[styles.tipIcon, { backgroundColor: primaryWash(c.primary, c.background) }]}>
                <AppIcon icon={PlayCircle} size={13} color={primaryInk(c.primary, c.background)} />
              </View>
              <Text style={[styles.disclosureLabel, { color: c.text }]}>Médias</Text>
              <Text style={[styles.mediaCount, { color: c.muted }]}>{mediaCount(mediaN)}</Text>
              <AppIcon icon={ChevronRight} size={14} color={primaryInk(c.primary, c.background)} />
            </View>
          </HapticPressable>
        ) : null}

        {actions ? <View style={styles.actions}>{actions}</View> : canNote ? (
          <View style={styles.actions}>
            <HapticPressable
              onPress={onNote}
              style={({ pressed }) => [
                styles.action,
                { backgroundColor: c.accent, borderColor: c.accent },
                softShadow,
                {
                  opacity: pressed ? 0.88 : 1,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}
            >
              <AppIcon
                icon={noteDone ? Eye : CirclePlus}
                size={15}
                color={c.onAccent}
              />
              <Text
                style={[
                  styles.actionLabel,
                  {
                    color: c.onAccent,
                    fontFamily: font.medium,
                  },
                ]}
              >
                {noteLabel}
              </Text>
            </HapticPressable>
            {scored && onScores ? (
              <HapticPressable
                onPress={onScores}
                style={({ pressed }) => [
                  styles.action,
                  {
                    backgroundColor: c.raised,
                    borderColor: c.border,
                    opacity: pressed ? 0.88 : 1,
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  },
                ]}
              >
                <AppIcon icon={Users} size={14} color={c.secondary} />
                <Text
                  style={[
                    styles.actionLabel,
                    { color: c.text, fontFamily: font.medium },
                  ]}
                >
                  {scoreCount || 0} score{(scoreCount || 0) > 1 ? "s" : ""}
                </Text>
              </HapticPressable>
            ) : null}
          </View>
        ) : null}
            </View>
          </Animated.View>
        ) : null}
      </View>
      {showMedia ? <BlockMediaSheet block={block} onClose={() => setShowMedia(false)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    overflow: "hidden",
    flexDirection: "row",
  },
  rail: {
    width: 3,
  },
  railHatched: {
    overflow: "hidden",
    gap: 4,
  },
  hatch: {
    height: 6,
  },
  inner: {
    flex: 1,
    paddingHorizontal: Spacing.M,
    paddingVertical: Spacing.M,
  },
  head: {
    gap: 4,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.XS,
  },
  chevron: {
    marginTop: 3,
  },
  details: {
    gap: Spacing.S,
    paddingTop: Spacing.S,
  },
  detailsFloat: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
  },
  headPremium: {
    paddingRight: 24,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
    lineHeight: 24,
    letterSpacing: -0.4,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.XS,
  },
  hiddenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.XS,
  },
  hiddenText: {
    fontSize: FontSize.XS,
    fontFamily: font.medium,
  },
  metaTap: {
    flex: 1,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.NORMAL,
    lineHeight: 16,
  },
  timerBtn: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    lineHeight: 20,
  },
  crown: {
    position: "absolute",
    top: Spacing.M,
    right: Spacing.M,
    zIndex: 2,
  },
  tip: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
  },
  level: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
  },
  disclosureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.XS,
  },
  tipIcon: {
    width: 22,
    height: 22,
    borderRadius: BorderRadius.FULL,
    alignItems: "center",
    justifyContent: "center",
  },
  mediaCount: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  disclosureLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    lineHeight: 16,
  },
  measure: {
    position: "absolute",
    left: 0,
    right: 0,
    opacity: 0,
    zIndex: -1,
  },
  tipBody: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    lineHeight: 20,
    paddingLeft: 30,
    paddingTop: Spacing.XS,
  },
  levelBody: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    lineHeight: 20,
    paddingTop: Spacing.XS,
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.XS,
    marginTop: Spacing.XXS,
  },
  action: {
    flexGrow: 1,
    minWidth: "40%",
    minHeight: Height.PRESSABLE_S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: Spacing.XS,
  },
  actionLabel: {
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
});
