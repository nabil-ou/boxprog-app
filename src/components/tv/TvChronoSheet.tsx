import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  Alert,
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
import { ChipGroup } from '@/components/Chip';
import { Field } from '@/components/Field';
import { HapticPressable } from '@/components/HapticPressable';
import { Stepper } from '@/components/chrono/Stepper';
import { ValuePickerSheet } from '@/components/chrono/ValuePickerSheet';
import { clampField, defaultFieldValue, fieldLimits, mixBlockSeconds, type MixField } from '@/lib/chrono/defaults';
import { durationStep, fmt, intervalStep } from '@/lib/chrono/format';
import type { MixBlock } from '@/lib/chrono/types';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { TV_CHRONO_NAMES, type TvMixBlock } from '@/lib/tv';
import { useBrand } from '@/providers/BoxProvider';

type Kind = TvMixBlock['m'];

const KINDS: Kind[] = ['down', 'amrap', 'fort', 'emom', 'tabata', 'int', 'up'];
/** Durées en un geste pour un minuteur, un AMRAP ou un time cap. */
const QUICK_MINUTES = [5, 8, 10, 12, 15, 20];

const isDuration = (m: Kind) => m === 'down' || m === 'amrap' || m === 'fort';

function preset(m: Kind, from?: TvMixBlock): TvMixBlock {
  // D'un minuteur à un AMRAP ou un For Time, la durée choisie reste.
  if (isDuration(m) && from && isDuration(from.m) && from.v > 0) return { m, v: from.v } as TvMixBlock;
  if (m === 'down') return { m, v: 10 * 60 };
  if (m === 'amrap') return { m, v: 12 * 60 };
  if (m === 'fort') return { m, v: 15 * 60 };
  if (m === 'emom') return { m, v: 10, iv: 60 };
  if (m === 'tabata') return { m, v: 8, iv: 20, rs: 10 };
  if (m === 'int') return { m, v: 8, iv: 40, rs: 20 };
  if (m === 'rest') return { m, v: 60 };
  return { m: 'up', v: 0 };
}

/** Le minuteur suit les règles d'un AMRAP (durée de 5 s à 99:59). */
const asMix = (b: TvMixBlock): MixBlock => (b.m === 'down' ? { m: 'amrap', v: b.v } : b);

const FIELDS: Partial<Record<Kind, { field: MixField; label: string }[]>> = {
  down: [{ field: 'v', label: 'Durée' }],
  amrap: [{ field: 'v', label: 'Durée' }],
  fort: [{ field: 'v', label: 'Time cap' }],
  emom: [
    { field: 'iv', label: 'Intervalle' },
    { field: 'v', label: 'Tours' },
  ],
  tabata: [
    { field: 'iv', label: 'Travail' },
    { field: 'rs', label: 'Repos' },
    { field: 'v', label: 'Tours' },
  ],
  int: [
    { field: 'iv', label: 'Travail' },
    { field: 'rs', label: 'Repos' },
    { field: 'v', label: 'Tours' },
  ],
};

const HINTS: Record<Kind, string> = {
  down: 'Un décompte, pour time-boxer une partie du cours.',
  amrap: 'Un max de tours dans le temps donné.',
  fort: 'Le chrono monte jusqu’au time cap.',
  emom: 'Un nouveau départ à chaque intervalle.',
  tabata: 'Effort et repos en alternance.',
  int: 'Effort et repos en alternance.',
  up: 'Le chrono monte sans limite : « Terminer » l’arrête.',
  rest: '',
};

/**
 * Création d'un chrono pour l'écran TV, sans bloc de la séance (ex. échauffement en time box de 8 min).
 * Un seul bloc : minuteur, AMRAP, For Time, EMOM, Tabata, intervalles ou libre. Le chrono est chargé prêt sur la TV.
 */
