import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, Text, View } from 'react-native';

import { HapticPressable } from '@/components/HapticPressable';
import { AppIcon } from "@/components/AppIcon";
import {
  formatPrValue,
  isBoxMovement,
  type PrFamily,
  type PrMovement,
} from "@/lib/records";
import {
  BorderRadius,
  font,
  FontSize,
  FontWeight,
  softShadow,
  Spacing,
} from "@/lib/theme";
import { useBrand } from "@/providers/BoxProvider";

export function PrRecordList({
  title,
  groups,
  values,
  onOpen,
}: {
  title: string;
  groups: { family: PrFamily; items: PrMovement[] }[];
  /** Meilleure valeur déjà enregistrée, par id de mouvement. */
  values: Record<string, number>;
  /** Remplace l’ouverture de la fiche perso. */
  onOpen?: (movementId: string) => void;
}) {
  const c = useBrand();

  if (!groups.length) {
    return (
      <View style={styles.empty}>
        <Text style={[styles.hint, { color: c.muted }]}>
          Aucun mouvement pour ces filtres.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: c.text }]}>{title}</Text>
      {groups.map(({ family, items }) => (
        <View
          key={family.id}
          style={[
            styles.group,
            softShadow,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <View style={[styles.groupHead, { backgroundColor: c.neutral }]}>
            <Text style={[styles.groupLabel, { color: c.muted }]}>
              {family.label.toUpperCase()}
            </Text>
          </View>
          {items.map((m, i) => {
            const pr = values[m.id];
            const last = i === items.length - 1;
            return (
              <HapticPressable
                key={m.id}
                accessibilityRole="button"
                onPress={() => (onOpen ? onOpen(m.id) : router.push(`/(tabs)/records/${m.id}`))}
                style={({ pressed }) => [
                  styles.row,
                  !last && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: c.border,
                  },
                  { opacity: pressed ? 0.85 : 1 },
                ]}
              >
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: c.text }]} numberOfLines={2}>{m.name}</Text>
                  {isBoxMovement(m) ? (
                    <View style={[styles.tag, { backgroundColor: c.accent }]}>
                      <Text style={[styles.tagTxt, { color: c.onAccent }]}>Perso</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.valueRow}>
                  <Text
                    style={[
                      styles.value,
                      { color: pr != null ? c.text : c.muted },
                    ]}
                  >
                    {pr != null ? formatPrValue(pr, m.unit) : "—"}
                  </Text>
                  <AppIcon icon={ChevronRight} size={16} color={c.muted} />
                </View>
              </HapticPressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.S },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  group: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    overflow: "hidden",
  },
  groupHead: {
    paddingHorizontal: Spacing.S,
    paddingVertical: Spacing.XS,
  },
  groupLabel: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.MEDIUM,
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.S,
    paddingVertical: Spacing.S,
    gap: Spacing.S,
    minHeight: 48,
  },
  nameRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.XS,
  },
  name: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  tag: {
    borderRadius: BorderRadius.S,
    paddingHorizontal: Spacing.XS,
    paddingVertical: 2,
  },
  tagTxt: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.XXS,
  },
  value: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
    fontVariant: ["tabular-nums"],
  },
  hint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    fontStyle: "italic",
    textAlign: "center",
    marginTop: Spacing.XS,
  },
  empty: {
    paddingVertical: Spacing.L,
  },
});
