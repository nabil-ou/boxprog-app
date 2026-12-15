import { Lock, NotebookPen, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import { BLOCK_NOTE_MAX, saveBlockNote } from '@/lib/coaching';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Height, Spacing, font, softShadow, tint } from '@/lib/theme';
import { useBrand } from '@/providers/BoxProvider';

/**
 * Note de coaching d'un bloc de la programmation perso, en bas de la carte du bloc (à la place du bouton
 * « Noter » des adhérents). Privée : le client coaché ne la voit pas.
 */
export function BlockNote({
  blockId,
  value,
  name,
  onSaved,
}: {
  blockId: string;
  value: string;
  /** Prénom du client coaché, adhérent ou hors box. */
  name: string;
  onSaved: (body: string) => void;
}) {
  const c = useBrand();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (draft === null) return;
    setBusy(true);
    setError('');
    try {
      await saveBlockNote(blockId, draft);
      onSaved(draft.trim());
      setDraft(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (draft !== null) {
    return (
      <View style={styles.wrap}>
        <View style={styles.labelRow}>
          <AppIcon icon={Lock} size={12} color={c.muted} />
          <Text style={[styles.label, { color: c.muted }]}>Note de coaching · {name} ne la voit pas</Text>
        </View>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          maxLength={BLOCK_NOTE_MAX}
          placeholder="Intention du bloc, point à surveiller, ajustement prévu…"
          placeholderTextColor={c.muted}
          textAlignVertical="top"
          accessibilityLabel="Note de coaching du bloc"
          style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.background }]}
        />
        {error ? <Text style={[styles.label, { color: c.danger }]}>{error}</Text> : null}
        <View style={styles.row}>
          <Button
            label="Annuler"
            variant="outline"
            disabled={busy}
            onPress={() => {
              setError('');
              setDraft(null);
            }}
            style={styles.flex}
          />
          <Button label="Enregistrer" onPress={save} busy={busy} style={styles.flex} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      {value ? (
        <View
          style={[
            styles.note,
            { backgroundColor: tint(c.accent, 0.92, c.surface), borderColor: tint(c.accent, 0.75, c.surface) },
          ]}>
          <View style={styles.labelRow}>
            <AppIcon icon={Lock} size={12} color={c.muted} />
            <Text style={[styles.label, { color: c.muted }]}>Note de coaching</Text>
          </View>
          <Text style={[styles.body, { color: c.text }]}>{value}</Text>
        </View>
      ) : null}
      <ActionButton
        icon={NotebookPen}
        label={value ? 'Modifier la note' : 'Note de coaching'}
        onPress={() => setDraft(value)}
      />
    </View>
  );
}

/** Même bouton que « Noter » sur la carte d'un bloc. */
function ActionButton({ icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const c = useBrand();
  return (
    <HapticPressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: c.accent, borderColor: c.accent },
        softShadow,
        { opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      <AppIcon icon={icon} size={15} color={c.onAccent} />
      <Text style={[styles.actionLabel, { color: c.onAccent }]}>{label}</Text>
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    gap: Spacing.XS,
  },
  note: {
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    padding: Spacing.S,
    gap: Spacing.XXS,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  body: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  input: {
    minHeight: 80,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    padding: Spacing.S,
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.S,
  },
  flex: {
    flex: 1,
  },
  action: {
    minHeight: Height.PRESSABLE_S,
    paddingVertical: Spacing.S,
    paddingHorizontal: Spacing.S,
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.XS,
  },
  actionLabel: {
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
});
