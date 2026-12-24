import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { FormError } from '@/components/FormError';
import { FeedbackMediaField } from '@/components/today/FeedbackMediaField';
import { LevelChips } from '@/components/today/LevelChips';
import { useFeedbackMediaDraft } from '@/hooks/useFeedbackMediaDraft';
import { fmtDateTime } from '@/lib/dates';
import {
  FEEDBACK_MEDIA_MAX,
  discardFeedbackFiles,
  mediaSupported,
  removeFeedbackMedia,
  sortMedia,
  uploadFeedbackMedia,
} from '@/lib/feedbackMedia';
import { canCap, checkScore, decodeScore, encodeScore, parseScoreInput, scoreLabels } from '@/lib/scoring';
import { errMsg, supabase } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import {
  FEEDBACK_COLUMNS,
  FEEDBACK_MAX,
  boxLevel,
  type Block,
  type Feedback,
  type Level,
  type ScoreRow,
} from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand, useIsCoachingClient } from '@/providers/BoxProvider';

async function reloadFeedback(id: string): Promise<Feedback | null> {
  const { data } = await supabase.from('feedbacks').select(FEEDBACK_COLUMNS).eq('id', id).maybeSingle();
  return (data as Feedback | null) ?? null;
}

export function NoteForm({
  block,
  mineScore,
  mineFeedback,
  initialLevel,
  withFeedback,
  onSaved,
  onViewImage,
}: {
  block: Block;
  mineScore?: ScoreRow;
  mineFeedback?: Feedback;
  initialLevel: Level;
  withFeedback: boolean;
  onSaved: (next: { score?: ScoreRow; feedback?: Feedback | null }) => void;
  /** Ouvre une photo en grand (visionneuse de la feuille). */
  onViewImage: (uri: string) => void;
}) {
  const c = useBrand();
  const box = useActiveBox();
  // Client coaché hors box : ses scores ne vont dans aucun classement, seul son coach les voit.
  const coaching = useIsCoachingClient();
  const eliteLevel = box.elite_level;
  const { session } = useAuth();
  const scored = Boolean(block.score_type);
  const t = block.score_type;
  const [level, setLevel] = useState<Level>(boxLevel(box, mineScore?.level ?? initialLevel));
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [capped, setCapped] = useState(Boolean(mineScore?.capped) && canCap(block.score_type));
  const [isPrivate, setIsPrivate] = useState(Boolean(mineScore?.is_private));
  const [body, setBody] = useState(mineFeedback?.body || '');
  const [fb, setFb] = useState(mineFeedback);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const media = useFeedbackMediaDraft();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState<{ key: string; index: number; total: number } | null>(null);
  const preparing = media.picking || media.drafts.some((d) => d.status !== 'ready');
  const existingMedia = sortMedia(fb?.media).filter((m) => !removed.has(m.id));
  /** Annuler les retraits ne doit pas dépasser la limite (la place a pu être reprise). */
  const canUndoRemove = existingMedia.length + removed.size + media.drafts.length <= FEEDBACK_MEDIA_MAX;

  useEffect(() => {
    if (!mineScore || !t) return;
    const cap = Boolean(mineScore.capped) && canCap(t);
    const [x, y] = decodeScore(t, mineScore.value, cap);
    setCapped(cap);
    setA(String(x));
    setB(scoreLabels(t, cap).length === 2 ? String(y) : '');
    setLevel(boxLevel({ elite_level: eliteLevel }, mineScore.level));
    setIsPrivate(Boolean(mineScore.is_private));
  }, [mineScore, t, eliteLevel]);

  useEffect(() => {
    setFb(mineFeedback);
    setBody(mineFeedback?.body || '');
    setRemoved(new Set());
  }, [mineFeedback]);

  const labels = scoreLabels(t, capped);
  const toggleCap = (on: boolean) => {
    setCapped(on);
    setA('');
    setB('');
    setError(null);
  };

  const hasExisting = Boolean(mineScore || fb);
  const buttonLabel = hasExisting ? 'Mettre à jour' : 'Enregistrer';

  const submit = async () => {
    if (preparing) return;
    const uid = session!.user.id;
    const text = body.trim();
    let scoreValue = 0;

    if (withFeedback && media.drafts.length && !text) {
      setError('Écris quelques mots pour accompagner tes photos et vidéos');
      return;
    }

    // Le score est facultatif : on peut n'envoyer qu'un retour. Vider le score déjà enregistré
    // le retire (et retire le résultat du leaderboard).
    if (scored) {
      const x = parseScoreInput(a);
      const y = parseScoreInput(b);
      const invalid = checkScore(t, x, y, capped);
      if (invalid) {
        setError(invalid);
        return;
      }
      scoreValue = encodeScore(t, x, y, capped);
    }
    const saveScore = scored && scoreValue > 0;
    const dropScore = scored && !scoreValue && Boolean(mineScore);
    const saveFeedback = withFeedback && Boolean(text);

    if (!saveScore && !dropScore && !saveFeedback) {
      setError(
        scored && withFeedback
          ? 'Entre un score ou écris ton retour avant de valider'
          : scored
            ? 'Entre un score avant de valider'
            : 'Écris ton retour avant de valider',
      );
      return;
    }

    setBusy(true);
    setError(null);
    media.clearError();

    let nextScore: ScoreRow | undefined;
    let nextFeedback: Feedback | null | undefined;

    if (dropScore) {
      const { error: delErr } = await supabase.from('scores').delete().eq('id', mineScore!.id);
      if (delErr) {
        setBusy(false);
        setError(errMsg(delErr));
        return;
      }
    }

    if (saveScore) {
      const { error: scoreErr } = await supabase
        .from('scores')
        .upsert(
          { block_id: block.id, user_id: uid, level, value: scoreValue, capped: capped && canCap(t), is_private: isPrivate },
          { onConflict: 'block_id,user_id' },
        );
      if (scoreErr) {
        setBusy(false);
        setError(errMsg(scoreErr));
        return;
      }
      nextScore = {
        id: mineScore?.id || '',
        block_id: block.id,
        user_id: uid,
        level,
        value: scoreValue,
        capped: capped && canCap(t),
        is_private: isPrivate,
        membership: mineScore?.membership ?? null,
        bumps: mineScore?.bumps ?? [],
      };
    }

    if (saveFeedback) {
      const { data, error: fbErr } = await supabase
        .from('feedbacks')
        .upsert({ block_id: block.id, user_id: uid, body: text }, { onConflict: 'block_id,user_id' })
        .select(FEEDBACK_COLUMNS)
        .single();
      if (fbErr) {
        setBusy(false);
        setError(errMsg(fbErr));
        if (nextScore) onSaved({ score: nextScore });
        return;
      }
      let row = data as Feedback;
      setFb(row);

      // Le texte est enregistré : en cas d’échec, la feuille reste ouverte avec les médias pas
      // encore envoyés, prêts à être renvoyés.
      const queue = media.drafts.filter((d) => d.status === 'ready');
      const changed = removed.size > 0 || queue.length > 0;
      try {
        // Chaque étape réussie passe aussitôt dans le retour affiché : la grille ne bouge pas.
        for (const m of sortMedia(row.media)) {
          if (!removed.has(m.id)) continue;
          await removeFeedbackMedia(m);
          setFb((f) => f && { ...f, media: (f.media ?? []).filter((x) => x.id !== m.id) });
        }
        setRemoved(new Set());
        for (let i = 0; i < queue.length; i++) {
          const d = queue[i];
          if (d.status !== 'ready') continue;
          setSending({ key: d.key, index: i, total: queue.length });
          const sent = await uploadFeedbackMedia(block.box_id, uid, row.id, {
            kind: d.kind,
            uri: d.uri,
            durationMs: d.durationMs,
          });
          setFb((f) => f && { ...f, media: [...(f.media ?? []), sent] });
          media.remove(d.key);
        }
      } catch (e) {
        setSending(null);
        setBusy(false);
        setError(errMsg(e));
        const fresh = await reloadFeedback(row.id);
        if (fresh) setFb(fresh);
        return;
      }
      setSending(null);
      if (changed) row = (await reloadFeedback(row.id)) ?? row;
      nextFeedback = row;
      setFb(row);
    }

    setBusy(false);
    onSaved({ score: nextScore, feedback: nextFeedback });
  };

  const removeFeedback = async () => {
    if (!fb) return;
    setBusy(true);
    setError(null);
    const { error: delErr } = await supabase.from('feedbacks').delete().eq('id', fb.id);
    setBusy(false);
    if (delErr) {
      setError(errMsg(delErr));
      return;
    }
    await discardFeedbackFiles(sortMedia(fb.media).map((m) => m.path));
    setBody('');
    setFb(undefined);
    media.clear();
    setRemoved(new Set());
    onSaved({ feedback: null });
  };

  return (
    <View style={styles.wrap}>
      {scored ? (
        <>
          <View style={labels.length === 2 ? styles.grid : undefined}>
            <View style={styles.flex}>
              <Field label={labels[0]} value={a} onChangeText={setA} keyboardType={t === 'load' ? 'decimal-pad' : 'number-pad'} />
            </View>
            {labels[1] ? (
              <View style={styles.flex}>
                <Field label={labels[1]} value={b} onChangeText={setB} keyboardType="number-pad" />
              </View>
            ) : null}
          </View>
          {withFeedback ? (
            <Text style={[styles.hint, { color: c.muted }]}>
              {mineScore ? 'Vide les cases pour retirer ton score.' : 'Facultatif : tu peux juste laisser un retour.'}
            </Text>
          ) : null}
          {canCap(t) ? (
            <View style={styles.privateRow}>
              <Text style={[styles.label, styles.flex, { color: c.secondary, fontFamily: font.medium }]}>
                Time cap atteint : je saisis mes reps
              </Text>
              <Switch
                accessibilityLabel="Time cap atteint"
                value={capped}
                onValueChange={toggleCap}
                trackColor={{ false: c.border, true: c.accent }}
                thumbColor="#FFFFFF"
              />
            </View>
          ) : null}
          <Text style={[styles.eyebrow, { color: c.muted, fontFamily: font.medium }]}>Niveau</Text>
          <LevelChips value={level} onChange={setLevel} />
          {coaching ? null : <View style={styles.privateRow}>
            <Text style={[styles.label, styles.flex, { color: c.secondary, fontFamily: font.medium }]}>
              Garder mon score privé
            </Text>
            <Switch
              accessibilityLabel="Garder mon score privé"
              value={isPrivate}
              onValueChange={setIsPrivate}
              trackColor={{ false: c.border, true: c.accent }}
              thumbColor="#FFFFFF"
            />
          </View>}
        </>
      ) : null}

      {withFeedback ? (
        <View style={styles.feedback}>
          {scored ? <View style={[styles.sep, { backgroundColor: c.border }]} /> : null}
          <Text style={[styles.label, { color: c.secondary, fontFamily: font.medium }]}>Mon retour</Text>
          <TextInput
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={FEEDBACK_MAX}
            placeholder="Sensations, charge utilisée, douleur, difficulté…"
            placeholderTextColor={c.muted}
            style={[
              styles.input,
              {
                borderColor: c.border,
                color: c.text,
                backgroundColor: c.surface,
                fontFamily: font.regular,
              },
            ]}
            textAlignVertical="top"
          />
          {mediaSupported ? (
            <FeedbackMediaField
              existing={existingMedia}
              drafts={media.drafts}
              picking={media.picking}
              removedCount={removed.size}
              sendingKey={sending?.key ?? null}
              disabled={busy}
              error={media.error}
              onPick={media.pick}
              onRemoveDraft={media.remove}
              onRemoveExisting={(id) => setRemoved((s) => new Set(s).add(id))}
              onUndoRemove={canUndoRemove ? () => setRemoved(new Set()) : null}
              onViewImage={onViewImage}
            />
          ) : null}
          {fb || scored ? (
            <Text style={[styles.hint, { color: c.muted }]}>
              {fb ? `Envoyé ${fmtDateTime(fb.created_at)}.` : 'Optionnel.'}
            </Text>
          ) : null}
        </View>
      ) : null}

      <FormError message={error} />
      <Button
        label={
          sending
            ? `Envoi ${sending.index + 1}/${sending.total}…`
            : preparing
              ? 'Préparation des médias…'
              : buttonLabel
        }
        onPress={submit}
        busy={busy && !sending}
        disabled={preparing || Boolean(sending)}
      />
      {fb ? <Button label="Supprimer mon retour" variant="ghost" onPress={removeFeedback} disabled={busy} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.S,
  },
  grid: {
    flexDirection: 'row',
    gap: Spacing.S,
  },
  flex: {
    flex: 1,
  },
  privateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  eyebrow: {
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  feedback: {
    gap: Spacing.S,
  },
  sep: {
    height: StyleSheet.hairlineWidth,
  },
  label: {
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  input: {
    minHeight: 172,
    // Au-delà, le texte défile dans le champ : iOS y garde le curseur visible, au-dessus du
    // clavier, même quand on corrige une ligne au milieu d'un long retour.
    maxHeight: 220,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    paddingHorizontal: Spacing.S,
    paddingVertical: Spacing.S,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  hint: {
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
});
