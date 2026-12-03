import { Fragment, useRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { BorderRadius, FontSize, FontWeight, Height, Spacing, font } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

export interface DurationParts {
  h: string;
  m: string;
  s: string;
}

export const EMPTY_DURATION: DurationParts = { h: '', m: '', s: '' };

/** Secondes → cases h / min / s (heures vides sous une heure). */
export function durationParts(total: number): DurationParts {
  const rounded = Math.round(total);
  const h = Math.floor(rounded / 3600);
  return {
    h: h > 0 ? String(h) : '',
    m: String(Math.floor((rounded % 3600) / 60)),
    s: String(rounded % 60).padStart(2, '0'),
  };
}

/** Cases → secondes ; null si vide, si minutes ou secondes dépassent 59, ou si la durée est nulle. */
export function durationSeconds(parts: DurationParts): number | null {
  if (!parts.h && !parts.m && !parts.s) return null;
  const h = Number(parts.h || 0);
  const m = Number(parts.m || 0);
  const s = Number(parts.s || 0);
  if (![h, m, s].every(Number.isInteger) || m > 59 || s > 59) return null;
  const total = h * 3600 + m * 60 + s;
  return total > 0 && total <= 100000 ? total : null;
}

const CELLS = [
  { key: 'h', unit: 'h', label: 'heures', max: 2 },
  { key: 'm', unit: 'min', label: 'minutes', max: 2 },
  { key: 's', unit: 's', label: 'secondes', max: 2 },
] as const;

/** Temps réalisé au format HH:MM:SS, une case par unité ; passe à la suivante après 2 chiffres. */
export function DurationField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: DurationParts;
  onChange: (next: DurationParts) => void;
  error?: string | null;
}) {
  const c = useBrand();
  const refs = useRef<(TextInput | null)[]>([]);

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, { color: c.text }]}>{label}</Text>
      <View style={styles.row}>
        {CELLS.map((cell, index) => (
          <Fragment key={cell.key}>
            {index > 0 ? <Text style={[styles.colon, { color: c.muted }]}>:</Text> : null}
            <View style={styles.cell}>
              <TextInput
                ref={(input) => {
                  refs.current[index] = input;
                }}
                value={value[cell.key]}
                onChangeText={(raw) => {
                  const digits = raw.replace(/\D/g, '').slice(0, cell.max);
                  onChange({ ...value, [cell.key]: digits });
                  if (digits.length === cell.max && index < CELLS.length - 1) refs.current[index + 1]?.focus();
                }}
                keyboardType="number-pad"
                returnKeyType={index < CELLS.length - 1 ? 'next' : 'done'}
                onSubmitEditing={() => refs.current[index + 1]?.focus()}
                maxLength={cell.max}
                placeholder={cell.key === 'h' ? '0' : '00'}
                placeholderTextColor={c.muted}
                selectTextOnFocus
                accessibilityLabel={`${label}, ${cell.label}`}
                style={[
                  styles.input,
                  {
                    borderColor: error ? c.danger : c.border,
                    color: c.text,
                    backgroundColor: c.surface,
                  },
                ]}
              />
              <Text style={[styles.unit, { color: c.muted }]}>{cell.unit}</Text>
            </View>
          </Fragment>
        ))}
      </View>
      {error ? <Text style={[styles.hint, { color: c.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.XS },
  label: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  cell: {
    flex: 1,
    gap: Spacing.XXS,
    alignItems: 'center',
  },
  colon: {
    width: Spacing.M,
    height: Height.INPUT_S,
    lineHeight: Height.INPUT_S,
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: FontSize.L,
  },
  input: {
    alignSelf: 'stretch',
    minHeight: Height.INPUT_S,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    textAlign: 'center',
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontFamily: font.regular,
    fontSize: FontSize.XXS + 1,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
});
