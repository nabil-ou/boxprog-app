import { UserRound } from 'lucide-react-native';
import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { AppIcon } from '@/components/AppIcon';
import { Avatar } from '@/components/Avatar';
import { HapticPressable } from '@/components/HapticPressable';
import { sessionsLabel, type RankEntry } from '@/lib/bookingStats';
import { BorderRadius, FontSize, FontWeight, Spacing, font, mix, onColor, textStyles } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const MEDALS = ['#E8B931', '#A9AFB8', '#B8692E'] as const;
/** Diamètre de la photo, anneau non compris. */
const SIZE = [76, 62, 62] as const;
const RING = 3;
const BADGE = 26;
/** Ordre d'affichage : 2e, 1er, 3e. */
const ORDER = [1, 0, 2] as const;

/** `top` : les trois premiers, dans l'ordre (null = place libre). */
export function RankPodium({
  title,
  top,
  onSelect,
}: {
  title: string;
  top: (RankEntry | null)[];
  onSelect?: (entry: RankEntry) => void;
}) {
  const c = useBrand();
  const t = textStyles(c);
  const ghost = mix(c.surface, c.muted, 0.4);
  const empty = top.every((e) => !e);

  return (
    <View>
      <Text style={t.titleSection}>{title}</Text>
      <View style={[styles.underline, { backgroundColor: c.accent }]} />
      {empty ? (
        <Text style={[t.body, styles.empty]}>Personne n’a encore de séance sur cette période.</Text>
      ) : (
        <View style={styles.row}>
          {ORDER.map((place, i) => {
            const entry = top[place] ?? null;
            const size = SIZE[place];
            const ring = size + RING * 2;
            const medal = MEDALS[place];
            const open = entry?.userId && onSelect ? () => onSelect(entry) : undefined;
            const column = (
              <>
                <View style={[styles.ring, { width: ring, height: ring, borderRadius: ring / 2, borderColor: medal, backgroundColor: c.surface }]}>
                  {entry ? (
                    <Avatar name={entry.displayName} uri={entry.avatarUrl} size={size} />
                  ) : (
                    <AppIcon icon={UserRound} size={size * 0.62} color={ghost} fill={ghost} style={{ marginTop: size * 0.12 }} />
                  )}
                </View>
                <View style={[styles.badge, { backgroundColor: medal, borderColor: c.background }]}>
                  <Text style={[styles.badgeText, { color: onColor(medal) }]}>{entry ? entry.rank : place + 1}</Text>
                </View>
                <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                  {entry ? entry.displayName : '—'}
                  {entry?.isMe ? ' (toi)' : ''}
                </Text>
                <Text style={[styles.sessions, { color: c.secondary }]}>
                  {entry ? sessionsLabel(entry.sessions) : '—'}
                </Text>
              </>
            );
            return (
              <Fragment key={place}>
                {i > 0 ? <FadeLine color={c.border} /> : null}
                {open ? (
                  <HapticPressable
                    accessibilityRole="button"
                    accessibilityLabel={`Voir le profil de ${entry?.displayName ?? ''}`}
                    onPress={open}
                    style={styles.column}>
                    {column}
                  </HapticPressable>
                ) : (
                  <View style={styles.column}>{column}</View>
                )}
              </Fragment>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** Trait vertical qui s’efface en haut et en bas. */
function FadeLine({ color }: { color: string }) {
  return (
    <View style={styles.divider} pointerEvents="none">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="podium-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="0.5" stopColor={color} stopOpacity={1} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={1} height="100%" fill="url(#podium-fade)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  underline: {
    width: 44,
    height: 3,
    borderRadius: BorderRadius.FULL,
    marginTop: Spacing.XS,
  },
  empty: {
    paddingTop: Spacing.M,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginTop: Spacing.M,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.XXS,
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    marginTop: 56,
  },
  ring: {
    borderWidth: RING,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badge: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE / 2,
    borderWidth: 2,
    marginTop: -BADGE / 2 - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.BOLD,
    fontVariant: ['tabular-nums'],
  },
  name: {
    marginTop: Spacing.S,
    fontFamily: font.medium,
    fontSize: FontSize.M,
    fontWeight: FontWeight.MEDIUM,
  },
  sessions: {
    marginTop: 2,
    fontFamily: font.regular,
    fontSize: FontSize.XS + 1,
  },
});
