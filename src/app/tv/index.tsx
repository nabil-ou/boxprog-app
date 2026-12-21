import { router, useLocalSearchParams } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImageIcon,
  Pause,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Timer,
  Tv,
  UserCheck,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { SessionRosterSheet } from '@/components/booking/SessionRosterSheet';
import { TvChronoSheet } from '@/components/tv/TvChronoSheet';
import { TvPairForm } from '@/components/tv/TvPairForm';
import { TvSettingsSheet } from '@/components/tv/TvSettingsSheet';
import { TvTimerPanel, type TvPanelAction } from '@/components/tv/TvTimerPanel';
import { useTvTimer } from '@/components/tv/useTvTimer';
import type { Session } from '@/lib/booking';
import { isAdmin, isStaff } from '@/lib/coaching';
import { longDate } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  font,
  kindColor,
  primaryWash,
  softShadow,
  tint,
} from '@/lib/theme';
import {
  customTimer,
  joinScreenChannel,
  listScreens,
  loadRemote,
  renameScreen,
  setImage,
  setPanels,
  setSlideTimer,
  showOnScreen,
  timerAction,
  timerSummary,
  tvImageUrl,
  unpairScreen,
  whiteboardAction,
  type TvBlock,
  type TvMixBlock,
  type TvPaired,
  type TvPanels,
  type TvScreen,
  type TvSlideTimer,
  type TvTimerAction,
} from '@/lib/tv';
import { clearTvShortcut, setTvShortcut } from '@/lib/tvShortcut';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';
const LIVE = '#EF4444';
/** Hauteur des boutons de la barre du bas. */
const BAR_BTN = 56;

function parseSession(raw: string | string[] | undefined): Session | null {
  if (typeof raw !== 'string') return null;
  try {
    const s = JSON.parse(raw) as Session;
    return s && typeof s.id === 'string' && typeof s.day === 'string' ? s : null;
  } catch {
    return null;
  }
}

/** L'écran qui affiche déjà ce cours, sinon le premier. */
function pickScreen(list: TvScreen[], session: Session | null): string | null {
  const here = session && list.find((s) => s.slot_id === session.id && s.day === session.day);
  return (here || list[0])?.id ?? null;
}

const hm = (t: string) => t.slice(0, 5);

/** Une étape du cours : l'accueil, puis un bloc par slide. */
interface Step {
  id: string | null;
  name: string;
  sub: string;
  color: string;
  block: TvBlock | null;
}

interface Toggle {
  key: string;
  label: string;
  on: boolean;
  busy: boolean;
  onPress: () => void;
  thumb?: string;
}

/**
 * Télécommande de l'écran TV de la salle, en déroulé : le cours est une suite d'étapes (l'accueil puis un bloc par
 * slide). L'étape affichée s'ouvre avec ses réglages et son timer ; « Suivant » affiche la suivante (et charge son
 * timer s'il n'est pas lancé, comme le fait le serveur). Les écrans et le style du timer sont dans les réglages.
 * Ouverte depuis la fiche Appel du Planning (paramètre `session`) ; l'appel reste celui de la fiche.
 */
