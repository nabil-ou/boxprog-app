import { ChevronRight } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import type { Session } from '@/lib/booking';
import { longDate, monthGrid, startOfMonth, todayIso } from '@/lib/dates';
import { heatmapWeeks, WEEKDAY_LETTERS } from '@/lib/profileStats';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  contrast,
  font,
  luminance,
  mix,
  onColor,
  softShadow,
} from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const LABEL_W = 14;
const LABEL_GAP = 6;
const MONTH_ROW_H = 16;
const CELL_MIN = 12;
const CELL_MAX = 28;
/** À partir de cette taille, le numéro du jour s’inscrit dans la case. */
const CELL_WITH_NUMBER = 22;
/** Vue « Mois » : écart entre les cases et taille maximale d’une case. */
const CAL_GAP = 6;
const CAL_MAX = 48;

/** Couleur des chiffres de la page (c.link), poussée si besoin pour se détacher de la carte. */
function heatColor(base: string, surface: string): string {
  const toward = luminance(surface) > 0.4 ? '#000000' : '#FFFFFF';
  let out = base;
  for (let i = 0; i < 16 && contrast(out, surface) < 3.5; i++) out = mix(out, toward, 0.12);
  return out;
}

type Props = {
  from: string;
  to: string;
  /** Séances réalisées, par jour. */
  byDay: Map<string, Session[]>;
  /** « Mois » : calendrier classique (une ligne par semaine) au lieu de la grille. */
  calendar?: boolean;
  /** Libellés de mois au-dessus des colonnes (inutiles pour un seul mois). */
  showMonths: boolean;
  /** « Tout » : janvier est libellé par l’année. */
  yearLabels: boolean;
  /** Toucher une séance du jour choisi (sous la légende). */
  onOpenSession?: (session: Session) => void;
};

/**
 * Grille façon contributions GitHub : une colonne par semaine, une ligne par jour (L → D).
 * Pour un seul mois (`calendar`), un calendrier classique qui prend toute la largeur.
 */
