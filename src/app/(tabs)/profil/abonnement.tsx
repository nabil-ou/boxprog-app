import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { FormError } from '@/components/FormError';
import { membersOnly } from '@/components/MembersOnly';
import { SettingsItem, SettingsPage, SettingsSection } from '@/components/settings/SettingsList';
import { addDays, mediumDate } from '@/lib/dates';
import {
  PAYMENT_LABEL, STATUS_LABEL, cancelMyRequest, euros, fetchMySubscription, lastDayOf, requestPause,
  requestTermination, requestText, shortDay, type MySubscription,
} from '@/lib/subscription';
import { errMsg } from '@/lib/supabase';
import { Spacing } from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const PERIOD: Record<string, string> = { week: 'cette semaine', month: 'ce mois-ci', total: 'au total' };

/** Profil › Mon abonnement : la formule, les demandes de pause et de résiliation, selon les règles de la box. */
function SubscriptionScreen() {
  const box = useActiveBox();
  const c = useBrand();
  const [sub, setSub] = useState<MySubscription | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Formulaire de pause : dates choisies, et le sélecteur ouvert.
  const [pause, setPause] = useState<{ from: string; until: string } | null>(null);
  const [picker, setPicker] = useState<null | 'from' | 'until'>(null);

  const load = useCallback(async () => {
    try {
      setSub(await fetchMySubscription(box.id));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [box.id]);
  useEffect(() => {
    load();
  }, [load]);

  if (!sub) {
    return (
      <SettingsPage title="Mon abonnement">
        {error ? <FormError message={error} /> : <ActivityIndicator color={c.muted} style={styles.loading} />}
      </SettingsPage>
    );
  }

  const { contract, usage, policy } = sub;
  const live = sub.requests.filter((r) => r.status === 'pending' || r.status === 'approved');
  const terminating = live.some((r) => r.kind === 'termination');
  const pausing = live.some((r) => r.kind === 'pause' && r.status === 'pending');
  const monthly = contract?.plan_category === 'mensuel';
  const canPause = !!contract && policy.member_pauses && !terminating && !pausing;
  const canTerminate = !!contract && monthly && policy.member_terminations && !terminating;

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setPause(null);
      await load();
      Alert.alert(done);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const askTermination = () => {
    const end = sub.termination_date ? lastDayOf(sub.termination_date) : null;
    Alert.alert(
      'Résilier mon abonnement',
      [
        end && `Ton dernier jour serait le ${end}.`,
        policy.auto_approve_terminations ? 'La résiliation est enregistrée tout de suite.' : 'Ta box doit valider ta demande.',
        'Après ce jour, tu ne pourras plus réserver.',
      ].filter(Boolean).join(' '),
      [
        { text: 'Garder mon abonnement', style: 'cancel' },
        {
          text: 'Résilier',
          style: 'destructive',
          onPress: () => run(() => requestTermination(box.id),
            policy.auto_approve_terminations ? 'Résiliation enregistrée' : 'Demande envoyée à ta box'),
        },
      ],
    );
  };

  const startPause = () => {
    const from = addDays(sub.today, 1);
    setPause({ from, until: addDays(from, Math.max(policy.pause_min_days, 7) - 1) });
  };

  const pauseDays = pause ? Math.round((Date.parse(pause.until) - Date.parse(pause.from)) / 86400000) + 1 : 0;

  const sendPause = () => {
    if (!pause) return;
    run(() => requestPause(box.id, pause.from, pause.until),
      policy.auto_approve_pauses ? 'Pause programmée' : 'Demande envoyée à ta box');
  };

  const withdraw = (id: string) => {
    Alert.alert('Retirer ma demande ?', 'Ta box ne la verra plus.', [
      { text: 'Garder', style: 'cancel' },
      { text: 'Retirer', style: 'destructive', onPress: () => run(() => cancelMyRequest(id), 'Demande retirée') },
    ]);
  };

  const pauseFooter = [
    `Pendant une pause, tu ne réserves pas. De ${policy.pause_min_days} à ${policy.pause_max_days} jours.`,
    policy.pause_fee_cents > 0 ? `${euros(policy.pause_fee_cents)} par mois de pause.` : 'La pause est offerte.',
    policy.pause_policy,
  ].filter(Boolean).join(' ');

  const terminationFooter = [
    sub.termination_date && `Si tu résilies aujourd’hui, ton dernier jour sera le ${lastDayOf(sub.termination_date)}`
      + (sub.termination_date === contract?.commitment_ends ? ', à la fin de ton engagement.'
        : policy.notice_months ? `, après ${policy.notice_months} mois de préavis.` : '.'),
    policy.termination_policy,
  ].filter(Boolean).join(' ');

  return (
    <SettingsPage title="Mon abonnement">
      {!contract ? (
        <SettingsSection footer="Ta box n’a pas encore enregistré ton contrat. Rapproche-toi d’elle.">
          <SettingsItem label="Formule" value="Aucune" />
        </SettingsSection>
      ) : (
        <SettingsSection title="Ma formule">
          <SettingsItem label="Formule" value={contract.plan_name} />
          <SettingsItem label="Tarif" value={euros(contract.price_cents) + (monthly ? ' / mois' : '')} />
          <SettingsItem label="Depuis le" value={mediumDate(contract.start_date)} />
          {contract.commitment_ends ? <SettingsItem label="Fin d’engagement" value={lastDayOf(contract.commitment_ends)} /> : null}
          {usage.session_limit && usage.limit_period ? (
            <SettingsItem label="Séances" value={`${usage.used ?? 0} / ${usage.session_limit} ${PERIOD[usage.limit_period]}`} />
          ) : null}
          {usage.ends_on ? <SettingsItem label="Valable jusqu’au" value={lastDayOf(usage.ends_on)} /> : null}
          {usage.paused_until ? <SettingsItem label="En pause jusqu’au" value={lastDayOf(usage.paused_until)} /> : null}
          {usage.terminated_on ? <SettingsItem label="Dernier jour" value={lastDayOf(usage.terminated_on)} /> : null}
          <SettingsItem label="Paiement" value={PAYMENT_LABEL[contract.payment_method] ?? contract.payment_method} />
        </SettingsSection>
      )}

      {sub.requests.length > 0 ? (
        <SettingsSection title="Mes demandes" footer={sub.requests.find((r) => r.reply)?.reply ? `Réponse de ta box : « ${sub.requests.find((r) => r.reply)!.reply} »` : undefined}>
          {sub.requests.map((r) => (
            <SettingsItem
              key={r.id}
              label={requestText(r)}
              value={STATUS_LABEL[r.status]}
              onPress={r.status === 'pending' ? () => withdraw(r.id) : undefined}
            />
          ))}
        </SettingsSection>
      ) : null}

      {canPause ? (
        <SettingsSection title="Pause" footer={pauseFooter}>
          {pause ? (
            <>
              <SettingsItem label="Du" value={mediumDate(pause.from)} onPress={() => setPicker('from')} />
              <SettingsItem label="Au" value={`${shortDay(pause.until)} · ${pauseDays} jours`} onPress={() => setPicker('until')} />
            </>
          ) : (
            <SettingsItem label="Demander une pause" onPress={startPause} />
          )}
        </SettingsSection>
      ) : null}
      {pause ? (
        <View style={styles.actions}>
          <Button label={policy.auto_approve_pauses ? 'Programmer la pause' : 'Envoyer la demande'} onPress={sendPause} busy={busy} />
          <Button label="Annuler" variant="ghost" onPress={() => setPause(null)} disabled={busy} />
        </View>
      ) : null}

      {canTerminate ? (
        <SettingsSection title="Résiliation" footer={terminationFooter}>
          <SettingsItem label="Résilier mon abonnement" destructive busy={busy} onPress={askTermination} />
        </SettingsSection>
      ) : null}

      {contract && !policy.member_pauses && !policy.member_terminations ? (
        <SettingsSection footer="Pour une pause ou une résiliation, rapproche-toi de ta box.">{null}</SettingsSection>
      ) : null}

      <FormError message={error} />

      {pause ? (
        <DatePickerSheet
          open={picker !== null}
          title={picker === 'from' ? 'Premier jour de pause' : 'Dernier jour de pause'}
          value={picker === 'until' ? pause.until : pause.from}
          minDate={picker === 'until' ? pause.from : sub.today}
          maxDate={addDays(sub.today, 365)}
          onSelect={(day) => setPause((p) => {
            if (!p) return p;
            if (picker === 'from') return { from: day, until: day > p.until ? addDays(day, policy.pause_min_days - 1) : p.until };
            return { ...p, until: day };
          })}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: Spacing.XL },
  actions: { gap: Spacing.S },
});

export default membersOnly(SubscriptionScreen);
