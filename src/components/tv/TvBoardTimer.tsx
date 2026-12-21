import { ArrowLeftRight, PanelRight, PanelTop, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { TvTimerPanel } from '@/components/tv/TvTimerPanel';
import { errMsg } from '@/lib/supabase';
import { FontSize, FontWeight, font, withAlpha } from '@/lib/theme';
import {
  customSummary,
  setSlideTimer,
  timerAction,
  timerSummary,
  type TvPaired,
  type TvSlideTimer,
  type TvTimer,
  type TvTimerAction,
} from '@/lib/tv';
import { useBrand } from '@/providers/BoxProvider';

import { useTvTimer } from './useTvTimer';

export const BOARD_TIMER_W = 280;
const WHITE = '#FFFFFF';
const MUTED = withAlpha(WHITE, 0.6);
const LINE = withAlpha(WHITE, 0.12);
const PANEL_BG = '#1D2129';

/**
 * Chrono de l'écran TV depuis le tableau, en colonne à droite du dessin comme sur la TV : le même panneau que dans la
 * télécommande (timer chargé, temps, remise à zéro, phase suivante, GO), « Changer » pour prendre le timer d'un autre
 * bloc, et pour les admins le style du timer sur la TV (En colonne ou Classique, réglage de la box).
 * Dans l'écran tourné du tableau : pas d'alerte système (elle resterait en portrait), la confirmation est dans la
 * colonne.
 */
export function TvBoardTimer({
  screenId,
  boxId,
  admin,
  remote,
  offset,
  onTimer,
  onLook,
  onError,
  onClose,
  style,
}: {
  screenId: string;
  boxId: string;
  /** Style du timer modifiable (réglage de la box, réservé aux admins). */
  admin: boolean;
  remote: TvPaired | null;
  offset: number;
  /** Réponse du serveur ; `t0` : heure du téléphone à l'envoi (pour l'écart avec le serveur). */
  onTimer: (r: { timer: TvTimer; now: number }, t0: number) => void;
  /** Style du timer enregistré. */
  onLook: (mode: TvSlideTimer) => void;
  onError: (msg: string) => void;
  onClose: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useBrand();
  const { names, loaded, custom, timed, clock, title } = useTvTimer(remote, offset);
  const [busy, setBusy] = useState<string | null>(null);
  // Liste des timers ouverte par « Changer » (toujours ouverte tant qu'aucun timer n'est chargé).
  const [picking, setPicking] = useState(false);
  // Timer d'un autre bloc touché pendant que le chrono tourne : on demande avant de l'arrêter.
  const [confirm, setConfirm] = useState<string | null>(null);

  const act = async (action: TvTimerAction, opts: { block?: string; seg?: number } = {}) => {
    if (busy) return;
    setBusy(action === 'load' ? 'load:' + opts.block : 'timer:' + action);
    setConfirm(null);
    try {
      const t0 = Date.now();
      onTimer(await timerAction(screenId, action, opts), t0);
      if (action === 'load') setPicking(false);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  // Style du timer sur la TV (slides, accueil, tableau), comme dans les réglages de la télécommande.
  const look: TvSlideTimer = remote?.box.tv?.slide_timer === 'top' ? 'top' : 'side';
  const setLook = async (mode: TvSlideTimer) => {
    if (busy || mode === look) return;
    setBusy('look:' + mode);
    try {
      onLook(await setSlideTimer(boxId, mode));
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const pick = (blockId: string) => {
    if (blockId === loaded?.id) setPicking(false);
    else if (clock?.started && !clock.done) setConfirm(blockId);
    else void act('load', { block: blockId });
  };

  const listing = !!remote && (!clock || picking);
  const canChange = timed.some((b) => b.id !== loaded?.id);

  return (
    <View style={[styles.column, style]}>
      <View style={styles.head}>
        <Text style={styles.section}>{listing && clock ? 'CHANGER DE TIMER' : 'CHRONO'}</Text>
        <HapticPressable
          onPress={onClose}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Fermer le chrono"
          style={styles.close}>
          <AppIcon icon={X} size={16} color={MUTED} />
        </HapticPressable>
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {!remote ? (
          <ActivityIndicator color={WHITE} style={styles.wait} />
        ) : confirm ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmTitle}>Changer de timer ?</Text>
            <Text style={styles.text}>Le timer en cours sera arrêté et remis à zéro.</Text>
            <View style={styles.row}>
              <HapticPressable
                onPress={() => setConfirm(null)}
                accessibilityRole="button"
                style={[styles.btn, { backgroundColor: withAlpha(WHITE, 0.1) }]}>
                <Text style={styles.btnText}>Annuler</Text>
              </HapticPressable>
              <HapticPressable
                onPress={() => void act('load', { block: confirm })}
                accessibilityRole="button"
                style={[styles.btn, { backgroundColor: c.danger }]}>
                <Text style={styles.btnText}>Changer</Text>
              </HapticPressable>
            </View>
          </View>
        ) : listing ? (
          <>
            {!clock ? (
              <Text style={styles.text}>
                {timed.length
                  ? 'Choisis le timer à lancer sur la TV.'
                  : 'Aucun bloc chronométré dans cette séance : crée un chrono depuis la télécommande.'}
              </Text>
            ) : null}
            {timed.length || custom ? (
              <View style={styles.list} accessibilityRole="radiogroup">
                {custom ? (
                  <Choice on name={custom.name || 'Chrono'} sub={customSummary(custom.plan)} first />
                ) : null}
                {timed.map((b, i) => (
                  <Choice
                    key={b.id}
                    on={b.id === loaded?.id}
                    name={names.get(b.id) ?? b.title}
                    sub={timerSummary(b)}
                    first={!custom && i === 0}
                    busy={busy === 'load:' + b.id}
                    disabled={!!busy}
                    onPress={() => pick(b.id)}
                  />
                ))}
              </View>
            ) : null}
            {clock ? (
              <HapticPressable
                onPress={() => setPicking(false)}
                accessibilityRole="button"
                style={[styles.btn, styles.back, { borderColor: LINE }]}>
                <Text style={styles.btnText}>Retour au chrono</Text>
              </HapticPressable>
            ) : null}
          </>
        ) : clock ? (
          <TvTimerPanel
            tone="dark"
            clock={clock}
            title={title}
            link={
              canChange
                ? { label: 'Changer', icon: ArrowLeftRight, a11y: 'Changer de timer', onPress: () => setPicking(true) }
                : null
            }
            busy={busy}
            onAction={(a) => void act(a, a === 'seg' ? { seg: clock.segIndex + 1 } : {})}
          />
        ) : null}

        {admin && remote && !confirm ? (
          <View style={styles.looks}>
            <Text style={styles.section}>TIMER SUR LA TV</Text>
            <View style={styles.row} accessibilityRole="radiogroup">
              {(['side', 'top'] as const).map((mode) => {
                const on = mode === look;
                return (
                  <HapticPressable
                    key={mode}
                    onPress={() => void setLook(mode)}
                    disabled={!!busy}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityHint="Style du timer sur la TV, pour tous les écrans de la box"
                    style={[
                      styles.btn,
                      styles.look,
                      on ? { borderColor: c.accent, backgroundColor: withAlpha(c.accent, 0.14) } : { borderColor: LINE },
                    ]}>
                    {busy === 'look:' + mode ? (
                      <ActivityIndicator size="small" color={WHITE} />
                    ) : (
                      <AppIcon icon={mode === 'side' ? PanelRight : PanelTop} size={15} color={on ? c.accent : MUTED} />
                    )}
                    <Text style={[styles.lookText, { color: on ? WHITE : MUTED }]} numberOfLines={1}>
                      {mode === 'side' ? 'En colonne' : 'Classique'}
                    </Text>
                  </HapticPressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Un timer de la liste : pastille cochée pour celui chargé, comme le choix de l'écran dans les réglages. */
function Choice({
  on,
  name,
  sub,
  first,
  busy,
  disabled,
  onPress,
}: {
  on: boolean;
  name: string;
  sub: string;
  first?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const c = useBrand();
  return (
    <HapticPressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${name}, ${sub}`}
      style={[styles.choice, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE }]}>
      <View style={[styles.radio, { borderColor: on ? c.accent : withAlpha(WHITE, 0.35), borderWidth: on ? 6 : 2 }]} />
      <View style={styles.flex}>
        <Text style={styles.choiceName} numberOfLines={1}>
          {name}
        </Text>
        {sub ? (
          <Text style={styles.choiceSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {busy ? <ActivityIndicator size="small" color={WHITE} /> : null}
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  column: {
    position: 'absolute',
    width: BOARD_TIMER_W,
    paddingTop: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: PANEL_BG,
  },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
  section: { color: MUTED, fontFamily: font.semibold, fontSize: 11, fontWeight: FontWeight.SEMI_BOLD, letterSpacing: 0.8 },
  close: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center', marginRight: -6 },
  body: { gap: 12, paddingTop: 4, paddingBottom: 12 },
  wait: { marginVertical: 24 },
  text: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  list: { borderWidth: 1, borderColor: LINE, borderRadius: 12, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 12 },
  radio: { width: 18, height: 18, borderRadius: 9 },
  choiceName: { color: WHITE, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  choiceSub: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XS },
  confirm: { gap: 6 },
  confirmTitle: { color: WHITE, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  back: { flex: 0, borderWidth: 1 },
  btnText: { color: WHITE, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  looks: { gap: 4, paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: LINE },
  look: { height: 40, borderWidth: 1, paddingHorizontal: 6 },
  lookText: { fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM },
});
