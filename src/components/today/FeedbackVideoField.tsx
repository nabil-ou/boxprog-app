import { requireOptionalNativeModule } from 'expo-modules-core';
import { Play, Video } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import type { VideoDraft } from '@/hooks/useFeedbackVideoDraft';
import { fmtDateTime } from '@/lib/dates';
import { downloadFeedbackVideo, feedbackVideoPoster, fmtVideoDuration, fmtVideoSize } from '@/lib/feedbackVideo';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

const THUMB = 64;

/** expo-video chargé à la demande : un binaire sans le module natif planterait dès l’import. */
function loadPlayer() {
  if (!requireOptionalNativeModule('ExpoVideo')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@/components/today/FeedbackVideoPlayer') as typeof import('@/components/today/FeedbackVideoPlayer'))
    .FeedbackVideoPlayer;
}

export function FeedbackVideoField({
  draft,
  existing,
  removing,
  uploading,
  disabled,
  error,
  onPick,
  onClearDraft,
  onRemoveExisting,
  onUndoRemove,
}: {
  draft: VideoDraft | null;
  /** Vidéo déjà envoyée avec ce retour. */
  existing: { path: string; uploadedAt: string | null } | null;
  /** Vidéo envoyée marquée pour retrait au prochain enregistrement. */
  removing: boolean;
  uploading: boolean;
  disabled: boolean;
  error: string | null;
  onPick: () => void;
  onClearDraft: () => void;
  onRemoveExisting: () => void;
  onUndoRemove: () => void;
}) {
  const c = useBrand();
  const [opening, setOpening] = useState(false);
  const [viewError, setViewError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const Player = playing ? loadPlayer() : null;
  const existingPath = existing?.path ?? null;
  const existingAt = existing?.uploadedAt ?? null;

  useEffect(() => {
    setPoster(null);
    if (!existingPath) return;
    let alive = true;
    feedbackVideoPoster(existingPath, existingAt).then((uri) => {
      if (alive) setPoster(uri);
    });
    return () => {
      alive = false;
    };
  }, [existingPath, existingAt]);

  const play = (uri: string) => {
    if (!loadPlayer()) {
      setViewError('La lecture sera disponible après la prochaine mise à jour de l’app.');
      return;
    }
    setPlaying(uri);
  };

  const view = async () => {
    if (!existing || opening) return;
    if (!loadPlayer()) {
      setViewError('La lecture sera disponible après la prochaine mise à jour de l’app.');
      return;
    }
    setOpening(true);
    setViewError(null);
    try {
      setPlaying(await downloadFeedbackVideo(existing.path, existing.uploadedAt));
    } catch (e) {
      setViewError(e instanceof Error ? e.message : 'Impossible d’ouvrir la vidéo');
    } finally {
      setOpening(false);
    }
  };

  const link = (label: string, onPress: () => void, danger = false) => (
    <HapticPressable
      key={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      style={{ opacity: disabled ? 0.5 : 1 }}>
      <Text style={[styles.link, { color: danger ? c.danger : c.link, fontFamily: font.medium }]}>{label}</Text>
    </HapticPressable>
  );

  const thumbBox = (children: ReactNode) => (
    <View style={[styles.thumb, { backgroundColor: c.neutral }]}>{children}</View>
  );

  const playBadge = (
    <View style={styles.playBadge}>
      <AppIcon icon={Play} size={14} color="#FFFFFF" fill="#FFFFFF" />
    </View>
  );

  let body: ReactNode;

  if (draft) {
    const compressing = draft.status === 'compressing';
    const ready = draft.status === 'ready' ? draft : null;
    const thumb = thumbBox(
      <>
        {draft.thumb ? <Image source={{ uri: draft.thumb }} style={StyleSheet.absoluteFill} /> : null}
        {compressing && !draft.thumb ? <ActivityIndicator color={c.muted} /> : null}
        {ready && !uploading && draft.thumb ? playBadge : null}
        {draft.durationMs ? (
          <View style={styles.duration}>
            <Text style={[styles.durationText, { fontFamily: font.medium }]}>{fmtVideoDuration(draft.durationMs)}</Text>
          </View>
        ) : null}
      </>,
    );
    body = (
      <View style={[styles.tile, { borderColor: c.border, backgroundColor: c.surface }]}>
        {ready && !uploading ? (
          <HapticPressable
            onPress={() => play(ready.uri)}
            accessibilityRole="button"
            accessibilityLabel="Voir la vidéo">
            {thumb}
          </HapticPressable>
        ) : (
          thumb
        )}
        <View style={styles.col}>
          {draft.status === 'compressing' ? (
            <>
              <Text style={[styles.title, { color: c.text, fontFamily: font.medium }]}>
                {draft.progress === null ? 'Préparation de la vidéo…' : `Compression… ${draft.progress} %`}
              </Text>
              <View style={[styles.track, { backgroundColor: c.neutral }]}>
                <View style={[styles.fill, { backgroundColor: c.accent, width: `${draft.progress ?? 0}%` }]} />
              </View>
              <View style={styles.links}>{link('Annuler', onClearDraft)}</View>
            </>
          ) : uploading ? (
            <>
              <Text style={[styles.title, { color: c.text, fontFamily: font.medium }]}>Envoi de la vidéo…</Text>
              <Text style={[styles.sub, { color: c.muted }]}>{fmtVideoSize(draft.bytes)}</Text>
            </>
          ) : (
            <>
              <Text style={[styles.title, { color: c.text, fontFamily: font.medium }]}>Vidéo prête</Text>
              <Text style={[styles.sub, { color: c.muted }]}>
                {fmtVideoSize(draft.bytes)} · envoyée avec ton retour
              </Text>
              <View style={styles.links}>
                {link('Voir', () => play(draft.uri))}
                {link('Changer', onPick)}
                {link('Retirer', onClearDraft, true)}
              </View>
            </>
          )}
        </View>
      </View>
    );
  } else if (existing && !removing) {
    body = (
      <View style={[styles.tile, { borderColor: c.border, backgroundColor: c.surface }]}>
        <HapticPressable onPress={view} disabled={opening} accessibilityRole="button" accessibilityLabel="Voir la vidéo">
          {thumbBox(
            poster ? (
              <>
                <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} />
                {opening ? <ActivityIndicator color="#FFFFFF" /> : playBadge}
              </>
            ) : opening ? (
              <ActivityIndicator color={c.muted} />
            ) : (
              <AppIcon icon={Play} size={22} color={c.text} />
            ),
          )}
        </HapticPressable>
        <View style={styles.col}>
          <Text style={[styles.title, { color: c.text, fontFamily: font.medium }]}>Vidéo jointe</Text>
          {opening ? (
            <Text style={[styles.sub, { color: c.muted }]}>Téléchargement de la vidéo…</Text>
          ) : existing.uploadedAt ? (
            <Text style={[styles.sub, { color: c.muted }]}>Envoyée {fmtDateTime(existing.uploadedAt)}</Text>
          ) : null}
          <View style={styles.links}>
            {link('Voir', view)}
            {link('Remplacer', onPick)}
            {link('Retirer', onRemoveExisting, true)}
          </View>
        </View>
      </View>
    );
  } else {
    body = (
      <>
        <HapticPressable
          onPress={onPick}
          disabled={disabled}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.tile,
            styles.dashed,
            { borderColor: c.border, backgroundColor: c.surface, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
          ]}>
          {thumbBox(<AppIcon icon={Video} size={22} color={c.muted} />)}
          <View style={styles.col}>
            <Text style={[styles.title, { color: c.text, fontFamily: font.medium }]}>Joindre une vidéo</Text>
            <Text style={[styles.sub, { color: c.muted }]}>Conservée 6 mois</Text>
          </View>
        </HapticPressable>
        {removing ? (
          <View style={styles.links}>
            <Text style={[styles.sub, { color: c.muted, flexShrink: 1 }]}>
              La vidéo envoyée sera retirée à l’enregistrement.
            </Text>
            {link('Annuler', onUndoRemove)}
          </View>
        ) : null}
      </>
    );
  }

  const message = error || viewError;

  return (
    <View style={styles.wrap}>
      {body}
      {message ? (
        <Text accessibilityRole="alert" style={[styles.sub, { color: c.danger }]}>
          {message}
        </Text>
      ) : null}
      {playing && Player ? (
        <Player
          uri={playing}
          onClose={() => setPlaying(null)}
          onError={() => {
            setPlaying(null);
            setViewError('Impossible de lire cette vidéo.');
          }}
          style={[styles.player, { borderRadius: BorderRadius.S }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.XS,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    padding: Spacing.XS,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
  },
  dashed: {
    borderStyle: 'dashed',
  },
  thumb: {
    width: THUMB,
    height: THUMB,
    borderRadius: BorderRadius.S,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  duration: {
    position: 'absolute',
    right: Spacing.XXS,
    bottom: Spacing.XXS,
    paddingHorizontal: Spacing.XXS,
    borderRadius: BorderRadius.XXS,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  playBadge: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.FULL,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
  /** Posé sur la miniature : le plein écran natif part de là. Padding + bordure de la tuile. */
  player: {
    position: 'absolute',
    left: Spacing.XS + 1,
    top: Spacing.XS + 1,
    width: THUMB,
    height: THUMB,
    overflow: 'hidden',
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: FontSize.XXS,
    lineHeight: 14,
  },
  col: {
    flex: 1,
    gap: Spacing.XXS,
  },
  title: {
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  sub: {
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
  },
  links: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.M,
  },
  link: {
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
});
