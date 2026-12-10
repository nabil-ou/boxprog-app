import { X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Keyboard,
  LayoutAnimation,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type KeyboardEvent,
} from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { NoteForm } from '@/components/today/NoteForm';
import { useBlockScores } from '@/hooks/useBlockScores';
import { blockSubtitle, blockTitle } from '@/lib/scoring';
import { BorderRadius, Spacing, kindColor, softShadow, textStyles } from '@/lib/theme';
import { feedbackOn, type Block, type Feedback, type Level } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

export function BlockSheet({
  block,
  myFeedback,
  memberLevel,
  onClose,
}: {
  block: Block;
  myFeedback?: Feedback;
  memberLevel: Level;
  onClose: () => void;
}) {
  const box = useActiveBox();
  const c = useBrand();
  const t = textStyles(c);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { mine, load } = useBlockScores(block, box.id);
  const withFeedback = feedbackOn(block, box);
  const accent = kindColor(block.kind, box.kind_colors);
  const sub = block.timer_format ? blockSubtitle(block) : '';
  const progress = useSharedValue(0);
  const scrollRef = useRef<ScrollView>(null);
  const contentRef = useRef<View>(null);
  const scrollY = useRef(0);
  const viewportH = useRef(0);
  const [keyboardH, setKeyboardH] = useState(0);
  /** Photo d’un retour ouverte en grand, par-dessus la feuille. */
  const [viewing, setViewing] = useState<string | null>(null);

  // La feuille est collée au bas de l'écran : on réserve en bas la hauteur du clavier pour
  // que la zone qui défile s'arrête au-dessus. Android ne redimensionne pas la fenêtre en
  // affichage bord à bord, il faut donc le faire aussi.
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const animate = (e: KeyboardEvent) => {
      if (ios) {
        LayoutAnimation.configureNext({
          duration: e.duration || 250,
          update: { type: LayoutAnimation.Types.keyboard },
        });
      }
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      animate(e);
      // Place prise depuis le bas de l'écran. Sur Android, `height` oublie la barre de
      // navigation : le haut du clavier (`screenY`) donne la vraie valeur.
      const { height, screenY } = e.endCoordinates;
      const fromTop = Dimensions.get('screen').height - screenY;
      setKeyboardH(screenY > 0 && fromTop > 0 ? Math.max(height, fromTop) : height);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      animate(e);
      setKeyboardH(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  /**
   * Fait défiler jusqu'au champ en cours de saisie. Le bas du champ passe en premier : on écrit
   * en fin de texte, donc le curseur y est, même quand le champ dépasse la zone visible.
   */
  const revealFocused = useCallback(() => {
    // Une image plus tard : le champ qui vient de grandir a alors sa nouvelle hauteur.
    requestAnimationFrame(() => {
      const input = TextInput.State.currentlyFocusedInput();
      const content = contentRef.current;
      const view = viewportH.current;
      if (!input || !content || !view) return;
      input.measureLayout(
        content,
        (_x, y, _w, h) => {
          const margin = Spacing.S;
          const top = scrollY.current;
          let next = top;
          if (y + h + margin > top + view) next = y + h + margin - view;
          else if (y - margin < top && h + 2 * margin <= view) next = y - margin;
          next = Math.max(0, next);
          if (next === top) return;
          scrollY.current = next;
          scrollRef.current?.scrollTo({ y: next, animated: true });
        },
        () => {},
      );
    });
  }, []);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 280 });
  }, [progress]);

  const close = () => {
    progress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height }],
  }));

  return (
    <Modal
      visible
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={() => (viewing ? setViewing(null) : close())}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <HapticPressable style={styles.fill} onPress={close} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            {
              backgroundColor: c.surface,
              paddingTop: Spacing.M,
              paddingBottom: keyboardH ? keyboardH + Spacing.S : Math.max(insets.bottom, Spacing.M),
            },
          ]}>
          <View style={styles.head}>
            <View style={{ flex: 1, gap: Spacing.XXS }}>
              <Text style={t.titleSection}>{blockTitle(block)}</Text>
              <View style={[styles.kindMark, { backgroundColor: accent }]} />
              {sub ? <Text style={t.bodySmall}>{sub}</Text> : null}
            </View>
            <HapticPressable
              onPress={close}
              hitSlop={12}
              accessibilityLabel="Fermer"
              style={[styles.closeBtn, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
              <AppIcon icon={X} size={18} color={c.muted} />
            </HapticPressable>
          </View>

          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            onLayout={(e) => {
              viewportH.current = e.nativeEvent.layout.height;
              revealFocused();
            }}
            onContentSizeChange={revealFocused}>
            <View ref={contentRef} collapsable={false}>
              <NoteForm
                block={block}
                mineScore={mine}
                mineFeedback={myFeedback}
                initialLevel={memberLevel}
                withFeedback={withFeedback}
                onSaved={() => {
                  load();
                  close();
                }}
                onViewImage={(uri) => {
                  Keyboard.dismiss();
                  setViewing(uri);
                }}
              />
            </View>
          </ScrollView>
        </Animated.View>
        {viewing ? (
          <View style={styles.viewer}>
            <HapticPressable style={styles.fill} onPress={() => setViewing(null)} accessibilityLabel="Fermer la photo">
              <Image source={{ uri: viewing }} style={styles.fill} resizeMode="contain" />
            </HapticPressable>
            <HapticPressable
              onPress={() => setViewing(null)}
              hitSlop={12}
              accessibilityLabel="Fermer"
              style={[styles.viewerClose, { top: insets.top + Spacing.S }]}>
              <AppIcon icon={X} size={20} color="#FFFFFF" />
            </HapticPressable>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  fill: {
    flex: 1,
  },
  viewer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
  },
  viewerClose: {
    position: 'absolute',
    right: Spacing.M,
    width: 40,
    height: 40,
    borderRadius: BorderRadius.FULL,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    height: '85%',
    borderTopLeftRadius: BorderRadius.XL,
    borderTopRightRadius: BorderRadius.XL,
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
    overflow: 'hidden',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.S,
  },
  kindMark: {
    width: 28,
    height: 2,
    borderRadius: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  body: {
    paddingBottom: Spacing.S,
    gap: Spacing.S,
    flexGrow: 1,
  },
});