export function TvChronoSheet({
  initial,
  suggestedName,
  confirmReplace,
  onSubmit,
  onClose,
}: {
  /** Chrono perso déjà chargé : la feuille le reprend pour le modifier. */
  initial?: { name: string; plan: TvMixBlock[] } | null;
  /** Nom proposé quand il n'y a pas de chrono perso : la slide affichée (« Échauffement »). */
  suggestedName: string;
  /** Un timer tourne : il sera arrêté, on demande d'abord. */
  confirmReplace: boolean;
  onSubmit: (name: string, plan: TvMixBlock[]) => Promise<void>;
  onClose: () => void;
}) {
  const c = useBrand();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);

  const [name, setName] = useState(() => initial?.name ?? suggestedName);
  const [block, setBlock] = useState<TvMixBlock>(() =>
    initial?.plan.length === 1 && KINDS.includes(initial.plan[0].m) ? initial.plan[0] : preset('down'),
  );
  const [editing, setEditing] = useState<{ field: MixField; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 280 });
  }, [progress]);

  const close = () => {
    progress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };

  const mix = asMix(block);
  const setField = (field: MixField, value: number, dir = 0) => {
    const v = clampField(fieldLimits(mix, field), value, dir);
    setBlock({ ...block, [field]: v } as TvMixBlock);
    setError(null);
  };

  const bump = (field: MixField, dir: number) => {
    const v = defaultFieldValue(mix, field);
    const ref = dir > 0 ? v : v - 1;
    let step = 1;
    if (field === 'iv') step = block.m === 'emom' ? intervalStep(ref, dir) : durationStep(ref);
    else if (field === 'rs') step = durationStep(ref);
    else if (isDuration(block.m)) step = 60;
    setField(field, v + step * dir, dir);
  };

  const fieldText = (field: MixField) => {
    const v = defaultFieldValue(mix, field);
    if (fieldLimits(mix, field).kind === 'count') return String(v);
    if (block.m === 'fort' && field === 'v' && v === 0) return 'Aucun';
    return fmt(v);
  };

  const total = mixBlockSeconds(mix);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(name, [block]);
      close();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!confirmReplace) {
      void submit();
      return;
    }
    Alert.alert('Remplacer le timer ?', 'Le timer en cours sera arrêté et remplacé par ce chrono.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Remplacer', style: 'destructive', onPress: () => void submit() },
    ]);
  };

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - progress.value) * height }] }));

  return (
    <Modal visible animationType="none" transparent statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <HapticPressable style={styles.flex} onPress={close} accessibilityLabel="Fermer" />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            sheetStyle,
            { backgroundColor: c.surface, paddingBottom: Math.max(insets.bottom, Spacing.M) },
          ]}>
          <View style={styles.head}>
            <Text style={[styles.title, { color: c.text }]}>{initial ? 'Modifier le chrono' : 'Chrono pour la TV'}</Text>
            <HapticPressable
              onPress={close}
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
            <View style={styles.group}>
              <Text style={[styles.label, { color: c.text }]}>Format</Text>
              <ChipGroup
                options={KINDS.map((k) => ({ value: k, label: TV_CHRONO_NAMES[k] }))}
                value={block.m}
                onChange={(m) => {
                  if (m !== block.m) setBlock(preset(m, block));
                  setError(null);
                }}
              />
              <Text style={[styles.hint, { color: c.muted }]}>{HINTS[block.m]}</Text>
            </View>

            {FIELDS[block.m] ? (
              <View style={[styles.fields, { backgroundColor: c.raised, borderColor: c.border }]}>
                {FIELDS[block.m]!.map(({ field, label }) => (
                  <View key={field} style={styles.fieldRow}>
                    <Text style={[styles.fieldLabel, { color: c.muted }]}>{label}</Text>
                    <Stepper
                      value={fieldText(field)}
                      onMinus={() => bump(field, -1)}
                      onPlus={() => bump(field, 1)}
                      onPressValue={() => setEditing({ field, title: `${TV_CHRONO_NAMES[block.m]} · ${label}` })}
                      colors={{ bg: c.surface, border: c.border, text: c.text }}
                    />
                  </View>
                ))}
                {isDuration(block.m) ? (
                  <ChipGroup
                    options={QUICK_MINUTES.map((m) => ({ value: String(m * 60), label: `${m} min` }))}
                    value={String(block.v)}
                    onChange={(v) => setField('v', Number(v))}
                  />
                ) : null}
              </View>
            ) : null}

            <Field
              label="Nom sur la TV"
              value={name}
              onChangeText={setName}
              maxLength={40}
              placeholder="Échauffement"
              hint="Facultatif. Affiché sous le chrono."
              returnKeyType="done"
            />

            {error ? <Text style={[styles.error, { color: c.danger }]}>{error}</Text> : null}

            <Button
              label={total > 0 ? `Afficher sur la TV · ${fmt(total)}` : 'Afficher sur la TV'}
              busy={busy}
              onPress={confirm}
            />
            <Text style={[styles.hint, styles.center, { color: c.muted }]}>
              Le chrono se charge prêt sur la TV : GO le lance.
            </Text>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>

      {editing ? (
        <ValuePickerSheet
          key={editing.field}
          open
          title={editing.title}
          value={defaultFieldValue(mix, editing.field)}
          limits={fieldLimits(mix, editing.field)}
          zeroLabel={editing.field === 'rs' ? 'Sans repos' : block.m === 'fort' ? 'Sans time cap' : undefined}
          onSelect={(v) => setField(editing.field, v)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </Modal>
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
  body: { gap: Spacing.M, paddingBottom: Spacing.XS },
  group: { gap: Spacing.XS },
  label: { fontFamily: font.medium, fontSize: FontSize.S, fontWeight: FontWeight.MEDIUM },
  hint: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  center: { textAlign: 'center' },
  error: { fontFamily: font.medium, fontSize: FontSize.XS },
  fields: { borderWidth: 1, borderRadius: BorderRadius.M, padding: Spacing.S, gap: Spacing.S },
  fieldRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.S },
  fieldLabel: { fontFamily: font.medium, fontSize: FontSize.XS, flexShrink: 1 },
});
