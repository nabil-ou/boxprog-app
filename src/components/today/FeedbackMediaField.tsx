import { requireOptionalNativeModule } from 'expo-modules-core';
import { ImagePlus, Play, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import type { MediaDraft } from '@/hooks/useFeedbackMediaDraft';
import {
  FEEDBACK_MEDIA_MAX,
  FEEDBACK_VIDEO_MAX_SECONDS,
  downloadFeedbackMedia,
  feedbackVideoPoster,
  fmtVideoDuration,
} from '@/lib/feedbackMedia';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import type { FeedbackMedia } from '@/lib/types';
import { useBrand } from '@/providers/BoxProvider';

const COLUMNS = 4;
const GAP = Spacing.XS;
const PLAYER_UNAVAILABLE = 'La lecture sera disponible après la prochaine mise à jour de l’app.';

/** expo-video chargé à la demande : un binaire sans le module natif planterait dès l’import. */
function loadPlayer() {
  if (!requireOptionalNativeModule('ExpoVideo')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@/components/today/FeedbackVideoPlayer') as typeof import('@/components/today/FeedbackVideoPlayer'))
    .FeedbackVideoPlayer;
}

/**
 * Photos et vidéos d’un retour : celles déjà envoyées, puis celles choisies (préparées une par
 * une), et une case « Ajouter » tant qu’il reste de la place. Toucher une vidéo l’ouvre dans le
 * lecteur natif plein écran, une photo dans la visionneuse de la feuille (`onViewImage`).
 */
export function FeedbackMediaField({
  existing,
  drafts,
  picking,
  removedCount,
  sendingKey,
  disabled,
  error,
  onPick,
  onRemoveDraft,
  onRemoveExisting,
  onUndoRemove,
  onViewImage,
  readOnly = false,
}: {
  /** Médias envoyés, hors ceux marqués pour retrait. */
  existing: FeedbackMedia[];
  drafts: MediaDraft[];
  picking: boolean;
  /** Médias envoyés marqués pour retrait au prochain enregistrement. */
  removedCount: number;
  /** Brouillon en cours d’envoi. */
  sendingKey: string | null;
  disabled: boolean;
  error: string | null;
  onPick: (room: number) => void;
  onRemoveDraft: (key: string) => void;
  onRemoveExisting: (id: string) => void;
  /** null : annuler dépasserait la limite de médias. */
  onUndoRemove: (() => void) | null;
  onViewImage: (uri: string) => void;
  /** Lecture seule (retours d’un adhérent vus par son coach) : ni ajout, ni retrait, ni compteur. */
  readOnly?: boolean;
}) {
  const c = useBrand();
  const [width, setWidth] = useState(0);
  const [viewError, setViewError] = useState<string | null>(null);
  const [playing, setPlaying] = useState<{ key: string; uri: string } | null>(null);
  const Player = playing ? loadPlayer() : null;
  const count = existing.length + drafts.length;
  const room = FEEDBACK_MEDIA_MAX - count;
  const size = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;

  const play = (key: string, uri: string) => {
    if (!loadPlayer()) {
      setViewError(PLAYER_UNAVAILABLE);
      return;
    }
    setViewError(null);
    setPlaying({ key, uri });
  };

  const player = (key: string) =>
    playing?.key === key && Player ? (
      <Player
        uri={playing.uri}
        onClose={() => setPlaying(null)}
        onError={() => {
          setPlaying(null);
          setViewError('Impossible de lire cette vidéo.');
        }}
        style={StyleSheet.absoluteFill}
      />
    ) : null;

  const removeButton = (label: string, onPress: () => void) => (
    <HapticPressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.remove, { opacity: disabled ? 0.5 : 1 }]}>
      <AppIcon icon={X} size={12} color="#FFFFFF" strokeWidth={3} />
    </HapticPressable>
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={[styles.label, { color: c.secondary, fontFamily: font.medium }]}>Photos et vidéos</Text>
        {readOnly ? null : (
          <Text style={[styles.sub, { color: c.muted }]}>
            {count}/{FEEDBACK_MEDIA_MAX}
          </Text>
        )}
      </View>
      <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {size
          ? [
              ...existing.map((m) => (
                <SentTile
                  key={m.id}
                  media={m}
                  size={size}
                  disabled={disabled || readOnly}
                  onPlay={(uri) => play(m.id, uri)}
                  onViewImage={onViewImage}
                  onError={setViewError}
                  remove={removeButton(m.kind === 'video' ? 'Retirer la vidéo' : 'Retirer la photo', () =>
                    onRemoveExisting(m.id),
                  )}>
                  {player(m.id)}
                </SentTile>
              )),
              ...drafts.map((d) => (
                <DraftTile
                  key={d.key}
                  draft={d}
                  size={size}
                  sending={sendingKey === d.key}
                  disabled={disabled}
                  onOpen={(uri) => (d.kind === 'video' ? play(d.key, uri) : onViewImage(uri))}
                  remove={
                    sendingKey === d.key
                      ? null
                      : removeButton(d.kind === 'video' ? 'Retirer la vidéo' : 'Retirer la photo', () =>
                          onRemoveDraft(d.key),
                        )
                  }>
                  {player(d.key)}
                </DraftTile>
              )),
              picking ? (
                <View key="picking" style={[styles.tile, { width: size, height: size, backgroundColor: c.neutral }]}>
                  <ActivityIndicator color={c.muted} />
                </View>
              ) : null,
              room > 0 && !picking && !readOnly ? (
                <HapticPressable
                  key="add"
                  onPress={() => onPick(room)}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityLabel="Ajouter des photos ou vidéos"
                  style={({ pressed }) => [
                    styles.tile,
                    styles.add,
                    {
                      width: size,
                      height: size,
                      borderColor: c.border,
                      backgroundColor: c.surface,
                      opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
                    },
                  ]}>
                  <AppIcon icon={ImagePlus} size={20} color={c.muted} />
                  <Text style={[styles.addText, { color: c.text, fontFamily: font.medium }]}>Ajouter</Text>
                </HapticPressable>
              ) : null,
            ]
          : null}
      </View>
      {removedCount > 0 ? (
        <View style={styles.links}>
          <Text style={[styles.sub, { color: c.muted, flexShrink: 1 }]}>
            {removedCount > 1
              ? `${removedCount} médias seront retirés à l’enregistrement.`
              : 'Ce média sera retiré à l’enregistrement.'}
          </Text>
          {onUndoRemove ? (
            <HapticPressable onPress={onUndoRemove} disabled={disabled} hitSlop={8} accessibilityRole="button">
              <Text style={[styles.link, { color: c.link, fontFamily: font.medium }]}>Annuler</Text>
            </HapticPressable>
          ) : null}
        </View>
      ) : null}
      {readOnly ? null : (
      <Text style={[styles.sub, { color: c.muted }]}>
        Jusqu’à {FEEDBACK_MEDIA_MAX} photos ou vidéos de {FEEDBACK_VIDEO_MAX_SECONDS} s max. Conservées 6 mois.
      </Text>
      )}
      {error || viewError ? (
        <Text accessibilityRole="alert" style={[styles.sub, { color: c.danger }]}>
          {error || viewError}
        </Text>
      ) : null}
    </View>
  );
}

