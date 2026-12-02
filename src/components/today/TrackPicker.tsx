import { Check, ChevronDown } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import { AppIcon } from "@/components/AppIcon";
import { HapticPressable } from "@/components/HapticPressable";
import { PressableScale } from "@/components/PressableScale";
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  font,
  textStyles,
  tint,
} from "@/lib/theme";
import type { Track } from "@/lib/types";
import { useBrand } from "@/providers/BoxProvider";

const MENU_MAX_WIDTH = 320;

export function TrackPicker({
  tracks,
  selectedId,
  fallbackLabel,
  onSelect,
}: {
  tracks: Track[];
  selectedId: string | null;
  fallbackLabel: string;
  onSelect: (track: Track) => void;
}) {
  const c = useBrand();
  const t = textStyles(c);
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [anchorY, setAnchorY] = useState(0);
  const rotation = useSharedValue(0);

  const selected = tracks.find((tr) => tr.id === selectedId);
  const label = selected?.name || fallbackLabel;
  const canPick = tracks.length > 1;

  useEffect(() => {
    rotation.set(
      reduced ? (open ? 1 : 0) : withTiming(open ? 1 : 0, { duration: 180 }),
    );
  }, [open, reduced, rotation]);

  const chevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get() * 180}deg` }],
  }));

  const openMenu = () => {
    triggerRef.current?.measureInWindow((_x, y, _w, h) => {
      setAnchorY(y + h + Spacing.XS);
      setOpen(true);
    });
  };
  const close = () => setOpen(false);

  const menuWidth = Math.min(width - Spacing.M * 2, MENU_MAX_WIDTH);

  if (!canPick) {
    return (
      <Text style={[t.titleSection, { color: c.onPrimary }]} numberOfLines={1}>
        {label}
      </Text>
    );
  }

  return (
    <>
      <View ref={triggerRef} collapsable={false} style={styles.triggerWrap}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`Programmation : ${label}`}
          accessibilityHint="Choisir la programmation à afficher"
          accessibilityState={{ expanded: open }}
          onPress={openMenu}
          style={styles.trigger}
        >
          <View
            style={[
              styles.triggerDot,
              {
                backgroundColor: selected?.color || c.accent,
                borderColor: c.onPrimary,
              },
            ]}
          />
          <Text
            style={[styles.triggerLabel, { color: c.onPrimary }]}
            numberOfLines={1}
          >
            {label}
          </Text>
          <View
            style={[
              styles.chevronBadge,
              { backgroundColor: tint(c.primary, 0.3, c.onPrimary) },
            ]}
          >
            <Animated.View style={chevronStyle}>
              <AppIcon
                icon={ChevronDown}
                size={16}
                color={c.onPrimary}
                strokeWidth={2.5}
              />
            </Animated.View>
          </View>
        </PressableScale>
      </View>

      <Modal
        visible={open}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={close}
      >
        <View style={styles.root}>
          <HapticPressable
            style={styles.backdrop}
            haptic="none"
            onPress={close}
            accessibilityLabel="Fermer"
          />
          <View
            style={[
              styles.menu,
              {
                top: anchorY,
                left: (width - menuWidth) / 2,
                width: menuWidth,
                maxHeight: height * 0.5,
                backgroundColor: c.surface,
                borderColor: c.border,
              },
            ]}
          >
            <ScrollView bounces={false} contentContainerStyle={styles.list}>
              {tracks.map((track) => {
                const active = track.id === selectedId;
                return (
                  <HapticPressable
                    key={track.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      close();
                      if (!active) onSelect(track);
                    }}
                    style={({ pressed }) => [
                      styles.row,
                      {
                        backgroundColor: active
                          ? tint(c.primary, 0.92, c.background)
                          : pressed
                            ? c.raised
                            : "transparent",
                        opacity: pressed ? 0.9 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.dot,
                        { backgroundColor: track.color || c.accent },
                      ]}
                    />
                    <Text
                      style={[
                        styles.name,
                        {
                          color: c.text,
                          fontFamily: active ? font.medium : font.regular,
                        },
                      ]}
                      numberOfLines={2}
                    >
                      {track.name}
                    </Text>
                    {active ? (
                      <AppIcon icon={Check} size={18} color={c.primary} />
                    ) : null}
                  </HapticPressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  triggerWrap: {
    maxWidth: "100%",
  },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 44,
  },
  triggerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 0.5,
  },
  triggerLabel: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 17,
    fontWeight: FontWeight.SEMI_BOLD,
    lineHeight: 21,
    letterSpacing: -0.3,
  },
  chevronBadge: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.S,
    alignItems: "center",
    justifyContent: "center",
  },
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  menu: {
    position: "absolute",
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  list: {
    padding: Spacing.XS,
    gap: Spacing.XXS,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderRadius: BorderRadius.M,
    minHeight: 48,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  name: {
    flex: 1,
    fontSize: FontSize.S,
    fontWeight: FontWeight.NORMAL,
  },
});
