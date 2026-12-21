import { router } from 'expo-router';
import { Flame, Lock } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { ChipGroup } from '@/components/Chip';
import { compareScores, showScore } from '@/lib/scoring';
import { BorderRadius, FontSize, FontWeight, Spacing, font, textStyles, tint } from '@/lib/theme';
import { boxLevel, type Block, type Level, type ScoreRow } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const LEVEL_ORDER: Record<Level, number> = { Elite: 0, RX: 1, Inter: 2, Scaled: 3 };

export function Leaderboard({
  block,
  rows,
  me,
  onBump,
}: {
  block: Block;
  rows: ScoreRow[] | null;
  me: string;
  onBump: (r: ScoreRow) => void;
}) {
  const c = useBrand();
  const eliteLevel = useActiveBox().elite_level;
  const t = textStyles(c);
  const [sex, setSex] = useState<'all' | 'F' | 'H'>('all');
  const scoreType = block.score_type;
  // La base ne renvoie un score privé qu'à son auteur et à l'équipe : il reste hors classement.
  const list = useMemo(() => {
    const filtered = (rows || [])
      .filter((r) => !r.is_private && (sex === 'all' || r.membership?.sex === sex))
      .map((r) => ({ ...r, level: boxLevel({ elite_level: eliteLevel }, r.level) }));
    const byScore = compareScores(scoreType, block.score_order);
    return filtered.sort((a, b) => {
      const byLevel = LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level];
      return byLevel || byScore(a, b);
    });
  }, [rows, sex, scoreType, block.score_order, eliteLevel]);

  const ranks = useMemo(() => {
    const map = new Map<string, number>();
    const count: Record<Level, number> = { Elite: 0, RX: 0, Inter: 0, Scaled: 0 };
    for (const r of list) {
      count[r.level] += 1;
      map.set(r.id, count[r.level]);
    }
    return map;
  }, [list]);

  const privateRows = useMemo(() => {
    const byScore = compareScores(scoreType, block.score_order);
    return (rows || [])
      .filter((r) => r.is_private && (sex === 'all' || r.membership?.sex === sex))
      .map((r) => ({ ...r, level: boxLevel({ elite_level: eliteLevel }, r.level) }))
      .sort((a, b) => (a.user_id === me ? -1 : b.user_id === me ? 1 : 0) || byScore(a, b));
  }, [rows, sex, scoreType, block.score_order, eliteLevel, me]);
  const onlyMine = privateRows.every((r) => r.user_id === me);

  const renderRow = (r: ScoreRow, i: number, rank: number | null) => {
    const isMe = r.user_id === me;
    const bumped = r.bumps.some((x) => x.user_id === me);
    const name = r.membership?.display_name || 'Adhérent';
    return (
      <View
        key={r.id}
        style={[
          styles.row,
          i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
          isMe && { backgroundColor: tint(c.primary, 0.94, c.background) },
        ]}>
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel={`Voir le profil de ${name}`}
          onPress={() => router.push(`/adherent/${r.user_id}`)}
          style={styles.main}>
          {rank === null ? (
            <View style={styles.rankIcon} accessibilityLabel="Score privé">
              <AppIcon icon={Lock} size={14} color={c.muted} />
            </View>
          ) : (
            <Text
              style={[
                styles.rank,
                {
                  color: rank === 1 ? c.accent : c.muted,
                  fontFamily: font.semibold,
                  fontVariant: ['tabular-nums'],
                },
              ]}>
              {rank}
            </Text>
          )}
          <View style={styles.meta}>
            <View style={styles.nameRow}>
              <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                {name}
                {isMe ? ' (toi)' : ''}
              </Text>
              <View style={[styles.tag, { backgroundColor: c.raised }]}>
                <Text style={[styles.tagText, { color: c.muted }]}>{r.level}</Text>
              </View>
            </View>
          </View>
          <Text
            style={[
              styles.value,
              { color: c.text, fontFamily: font.semibold, fontVariant: ['tabular-nums'] },
            ]}>
            {showScore(scoreType, r.value, r.capped)}
          </Text>
        </HapticPressable>
        {rank === null ? (
          <View style={styles.bumpBtn} />
        ) : isMe ? (
          <View style={styles.bumpBtn}>
            <AppIcon icon={Flame} size={14} color={c.muted} />
            <Text style={[styles.bumpCount, { color: c.muted }]}>{r.bumps.length}</Text>
          </View>
        ) : (
          <HapticPressable onPress={() => onBump(r)} hitSlop={8} style={styles.bumpBtn}>
            <AppIcon icon={Flame} size={14} color={bumped ? c.accent : c.muted} />
            <Text style={[styles.bumpCount, { color: bumped ? c.accent : c.muted }]}>{r.bumps.length}</Text>
          </HapticPressable>
        )}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <ChipGroup
        options={[
          { value: 'all' as const, label: 'Tous' },
          { value: 'F' as const, label: 'Femmes' },
          { value: 'H' as const, label: 'Hommes' },
        ]}
        value={sex}
        onChange={setSex}
      />
      {!rows ? (
        <ActivityIndicator color={c.link} style={{ marginTop: Spacing.L }} />
      ) : (
        <>
          {list.length ? (
            <View style={[styles.list, { backgroundColor: c.surface, borderColor: c.border }]}>
              {list.map((r, i) => renderRow(r, i, ranks.get(r.id) ?? 0))}
            </View>
          ) : (
            <Text style={[t.body, styles.empty]}>
              {privateRows.length ? 'Aucun score au classement pour l’instant' : 'Aucun score pour l’instant. Sois le premier'}
            </Text>
          )}
          {privateRows.length ? (
            <View style={styles.privateSection}>
              <Text style={[styles.privateTitle, { color: c.muted }]}>
                {onlyMine
                  ? 'Ton score privé · hors classement, seuls toi et les coachs le voient'
                  : 'Scores privés · hors classement, seule l’équipe de la box les voit'}
              </Text>
              <View style={[styles.list, { backgroundColor: c.surface, borderColor: c.border }]}>
                {privateRows.map((r, i) => renderRow(r, i, null))}
              </View>
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.S,
    flex: 1,
  },
  empty: {
    marginTop: Spacing.M,
    textAlign: 'center',
  },
  list: {
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    paddingVertical: Spacing.S,
    paddingLeft: Spacing.S,
  },
  rankIcon: {
    width: 28,
    alignItems: 'center',
  },
  privateSection: {
    gap: Spacing.XS,
    marginTop: Spacing.S,
  },
  privateTitle: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  rank: {
    width: 28,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
    textAlign: 'center',
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  name: {
    flexShrink: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  tag: {
    paddingHorizontal: Spacing.XS,
    paddingVertical: 2,
    borderRadius: BorderRadius.M,
  },
  tagText: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.MEDIUM,
  },
  value: {
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  bumpBtn: {
    minWidth: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingRight: Spacing.S,
    paddingVertical: Spacing.S,
  },
  bumpCount: {
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    fontVariant: ['tabular-nums'],
  },
});
