import { useEffect, useMemo, useRef } from 'react';
import { PanResponder } from 'react-native';
import { useSharedValue, withSpring } from 'react-native-reanimated';

const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 0.8;
const SETTLE = { damping: 22, stiffness: 260 };

/** Glisser une bottom sheet vers le bas pour la fermer. À poser sur le trait et l’en-tête, pas sur un ScrollView. */
export function useSheetDrag(onDismiss: () => void) {
  const dragY = useSharedValue(0);
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  const dragProps = useMemo(() => {
    const settle = () => {
      dragY.value = withSpring(0, SETTLE);
    };
    const responder = PanResponder.create({
      // Dans une Modal iOS, les mouvements ne sont jamais proposés si personne n’a pris le toucher au départ.
      // Les boutons de l’en-tête (fermer) le prennent avant cette View, ils restent cliquables.
      onStartShouldSetPanResponder: () => true,
      onPanResponderMove: (_, g) => {
        dragY.value = Math.max(0, g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > DISMISS_DISTANCE || g.vy > DISMISS_VELOCITY) dismissRef.current();
        else settle();
      },
      onPanResponderTerminate: settle,
    });
    // Sans fond, la View serait aplatie (Fabric) et les touches sur ses zones vides ne lui parviendraient pas.
    return { collapsable: false, ...responder.panHandlers };
  }, [dragY]);

  return { dragY, dragProps };
}