export default function TvRemoteScreen() {
  const c = useBrand();
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const staff = isStaff(box.my_role);
  const admin = isAdmin(box.my_role);
  const params = useLocalSearchParams<{ session?: string }>();
  const session = useMemo(() => parseSession(params.session), [params.session]);

  // undefined : chargement.
  const [screens, setScreens] = useState<TvScreen[] | undefined>(undefined);
  const [listError, setListError] = useState<string | null>(null);
  const [screenId, setScreenId] = useState<string | null>(null);
  const [remote, setRemote] = useState<TvPaired | null>(null);
  // Heure du serveur - heure du téléphone (ms) : le timer est daté par le serveur.
  const [offset, setOffset] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [roster, setRoster] = useState(false);
  const [settings, setSettings] = useState(false);
  // Feuille du chrono perso : en créer un, ou modifier celui qui est chargé.
  const [chrono, setChrono] = useState<'new' | 'edit' | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!staff) router.back();
  }, [staff]);

  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const loadList = useCallback(async () => {
    try {
      const list = await listScreens(box.id);
      setScreens(list);
      setListError(null);
      setScreenId((cur) => (cur && list.some((s) => s.id === cur) ? cur : pickScreen(list, sessionRef.current)));
    } catch (e) {
      setListError(errMsg(e));
      setScreens((s) => s ?? []);
    }
  }, [box.id]);

  useEffect(() => {
    if (staff) void loadList();
  }, [staff, loadList]);

  // Relecture de l'écran choisi : une à la fois, la dernière demande gagne.
  const idRef = useRef<string | null>(null);
  const loading = useRef(false);
  const again = useRef(false);
  const reload = useCallback(async () => {
    const id = idRef.current;
    if (!id) return;
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    try {
      const t0 = Date.now();
      const data = await loadRemote(id);
      const t1 = Date.now();
      if (idRef.current === id) {
        setRemote(data);
        setOffset(data.now - (t0 + t1) / 2);
      }
    } catch {
      // Écran déconnecté ailleurs (site, autre coach) : la liste dira lequel reste.
      if (idRef.current === id) void loadList();
    } finally {
      loading.current = false;
      if (again.current) {
        again.current = false;
        void reload();
      }
    }
  }, [loadList]);

  // Abonnement au canal de l'écran (même ping que la TV) + relecture de secours toutes les 20 s.
  useEffect(() => {
    idRef.current = screenId;
    setRemote(null);
    if (!screenId) return;
    void reload();
    // Canal partagé avec le tableau blanc (même écran).
    const ch = joinScreenChannel(screenId, () => void reload());
    const poll = setInterval(() => {
      void reload();
      void loadList();
    }, 20_000);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void reload();
    });
    return () => {
      clearInterval(poll);
      app.remove();
      ch.leave();
    };
  }, [screenId, reload, loadList]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadList(), reload()]);
    setRefreshing(false);
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Écran TV', errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  /** Réponse complète d'un RPC tv_* : l'écran et l'heure du serveur, si c'est toujours lui qu'on pilote. */
  const apply = (id: string, data: TvPaired, t0: number, t1: number) => {
    if (idRef.current !== id) return;
    setRemote(data);
    setOffset(data.now - (t0 + t1) / 2);
  };

  const screen = screens?.find((s) => s.id === screenId) ?? null;
  const shown = remote?.session ?? null;
  const onThis = !!shown && (!session || (shown.slot_id === session.id && shown.day === session.day));
  // Raccourci « Sur la TV » dans le reste de l'app : retenu tant qu'un écran de la box affiche ce cours.
  useEffect(() => {
    if (!session || screens === undefined) return;
    const onTv = onThis || screens.some((s) => s.slot_id === session.id && s.day === session.day);
    if (onTv) setTvShortcut({ boxId: box.id, session });
    else clearTvShortcut(session);
  }, [session, screens, onThis, box.id]);

  // Le cours piloté : celui de la fiche Appel, sinon celui que la TV affiche.
  const target = session ? { slot: session.id, day: session.day } : shown ? { slot: shown.slot_id, day: shown.day } : null;

  const show = (id: string, blockId: string | null, key = 'show:' + (blockId ?? 'home')) =>
    run(key, async () => {
      if (!target) return;
      const t0 = Date.now();
      const data = await showOnScreen(id, target.slot, target.day, blockId);
      apply(id, data, t0, Date.now());
      void loadList();
    });

  const timer = (action: TvTimerAction, opts: { block?: string; seg?: number } = {}) =>
    run('timer:' + action, async () => {
      if (!screenId) return;
      const t0 = Date.now();
      const r = await timerAction(screenId, action, opts);
      const t1 = Date.now();
      setRemote((cur) => (cur ? { ...cur, timer: r.timer } : cur));
      setOffset(r.now - (t0 + t1) / 2);
    });

  const paired = async (id: string) => {
    await loadList();
    setScreenId(id);
    // Écran neuf : rien n'y est affiché, on y met tout de suite le cours de la fiche.
    if (session) await show(id, null, 'pair');
  };

  const unpair = (s: TvScreen) => {
    Alert.alert(
      `Déconnecter « ${s.name} » ?`,
      'La TV revient à l’écran de code. Il faudra la réappairer pour l’utiliser.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnecter',
          style: 'destructive',
          onPress: () =>
            void run('unpair:' + s.id, async () => {
              await unpairScreen(s.id);
              if (s.id === idRef.current) setScreenId(null);
              await loadList();
            }),
        },
      ],
    );
  };

  const rename = async (s: TvScreen, name: string) => {
    let saved = false;
    await run('rename:' + s.id, async () => {
      const next = await renameScreen(s.id, name);
      setScreens((list) => list?.map((x) => (x.id === s.id ? { ...x, name: next } : x)));
      setRemote((cur) => (cur && cur.id === s.id ? { ...cur, name: next } : cur));
      saved = true;
    });
    return saved;
  };

  // ── Timer ──
  const { names, loaded, custom, clock, title: timerTitle } = useTvTimer(remote, offset);

  const createChrono = async (name: string, chronoPlan: TvMixBlock[]) => {
    if (!screenId) return;
    const t0 = Date.now();
    const r = await customTimer(screenId, name, chronoPlan);
    const t1 = Date.now();
    setRemote((cur) => (cur ? { ...cur, timer: r.timer } : cur));
    setOffset(r.now - (t0 + t1) / 2);
  };

  const loadTimer = (blockId: string) => {
    if (blockId === loaded?.id) return;
    if (clock?.started && !clock.done) {
      Alert.alert('Changer de timer ?', 'Le timer en cours sera arrêté et remis à zéro.', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Changer', style: 'destructive', onPress: () => void timer('load', { block: blockId }) },
      ]);
      return;
    }
    void timer('load', { block: blockId });
  };

  const panelAction = (a: TvPanelAction) => {
    if (a === 'seg') void timer('seg', { seg: (clock?.segIndex ?? 0) + 1 });
    else void timer(a);
  };

  // Style du timer sur la TV (slides des blocs et accueil) : réglage de la box (Apparence du site), réservé aux admins.
  const slideTimer: TvSlideTimer = remote?.box.tv?.slide_timer === 'top' ? 'top' : 'side';
  const setLook = (mode: TvSlideTimer) => {
    if (mode === slideTimer) return;
    void run('look:' + mode, async () => {
      const saved = await setSlideTimer(box.id, mode);
      setRemote((cur) => (cur ? { ...cur, box: { ...cur.box, tv: { ...cur.box.tv, slide_timer: saved } } } : cur));
    });
  };

  // ── Panneaux Inscrits et Leaderboard, pour toutes les slides (masqués : le reste de la TV prend la place) ──
  const panels: TvPanels = remote?.panels ?? { roster: true, board: true };
  const togglePanel = (k: keyof TvPanels) =>
    run('panel:' + k, async () => {
      if (!screenId) return;
      const id = screenId;
      const t0 = Date.now();
      const data = await setPanels(id, { [k]: !panels[k] });
      apply(id, data, t0, Date.now());
    });

  // ── Image du bloc affiché (ajoutée dans l'éditeur du site) : à la place de son texte, éteinte au changement de slide ──
  const imageOn = !!remote?.show_image;
  const toggleImage = () =>
    run('image', async () => {
      if (!screenId) return;
      const id = screenId;
      const t0 = Date.now();
      const data = await setImage(id, !imageOn);
      apply(id, data, t0, Date.now());
    });

  // ── Tableau blanc : à la place de la slide ; choisir une étape (ou « Revenir à ») le quitte ──
  const boardOn = !!remote?.whiteboard?.on;
  const openBoard = () =>
    run('show:board', async () => {
      if (!screenId) return;
      const id = screenId;
      if (!boardOn) {
        const t0 = Date.now();
        const data = await whiteboardAction(id, 'show');
        apply(id, data, t0, Date.now());
      }
      // « screen » est réservé par React Navigation (navigation imbriquée) : il serait retiré des params.
      router.push({ pathname: '/tv/tableau', params: { tv: id } });
    });

  // ── Étapes : l'accueil puis une slide par bloc ──
  const homeSub = [panels.roster && 'inscrits', 'programme', panels.board && 'leaderboard'].filter(Boolean).join(' · ');
  const steps: Step[] = [
    { id: null, name: 'Accueil', sub: homeSub.charAt(0).toUpperCase() + homeSub.slice(1), color: c.link, block: null },
    ...(remote?.blocks ?? []).map((b) => {
      const name = names.get(b.id) ?? b.title;
      return {
        id: b.id,
        name,
        // Le type n'est rappelé que s'il n'est pas déjà le titre (« Gymnastique · EMOM 10' » → « EMOM 10' »).
        sub: [b.kind !== name ? b.kind : '', timerSummary(b)].filter(Boolean).join(' · '),
        color: kindColor(b.kind, box.kind_colors),
        block: b,
      };
    }),
  ];
  const at = Math.max(0, steps.findIndex((s) => s.id === (remote?.view ?? null)));
  const live = steps[at];
  const go = (i: number) => {
    if (screenId && steps[i]) void show(screenId, steps[i].id);
  };

  // Où vit le timer : un chrono perso suit toutes les étapes (le serveur le garde d'une slide à l'autre), le timer
  // d'un bloc s'affiche dans son étape. Lancé ailleurs, un bandeau le garde à portée de main.
  const liveBlock = live.block;
  const liveTimed = !!liveBlock?.timer_format;
  const timerHere = !!clock && (!!custom || (!!loaded && loaded.id === live.id));
  const loadedName = loaded ? (names.get(loaded.id) ?? loaded.title) : '';
  const elsewhere = !custom && !!loaded && !!clock && loaded.id !== live.id && clock.started && !clock.done;
  const otherTimer = !clock || !loaded
    ? ''
    : clock.done
      ? `Le timer de « ${loadedName} » est terminé.`
      : clock.running
        ? `Le timer de « ${loadedName} » tourne encore.`
        : clock.started
          ? `Le timer de « ${loadedName} » est en pause.`
          : '';

  // Réglages de l'étape affichée : seulement ceux qui la concernent.
  const toggles: Toggle[] = [];
  if (live.id === null) {
    toggles.push(
      { key: 'roster', label: 'Inscrits', on: panels.roster, busy: busy === 'panel:roster', onPress: () => void togglePanel('roster') },
      { key: 'board', label: 'Leaderboard', on: panels.board, busy: busy === 'panel:board', onPress: () => void togglePanel('board') },
    );
  } else {
    if (liveBlock?.score_type) {
      toggles.push({ key: 'board', label: 'Leaderboard', on: panels.board, busy: busy === 'panel:board', onPress: () => void togglePanel('board') });
    }
    if (liveBlock?.tv_image) {
      toggles.push({ key: 'image', label: 'Image', on: imageOn, busy: busy === 'image', onPress: () => void toggleImage(), thumb: tvImageUrl(liveBlock.tv_image) });
    }
  }

  const present = remote?.roster.filter((p) => p.attendance === 'present').length ?? 0;
  const enrolled = remote?.roster.filter((p) => p.attendance !== 'absent').length ?? 0;

  const headTitle = session
    ? `${session.type} · ${session.start} – ${session.end}`
    : shown
      ? `${shown.title} · ${hm(shown.start_time)} – ${hm(shown.end_time)}`
      : 'Écran TV';
  const headDay = session?.day ?? shown?.day ?? null;

  const hasScreens = !!screens?.length;
  const bar = hasScreens && !!remote && onThis;
  const next = steps[at + 1];
  const barSpace = BAR_BTN + Spacing.S * 2 + Math.max(insets.bottom, Spacing.S) + Spacing.L;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader
        title={headTitle}
        subtitle={headDay ? longDate(headDay) : undefined}
        back
        right={
          hasScreens ? (
            <HapticPressable
              onPress={() => setSettings(true)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Réglages de l’écran"
              style={styles.headBtn}>
              <AppIcon icon={SlidersHorizontal} size={22} color={c.onPrimary} />
            </HapticPressable>
          ) : undefined
        }
      />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: bar ? barSpace : pageBottomInset(insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
        // Appairage : le code reste visible au-dessus du clavier (pavé numérique sans touche OK : on le ferme en glissant).
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.muted} />}>
        {/* L'écran piloté (ouvre les réglages) et l'appel du cours. */}
        {hasScreens || session ? (
          <View style={styles.pills}>
            {screen ? (
              <HapticPressable
                onPress={() => setSettings(true)}
                accessibilityRole="button"
                accessibilityLabel={`Écran ${screen.name}, ${screen.online ? 'en ligne' : 'hors ligne'}. Changer d’écran`}
                style={[styles.pill, styles.screenPill, { backgroundColor: c.surface, borderColor: c.border }]}>
                <View style={[styles.dot, { backgroundColor: screen.online ? SUCCESS : c.muted }]} />
                <Text style={[styles.pillText, styles.pillStrong, { color: c.text }]} numberOfLines={1}>
                  {screen.name}
                </Text>
                <AppIcon icon={ChevronDown} size={16} color={c.muted} />
              </HapticPressable>
            ) : null}
            {session ? (
              <HapticPressable
                onPress={() => setRoster(true)}
                accessibilityRole="button"
                style={[styles.pill, styles.rollPill, { backgroundColor: c.surface, borderColor: c.border }]}>
                <AppIcon icon={UserCheck} size={18} color={c.link} />
                <Text style={[styles.pillText, styles.pillStrong, { color: c.text }]}>Appel</Text>
                <Text style={[styles.pillText, styles.rollCount, { color: c.muted }]} numberOfLines={1}>
                  {remote && onThis ? `${present} / ${enrolled} présent${present > 1 ? 's' : ''}` : 'Présents, absents'}
                </Text>
              </HapticPressable>
            ) : null}
          </View>
        ) : null}

        {screens === undefined ? (
          <ActivityIndicator color={c.link} style={styles.spinner} />
        ) : listError ? (
          <EmptyState icon={Tv} title="Écran TV indisponible" body={listError} />
        ) : !screens.length ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Text style={[styles.cardTitle, { color: c.text }]}>Connecter l’écran de la salle</Text>
            <TvPairForm boxId={box.id} onPaired={paired} />
          </View>
        ) : (
          <>
            {screen && !screen.online ? (
              <View style={[styles.banner, { backgroundColor: tint(c.accent, 0.82, c.surface) }]}>
                <Text style={[styles.bannerText, { color: c.text }]}>
                  {screen.name} est hors ligne : vérifie que la page TV est ouverte et connectée à internet.
                </Text>
              </View>
            ) : null}

            {!remote ? (
              <ActivityIndicator color={c.link} style={styles.spinner} />
            ) : !onThis ? (
              <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                <Text style={[styles.cardTitle, { color: c.text }]}>
                  {shown ? 'L’écran affiche un autre cours' : 'Rien n’est affiché'}
                </Text>
                <Text style={[styles.muted, { color: c.muted }]}>
                  {shown
                    ? `${shown.title} · ${hm(shown.start_time)} – ${hm(shown.end_time)}, ${longDate(shown.day)}.`
                    : 'Choisis le cours à afficher sur la TV.'}
                </Text>
                {session && screenId ? (
                  <Button
                    label={`Afficher ce cours sur ${remote.name}`}
                    busy={busy === 'show:home'}
                    onPress={() => void show(screenId, null)}
                  />
                ) : (
                  <Text style={[styles.muted, { color: c.muted }]}>Ouvre une séance dans le Planning puis touche TV.</Text>
                )}
              </View>
            ) : (
              <>
                {shown?.cancelled ? (
                  <View style={[styles.banner, { backgroundColor: tint(c.danger, 0.88, c.surface) }]}>
                    <Text style={[styles.bannerText, { color: c.danger }]}>Ce cours est annulé.</Text>
                  </View>
                ) : null}

                {/* Tableau affiché à la place de l'étape : y revenir, ou continuer à dessiner. */}
                {boardOn ? (
                  <View style={[styles.notice, { backgroundColor: c.surface, borderColor: c.border }]}>
                    <View style={styles.noticeHead}>
                      <AppIcon icon={Pencil} size={18} color={c.link} />
                      <Text style={[styles.noticeText, { color: c.text }]}>
                        Le tableau est affiché sur la TV, à la place de « {live.name} ».
                      </Text>
                    </View>
                    <View style={styles.noticeActions}>
                      <HapticPressable
                        onPress={() => go(at)}
                        disabled={!!busy}
                        accessibilityRole="button"
                        style={[styles.noticeBtn, { backgroundColor: c.surface, borderColor: c.border }]}>
                        {busy === 'show:' + (live.id ?? 'home') ? (
                          <ActivityIndicator color={c.text} />
                        ) : (
                          <Text style={[styles.noticeBtnText, { color: c.text }]} numberOfLines={1}>
                            Revenir à {live.name}
                          </Text>
                        )}
                      </HapticPressable>
                      <HapticPressable
                        onPress={openBoard}
                        disabled={!!busy}
                        accessibilityRole="button"
                        style={[styles.noticeBtn, { backgroundColor: c.primary, borderColor: c.primary }]}>
                        <AppIcon icon={Pencil} size={16} color={c.accent} />
                        <Text style={[styles.noticeBtnText, { color: c.onPrimary }]}>Dessiner</Text>
                      </HapticPressable>
                    </View>
                  </View>
                ) : null}

                {/* Timer d'un bloc lancé pendant qu'on montre une autre étape : toujours à portée de main. */}
                {elsewhere && clock ? (
                  <View style={[styles.runBanner, { backgroundColor: tint(c.accent, 0.84, c.surface) }]}>
                    <AppIcon icon={Timer} size={18} color={c.text} />
                    <Text style={[styles.runText, { color: c.text }]} numberOfLines={2}>
                      <Text style={styles.strong}>
                        {loadedName} · {clock.countdown != null ? `prêts ? ${clock.countdown}` : clock.shown}
                      </Text>
                      {clock.running ? ' tourne sur la TV' : ' en pause sur la TV'}
                    </Text>
                    <HapticPressable
                      onPress={() => void timer(clock.running ? 'pause' : 'start')}
                      disabled={!!busy}
                      accessibilityRole="button"
                      accessibilityLabel={clock.running ? 'Mettre le timer en pause' : 'Reprendre le timer'}
                      style={[styles.runBtn, { backgroundColor: c.accent }]}>
                      {busy === 'timer:pause' || busy === 'timer:start' ? (
                        <ActivityIndicator color={c.onAccent} />
                      ) : (
                        <AppIcon icon={clock.running ? Pause : Play} size={18} color={c.onAccent} />
                      )}
                    </HapticPressable>
                  </View>
                ) : null}

                {/* Le déroulé du cours. */}
                <View accessibilityRole="list" accessibilityLabel="Déroulé du cours">
                  {steps.map((s, i) => {
                    const isLive = i === at;
                    const done = i < at;
                    const lastStep = i === steps.length - 1;
                    const key = 'show:' + (s.id ?? 'home');
                    return (
                      <View key={s.id ?? 'home'} style={styles.stepRow}>
                        <View style={styles.rail}>
                          <View
                            style={[
                              styles.railDot,
                              done
                                ? { backgroundColor: c.link, borderWidth: 0 }
                                : isLive
                                  ? { backgroundColor: c.surface, borderWidth: 5, borderColor: c.link }
                                  : { backgroundColor: c.background, borderWidth: 2, borderColor: c.border },
                            ]}>
                            {done ? <AppIcon icon={Check} size={12} color={c.surface} /> : null}
                          </View>
                          {!lastStep ? (
                            <View style={[styles.railLine, { backgroundColor: done ? c.link : c.border }]} />
                          ) : null}
                        </View>

                        {!isLive ? (
                          // Toute la carte affiche l'étape sur la TV.
                          <HapticPressable
                            onPress={() => go(i)}
                            disabled={!!busy}
                            accessibilityRole="button"
                            accessibilityLabel={`Afficher ${s.name} sur la TV`}
                            style={({ pressed }) => [
                              styles.step,
                              {
                                backgroundColor: pressed ? primaryWash(c.primary, c.surface, 0.06) : c.surface,
                                borderColor: pressed ? c.link : c.border,
                              },
                            ]}>
                            <View style={[styles.kindDot, { backgroundColor: s.color }]} />
                            <View style={styles.flex}>
                              <Text style={[styles.stepName, { color: done ? c.muted : c.text }]} numberOfLines={1}>
                                {s.name}
                              </Text>
                              {s.sub ? (
                                <Text style={[styles.stepSub, { color: c.muted }]} numberOfLines={1}>
                                  {s.sub}
                                </Text>
                              ) : null}
                            </View>
                            {s.block?.tv_image ? <AppIcon icon={ImageIcon} size={16} color={c.muted} /> : null}
                            {busy === key ? <ActivityIndicator size="small" color={c.link} /> : null}
                          </HapticPressable>
                        ) : (
                          <View style={[styles.live, softShadow, { backgroundColor: c.surface, borderColor: c.link }]}>
                            <View>
                              <View style={styles.liveTag}>
                                <View style={[styles.dot, { backgroundColor: boardOn ? c.muted : LIVE }]} />
                                <Text style={[styles.liveTagText, { color: boardOn ? c.muted : c.danger }]}>
                                  {boardOn ? 'SOUS LE TABLEAU' : 'SUR LA TV'}
                                </Text>
                              </View>
                              <View style={styles.liveTitle}>
                                <View style={[styles.kindDot, { backgroundColor: s.color }]} />
                                <Text style={[styles.liveName, { color: c.text }]} numberOfLines={2}>
                                  {s.name}
                                </Text>
                              </View>
                              {s.sub ? <Text style={[styles.stepSub, { color: c.muted }]}>{s.sub}</Text> : null}
                            </View>

                            {toggles.length ? (
                              <View style={styles.toggles}>
                                {toggles.map((t) => (
                                  <HapticPressable
                                    key={t.key}
                                    onPress={t.onPress}
                                    disabled={!!busy}
                                    accessibilityRole="switch"
                                    accessibilityState={{ checked: t.on }}
                                    accessibilityLabel={`${t.label} sur la TV`}
                                    style={[
                                      styles.toggle,
                                      t.on
                                        ? { backgroundColor: primaryWash(c.primary, c.surface), borderColor: c.link }
                                        : { backgroundColor: c.surface, borderColor: c.border },
                                    ]}>
                                    {t.busy ? (
                                      <ActivityIndicator size="small" color={c.link} />
                                    ) : t.thumb ? (
                                      <Image
                                        source={{ uri: t.thumb }}
                                        style={[styles.thumb, { backgroundColor: c.primary }]}
                                        resizeMode="contain"
                                        accessibilityIgnoresInvertColors
                                      />
                                    ) : (
                                      <AppIcon icon={t.on ? Eye : EyeOff} size={15} color={t.on ? c.link : c.muted} />
                                    )}
                                    <Text
                                      style={[
                                        styles.toggleText,
                                        { color: t.on ? c.link : c.muted },
                                        !t.on && styles.struck,
                                      ]}>
                                      {t.label}
                                    </Text>
                                  </HapticPressable>
                                ))}
                              </View>
                            ) : null}

                            {timerHere && clock ? (
                              <TvTimerPanel
                                clock={clock}
                                title={timerTitle}
                                link={
                                  custom
                                    ? { label: 'Modifier', icon: Pencil, a11y: 'Modifier le chrono', onPress: () => setChrono('edit') }
                                    : { label: 'Chrono', icon: Plus, a11y: 'Créer un chrono pour la TV', onPress: () => setChrono('new') }
                                }
                                busy={busy}
                                onAction={panelAction}
                              />
                            ) : liveTimed && liveBlock ? (
                              <View style={[styles.other, { backgroundColor: c.raised }]}>
                                {otherTimer ? (
                                  <Text style={[styles.otherText, { color: c.secondary }]}>{otherTimer}</Text>
                                ) : null}
                                <HapticPressable
                                  onPress={() => loadTimer(liveBlock.id)}
                                  disabled={!!busy}
                                  accessibilityRole="button"
                                  style={[styles.otherBtn, { backgroundColor: c.surface, borderColor: c.border }]}>
                                  {busy === 'timer:load' ? (
                                    <ActivityIndicator color={c.link} />
                                  ) : (
                                    <>
                                      <AppIcon icon={Timer} size={16} color={c.link} />
                                      <Text style={[styles.otherBtnText, { color: c.link }]} numberOfLines={1}>
                                        Charger le timer · {timerSummary(liveBlock)}
                                      </Text>
                                    </>
                                  )}
                                </HapticPressable>
                              </View>
                            ) : (
                              <View style={styles.noTimer}>
                                <Text style={[styles.otherText, styles.flex, { color: c.muted }]}>
                                  Pas de timer sur cette étape.
                                </Text>
                                <HapticPressable
                                  onPress={() => setChrono('new')}
                                  disabled={!!busy}
                                  accessibilityRole="button"
                                  accessibilityLabel="Créer un chrono pour la TV"
                                  style={[styles.otherBtn, { backgroundColor: c.surface, borderColor: c.border }]}>
                                  <AppIcon icon={Plus} size={16} color={c.link} />
                                  <Text style={[styles.otherBtnText, { color: c.link }]}>Chrono</Text>
                                </HapticPressable>
                              </View>
                            )}

                            {/* Chrono perso sur une étape qui a son propre timer : y revenir. */}
                            {custom && liveTimed && liveBlock ? (
                              <HapticPressable
                                onPress={() => loadTimer(liveBlock.id)}
                                disabled={!!busy}
                                hitSlop={6}
                                accessibilityRole="button"
                                style={styles.backToStep}>
                                <AppIcon icon={Timer} size={14} color={c.link} />
                                <Text style={[styles.otherBtnText, { color: c.link }]} numberOfLines={1}>
                                  Timer de l’étape · {timerSummary(liveBlock)}
                                </Text>
                              </HapticPressable>
                            ) : null}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>

                {!remote.blocks.length ? (
                  <Text style={[styles.muted, { color: c.muted }]}>
                    {remote.hidden?.length
                      ? 'Les blocs de ce cours sont masqués sur la TV : elle affiche l’accueil seulement.'
                      : 'Pas de programmation publiée pour ce cours : la TV affiche l’accueil seulement.'}
                  </Text>
                ) : remote.hidden?.length ? (
                  <Text style={[styles.muted, { color: c.muted }]}>
                    Masqué sur la TV : {remote.hidden.join(', ')} (réglage de la box).
                  </Text>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Sous le pouce : étape précédente, suivante, tableau. */}
      {bar ? (
        <View
          style={[
            styles.bar,
            {
              backgroundColor: c.surface,
              borderTopColor: c.border,
              paddingBottom: Math.max(insets.bottom, Spacing.S) + Spacing.XS,
            },
          ]}>
          <HapticPressable
            onPress={() => go(at - 1)}
            disabled={!!busy || at === 0}
            accessibilityRole="button"
            accessibilityLabel="Étape précédente"
            style={[styles.barSquare, { borderColor: c.border, backgroundColor: c.surface, opacity: at === 0 ? 0.4 : 1 }]}>
            <AppIcon icon={ChevronLeft} size={22} color={c.text} />
          </HapticPressable>
          {steps.length > 1 ? (
            <HapticPressable
              onPress={() => go(next ? at + 1 : 0)}
              disabled={!!busy}
              accessibilityRole="button"
              accessibilityLabel={next ? `Étape suivante : ${next.name}` : 'Fin du cours : revenir à l’accueil'}
              style={[styles.next, { backgroundColor: c.primary }]}>
              <View style={styles.flex}>
                <Text style={[styles.nextCaption, { color: c.onPrimaryMuted }]}>{next ? 'SUIVANT' : 'FIN DU COURS'}</Text>
                <Text style={[styles.nextName, { color: c.onPrimary }]} numberOfLines={1}>
                  {next ? next.name : 'Retour à l’accueil'}
                </Text>
              </View>
              {busy === 'show:' + ((next ? next.id : null) ?? 'home') ? (
                <ActivityIndicator color={c.onPrimary} />
              ) : (
                <AppIcon icon={ChevronRight} size={22} color={c.onPrimary} />
              )}
            </HapticPressable>
          ) : (
            <View style={styles.flex} />
          )}
          <HapticPressable
            onPress={openBoard}
            disabled={!!busy}
            accessibilityRole="button"
            accessibilityHint="Ouvre le tableau pour dessiner sur la TV"
            style={[styles.board, { borderColor: c.border, backgroundColor: c.surface }]}>
            {busy === 'show:board' ? (
              <ActivityIndicator color={c.link} />
            ) : (
              <AppIcon icon={Pencil} size={20} color={c.link} />
            )}
            <Text style={[styles.boardText, { color: c.text }]}>{boardOn ? 'Dessiner' : 'Tableau'}</Text>
          </HapticPressable>
        </View>
      ) : null}

      {roster && session ? <SessionRosterSheet session={session} onClose={() => setRoster(false)} /> : null}
      {settings && screens?.length ? (
        <TvSettingsSheet
          boxId={box.id}
          screens={screens}
          screenId={screenId}
          busy={busy}
          admin={admin}
          slideTimer={remote ? slideTimer : null}
          onSelect={setScreenId}
          onUnpair={unpair}
          onRename={rename}
          onPaired={paired}
          onLook={setLook}
          onClose={() => setSettings(false)}
        />
      ) : null}
      {chrono && remote ? (
        <TvChronoSheet
          initial={chrono === 'edit' ? custom : null}
          suggestedName={remote.view ? (names.get(remote.view) ?? '') : ''}
          confirmReplace={!!clock?.started && !clock.done}
          onSubmit={createChrono}
          onClose={() => setChrono(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: Spacing.M, gap: Spacing.S },
  spinner: { marginTop: Spacing.XL },
  flex: { flex: 1 },
  strong: { fontFamily: font.semibold, fontWeight: FontWeight.SEMI_BOLD },
  muted: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  headBtn: { width: 36, height: 36, alignItems: 'flex-end', justifyContent: 'center' },

  pills: { flexDirection: 'row', gap: Spacing.XS },
  pill: {
    height: 40,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  screenPill: { flexShrink: 1, maxWidth: '50%' },
  rollPill: { flex: 1 },
  pillText: { fontFamily: font.regular, fontSize: FontSize.XS },
  pillStrong: { fontFamily: font.semibold, fontWeight: FontWeight.SEMI_BOLD, flexShrink: 1 },
  rollCount: { flex: 1, textAlign: 'right' },
  dot: { width: 8, height: 8, borderRadius: 4 },

  card: { borderWidth: 1, borderRadius: BorderRadius.L, padding: Spacing.M, gap: Spacing.S },
  cardTitle: { fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  banner: { borderRadius: BorderRadius.M, paddingVertical: Spacing.XS, paddingHorizontal: Spacing.S },
  bannerText: { fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },

  notice: { borderWidth: 1, borderRadius: BorderRadius.L, padding: Spacing.S, gap: Spacing.S },
  noticeHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.XS },
  noticeText: { flex: 1, fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM, lineHeight: 18 },
  noticeActions: { flexDirection: 'row', gap: Spacing.XS },
  noticeBtn: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  noticeBtnText: { flexShrink: 1, fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },

  runBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    borderRadius: BorderRadius.M,
    paddingVertical: Spacing.XS,
    paddingLeft: Spacing.S,
    paddingRight: Spacing.XS,
  },
  runText: { flex: 1, fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  runBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },

  stepRow: { flexDirection: 'row', gap: Spacing.S, paddingBottom: Spacing.S },
  rail: { width: 20, alignItems: 'center', paddingTop: 22 },
  railDot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  // Jusqu'au point de l'étape suivante, par-dessus l'écart entre les deux.
  railLine: { flex: 1, width: 2, marginTop: 4, marginBottom: -26, borderRadius: 1 },
  step: {
    flex: 1,
    minHeight: 64,
    borderWidth: 1,
    borderRadius: BorderRadius.L,
    paddingVertical: Spacing.XS,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  kindDot: { width: 10, height: 10, borderRadius: 5 },
  stepName: { fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  stepSub: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },

  live: { flex: 1, borderWidth: 2, borderRadius: BorderRadius.L, padding: Spacing.S, gap: Spacing.S, minWidth: 0 },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveTagText: { fontFamily: font.bold, fontSize: 11, fontWeight: FontWeight.EXTRA_BOLD, letterSpacing: 0.8 },
  liveTitle: { flexDirection: 'row', alignItems: 'center', gap: Spacing.XS, marginTop: Spacing.XXS },
  liveName: { flexShrink: 1, fontFamily: font.semibold, fontSize: FontSize.L, fontWeight: FontWeight.SEMI_BOLD },

  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.XS },
  toggle: {
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggleText: { fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  struck: { textDecorationLine: 'line-through' },
  thumb: { width: 32, height: 18, borderRadius: 4 },

  other: { borderRadius: BorderRadius.M, padding: Spacing.S, gap: Spacing.XS },
  otherText: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  otherBtn: {
    minHeight: 44,
    borderRadius: BorderRadius.M,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  otherBtnText: { flexShrink: 1, fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  noTimer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S },
  backToStep: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 32 },

  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: Spacing.XS,
    paddingTop: Spacing.S,
    paddingHorizontal: Spacing.M,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  barSquare: {
    width: BAR_BTN,
    height: BAR_BTN,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  next: {
    flex: 1,
    height: BAR_BTN,
    borderRadius: BorderRadius.L,
    paddingHorizontal: Spacing.M,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  nextCaption: { fontFamily: font.semibold, fontSize: 11, fontWeight: FontWeight.SEMI_BOLD, letterSpacing: 0.8 },
  nextName: { fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  board: {
    width: 88,
    height: BAR_BTN,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  boardText: { fontFamily: font.semibold, fontSize: 12, fontWeight: FontWeight.SEMI_BOLD },
});
