import {
  Check,
  ChevronRight,
  ChevronUp,
  Pencil,
  Play,
  Plus,
  Star,
  Timer,
  Volume2,
  X,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { Stepper } from '@/components/chrono/Stepper';
import { ValuePickerSheet } from '@/components/chrono/ValuePickerSheet';
import {
  MIX_BLOCK_META,
  clampField,
  defaultFieldValue,
  fieldLimits,
  mixTotalSeconds,
  type MixField,
} from '@/lib/chrono/defaults';
import { durationStep, fmt, intervalStep } from '@/lib/chrono/format';
import type { ChronoConfig, MixBlock } from '@/lib/chrono/types';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Height,
  Spacing,
  font,
  softShadow,
  type Palette,
} from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

function blockDurationLabel(b: MixBlock): string {
  if (b.m === 'amrap') return fmt(b.v);
  if (b.m === 'fort') return b.v ? fmt(b.v) : 'Sans cap';
  if (b.m === 'emom') return `${Math.round((b.v * (b.iv || 60)) / 60)} min`;
  if (b.m === 'tabata' || b.m === 'int') {
    const w = b.iv || (b.m === 'tabata' ? 20 : 40);
    const rs = b.rs ?? (b.m === 'tabata' ? 10 : 20);
    const n = b.v || 8;
    return fmt((w + rs) * n - rs);
  }
  if (b.m === 'up') return 'Ouvert';
  if (b.m === 'rest') return fmt(b.v);
  return '';
}

function fieldValue(b: MixBlock, field: MixField): string {
  const value = defaultFieldValue(b, field);
  if (fieldLimits(b, field).kind === 'count') return String(value);
  if (b.m === 'fort' && field === 'v' && value === 0) return 'Aucun';
  return fmt(value);
}

const ADDABLE: MixBlock['m'][] = ['amrap', 'fort', 'emom', 'tabata', 'int', 'up', 'rest'];

