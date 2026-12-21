import { Pencil, Plus, Unplug, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { HapticPressable } from '@/components/HapticPressable';
import { TvPairForm } from '@/components/tv/TvPairForm';
import { BorderRadius, FontSize, FontWeight, Spacing, font, primaryWash, softShadow } from '@/lib/theme';
import type { TvScreen, TvSlideTimer } from '@/lib/tv';
import { useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';
const DIGIT = 'BarlowCondensed_700Bold';

/** « vu il y a 5 min », « vu il y a 2 h », « vu le 12/12 ». */
function seen(at: string | null): string {
  if (!at) return 'jamais connecté';
  const min = Math.round((Date.now() - new Date(at).getTime()) / 60000);
  if (min < 60) return `vu il y a ${Math.max(1, min)} min`;
  if (min < 24 * 60) return `vu il y a ${Math.round(min / 60)} h`;
  return `vu le ${new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`;
}

const LOOKS: { mode: TvSlideTimer; label: string; sub: string }[] = [
  { mode: 'side', label: 'En colonne', sub: 'À droite du bloc' },
  { mode: 'top', label: 'Classique', sub: 'Chiffres en haut' },
];

/**
 * Réglages de la télécommande, hors du direct : l'écran piloté (et son état), en connecter un autre, le renommer ou
 * le déconnecter, et pour les admins le style du timer sur la TV (réglage de la box, comme Écran TV › Apparence du site).
 */
export function TvSettingsSheet({
  boxId,
  screens,
  screenId,
  busy,
  admin,
  slideTimer,
  onSelect,
  onUnpair,
  onRename,
  onPaired,
  onLook,
  onClose,
}: {
  boxId: string;
  screens: TvScreen[];
  screenId: string | null;
  busy: string | null;
  admin: boolean;
  /** Style du timer enregistré ; null tant que l'écran n'est pas chargé. */
  slideTimer: TvSlideTimer | null;
  onSelect: (id: string) => void;
  onUnpair: (screen: TvScreen) => void;
  /** Vrai quand le nom est enregistré (sinon l'erreur est déjà affichée). */
  onRename: (screen: TvScreen, name: string) => Promise<boolean>;
  onPaired: (id: string) => Promise<void>;
  onLook: (mode: TvSlideTimer) => void;
  onClose: () => void;
}) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<TvScreen | null>(null);
  const [draft, setDraft] = useState('');

  const startRename = (s: TvScreen) => {
    setDraft(s.name);
    setRenaming(s);
  };

  const saveName = async () => {
    const name = draft.trim();
    if (!renaming || !name) return;
    if (name === renaming.name || (await onRename(renaming, name))) setRenaming(null);
  };

  useEffect(() => {
    progress.value = withTiming(1, { duration: 280 });
  }, [progress]);

  const close = (then?: () => void) => {
    progress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
    then?.();
  };

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * height }] }));

  return (
    <Modal visible animationType="none" transparent statusBarTranslucent onRequestClose={() => close()}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <HapticPressable style={styles.flex} onPress={() => close()} accessibilityLabel="Fermer" />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, Spacing.M) },
          ]}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.text }]}>Réglages de l’écran</Text>
            <HapticPressable
              onPress={() => close()}
              hitSlop={12}
              accessibilityLabel="Fermer"
              style={[styles.closeBtn, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
              <AppIcon icon={X} size={18} color={c.muted} />
            </HapticPressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Connexion ou nom d'un écran : le formulaire seul, pour qu'il tienne au-dessus du clavier. */}
            {renaming ? (
              <View style={styles.group}>
                <Text style={[styles.section, { color: c.muted }]}>RENOMMER L’ÉCRAN</Text>
                <View style={[styles.list, styles.pair, styles.form, { borderColor: c.border }]}>
                  <Field
                    label="Nom de l’écran"
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Salle WOD"
                    autoFocus
                    selectTextOnFocus
                    clearButtonMode="while-editing"
                    maxLength={40}
                    returnKeyType="done"
                    onSubmitEditing={() => void saveName()}
                  />
                  <Button
                    label="Enregistrer"
                    busy={busy === 'rename:' + renaming.id}
                    disabled={!draft.trim() || (!!busy && busy !== 'rename:' + renaming.id)}
                    onPress={() => void saveName()}
                  />
                  <Button label="Annuler" variant="ghost" onPress={() => setRenaming(null)} />
                </View>
              </View>
            ) : adding ? (
              <View style={styles.group}>
                <Text style={[styles.section, { color: c.muted }]}>CONNECTER UN ÉCRAN</Text>
                <View style={[styles.list, styles.pair, { borderColor: c.border }]}>
                  <TvPairForm
                    boxId={boxId}
                    autoFocus
                    onPaired={async (id) => {
                      setAdding(false);
                      close(() => void onPaired(id));
                    }}
                    onCancel={() => setAdding(false)}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.group}>
                <Text style={[styles.section, { color: c.muted }]}>
                  {screens.length > 1 ? 'ÉCRAN PILOTÉ' : 'ÉCRAN CONNECTÉ'}
                </Text>
                <View style={[styles.list, { borderColor: c.border }]}>
                  {screens.map((s, i) => {
                    const on = s.id === screenId;
                    return (
                      <View
                        key={s.id}
                        style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }]}>
                        <HapticPressable
                          onPress={() => close(() => onSelect(s.id))}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                          style={styles.pick}>
                          <View style={[styles.radio, { borderColor: on ? c.link : c.border, borderWidth: on ? 6 : 2 }]} />
                          <View style={styles.flex}>
                            <Text style={[styles.name, { color: c.text }]} numberOfLines={1}>
                              {s.name}
                            </Text>
                            <View style={styles.status}>
                              <View style={[styles.dot, { backgroundColor: s.online ? SUCCESS : c.muted }]} />
                              <Text style={[styles.statusText, { color: c.muted }]} numberOfLines={1}>
                                {s.online ? 'En ligne' : `Hors ligne · ${seen(s.last_seen_at)}`}
                              </Text>
                            </View>
                          </View>
                        </HapticPressable>
                        <HapticPressable
                          onPress={() => startRename(s)}
                          disabled={!!busy}
                          accessibilityRole="button"
                          accessibilityLabel={`Renommer ${s.name}`}
                          style={styles.iconBtn}>
                          <AppIcon icon={Pencil} size={17} color={c.muted} />
                        </HapticPressable>
                        {busy === 'unpair:' + s.id ? (
                          <ActivityIndicator color={c.danger} style={styles.iconBtn} />
                        ) : (
                          <HapticPressable
                            onPress={() => onUnpair(s)}
                            disabled={!!busy}
                            accessibilityRole="button"
                            accessibilityLabel={`Déconnecter ${s.name}`}
                            style={styles.iconBtn}>
                            <AppIcon icon={Unplug} size={18} color={c.danger} />
                          </HapticPressable>
                        )}
                      </View>
                    );
                  })}
                  <HapticPressable
                    onPress={() => setAdding(true)}
                    accessibilityRole="button"
                    style={[styles.addRow, { borderTopColor: c.border }]}>
                    <AppIcon icon={Plus} size={18} color={c.link} />
                    <Text style={[styles.addText, { color: c.link }]}>Connecter un écran</Text>
                  </HapticPressable>
                </View>
              </View>
            )}

            {admin && !adding && !renaming ? (
              <View style={styles.group}>
                <View style={styles.sectionRow}>
                  <Text style={[styles.section, { color: c.muted }]}>TIMER SUR LA TV</Text>
                  <Text style={[styles.sectionNote, { color: c.muted }]}>Tous les écrans de la box</Text>
                </View>
                <View style={styles.looks} accessibilityRole="radiogroup">
                  {LOOKS.map(({ mode, label, sub }) => {
                    const on = mode === slideTimer;
                    return (
                      <HapticPressable
                        key={mode}
                        onPress={() => onLook(mode)}
                        disabled={!!busy || !slideTimer}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on, disabled: !slideTimer }}
                        accessibilityLabel={`${label}, ${sub}`}
                        style={[
                          styles.look,
                          {
                            borderColor: on ? c.link : c.border,
                            borderWidth: on ? 2 : 1,
                            backgroundColor: on ? primaryWash(c.primary, c.surface, 0.06) : c.surface,
                            opacity: slideTimer ? 1 : 0.5,
                          },
                        ]}>
                        <LookPicto mode={mode} />
                        <View style={styles.lookText}>
                          <View style={styles.flex}>
                            <Text style={[styles.name, { color: c.text }]}>{label}</Text>
                            <Text style={[styles.statusText, { color: c.muted }]}>{sub}</Text>
                          </View>
                          {busy === 'look:' + mode ? <ActivityIndicator size="small" color={c.link} /> : null}
                        </View>
                      </HapticPressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Mini TV : le bloc et le timer, en colonne à droite ou en chiffres en haut. */
function LookPicto({ mode }: { mode: TvSlideTimer }) {
  const c = useBrand();
  const side = mode === 'side';
  return (
    <View style={styles.picto} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.pictoBlock, side ? styles.pictoBlockSide : styles.pictoBlockTop]} />
      <View style={[styles.pictoClock, side ? styles.pictoClockSide : styles.pictoClockTop]}>
        <Text style={[styles.pictoDigits, { color: c.accent }]}>12:00</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  flex: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: BorderRadius.XL,
    borderTopRightRadius: BorderRadius.XL,
    paddingTop: Spacing.M,
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S },
  title: { flex: 1, fontFamily: font.semibold, fontSize: FontSize.L, fontWeight: FontWeight.SEMI_BOLD },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  body: { gap: Spacing.L, paddingBottom: Spacing.XS },
  group: { gap: Spacing.XS },
  section: { fontFamily: font.semibold, fontSize: 11, fontWeight: FontWeight.SEMI_BOLD, letterSpacing: 0.8 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: Spacing.S },
  sectionNote: { fontFamily: font.regular, fontSize: 11 },
  list: { borderWidth: 1, borderRadius: BorderRadius.L, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: Spacing.XXS },
  pick: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.S, minHeight: 64, paddingLeft: Spacing.S },
  radio: { width: 20, height: 20, borderRadius: 10 },
  name: { fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  statusText: { fontFamily: font.regular, fontSize: FontSize.XS },
  dot: { width: 7, height: 7, borderRadius: 4 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  addRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    minHeight: 52,
    paddingHorizontal: Spacing.S,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  addText: { fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  pair: { padding: Spacing.S },
  form: { gap: Spacing.S },
  looks: { flexDirection: 'row', gap: Spacing.S },
  look: { flex: 1, borderRadius: BorderRadius.L, padding: Spacing.S, gap: Spacing.XS },
  lookText: { flexDirection: 'row', alignItems: 'center', gap: Spacing.XS },
  picto: { height: 62, borderRadius: 7, backgroundColor: '#0E1014', overflow: 'hidden' },
  pictoBlock: { position: 'absolute', left: 8, bottom: 8, borderRadius: 4, backgroundColor: '#2A2E36' },
  pictoBlockSide: { top: 8, width: '56%' },
  pictoBlockTop: { top: 30, right: 8 },
  pictoClock: {
    position: 'absolute',
    right: 8,
    borderRadius: 4,
    backgroundColor: '#1C1F26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pictoClockSide: { top: 8, bottom: 8, left: '68%' },
  pictoClockTop: { top: 6, left: 8, height: 20 },
  pictoDigits: { fontFamily: DIGIT, fontSize: 13 },
});
