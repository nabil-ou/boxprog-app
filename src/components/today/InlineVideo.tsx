import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet } from 'react-native';

/** Vidéo importée lue sur place dans sa carte, avec les commandes natives (plein écran possible). */
export function InlineVideo({ uri, onError }: { uri: string; onError: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.play();
  });

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') onError();
  });

  return (
    <VideoView
      player={player}
      style={styles.video}
      nativeControls
      contentFit="contain"
    />
  );
}

const styles = StyleSheet.create({
  video: { ...StyleSheet.absoluteFillObject, backgroundColor: '#000000' },
});
