import { useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font } from '@/lib/theme';
import { pairScreen } from '@/lib/tv';
import { useBrand } from '@/providers/BoxProvider';

const DIGIT = 'BarlowCondensed_700Bold';

/**
 * Appairage d'un écran TV : le code à 4 chiffres affiché sur la TV, en 4 cases, puis le nom de l'écran (facultatif).
 * Au 4e chiffre, le curseur passe au nom ; « Connecter » (ou OK sur le clavier) appaire l'écran.
 */
export function TvPairForm({
  boxId,
  autoFocus,
  onPaired,
  onCancel,
}: {
  boxId: string;
  autoFocus?: boolean;
  onPaired: (id: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const c = useBrand();
  const codeRef = useRef<TextInput>(null);
  const nameRef = useRef<TextInput>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [focused, setFocused] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (busy) return;
    if (code.length !== 4) {
      setError('Le code affiché sur la TV fait 4 chiffres.');
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await pairScreen(boxId, code, name);
      nameRef.current?.blur();
      codeRef.current?.blur();
      await onPaired(id);
    } catch (e) {
      // Code refusé : les cases se vident pour le retaper ; le nom reste.
      setCode('');
      setError(errMsg(e));
      codeRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const change = (v: string) => {
    const next = v.replace(/\D/g, '').slice(0, 4);
    setCode(next);
    setError(null);
    // Code complet : on passe au nom (le pavé numérique n'a pas de touche OK).
    if (next.length === 4) nameRef.current?.focus();
  };

  return (
    <View style={styles.wrap}>
      <Text style={[styles.step, { color: c.text }]}>
        Sur la TV, ouvre le site de la box et ajoute <Text style={styles.strong}>/tv</Text> à l’adresse : un code à 4
        chiffres s’affiche.
      </Text>

      <View style={styles.codeGroup}>
        <Text style={[styles.label, { color: c.text }]}>Code affiché sur la TV</Text>
        <View style={styles.boxes}>
          {[0, 1, 2, 3].map((i) => {
            const active = focused && !busy && i === Math.min(code.length, 3);
            return (
              <View
                key={i}
                style={[
                  styles.box,
                  {
                    backgroundColor: active ? c.surface : c.raised,
                    borderColor: error ? c.danger : active ? c.link : c.border,
                    borderWidth: active ? 2 : 1,
                  },
                ]}>
                {code[i] ? (
                  <Text style={[styles.digit, { color: c.text }]}>{code[i]}</Text>
                ) : active ? (
                  <View style={[styles.caret, { backgroundColor: c.link }]} />
                ) : null}
              </View>
            );
          })}
          {/* Un seul champ invisible par-dessus les cases : clavier numérique, collage et code proposé par iOS. */}
          <TextInput
            ref={codeRef}
            value={code}
            onChangeText={change}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            keyboardType="number-pad"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            maxLength={4}
            autoFocus={autoFocus}
            editable={!busy}
            caretHidden
            accessibilityLabel="Code à 4 chiffres affiché sur la TV"
            style={styles.hidden}
          />
        </View>
        {error ? <Text style={[styles.hint, { color: c.danger }]}>{error}</Text> : null}
      </View>

      <Field
        ref={nameRef}
        label="Nom de l’écran"
        value={name}
        onChangeText={setName}
        maxLength={40}
        placeholder="Salle WOD"
        hint="Facultatif, pour le reconnaître s’il y a plusieurs écrans."
        editable={!busy}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />

      <Button label="Connecter" busy={busy} disabled={code.length !== 4} onPress={() => void submit()} />
      {onCancel ? <Button label="Annuler" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.M },
  step: { fontFamily: font.regular, fontSize: FontSize.S, lineHeight: 21 },
  strong: { fontFamily: font.semibold, fontWeight: FontWeight.SEMI_BOLD },
  codeGroup: { gap: Spacing.XS },
  label: { fontFamily: font.medium, fontSize: FontSize.S, fontWeight: FontWeight.MEDIUM },
  boxes: { flexDirection: 'row', gap: Spacing.S },
  box: {
    flex: 1,
    height: 64,
    borderRadius: BorderRadius.M,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: { fontFamily: DIGIT, fontSize: 36, fontVariant: ['tabular-nums'] },
  caret: { width: 2, height: 28, borderRadius: 1 },
  hidden: { ...StyleSheet.absoluteFillObject, opacity: 0.02, color: 'transparent' },
  hint: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
});