function TileFrame({
  size,
  children,
  onPress,
  label,
  disabled,
}: {
  size: number;
  children: ReactNode;
  onPress?: () => void;
  label: string;
  disabled?: boolean;
}) {
  const c = useBrand();
  return (
    <HapticPressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.tile, { width: size, height: size, backgroundColor: c.neutral }]}>
      {children}
    </HapticPressable>
  );
}

function PlayBadge() {
  return (
    <View style={styles.playBadge}>
      <AppIcon icon={Play} size={12} color="#FFFFFF" fill="#FFFFFF" />
    </View>
  );
}

function durationBadge(ms: number | null) {
  if (!ms) return null;
  return (
    <View style={styles.duration}>
      <Text style={[styles.durationText, { fontFamily: font.medium }]}>{fmtVideoDuration(ms)}</Text>
    </View>
  );
}

/** Média déjà envoyé : miniature tirée du cache (photo téléchargée, image de la vidéo). */
function SentTile({
  media,
  size,
  disabled,
  onPlay,
  onViewImage,
  onError,
  remove,
  children,
}: {
  media: FeedbackMedia;
  size: number;
  disabled: boolean;
  onPlay: (uri: string) => void;
  onViewImage: (uri: string) => void;
  onError: (message: string | null) => void;
  remove: ReactNode;
  children: ReactNode;
}) {
  const c = useBrand();
  const [thumb, setThumb] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const video = media.kind === 'video';

  useEffect(() => {
    let alive = true;
    setThumb(null);
    (video
      ? feedbackVideoPoster(media.path, media.created_at)
      : downloadFeedbackMedia(media.path, media.created_at).catch(() => null)
    ).then((uri) => {
      if (alive) setThumb(uri);
    });
    return () => {
      alive = false;
    };
  }, [media.path, media.created_at, video]);

  const open = async () => {
    if (opening) return;
    if (!video && thumb) {
      onViewImage(thumb);
      return;
    }
    if (video && !loadPlayer()) {
      onError(PLAYER_UNAVAILABLE);
      return;
    }
    setOpening(true);
    onError(null);
    try {
      const uri = await downloadFeedbackMedia(media.path, media.created_at);
      if (video) onPlay(uri);
      else onViewImage(uri);
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Impossible d’ouvrir ce média');
    } finally {
      setOpening(false);
    }
  };

  return (
    <View>
      <TileFrame size={size} onPress={open} disabled={opening} label={video ? 'Voir la vidéo' : 'Voir la photo'}>
        {thumb ? <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} /> : null}
        {opening ? (
          <ActivityIndicator color={thumb ? '#FFFFFF' : c.muted} />
        ) : video ? (
          thumb ? (
            <PlayBadge />
          ) : (
            <AppIcon icon={Play} size={20} color={c.text} />
          )
        ) : !thumb ? (
          <ActivityIndicator color={c.muted} />
        ) : null}
        {video ? durationBadge(media.duration_ms) : null}
        {children}
      </TileFrame>
      {disabled ? null : remove}
    </View>
  );
}

