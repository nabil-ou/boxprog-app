import { Lock, Pencil } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { Button } from '@/components/Button';
import { HapticPressable } from '@/components/HapticPressable';
import {
  COACHING_NOTE_MAX,
  loadBoxMember,
  loadCoachingNote,
  memberName,
  saveCoachingNote,
  type GeneralNote,
} from '@/lib/coaching';
import { fmtDateTime } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

/** Note générale du suivi : privée, visible de ceux qui programment l'adhérent, jamais de lui. */
export function CoachingNoteCard({ trackId, name }: { trackId: string; name: string }) {
  const c = useBrand();
  const box = useActiveBox();
  const { session } = useAuth();
  const me = session?.user.id;
  // undefined : chargement ; 'unsupported' : migration absente.
  const [note, setNote] = useState<GeneralNote | null | undefined | 'unsupported'>(undefined);
  const [author, setAuthor] = useState('');
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let live = true;
    setNote(undefined);
    setDraft(null);
    loadCoachingNote(trackId).then((n) => {
      if (live) setNote(n === undefined ? 'unsupported' : n);
    });
    return () => {
      live = false;
    };
  }, [trackId]);

  const by = note && note !== 'unsupported' ? note.updated_by : null;
  useEffect(() => {
    setAuthor('');
    if (!by) return;
    if (by === me) {
      setAuthor('toi');
      return;
    }
    let live = true;
    loadBoxMember(box.id, by)
      .then((m) => {
        if (live && m) setAuthor(memberName(m));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [box.id, by, me]);

  if (note === undefined || note === 'unsupported') return null;

  const save = async () => {
    if (draft === null) return;
    setBusy(true);
    setError('');
    try {
      setNote(await saveCoachingNote(trackId, draft));
      setDraft(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const edit = () => {
    setError('');
    setDraft(note?.body ?? '');
  };
  const cancel = () => {
    setError('');
    setDraft(null);
  };

  const head = (
    <View style={styles.head}>
      <View style={[styles.lock, { backgroundColor: c.neutral }]}>
        <AppIcon icon={Lock} size={14} color={c.text} />
      </View>
      <View style={styles.headText}>
        <Text style={[styles.title, { color: c.text }]}>Notes de coaching</Text>
        <Text style={[styles.hint, { color: c.muted }]}>Privées : {name} ne les voit pas.</Text>
      </View>
      {note && draft === null ? (
        <HapticPressable
          accessibilityRole="button"
          accessibilityLabel="Modifier la note"
          onPress={edit}
          hitSlop={8}
          style={({ pressed }) => [styles.editBtn, { borderColor: c.border, opacity: pressed ? 0.8 : 1 }]}>
          <AppIcon icon={Pencil} size={14} color={c.text} />
          <Text style={[styles.editLabel, { color: c.text }]}>Modifier</Text>
        </HapticPressable>
      ) : null}
    </View>
  );

  const card = [styles.card, softShadow, { backgroundColor: c.surface, borderColor: c.border }];

  if (draft !== null) {
    return (
      <View style={card}>
        {head}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          maxLength={COACHING_NOTE_MAX}
          placeholder="Objectifs, blessures et limitations, matériel disponible, disponibilités, points à surveiller…"
          placeholderTextColor={c.muted}
          textAlignVertical="top"
          accessibilityLabel={`Notes de coaching sur ${name}`}
          style={[styles.input, { color: c.text, borderColor: c.border, backgroundColor: c.background }]}
        />
        {draft.length > COACHING_NOTE_MAX - 500 ? (
          <Text style={[styles.hint, { color: c.muted }]}>
            {draft.length} / {COACHING_NOTE_MAX}
          </Text>
        ) : null}
        {error ? <Text style={[styles.hint, { color: c.danger }]}>{error}</Text> : null}
        <View style={styles.actions}>
          <Button label="Annuler" variant="outline" onPress={cancel} disabled={busy} style={styles.action} />
          <Button label="Enregistrer" onPress={save} busy={busy} style={styles.action} />
        </View>
      </View>
    );
  }

  if (!note) {
    return (
      <View style={card}>
        {head}
        <Button label="Ajouter une note" variant="outline" onPress={edit} />
      </View>
    );
  }

  const long = note.body.length > 280 || note.body.split('\n').length > 4;
  return (
    <View style={card}>
      {head}
      <Text style={[styles.body, { color: c.text }]} numberOfLines={long && !expanded ? 4 : undefined}>
        {note.body}
      </Text>
      <View style={styles.footer}>
        <Text style={[styles.hint, styles.flex, { color: c.muted }]}>
          Modifiée {fmtDateTime(note.updated_at)}
          {author ? ` par ${author}` : ''}
        </Text>
        {long ? (
          <HapticPressable accessibilityRole="button" onPress={() => setExpanded((x) => !x)} hitSlop={8}>
            <Text style={[styles.link, { color: c.link }]}>{expanded ? 'Réduire' : 'Tout afficher'}</Text>
          </HapticPressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.L,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.M,
    gap: Spacing.S,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  lock: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headText: {
    flex: 1,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  hint: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.S,
    paddingVertical: 6,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
  },
  editLabel: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
  input: {
    minHeight: 130,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    padding: Spacing.S,
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.S,
  },
  action: {
    flex: 1,
  },
  body: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  flex: {
    flex: 1,
  },
  link: {
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
  },
});
