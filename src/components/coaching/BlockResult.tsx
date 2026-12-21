import { MessageSquare } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { FeedbackMediaField } from '@/components/today/FeedbackMediaField';
import type { BlockResult as Result } from '@/lib/coaching';
import { fmtDateTime } from '@/lib/dates';
import { sortMedia } from '@/lib/feedbackMedia';
import { showScore } from '@/lib/scoring';
import { BorderRadius, FontSize, FontWeight, Spacing, font, tint } from '@/lib/theme';
import type { ScoreType } from '@/lib/types';
import { useBrand } from '@/providers/BoxProvider';

const noop = () => {};

/** Retour et score de l'adhérent sur un bloc, dans la carte du bloc, au-dessus de la note de coaching. */
export function BlockResult({
  result,
  scoreType,
  name,
  onViewImage,
}: {
  result: Result;
  scoreType: ScoreType;
  /** Prénom ou nom de l'adhérent. */
  name: string;
  onViewImage: (uri: string) => void;
}) {
  const c = useBrand();
  const { feedback, score } = result;
  const media = sortMedia(feedback?.media);
  const shownScore =
    score && scoreType
      ? `${showScore(scoreType, score.value, score.capped)} · ${score.level}${score.is_private ? ' · privé' : ''}`
      : null;
  if (!feedback && !shownScore) return null;

  return (
    <View style={[styles.box, { backgroundColor: c.background, borderColor: c.border }]}>
      <View style={styles.head}>
        <AppIcon icon={MessageSquare} size={13} color={c.muted} />
        <Text style={[styles.label, { color: c.muted }]} numberOfLines={1}>
          {feedback ? `Retour de ${name}` : `Score de ${name}`}
        </Text>
        {shownScore ? (
          <View style={[styles.score, { backgroundColor: tint(c.accent, 0.85, c.surface) }]}>
            <Text style={[styles.scoreText, { color: c.text }]}>{shownScore}</Text>
          </View>
        ) : null}
      </View>
      {feedback?.body ? <Text style={[styles.body, { color: c.text }]}>{feedback.body}</Text> : null}
      {media.length ? (
        <FeedbackMediaField
          existing={media}
          drafts={[]}
          picking={false}
          removedCount={0}
          sendingKey={null}
          disabled={false}
          error={null}
          onPick={noop}
          onRemoveDraft={noop}
          onRemoveExisting={noop}
          onUndoRemove={null}
          onViewImage={onViewImage}
          readOnly
        />
      ) : null}
      {feedback ? (
        <Text style={[styles.label, { color: c.muted }]}>Envoyé {fmtDateTime(feedback.created_at)}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    padding: Spacing.S,
    gap: Spacing.XS,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  score: {
    marginLeft: 'auto',
    paddingHorizontal: Spacing.XS,
    paddingVertical: 3,
    borderRadius: BorderRadius.FULL,
  },
  scoreText: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  body: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
});
