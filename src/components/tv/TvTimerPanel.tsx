import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { BorderRadius, FontSize, FontWeight, Spacing, font, withAlpha } from '@/lib/theme';
import type { TvClock } from '@/lib/tv';
import { useBrand } from '@/providers/BoxProvider';

const DIGIT = 'BarlowCondensed_700Bold';
const WHITE = '#FFFFFF';

export type TvPanelAction = 'start' | 'pause' | 'reset' | 'seg';

/**
 * Timer de l'écran TV, le même dans la télécommande (étape affichée) et dans le tableau : le timer chargé et un lien
 * (Modifier, + Chrono, Changer), le temps à l'heure du serveur, puis remise à zéro, phase suivante et GO / pause.
 * En sombre dans le tableau, avec des boutons un peu plus petits pour tenir dans sa colonne.
 */
export function TvTimerPanel({
  clock,
  title,
  link,
  busy,
  onAction,
  tone = 'light',
}: {
  clock: TvClock;
  /** « WOD · AMRAP 14' », « Échauffement · Minuteur 08:00 »… */
  title: string;
  /** Lien à droite du titre. */
  link?: { label: string; icon: typeof Play; a11y: string; onPress: () => void } | null;
  /** Action en cours : « timer:start », « timer:pause », « timer:reset », « timer:seg »… */
  busy: string | null;
  onAction: (action: TvPanelAction) => void;
  tone?: 'light' | 'dark';
}) {
  const c = useBrand();
  const dark = tone === 'dark';
  const p = dark
    ? {
        text: WHITE,
        muted: withAlpha(WHITE, 0.6),
        link: c.accent,
        btn: withAlpha(WHITE, 0.08),
        border: withAlpha(WHITE, 0.16),
        track: withAlpha(WHITE, 0.12),
        countdown: c.accent,
        rest: '#22C55E',
      }
    : {
        text: c.text,
        muted: c.muted,
        link: c.link,
        btn: c.surface,
        border: c.border,
        track: withAlpha(c.text, 0.1),
        countdown: c.link,
        rest: '#16A34A',
      };
  const size = dark ? styles.small : styles.big;

  const counting = clock.countdown != null;
  const canSkip = clock.started && !clock.done && (clock.segIndex < clock.segCount - 1 || clock.open);
  const status = clock.done
    ? 'Terminé'
    : counting
      ? 'Décompte sur la TV'
      : [
          clock.running ? 'En cours' : clock.started ? 'En pause' : 'Prêt',
          clock.segCount > 1 ? clock.sub : '',
          clock.next ? `ensuite ${clock.next}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
  const goBusy = busy === 'timer:start' || busy === 'timer:pause';

  const round = (icon: typeof Play, label: string, action: TvPanelAction) => (
    <HapticPressable
      onPress={() => onAction(action)}
      disabled={!!busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.round,
        size,
        { backgroundColor: p.btn, borderColor: p.border, opacity: busy && busy !== 'timer:' + action ? 0.5 : 1 },
      ]}>
      {busy === 'timer:' + action ? (
        <ActivityIndicator color={p.text} />
      ) : (
        <AppIcon icon={icon} size={20} color={p.text} />
      )}
    </HapticPressable>
  );

  return (
    <View style={[styles.panel, dark ? styles.flat : { backgroundColor: c.raised }]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: p.muted }]} numberOfLines={1}>
          {title}
        </Text>
        {link ? (
          <HapticPressable
            onPress={link.onPress}
            disabled={!!busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={link.a11y}
            style={styles.link}>
            <AppIcon icon={link.icon} size={14} color={p.link} />
            <Text style={[styles.linkText, { color: p.link }]}>{link.label}</Text>
          </HapticPressable>
        ) : null}
      </View>

      <View>
        <Text style={[styles.label, { color: clock.rest ? p.rest : p.muted }]} numberOfLines={1}>
          {counting ? 'PRÊTS ?' : clock.label}
        </Text>
        <Text
          style={[
            styles.time,
            dark && styles.timeSmall,
            { color: counting ? p.countdown : clock.rest ? p.rest : p.text },
          ]}
          accessibilityLiveRegion="polite">
          {counting ? String(clock.countdown) : clock.shown}
        </Text>
      </View>
      <Text style={[styles.status, { color: p.muted }]} numberOfLines={2}>
        {status}
      </Text>

      <View style={styles.controls}>
        {clock.started && !clock.done ? round(RotateCcw, 'Remettre à zéro', 'reset') : null}
        {canSkip
          ? round(SkipForward, clock.segIndex < clock.segCount - 1 ? 'Phase suivante' : 'Terminer', 'seg')
          : null}
        {!clock.done ? (
          <HapticPressable
            onPress={() => onAction(clock.running ? 'pause' : 'start')}
            disabled={!!busy}
            accessibilityRole="button"
            style={[styles.go, size, { backgroundColor: c.accent, opacity: busy && !goBusy ? 0.7 : 1 }]}>
            {goBusy ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <>
                <AppIcon icon={clock.running ? Pause : Play} size={20} color={c.onAccent} />
                <Text
                  style={[styles.goText, { color: c.onAccent }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}>
                  {clock.running ? 'PAUSE' : clock.started ? 'REPRENDRE' : 'GO'}
                </Text>
              </>
            )}
          </HapticPressable>
        ) : (
          <HapticPressable
            onPress={() => onAction('reset')}
            disabled={!!busy}
            accessibilityRole="button"
            style={[styles.go, size, styles.again, { backgroundColor: p.btn, borderColor: p.border }]}>
            {busy === 'timer:reset' ? (
              <ActivityIndicator color={p.text} />
            ) : (
              <>
                <AppIcon icon={RotateCcw} size={20} color={p.text} />
                <Text
                  style={[styles.goText, { color: p.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}>
                  RECOMMENCER
                </Text>
              </>
            )}
          </HapticPressable>
        )}
      </View>

      {clock.started && clock.progress >= 0 ? (
        <View style={[styles.track, { backgroundColor: p.track }]}>
          <View style={[styles.fill, { backgroundColor: c.accent, width: `${Math.round(clock.progress * 100)}%` }]} />
        </View>
      ) : null}
      {!clock.started ? (
        <Text style={[styles.hint, { color: p.muted }]}>GO lance un décompte de 10 s sur la TV.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: BorderRadius.L, padding: Spacing.S, gap: Spacing.XS },
  flat: { padding: 0 },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S },
  title: { flex: 1, fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  link: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  linkText: { fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  label: {
    fontFamily: font.semibold,
    fontSize: 11,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.8,
  },
  time: { fontFamily: DIGIT, fontSize: 60, lineHeight: 66, fontVariant: ['tabular-nums'] },
  timeSmall: { fontSize: 54, lineHeight: 60 },
  status: { fontFamily: font.regular, fontSize: FontSize.XS, marginTop: -2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: Spacing.XS, marginTop: Spacing.XS },
  big: { height: 56, minWidth: 56 },
  small: { height: 48, minWidth: 48 },
  go: {
    flex: 1,
    borderRadius: BorderRadius.L,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.XS,
  },
  again: { borderWidth: 1 },
  goText: { fontFamily: font.bold, fontSize: FontSize.M, fontWeight: FontWeight.EXTRA_BOLD, letterSpacing: 1 },
  round: {
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: Spacing.XXS },
  fill: { height: 6, borderRadius: 3 },
  hint: { fontFamily: font.regular, fontSize: FontSize.XS },
});
