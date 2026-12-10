import { requireOptionalNativeModule } from 'expo-modules-core';
import * as WebBrowser from 'expo-web-browser';
import { ImageIcon, Link2, Play, X } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, Linking, Modal, ScrollView, StyleSheet, Text, TurboModuleRegistry, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { fetchBlockMedia, fmtMediaDuration, mediaCount, mediaSub, mediaThumb, type BoxMedia } from '@/lib/media';
import { blockTitle } from '@/lib/scoring';
import { BorderRadius, Spacing, font, tint } from '@/lib/theme';
import type { Block } from '@/lib/types';
import { useBrand } from '@/providers/BoxProvider';

const YT_RED = '#E62117';

/*
 * Lecteurs chargés à la demande : un binaire sans le module natif planterait dès l'import.
 * Sans eux (ancienne version de l'app), on retombe sur le navigateur intégré.
 */
function loadVideo() {
  if (!requireOptionalNativeModule('ExpoVideo')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@/components/today/InlineVideo') as typeof import('@/components/today/InlineVideo')).InlineVideo;
}
function loadYouTube() {
  if (!TurboModuleRegistry.get('RNCWebViewModule')) return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('@/components/today/YouTubeEmbed') as typeof import('@/components/today/YouTubeEmbed')).YouTubeEmbed;
}

/** Ouvre un lien (ou un fichier) dans le navigateur intégré, par-dessus l'app ; à défaut, dans l'app YouTube ou Safari. */
async function openInBrowser(url: string, controlsColor: string) {
  try {
    await WebBrowser.openBrowserAsync(url, {
      controlsColor,
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      dismissButtonStyle: 'close',
    });
  } catch {
    Linking.openURL(url).catch(() => {});
  }
}

/**
 * Page modale « Médias » d'un bloc : une grande carte par média choisi par le coach. Les vidéos
 * (YouTube ou importées) se lisent dans leur carte, les photos s'ouvrent en grand.
 */
