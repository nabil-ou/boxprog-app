import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useRef, type ComponentRef } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Lecteur natif plein écran (AVPlayerViewController / ExoPlayer) d’un fichier local. La vue
 * se pose sur la miniature et passe aussitôt en plein écran : pas de Modal React Native
 * empilée sur la feuille du bloc, dont la fermeture laissait passer le toucher en dessous.
 * La fermeture native (bouton, glissé vers le bas, retour Android) démonte le lecteur.
 */
export function FeedbackVideoPlayer({
  uri,
  onClose,
  onError,
  style,
}: {
  uri: string;
  onClose: () => void;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const ref = useRef<ComponentRef<typeof VideoView>>(null);
  const entered = useRef(false);
  const player = useVideoPlayer(uri, (p) => {
    p.play();
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });

  const enter = () => {
    if (entered.current) return;
    entered.current = true;
    ref.current?.enterFullscreen().catch(onClose);
  };

  return (
    <VideoView
      ref={ref}
      player={player}
      style={[styles.video, style]}
      nativeControls
      contentFit="cover"
      onFirstFrameRender={enter}
      onFullscreenExit={onClose}
    />
  );
}

const styles = StyleSheet.create({
  video: {
    backgroundColor: '#000000',
  },
});