export function ChronoBuilder({
  cfg,
  sessionName,
  onSessionName,
  onChange,
  onMix,
  onStart,
  isFavorite,
  isDirty,
  onSaveFavorite,
  onSaveAsNew,
}: {
  cfg: ChronoConfig;
  sessionName: string;
  onSessionName: (name: string) => void;
  onChange: (partial: Partial<ChronoConfig>) => void;
  onMix: (mix: MixBlock[]) => void;
  onStart: () => void;
  isFavorite: boolean;
  /** Unsaved changes on the open favorite */
  isDirty: boolean;
  onSaveFavorite: () => void;
  onSaveAsNew: () => void;
}) {
  const c = useBrand();
  const [expanded, setExpanded] = useState<number | null>(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [cdOpen, setCdOpen] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [editing, setEditing] = useState<{ i: number; field: MixField; title: string } | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    [],
  );

  const confirmSaved = (save: () => void) => {
    save();
    setJustSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setJustSaved(false), 1600);
  };

  const mix = cfg.mix;
  const total = mixTotalSeconds(mix);
  const workCount = mix.filter((b) => b.m !== 'rest').length;
  const summary =
    mix.length === 0
      ? 'Aucun bloc'
      : `${mix.length} bloc${mix.length > 1 ? 's' : ''}${total > 0 ? ` • ${fmt(total)}` : ''}`;
  const ctaLabel = total > 0 ? `Démarrer • ${fmt(total)}` : 'Démarrer';

  const setField = (i: number, field: MixField, value: number, dir = 0) => {
    const next = mix.map((b) => ({ ...b }));
    const b = next[i];
    if (field === 'v' && MIX_BLOCK_META[b.m].fixed) return;
    b[field] = clampField(fieldLimits(b, field), value, dir);
    onMix(next);
  };

  const bump = (i: number, field: MixField, dir: number) => {
    const b = mix[i];
    const v = defaultFieldValue(b, field);
    const ref = dir > 0 ? v : v - 1;
    let step = 1;
    if (field === 'iv') step = b.m === 'emom' ? intervalStep(ref, dir) : durationStep(ref);
    else if (field === 'rs') step = durationStep(ref);
    else if (b.m === 'rest') step = ref < 120 ? 15 : 30;
    else if (b.m === 'amrap' || b.m === 'fort') step = 60;
    setField(i, field, v + step * dir, dir);
  };

  const fieldRow = (i: number, field: MixField, label: string) => {
    const b = mix[i];
    return (
      <FieldRow
        key={field}
        label={label}
        palette={c}
        value={fieldValue(b, field)}
        onMinus={() => bump(i, field, -1)}
        onPlus={() => bump(i, field, 1)}
        onPressValue={() => setEditing({ i, field, title: `${MIX_BLOCK_META[b.m].n} · ${label}` })}
      />
    );
  };

  const editingBlock = editing ? mix[editing.i] : undefined;

  const addBlock = (kind: MixBlock['m']) => {
    const meta = MIX_BLOCK_META[kind];
    const block: MixBlock = { m: kind, v: meta.v };
    if (kind === 'emom') block.iv = 60;
    if (kind === 'tabata') {
      block.iv = 20;
      block.rs = 10;
    }
    if (kind === 'int') {
      block.iv = 40;
      block.rs = 20;
    }
    const next = [...mix, block];
    onMix(next);
    setExpanded(next.length - 1);
    setPickerOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.muted }]}>Nom du chrono</Text>
      <TextInput
        value={sessionName}
        onChangeText={onSessionName}
        placeholder="Force + conditioning"
        placeholderTextColor={c.muted}
        maxLength={40}
        style={[
          styles.name,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            color: c.text,
          },
        ]}
      />

      <View style={styles.summaryRow}>
        <Text style={[styles.summary, { color: c.muted }]}>{summary}</Text>
        {workCount > 0 ? (
          <Text style={[styles.summaryHint, { color: c.muted }]}>
            {workCount} effort{workCount > 1 ? 's' : ''}
          </Text>
        ) : null}
      </View>

      <View style={styles.blocks}>
        {mix.map((b, i) => {
          const meta = MIX_BLOCK_META[b.m];
          const open = expanded === i;
          const badge = String(i + 1).padStart(2, '0');
          return (
            <View
              key={`${b.m}-${i}`}
              style={[styles.block, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
              <View style={styles.blockHead}>
                <View style={[styles.num, { backgroundColor: c.accent }]}>
                  <Text style={[styles.numTxt, { color: c.onAccent }]}>{badge}</Text>
                </View>
                <View style={styles.blockMeta}>
                  <Text style={[styles.blockType, { color: c.text }]}>{meta.n}</Text>
                  <Text style={[styles.blockDur, { color: c.muted }]}>{blockDurationLabel(b)}</Text>
                </View>
                <HapticPressable
                  accessibilityLabel={open ? 'Replier' : 'Éditer'}
                  hitSlop={8}
                  onPress={() => setExpanded(open ? null : i)}
                  style={[styles.iconBtn, { borderColor: c.border, backgroundColor: c.raised }]}>
                  {open ? (
                    <ChevronUp size={16} color={c.muted} strokeWidth={APP_ICON_STROKE} />
                  ) : (
                    <Pencil size={16} color={c.muted} strokeWidth={APP_ICON_STROKE} />
                  )}
                </HapticPressable>
                <HapticPressable
                  accessibilityLabel="Supprimer"
                  hitSlop={8}
                  onPress={() => {
                    onMix(mix.filter((_, j) => j !== i));
                    setExpanded(null);
                  }}
                  style={[styles.iconBtn, { borderColor: c.border, backgroundColor: c.raised }]}>
                  <X size={16} color={c.muted} strokeWidth={APP_ICON_STROKE} />
                </HapticPressable>
              </View>

              {open && b.m !== 'up' ? (
                <View style={[styles.fields, { borderTopColor: c.border }]}>
                  {(b.m === 'amrap' || b.m === 'fort') &&
                    fieldRow(i, 'v', b.m === 'fort' ? 'Time cap' : 'Durée')}
                  {b.m === 'emom' && [fieldRow(i, 'iv', 'Intervalle'), fieldRow(i, 'v', 'Tours')]}
                  {(b.m === 'tabata' || b.m === 'int') && [
                    fieldRow(i, 'iv', 'Travail'),
                    fieldRow(i, 'rs', 'Repos'),
                    fieldRow(i, 'v', 'Tours'),
                  ]}
                  {b.m === 'rest' && fieldRow(i, 'v', 'Durée')}
                </View>
              ) : null}

              {open && b.m === 'up' ? (
                <View style={[styles.fields, { borderTopColor: c.border }]}>
                  <Text style={[styles.hint, { color: c.muted }]}>
                    Chrono libre sans limite — arrête-le avec « Passer », ou « Terminer » au dernier bloc.
                  </Text>
                </View>
              ) : null}
            </View>
          );
        })}

        {pickerOpen ? (
          <View style={[styles.picker, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
            {ADDABLE.map((k) => (
              <HapticPressable
                key={k}
                onPress={() => addBlock(k)}
                style={({ pressed }) => [
                  styles.pickerItem,
                  { borderBottomColor: c.border, opacity: pressed ? 0.75 : 1 },
                ]}>
                <Text style={[styles.pickerTxt, { color: c.text }]}>+ {MIX_BLOCK_META[k].n}</Text>
              </HapticPressable>
            ))}
          </View>
        ) : (
          <HapticPressable
            onPress={() => setPickerOpen(true)}
            style={({ pressed }) => [
              styles.addDashed,
              {
                borderColor: c.border,
                backgroundColor: c.surface,
                opacity: pressed ? 0.8 : 1,
              },
            ]}>
            <Plus size={18} color={c.accent} strokeWidth={APP_ICON_STROKE} />
            <Text style={[styles.addTxt, { color: c.accent }]}>Ajouter un bloc</Text>
          </HapticPressable>
        )}
      </View>

      <View style={[styles.settings, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
        <HapticPressable
          onPress={() => setCdOpen((v) => !v)}
          style={[styles.setRow, { borderBottomColor: c.border }]}>
          <Timer size={18} color={c.muted} strokeWidth={APP_ICON_STROKE} />
          <Text style={[styles.setLabel, { color: c.text }]}>Départ différé</Text>
          <Text style={[styles.setValue, { color: c.muted }]}>
            {cfg.cd === 0 ? 'Off' : `${cfg.cd} s`}
          </Text>
          {cdOpen ? (
            <ChevronUp size={16} color={c.muted} strokeWidth={APP_ICON_STROKE} />
          ) : (
            <ChevronRight size={16} color={c.muted} strokeWidth={APP_ICON_STROKE} />
          )}
        </HapticPressable>
        {cdOpen ? (
          <View style={[styles.cdPad, { borderBottomColor: c.border }]}>
            <Stepper
              value={cfg.cd === 0 ? 'Off' : `${cfg.cd} s`}
              onMinus={() => onChange({ cd: Math.max(0, cfg.cd - 5) })}
              onPlus={() => onChange({ cd: Math.min(60, cfg.cd + 5) })}
            />
          </View>
        ) : null}
        <View style={styles.setRow}>
          <Volume2 size={18} color={c.muted} strokeWidth={APP_ICON_STROKE} />
          <Text style={[styles.setLabel, { color: c.text }]}>Sons</Text>
          <Switch
            value={cfg.voice}
            onValueChange={(v) => onChange({ voice: v })}
            trackColor={{ false: c.border, true: c.accent }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <HapticPressable
        accessibilityRole="button"
        disabled={!mix.length}
        onPress={onStart}
        style={({ pressed }) => [
          styles.cta,
          {
            backgroundColor: c.accent,
            opacity: !mix.length ? 0.4 : pressed ? 0.88 : 1,
          },
        ]}>
        <Play size={16} color={c.onAccent} strokeWidth={APP_ICON_STROKE} fill={c.onAccent} />
        <Text style={[styles.ctaTxt, { color: c.onAccent }]}>{ctaLabel}</Text>
      </HapticPressable>

      <HapticPressable
        accessibilityRole="button"
        disabled={!mix.length}
        onPress={() => confirmSaved(onSaveFavorite)}
        style={({ pressed }) => [
          styles.favBtn,
          {
            borderColor: c.border,
            backgroundColor: c.surface,
            opacity: !mix.length ? 0.4 : pressed ? 0.8 : 1,
          },
        ]}>
        {justSaved ? (
          <Check size={16} color={c.accent} strokeWidth={APP_ICON_STROKE} />
        ) : (
          <Star
            size={16}
            color={c.accent}
            strokeWidth={APP_ICON_STROKE}
            fill={isFavorite ? c.accent : 'transparent'}
          />
        )}
        <Text style={[styles.favTxt, { color: c.text }]}>
          {justSaved ? 'Enregistré' : isFavorite ? 'Mettre à jour le favori' : 'Enregistrer en favori'}
        </Text>
      </HapticPressable>

      {isFavorite && isDirty && mix.length > 0 ? (
        <HapticPressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => confirmSaved(onSaveAsNew)}
          style={({ pressed }) => [styles.saveAsNew, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[styles.saveAsNewTxt, { color: c.muted }]}>Enregistrer comme nouveau</Text>
        </HapticPressable>
      ) : null}

      {editing && editingBlock ? (
        <ValuePickerSheet
          key={`${editing.i}-${editing.field}`}
          open
          title={editing.title}
          value={defaultFieldValue(editingBlock, editing.field)}
          limits={fieldLimits(editingBlock, editing.field)}
          zeroLabel={
            editing.field === 'rs'
              ? 'Sans repos'
              : editingBlock.m === 'fort'
                ? 'Sans time cap'
                : undefined
          }
          onSelect={(v) => setField(editing.i, editing.field, v)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </View>
  );
}

function FieldRow({
  label,
  value,
  onMinus,
  onPlus,
  onPressValue,
  palette,
}: {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
  onPressValue: () => void;
  palette: Palette;
}) {
  return (
    <View style={styles.fieldRow}>
      <Text style={[styles.fieldLabel, { color: palette.muted }]}>{label}</Text>
      <Stepper value={value} onMinus={onMinus} onPlus={onPlus} onPressValue={onPressValue} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.S, flex: 1 },
  label: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    marginBottom: -4,
  },
  name: {
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    paddingHorizontal: Spacing.S,
    paddingVertical: Spacing.S,
    fontFamily: font.regular,
    fontSize: FontSize.S,
    minHeight: Height.INPUT_S,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summary: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
  },
  summaryHint: {
    fontFamily: font.regular,
    fontSize: FontSize.XXS + 1,
  },
  blocks: { gap: Spacing.XS },
  block: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    overflow: 'hidden',
  },
  blockHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    padding: Spacing.S,
  },
  num: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numTxt: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  blockMeta: { flex: 1, gap: 2 },
  blockType: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  blockDur: {
    fontFamily: font.regular,
    fontSize: FontSize.XXS + 1,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.S,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fields: {
    borderTopWidth: StyleSheet.hairlineWidth,
    padding: Spacing.S,
    gap: Spacing.XS,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.S,
  },
  fieldLabel: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    flexShrink: 1,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 18,
  },
  addDashed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.XXS,
    minHeight: Height.PRESSABLE_S + 8,
    borderRadius: BorderRadius.M,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  addTxt: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  picker: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    overflow: 'hidden',
  },
  pickerItem: {
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.M,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pickerTxt: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
  },
  settings: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    overflow: 'hidden',
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.S,
    minHeight: Height.PRESSABLE_S + 8,
  },
  setLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  setValue: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
  },
  cdPad: {
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-end',
  },
  cta: {
    marginTop: Spacing.XS,
    minHeight: Height.PRESSABLE_M,
    borderRadius: BorderRadius.L,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.XS,
  },
  ctaTxt: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  favBtn: {
    minHeight: Height.PRESSABLE_M,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.XS,
  },
  favTxt: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  saveAsNew: {
    alignSelf: 'center',
    paddingVertical: Spacing.XXS,
  },
  saveAsNewTxt: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    textDecorationLine: 'underline',
  },
});