export function BlockMediaSheet({ block, onClose }: { block: Block; onClose: () => void }) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const ids = block.media_ids ?? [];
  const [items, setItems] = useState<BoxMedia[] | null>(null);
  const [failed, setFailed] = useState(false);
  /** Photo ouverte en grand, par-dessus la liste. */
  const [viewing, setViewing] = useState<string | null>(null);
  /** Vidéo importée en cours de lecture dans sa carte (une seule à la fois). */
  const [playing, setPlaying] = useState<string | null>(null);
  const [Video] = useState(loadVideo);
  const [YouTube] = useState(loadYouTube);
  const key = ids.join(',');

  const open = (m: BoxMedia) => {
    if (m.kind === 'image' && m.fileUrl) return setViewing(m.fileUrl);
    if (m.kind === 'video' && m.fileUrl) {
      if (Video) return setPlaying(m.id);
      return openInBrowser(m.fileUrl, c.accent);
    }
    if (m.url) openInBrowser(m.url, c.accent);
  };

  const load = useCallback(() => {
    let live = true;
    setFailed(false);
    setItems(null);
    fetchBlockMedia(key ? key.split(',') : [])
      .then((m) => { if (live) setItems(m); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [key]);
  useEffect(load, [load]);

  const card = (m: BoxMedia) => {
    const cardStyle = [styles.card, { backgroundColor: c.surface, borderColor: c.border }];

    // YouTube : le lecteur intégré officiel, titre et chaîne compris ; il gère lui-même le toucher.
    if (m.kind === 'youtube' && m.youtube_id && YouTube) {
      return (
        <View key={m.id} style={cardStyle} accessibilityLabel={`${m.title}, vidéo YouTube`}>
          <YouTube id={m.youtube_id} />
        </View>
      );
    }

    if (m.kind === 'video' && playing === m.id && Video && m.fileUrl) {
      const uri = m.fileUrl;
      return (
        <View key={m.id} style={cardStyle}>
          <Video uri={uri} onError={() => { setPlaying(null); openInBrowser(uri, c.accent); }} />
        </View>
      );
    }

    if (m.kind === 'link') {
      return (
        <HapticPressable key={m.id} accessibilityRole="link" accessibilityLabel={`${m.title}, ${mediaSub(m)}`}
          accessibilityHint="Ouvre le lien" onPress={() => open(m)}
          style={({ pressed }) => [styles.link, { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 }]}>
          <View style={[styles.linkIcon, { backgroundColor: c.raised }]}>
            <AppIcon icon={Link2} size={20} color={c.secondary} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.linkTitle, { color: c.text }]} numberOfLines={2}>{m.title}</Text>
            <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>{mediaSub(m)}</Text>
          </View>
        </HapticPressable>
      );
    }

    // Photo, vidéo importée (ou YouTube sur une ancienne version) : l'aperçu en grand, touché pour lancer.
    const thumb = mediaThumb(m);
    const isVideo = m.kind === 'youtube' || m.kind === 'video';
    return (
      <HapticPressable key={m.id} accessibilityRole="button" accessibilityLabel={`${m.title}, ${mediaSub(m)}`}
        accessibilityHint={isVideo ? 'Lance la vidéo' : 'Ouvre la photo'} onPress={() => open(m)}
        style={({ pressed }) => [...cardStyle, { opacity: pressed ? 0.9 : 1 }]}>
        <View style={[styles.fill, { backgroundColor: tint(c.text, 0.9, c.surface) }]}>
          {thumb ? (
            <Image source={{ uri: thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : !isVideo ? (
            <AppIcon icon={ImageIcon} size={28} color={c.muted} />
          ) : null}
          {m.kind === 'youtube' ? (
            <View style={styles.ytPlay}><AppIcon icon={Play} size={26} color="#FFFFFF" fill="#FFFFFF" /></View>
          ) : m.kind === 'video' ? (
            <View style={styles.roundPlay}><AppIcon icon={Play} size={24} color="#FFFFFF" fill="#FFFFFF" /></View>
          ) : null}
          {m.title && isVideo ? (
            <View style={styles.titleBand}>
              <Text style={styles.overTitle} numberOfLines={2}>{m.title}</Text>
            </View>
          ) : null}
          {m.kind === 'video' && m.duration_ms ? (
            <Text style={styles.dur}>{fmtMediaDuration(m.duration_ms)}</Text>
          ) : null}
        </View>
      </HapticPressable>
    );
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet"
      onRequestClose={() => (viewing ? setViewing(null) : onClose())}>
      <View style={[styles.page, { backgroundColor: c.background, paddingBottom: insets.bottom }]}>
        <View style={[styles.head, { borderBottomColor: c.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>Médias</Text>
            <Text style={[styles.sub, { color: c.muted }]} numberOfLines={1}>{blockTitle(block)}</Text>
          </View>
          <HapticPressable accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={10} onPress={onClose}
            style={[styles.close, { backgroundColor: c.raised }]}>
            <AppIcon icon={X} size={18} color={c.text} />
          </HapticPressable>
        </View>

        {failed ? (
          <View style={styles.center}>
            <Text style={[styles.sub, { color: c.muted, textAlign: 'center' }]}>Impossible de charger les médias.</Text>
            <HapticPressable accessibilityRole="button" onPress={load} style={[styles.retry, { borderColor: c.border }]}>
              <Text style={[styles.linkTitle, { color: c.text }]}>Réessayer</Text>
            </HapticPressable>
          </View>
        ) : !items ? (
          <View style={styles.center}><ActivityIndicator color={c.muted} /></View>
        ) : !items.length ? (
          <View style={styles.center}>
            <Text style={[styles.sub, { color: c.muted, textAlign: 'center' }]}>Ces médias ne sont plus disponibles.</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            <Text style={[styles.sub, { color: c.muted }]}>{mediaCount(items.length)} · touche pour lancer</Text>
            {items.map(card)}
          </ScrollView>
        )}
        {viewing ? (
          <View style={styles.viewer}>
            <HapticPressable style={{ flex: 1 }} onPress={() => setViewing(null)} accessibilityLabel="Fermer la photo">
              <Image source={{ uri: viewing }} style={{ flex: 1 }} resizeMode="contain" />
            </HapticPressable>
            <HapticPressable onPress={() => setViewing(null)} hitSlop={12} accessibilityLabel="Fermer"
              style={[styles.viewerClose, { top: Spacing.M }]}>
              <AppIcon icon={X} size={20} color="#FFFFFF" />
            </HapticPressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  head: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.M,
    paddingHorizontal: Spacing.L, paddingTop: Spacing.L, paddingBottom: Spacing.M, borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: font.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.4 },
  sub: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.M, padding: Spacing.L },
  retry: { borderWidth: 1, borderRadius: BorderRadius.M, paddingHorizontal: Spacing.L, paddingVertical: Spacing.S },
  list: { padding: Spacing.M, gap: Spacing.M },
  card: { width: '100%', aspectRatio: 16 / 9, borderRadius: BorderRadius.L, borderWidth: 1, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ytPlay: { width: 68, height: 48, borderRadius: 14, backgroundColor: YT_RED, alignItems: 'center', justifyContent: 'center' },
  roundPlay: {
    width: 60, height: 60, borderRadius: 30, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  titleBand: {
    position: 'absolute', top: 0, left: 0, right: 0,
    paddingHorizontal: Spacing.M, paddingTop: Spacing.S, paddingBottom: Spacing.M, backgroundColor: 'rgba(0,0,0,0.35)',
  },
  overTitle: { color: '#FFFFFF', fontFamily: font.semibold, fontSize: 17, lineHeight: 22 },
  dur: {
    position: 'absolute', right: Spacing.XS, bottom: Spacing.XS, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4,
    overflow: 'hidden', backgroundColor: 'rgba(0,0,0,0.7)', color: '#FFFFFF', fontFamily: font.semibold, fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: Spacing.M, padding: Spacing.M, borderRadius: BorderRadius.L, borderWidth: 1 },
  linkIcon: { width: 44, height: 44, borderRadius: BorderRadius.M, alignItems: 'center', justifyContent: 'center' },
  linkTitle: { fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
  viewer: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000' },
  viewerClose: {
    position: 'absolute', right: Spacing.M, width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center',
  },
});
