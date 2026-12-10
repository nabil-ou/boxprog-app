import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { youtubeThumb } from '@/lib/media';

/**
 * Origine de la page qui porte l'iframe. YouTube refuse un lecteur intégré sans Referer
 * (« erreur 153 ») ; pour une app, il demande `https://<identifiant de l'app>`.
 */
const ORIGIN = 'https://app.boxprog.bluemonkey';

const html = (id: string) => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}</style>
</head><body><iframe src="https://www.youtube.com/embed/${encodeURIComponent(id)}?playsinline=1&rel=0"
allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen
referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;

/** Ouvre hors de la carte un lien touché dans le lecteur (« Regarder sur YouTube », chaîne, partage). */
const openOutside = (url: string) => {
  Linking.openURL(url).catch(() => {});
};

/**
 * Lecteur YouTube intégré à la carte, comme sur le web : titre, chaîne et bouton rouge, et la
 * vidéo se lit sur place (plein écran possible) sans quitter l'app.
 */
export function YouTubeEmbed({ id }: { id: string }) {
  const [ready, setReady] = useState(false);
  return (
    <View style={styles.box}>
      {!ready ? (
        <>
          <Image source={{ uri: youtubeThumb(id) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <ActivityIndicator color="#FFFFFF" />
        </>
      ) : null}
      <WebView
        source={{ html: html(id), baseUrl: ORIGIN }}
        originWhitelist={['*']}
        style={[styles.web, !ready && styles.hidden]}
        containerStyle={StyleSheet.absoluteFill}
        onLoadEnd={() => setReady(true)}
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        allowsPictureInPictureMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows
        onOpenWindow={(e) => openOutside(e.nativeEvent.targetUrl)}
        onShouldStartLoadWithRequest={(req) => {
          // L'iframe elle-même (iOS signale aussi ses chargements) et la page qui la porte.
          if (Platform.OS === 'ios' && req.isTopFrame === false) return true;
          if (req.url.startsWith(ORIGIN) || req.url === 'about:blank') return true;
          openOutside(req.url);
          return false;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  web: { backgroundColor: '#000000' },
  hidden: { opacity: 0 },
});
