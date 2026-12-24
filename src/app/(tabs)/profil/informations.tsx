import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, TextInput } from 'react-native';

import { FormError } from '@/components/FormError';
import { membersOnly } from '@/components/MembersOnly';
import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { leaveBox, updateMyMembership, type MembershipPatch } from '@/lib/membership';
import { errMsg } from '@/lib/supabase';
import { FontSize, font } from '@/lib/theme';
import { boxLevel, boxLevels, type Level } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBox, useBrand } from '@/providers/BoxProvider';

type Sex = 'F' | 'H' | '';

const SEXES: { value: Sex; label: string }[] = [
  { value: 'F', label: 'Femme' },
  { value: 'H', label: 'Homme' },
  { value: '', label: 'Non précisé' },
];

function PersonalInfoScreen() {
  const { session } = useAuth();
  const { reload } = useBox();
  const box = useActiveBox();
  const c = useBrand();
  const [name, setName] = useState(box.my_display_name || '');
  const [sex, setSex] = useState<Sex>(box.my_sex ?? '');
  const [level, setLevel] = useState<Level>(boxLevel(box, box.my_level));
  const [error, setError] = useState<string | null>(null);
  const [leaveBusy, setLeaveBusy] = useState(false);

  const { my_level: myLevel, elite_level: eliteLevel } = box;
  useEffect(() => setName(box.my_display_name || ''), [box.my_display_name]);
  useEffect(() => setSex(box.my_sex ?? ''), [box.my_sex]);
  useEffect(() => setLevel(boxLevel({ elite_level: eliteLevel }, myLevel)), [myLevel, eliteLevel]);

  const userId = session?.user.id;

  /** Applique tout de suite, puis revient en arrière si l’enregistrement échoue. */
  const save = async (patch: MembershipPatch, undo: () => void) => {
    if (!userId) return;
    setError(null);
    try {
      await updateMyMembership(box.id, userId, patch);
      reload();
    } catch (err) {
      undo();
      setError(errMsg(err));
    }
  };

  const commitName = () => {
    const next = name.trim();
    const previous = box.my_display_name || '';
    if (!next || next === previous) {
      setName(previous);
      return;
    }
    save({ display_name: next }, () => setName(previous));
  };

  const chooseSex = (next: Sex) => {
    if (next === sex) return;
    const previous = sex;
    setSex(next);
    save({ sex: next || null }, () => setSex(previous));
  };

  const chooseLevel = (next: Level) => {
    if (next === level) return;
    const previous = level;
    setLevel(next);
    save({ default_level: next }, () => setLevel(previous));
  };

  const leave = () => {
    Alert.alert(`Quitter ${box.name} ?`, 'Tes scores dans cette box seront supprimés.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Quitter la box',
        style: 'destructive',
        onPress: async () => {
          if (!userId) return;
          setLeaveBusy(true);
          setError(null);
          try {
            await leaveBox(box.id, userId);
            reload();
          } catch (err) {
            setError(errMsg(err));
          } finally {
            setLeaveBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <SettingsPage title="Informations personnelles">
      <FormError message={error} />

      <SettingsSection title="Identité" footer="Ton nom est visible des autres adhérents dans les classements.">
        <SettingsItem
          label="Nom affiché"
          right={
            <TextInput
              accessibilityLabel="Nom affiché"
              value={name}
              onChangeText={setName}
              onEndEditing={commitName}
              maxLength={40}
              autoComplete="nickname"
              autoCapitalize="words"
              returnKeyType="done"
              placeholder="Ton nom"
              placeholderTextColor={c.muted}
              style={[styles.input, { color: c.text }]}
            />
          }
        />
        <SettingsItem label="E-mail" value={session?.user.email ?? ''} />
      </SettingsSection>

      <SettingsSection title="Catégorie" footer="Sert au barème hommes ou femmes de tes trophées.">
        {SEXES.map((opt) => (
          <SettingsItem
            key={opt.value || 'none'}
            label={opt.label}
            checked={sex === opt.value}
            onPress={() => chooseSex(opt.value)}
          />
        ))}
      </SettingsSection>

      <SettingsSection title="Niveau par défaut" footer="La séance du jour s’ouvrira à ce niveau.">
        {boxLevels(box).map((l) => (
          <SettingsItem key={l} label={l} checked={level === l} onPress={() => chooseLevel(l)} />
        ))}
      </SettingsSection>

      <SettingsSection>
        {box.my_role !== 'owner' ? (
          <SettingsItem label={`Quitter ${box.name}`} destructive busy={leaveBusy} onPress={leave} />
        ) : null}
        <SettingsItem
          label="Supprimer mon compte"
          destructive
          onPress={() => router.push('/(tabs)/profil/supprimer')}
        />
      </SettingsSection>
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    textAlign: 'right',
    fontFamily: font.regular,
    fontSize: FontSize.M,
    paddingVertical: 0,
  },
});

export default membersOnly(PersonalInfoScreen);