/** Média choisi : en attente, en préparation (progression), prêt, ou en cours d’envoi. */
function DraftTile({
  draft,
  size,
  sending,
  disabled,
  onOpen,
  remove,
  children,
}: {
  draft: MediaDraft;
  size: number;
  sending: boolean;
  disabled: boolean;
  onOpen: (uri: string) => void;
  remove: ReactNode;
  children: ReactNode;
}) {
  const c = useBrand();
  const ready = draft.status === 'ready' ? draft : null;
  const video = draft.kind === 'video';
  const busy = !ready || sending;
  const status =
    draft.status === 'queued'
      ? 'En attente'
      : draft.status === 'compressing'
        ? draft.progress === null
          ? null
          : `${draft.progress} %`
        : sending
          ? 'Envoi'
          : null;

  return (
    <View>
      <TileFrame
        size={size}
        onPress={ready && !disabled ? () => onOpen(ready.uri) : undefined}
        label={video ? 'Voir la vidéo' : 'Voir la photo'}>
        {draft.thumb ? <Image source={{ uri: draft.thumb }} style={StyleSheet.absoluteFill} /> : null}
        {busy ? (
          <View style={[StyleSheet.absoluteFill, styles.veil]}>
            {status ? (
              <Text style={[styles.veilText, { fontFamily: font.medium }]}>{status}</Text>
            ) : (
              <ActivityIndicator color="#FFFFFF" />
            )}
          </View>
        ) : video ? (
          <PlayBadge />
        ) : null}
        {draft.status === 'compressing' && draft.progress !== null ? (
          <View style={styles.track}>
            <View style={[styles.fill, { backgroundColor: c.accent, width: `${draft.progress}%` }]} />
          </View>
        ) : null}
        {video ? durationBadge(draft.durationMs) : null}
        {children}
      </TileFrame>
      {remove}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.XS,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
  },
  tile: {
    borderRadius: BorderRadius.S,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    borderWidth: 1,
    borderStyle: 'dashed',
    gap: Spacing.XXS,
  },
  addText: {
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  remove: {
    position: 'absolute',
    top: Spacing.XXS,
    right: Spacing.XXS,
    width: 22,
    height: 22,
    borderRadius: BorderRadius.FULL,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  veil: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  veilText: {
    color: '#FFFFFF',
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  track: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  fill: {
    height: 3,
  },
  playBadge: {
    width: 26,
    height: 26,
    borderRadius: BorderRadius.FULL,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
  },
  duration: {
    position: 'absolute',
    left: Spacing.XXS,
    bottom: Spacing.XXS,
    paddingHorizontal: Spacing.XXS,
    borderRadius: BorderRadius.XXS,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  durationText: {
    color: '#FFFFFF',
    fontSize: FontSize.XXS,
    lineHeight: 14,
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
  sub: {
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
});