export function RegularityHeatmap({
  from,
  to,
  byDay,
  calendar,
  showMonths,
  yearLabels,
  onOpenSession,
}: Props) {
  const c = useBrand();
  const { width: winW } = useWindowDimensions();
  const scrollRef = useRef<ScrollView>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const today = todayIso();
  // Une case choisie dans une autre période ne compte plus.
  const selected = picked && picked >= from && picked <= to ? picked : null;

  const weeks = useMemo(() => heatmapWeeks(from, to, yearLabels), [from, to, yearLabels]);

  // Page (M) + carte (M) de chaque côté, puis la colonne des jours.
  const gridW = winW - Spacing.M * 4 - LABEL_W - LABEL_GAP;
  const cols = weeks.length;
  const fit = Math.floor((gridW - (cols - 1) * 4) / cols);
  const cell = Math.max(CELL_MIN, Math.min(CELL_MAX, fit));
  const gap = cell >= CELL_WITH_NUMBER ? 4 : 3;
  const pitch = cell + gap;
  const contentW = cols * pitch - gap;
  const radius = Math.max(2, Math.round(cell * 0.22));
  const withNumber = cell >= CELL_WITH_NUMBER;

  const shades = useMemo(() => {
    const strong = heatColor(c.link, c.surface);
    return { empty: c.neutral, one: mix(strong, c.surface, 0.3), more: strong };
  }, [c.neutral, c.link, c.surface]);

  const activeDays = useMemo(() => {
    let n = 0;
    for (const day of byDay.keys()) if (day >= from && day <= to) n += 1;
    return n;
  }, [byDay, from, to]);

  // Colonne à garder visible : la semaine en cours, sinon le début de la période.
  const focusCol = useMemo(() => {
    const idx = weeks.findIndex((w) => w.days.includes(today));
    return idx >= 0 ? idx : 0;
  }, [weeks, today]);

  const scrollToFocus = () => {
    if (contentW <= gridW) return;
    const x = Math.min(contentW - gridW, Math.max(0, (focusCol + 2) * pitch - gridW));
    scrollRef.current?.scrollTo({ x, animated: false });
  };

  const onGridPress = (e: GestureResponderEvent) => {
    const col = Math.floor(e.nativeEvent.locationX / pitch);
    const row = Math.floor(e.nativeEvent.locationY / pitch);
    const day = weeks[col]?.days[row] ?? null;
    if (!day || day > today) return;
    setPicked(day === selected ? null : day);
  };

  const shadeOf = (count: number) =>
    count === 0 ? shades.empty : count === 1 ? shades.one : shades.more;

  const caption =
    activeDays === 0
      ? 'Aucune séance sur la période'
      : `${activeDays} jour${activeDays > 1 ? 's' : ''} d’entraînement`;

  // Séances du jour touché, dans l’ordre de la journée.
  const daySessions = useMemo(
    () =>
      selected ? [...(byDay.get(selected) ?? [])].sort((a, b) => a.start.localeCompare(b.start)) : [],
    [byDay, selected],
  );

  return (
    <View style={[styles.card, softShadow, { backgroundColor: c.surface }]}>
      <View style={styles.summary} accessible accessibilityLabel={`Ta régularité. ${caption}`}>
        <Text style={[styles.title, { color: c.text }]}>Ta régularité</Text>
        <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>
          {caption}
        </Text>

        {calendar ? (
          <MonthCalendar
            month={startOfMonth(from)}
            byDay={byDay}
            today={today}
            selected={selected}
            onPick={(day) => setPicked(day === selected ? null : day)}
            shadeOf={shadeOf}
            ring={shades.more}
          />
        ) : (
          <View style={styles.body}>
            <View style={{ width: LABEL_W, marginRight: LABEL_GAP }}>
              {showMonths ? <View style={{ height: MONTH_ROW_H }} /> : null}
              {WEEKDAY_LETTERS.map((letter, i) => (
                <Text
                  key={`${letter}-${i}`}
                  style={[
                    styles.dayLabel,
                    {
                      color: c.muted,
                      height: cell,
                      lineHeight: cell,
                      marginBottom: i < 6 ? gap : 0,
                    },
                  ]}>
                  {letter}
                </Text>
              ))}
            </View>

            <ScrollView
              key={`${from}:${to}`}
              ref={scrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEnabled={contentW > gridW}
              onContentSizeChange={scrollToFocus}
              style={{ width: Math.min(gridW, contentW), flexGrow: 0 }}>
              <View>
                {showMonths ? (
                  <View style={{ height: MONTH_ROW_H, width: contentW }}>
                    {weeks.map((w, i) =>
                      // Un libellé qui déborderait à droite est omis, comme sur GitHub.
                      w.label && i * pitch + 28 <= contentW ? (
                        <Text
                          key={w.monday}
                          numberOfLines={1}
                          style={[styles.monthLabel, { color: c.muted, left: i * pitch }]}>
                          {w.label}
                        </Text>
                      ) : null,
                    )}
                  </View>
                ) : null}

                <Pressable onPress={onGridPress} accessible={false}>
                  <View pointerEvents="none" style={[styles.weeks, { gap }]}>
                    {weeks.map((w) => (
                      <View key={w.monday} style={{ gap }}>
                        {w.days.map((day, i) => {
                          if (!day) {
                            return <View key={i} style={{ width: cell, height: cell }} />;
                          }
                          const future = day > today;
                          const count = byDay.get(day)?.length ?? 0;
                          const bg = future ? 'transparent' : shadeOf(count);
                          const isSelected = day === selected;
                          return (
                            <View
                              key={day}
                              style={[
                                styles.cell,
                                {
                                  width: cell,
                                  height: cell,
                                  borderRadius: radius,
                                  backgroundColor: bg,
                                },
                                future && {
                                  borderWidth: StyleSheet.hairlineWidth,
                                  borderColor: c.border,
                                },
                                isSelected && { borderWidth: 2, borderColor: c.text },
                              ]}>
                              {withNumber ? (
                                <Text
                                  style={[
                                    styles.dayNum,
                                    {
                                      color:
                                        future || count === 0 ? c.muted : onColor(bg),
                                      opacity: future ? 0.5 : 1,
                                    },
                                  ]}>
                                  {Number(day.slice(8, 10))}
                                </Text>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        )}

        <View style={styles.legend}>
          {[
            { color: shades.empty, label: 'Pas de séance' },
            { color: shades.one, label: '1 séance' },
            { color: shades.more, label: '2 séances ou plus' },
          ].map((item) => (
            <View key={item.label} style={styles.legendItem}>
              <View style={[styles.legendCell, { backgroundColor: item.color }]} />
              <Text style={[styles.legendText, { color: c.muted }]}>{item.label}</Text>
            </View>
          ))}
        </View>
      </View>

      {selected ? (
        <View style={[styles.day, { borderTopColor: c.border }]}>
          <Text style={[styles.dayTitle, { color: c.text }]}>{longDate(selected)}</Text>
          {daySessions.length === 0 ? (
            <Text style={[styles.dayEmpty, { color: c.muted }]}>Pas de séance ce jour-là</Text>
          ) : (
            daySessions.map((s) => (
              <HapticPressable
                key={s.id}
                disabled={!onOpenSession}
                onPress={() => onOpenSession?.(s)}
                accessibilityRole="button"
                accessibilityLabel={`${s.type}, de ${s.start} à ${s.end}${
                  s.coachName ? `, avec ${s.coachName}` : ''
                }`}
                style={({ pressed }) => [
                  styles.dayRow,
                  { backgroundColor: c.raised, opacity: pressed ? 0.85 : 1 },
                ]}>
                <Text style={[styles.dayTime, { color: c.text }]}>
                  {s.start} – {s.end}
                </Text>
                <Text style={[styles.dayType, { color: c.text }]} numberOfLines={1}>
                  {s.type}
                </Text>
                {s.coachName ? (
                  <Text style={[styles.dayCoach, { color: c.muted }]} numberOfLines={1}>
                    {s.coachName}
                  </Text>
                ) : null}
                {onOpenSession ? <AppIcon icon={ChevronRight} size={16} color={c.muted} /> : null}
              </HapticPressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}

type MonthProps = {
  /** Premier jour du mois (YYYY-MM-DD). */
  month: string;
  byDay: Map<string, Session[]>;
  today: string;
  selected: string | null;
  onPick: (day: string) => void;
  shadeOf: (count: number) => string;
  /** Contour du jour d’aujourd’hui. */
  ring: string;
};

/** « Mois » : calendrier L → D, une ligne par semaine, cases carrées sur toute la largeur de la carte. */
function MonthCalendar({ month, byDay, today, selected, onPick, shadeOf, ring }: MonthProps) {
  const c = useBrand();
  const { width: winW } = useWindowDimensions();

  const rows = useMemo(() => {
    const cells = monthGrid(month);
    const out: (string | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) out.push(cells.slice(i, i + 7));
    return out;
  }, [month]);

  // Page (M) + carte (M) de chaque côté, 6 écarts entre les 7 colonnes.
  const size = Math.floor(Math.min(CAL_MAX, (winW - Spacing.M * 4 - CAL_GAP * 6) / 7));
  const radius = Math.round(size * 0.26);

  return (
    <View style={styles.cal}>
      <View style={styles.calRow}>
        {WEEKDAY_LETTERS.map((letter, i) => (
          <Text key={`${letter}-${i}`} style={[styles.calDow, { width: size, color: c.muted }]}>
            {letter}
          </Text>
        ))}
      </View>

      {rows.map((week, wi) => (
        <View key={`w-${wi}`} style={styles.calRow}>
          {week.map((day, di) => {
            if (!day) return <View key={`e-${di}`} style={{ width: size, height: size }} />;
            const future = day > today;
            const count = future ? 0 : (byDay.get(day)?.length ?? 0);
            const bg = future ? 'transparent' : shadeOf(count);
            const isSelected = day === selected;
            const isToday = day === today;
            return (
              <Pressable
                key={day}
                disabled={future}
                onPress={() => onPick(day)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled: future }}
                accessibilityLabel={`${longDate(day)}, ${
                  count ? `${count} séance${count > 1 ? 's' : ''}` : 'pas de séance'
                }`}
                style={[
                  styles.calDay,
                  { width: size, height: size, borderRadius: radius, backgroundColor: bg },
                ]}>
                {isSelected || isToday ? (
                  // Contour décollé de la case : lisible sur une case claire comme foncée.
                  <View
                    pointerEvents="none"
                    style={[
                      styles.calRing,
                      {
                        borderRadius: radius + 3,
                        borderWidth: isSelected ? 2 : 1.5,
                        borderColor: isSelected ? c.text : ring,
                      },
                    ]}
                  />
                ) : null}
                <Text
                  style={[
                    styles.calNum,
                    count > 0
                      ? { color: onColor(bg), fontFamily: font.semibold, fontWeight: FontWeight.SEMI_BOLD }
                      : { color: c.muted, opacity: future ? 0.45 : 1 },
                  ]}>
                  {Number(day.slice(8, 10))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.XL,
    padding: Spacing.M,
    gap: Spacing.XXS,
  },
  summary: {
    gap: Spacing.XXS,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  sub: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    marginBottom: Spacing.S,
  },
  body: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  dayLabel: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.MEDIUM,
    textAlign: 'center',
  },
  monthLabel: {
    position: 'absolute',
    top: 0,
    fontFamily: font.regular,
    fontSize: FontSize.XXS,
  },
  weeks: {
    flexDirection: 'row',
  },
  cell: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayNum: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.MEDIUM,
    fontVariant: ['tabular-nums'],
  },
  cal: {
    gap: CAL_GAP,
    alignItems: 'center',
  },
  calRow: {
    flexDirection: 'row',
    gap: CAL_GAP,
  },
  calDow: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.MEDIUM,
    textAlign: 'center',
  },
  calDay: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  calRing: {
    position: 'absolute',
    top: -3,
    left: -3,
    right: -3,
    bottom: -3,
  },
  calNum: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: Spacing.M,
    rowGap: Spacing.XXS,
    marginTop: Spacing.S,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  legendText: {
    fontFamily: font.regular,
    fontSize: FontSize.XXS,
  },
  legendCell: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  day: {
    marginTop: Spacing.S,
    paddingTop: Spacing.S,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.XS,
  },
  dayTitle: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  dayEmpty: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
  dayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    borderRadius: BorderRadius.M,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
  },
  dayTime: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    fontVariant: ['tabular-nums'],
  },
  dayType: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  dayCoach: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
});
