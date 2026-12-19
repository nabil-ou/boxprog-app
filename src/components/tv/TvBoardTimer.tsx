import { PanelRight, PanelTop, Pause, Play, RotateCcw, SkipForward, X } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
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

export const BOARD_TIMER_W = 272;
const WHITE = '#FFFFFF';
const MUTED = withAlpha(WHITE, 0.6);

/**
 * Chrono de l'écran TV depuis le tableau : choisir le timer d'un bloc (ou garder le chrono perso chargé), GO, pause,
 * remise à zéro, phase suivante. Sur la TV, le timer lancé s'affiche dans l'en-tête (Classique) ou dans la colonne de
 * droite, le tableau rétrécissant à côté (En colonne).
 * Les admins y choisissent aussi son style (En colonne ou Classique), comme dans la télécommande : réglage de la box.
 * Dans l'écran tourné du tableau : pas d'alerte système (elle resterait en portrait), la confirmation est dans le panneau.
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
  const { names, loaded, custom, timed, clock } = useTvTimer(remote, offset);
  const [busy, setBusy] = useState<string | null>(null);
  // Timer d'un autre bloc touché pendant que le chrono tourne : on demande avant de l'arrêter.
  const [confirm, setConfirm] = useState<string | null>(null);

  const act = async (action: TvTimerAction, opts: { block?: string; seg?: number } = {}) => {
    if (busy) return;
    setBusy(action === 'load' ? 'load:' + opts.block : action);
    setConfirm(null);
    try {
      const t0 = Date.now();
      onTimer(await timerAction(screenId, action, opts), t0);
    } catch (e) {
      onError(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  // Style du timer sur la TV (slides, accueil, tableau), comme Écran TV › Apparence du site.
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
    if (blockId === loaded?.id) return;
    if (clock?.started && !clock.done) setConfirm(blockId);
    else void act('load', { block: blockId });
  };

  const sub = !clock
    ? ''
    : clock.done
      ? 'Terminé'
      : clock.countdown != null
        ? 'Décompte sur la TV'
        : [
            clock.running ? 'En cours' : clock.started ? 'En pause' : 'Prêt',
            clock.segCount > 1 ? clock.sub : '',
            clock.next ? `Ensuite · ${clock.next}` : '',
          ]
            .filter(Boolean)
            .join(' · ');

  return (
    <View style={[styles.panel, style]}>
      <View style={styles.head}>
        <Text style={styles.title}>Chrono</Text>
        <HapticPressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Fermer le chrono">
          <AppIcon icon={X} size={18} color={MUTED} />
        </HapticPressable>
      </View>

      {admin && remote ? (
        <View style={styles.row} accessibilityRole="radiogroup">
          <Text style={styles.lookLabel}>Affichage</Text>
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
                style={[styles.chip, styles.lookChip, on ? { backgroundColor: c.accent, borderColor: c.accent } : null]}>
                {busy === 'look:' + mode ? (
                  <ActivityIndicator size="small" color={on ? c.onAccent : WHITE} />
                ) : (
                  <AppIcon icon={mode === 'side' ? PanelRight : PanelTop} size={14} color={on ? c.onAccent : WHITE} />
                )}
                <Text style={[styles.chipText, { color: on ? c.onAccent : WHITE }]} numberOfLines={1}>
                  {mode === 'side' ? 'En colonne' : 'Classique'}
                </Text>
              </HapticPressable>
            );
          })}
        </View>
      ) : null}

      {timed.length || custom ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {timed.map((b) => {
            const on = b.id === loaded?.id;
            return (
              <HapticPressable
                key={b.id}
                onPress={() => pick(b.id)}
                disabled={!!busy}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.chip, on ? { backgroundColor: c.accent, borderColor: c.accent } : null]}>
                {busy === 'load:' + b.id ? <ActivityIndicator size="small" color={WHITE} /> : null}
                <Text style={[styles.chipText, { color: on ? c.onAccent : WHITE }]} numberOfLines={1}>
                  {names.get(b.id)}
                  {timerSummary(b) ? ` · ${timerSummary(b)}` : ''}
                </Text>
              </HapticPressable>
            );
          })}
          {custom ? (
            <View style={[styles.chip, { backgroundColor: c.accent, borderColor: c.accent }]}>
              <Text style={[styles.chipText, { color: c.onAccent }]} numberOfLines={1}>
                {custom.name || 'Chrono'} · {customSummary(custom.plan)}
              </Text>
            </View>
          ) : null}
        </ScrollView>
      ) : null}

      {!remote ? (
        <ActivityIndicator color={WHITE} style={styles.wait} />
      ) : !clock ? (
        <Text style={styles.empty}>
          {timed.length
            ? 'Choisis le timer à lancer sur la TV.'
            : 'Aucun bloc chronométré dans cette séance : crée un chrono depuis la télécommande.'}
        </Text>
      ) : (
        <>
          <View style={styles.clock}>
            <Text style={[styles.label, { color: clock.rest ? c.accent : MUTED }]} numberOfLines={1}>
              {clock.countdown != null ? 'PRÊTS ?' : clock.label}
            </Text>
            <Text style={[styles.time, { color: clock.countdown != null || clock.rest ? c.accent : WHITE }]}>
              {clock.countdown != null ? String(clock.countdown) : clock.shown}
            </Text>
            <Text style={styles.sub} numberOfLines={1}>
              {sub}
            </Text>
          </View>

          {confirm ? (
            <View style={styles.confirm}>
              <Text style={styles.confirmText}>Arrêter le timer en cours et le remettre à zéro ?</Text>
              <View style={styles.row}>
                <HapticPressable
                  onPress={() => setConfirm(null)}
                  accessibilityRole="button"
                  style={[styles.btn, styles.flex, { backgroundColor: withAlpha(WHITE, 0.1) }]}>
                  <Text style={styles.btnText}>Garder</Text>
                </HapticPressable>
                <HapticPressable
                  onPress={() => void act('load', { block: confirm })}
                  accessibilityRole="button"
                  style={[styles.btn, styles.flex, { backgroundColor: c.danger }]}>
                  <Text style={styles.btnText}>Changer</Text>
                </HapticPressable>
              </View>
            </View>
          ) : (
            <View style={styles.row}>
              {!clock.done ? (
                <HapticPressable
                  onPress={() => void act(clock.running ? 'pause' : 'start')}
                  disabled={!!busy}
                  accessibilityRole="button"
                  style={[styles.btn, styles.flex, { backgroundColor: c.accent, opacity: busy ? 0.7 : 1 }]}>
                  {busy === 'start' || busy === 'pause' ? (
                    <ActivityIndicator color={c.onAccent} />
                  ) : (
                    <>
                      <AppIcon icon={clock.running ? Pause : Play} size={18} color={c.onAccent} />
                      <Text style={[styles.goText, { color: c.onAccent }]}>
                        {clock.running ? 'PAUSE' : clock.started ? 'REPRENDRE' : 'GO'}
                      </Text>
                    </>
                  )}
                </HapticPressable>
              ) : null}
              {clock.started ? (
                <RoundBtn
                  icon={RotateCcw}
                  label="Remettre à zéro"
                  busy={busy === 'reset'}
                  disabled={!!busy}
                  onPress={() => void act('reset')}
                />
              ) : null}
              {clock.started && !clock.done && (clock.segIndex < clock.segCount - 1 || clock.open) ? (
                <RoundBtn
                  icon={SkipForward}
                  label={clock.segIndex < clock.segCount - 1 ? 'Phase suivante' : 'Terminer'}
                  busy={busy === 'seg'}
                  disabled={!!busy}
                  onPress={() => void act('seg', { seg: clock.segIndex + 1 })}
                />
              ) : null}
            </View>
          )}
          {!clock.started && !confirm ? (
            <Text style={styles.hint}>
              {look === 'top'
                ? 'GO : décompte de 10 s, puis le chrono s’affiche en haut de la TV.'
                : 'GO : décompte de 10 s, puis le chrono prend la droite de la TV.'}
            </Text>
          ) : null}
        </>
      )}
    </View>
  );
}

function RoundBtn({
  icon,
  label,
  onPress,
  busy,
  disabled,
}: {
  icon: typeof Play;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <HapticPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.btn, styles.round, { opacity: disabled && !busy ? 0.4 : 1 }]}>
      {busy ? <ActivityIndicator color={WHITE} /> : <AppIcon icon={icon} size={18} color={WHITE} />}
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    width: BOARD_TIMER_W,
    padding: 12,
    gap: 8,
    borderRadius: 16,
    backgroundColor: '#262B34',
    borderWidth: 1,
    borderColor: withAlpha(WHITE, 0.12),
  },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: WHITE, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  chips: { gap: 6 },
  chip: {
    height: 30,
    maxWidth: 200,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: withAlpha(WHITE, 0.3),
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM },
  lookLabel: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XS },
  lookChip: { flex: 1, maxWidth: undefined, justifyContent: 'center', paddingHorizontal: 6 },
  wait: { marginVertical: 16 },
  empty: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 17 },
  clock: { alignItems: 'center' },
  label: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 1,
  },
  time: {
    fontFamily: font.bold,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: FontWeight.EXTRA_BOLD,
    fontVariant: ['tabular-nums'],
  },
  sub: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XS },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  round: { width: 44, backgroundColor: withAlpha(WHITE, 0.12) },
  goText: { fontFamily: font.bold, fontSize: FontSize.S, fontWeight: FontWeight.EXTRA_BOLD, letterSpacing: 1 },
  btnText: { color: WHITE, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  confirm: { gap: 8 },
  confirmText: { color: WHITE, fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM },
  hint: { color: MUTED, fontFamily: font.regular, fontSize: FontSize.XXS, textAlign: 'center' },
});
