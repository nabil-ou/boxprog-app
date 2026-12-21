import { router, useLocalSearchParams } from 'expo-router';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ImageIcon,
  PanelRight,
  PanelTop,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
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
import { Field } from '@/components/Field';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { SessionRosterSheet } from '@/components/booking/SessionRosterSheet';
import { TvChronoSheet } from '@/components/tv/TvChronoSheet';
import { useTvTimer } from '@/components/tv/useTvTimer';
import type { Session } from '@/lib/booking';
import { isAdmin, isStaff } from '@/lib/coaching';
import { longDate } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, kindColor, softShadow, tint, withAlpha } from '@/lib/theme';
import {
  customSummary,
  customTimer,
  joinScreenChannel,
  listScreens,
  loadRemote,
  pairScreen,
  setImage,
  setPanels,
  setSlideTimer,
  showOnScreen,
  timerAction,
  timerSummary,
  tvImageUrl,
  unpairScreen,
  whiteboardAction,
  type TvMixBlock,
  type TvPaired,
  type TvPanels,
  type TvScreen,
  type TvSlideTimer,
  type TvTimerAction,
} from '@/lib/tv';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';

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

/**
 * Télécommande de l'écran TV de la salle : appairage par code, cours et slide affichés, timer, appel.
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
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [roster, setRoster] = useState(false);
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

  const screen = screens?.find((s) => s.id === screenId) ?? null;
  const shown = remote?.session ?? null;
  const onThis = !!shown && (!session || (shown.slot_id === session.id && shown.day === session.day));
  // Le cours piloté : celui de la fiche Appel, sinon celui que la TV affiche.
  const target = session ? { slot: session.id, day: session.day } : shown ? { slot: shown.slot_id, day: shown.day } : null;

  const show = (id: string, blockId: string | null, key = 'show:' + (blockId ?? 'home')) =>
    run(key, async () => {
      if (!target) return;
      const t0 = Date.now();
      const data = await showOnScreen(id, target.slot, target.day, blockId);
      const t1 = Date.now();
      if (idRef.current === id) {
        setRemote(data);
        setOffset(data.now - (t0 + t1) / 2);
      }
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
    setAdding(false);
    await loadList();
    setScreenId(id);
    // Écran neuf : rien n'y est affiché, on y met tout de suite le cours de la fiche.
    if (session) await show(id, null, 'pair');
  };

  const unpair = (target: TvScreen) => {
    Alert.alert(
      `Déconnecter « ${target.name} » ?`,
      'La TV revient à l’écran de code. Il faudra la réappairer pour l’utiliser.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Déconnecter',
          style: 'destructive',
          onPress: () =>
            void run('unpair:' + target.id, async () => {
              await unpairScreen(target.id);
              if (target.id === idRef.current) setScreenId(null);
              await loadList();
            }),
        },
      ],
    );
  };

  // ── Timer ──
  const { names, loaded, custom, timed, clock } = useTvTimer(remote, offset);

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
      const t1 = Date.now();
      if (idRef.current === id) {
        setRemote(data);
        setOffset(data.now - (t0 + t1) / 2);
      }
    });
  const homeSub = [panels.roster && 'inscrits', 'programme', panels.board && 'leaderboard'].filter(Boolean).join(', ');

  // ── Slides ──
  const slides: { id: string | null; label: string; sub: string; color: string | null; image: string | null }[] = [
    { id: null, label: 'Accueil', sub: homeSub.charAt(0).toUpperCase() + homeSub.slice(1), color: null, image: null },
    ...(remote?.blocks ?? []).map((b) => ({
      id: b.id,
      label: names.get(b.id) ?? b.title,
      // Le type n'est rappelé que s'il n'est pas déjà le titre (« Gymnastique · EMOM 10' » → « EMOM 10' »).
      sub: [b.kind !== (names.get(b.id) ?? b.title) ? b.kind : '', timerSummary(b)].filter(Boolean).join(' · '),
      color: kindColor(b.kind, box.kind_colors),
      image: b.tv_image ?? null,
    })),
  ];
  const at = Math.max(0, slides.findIndex((s) => s.id === (remote?.view ?? null)));
  const go = (i: number) => {
    if (screenId && slides[i]) void show(screenId, slides[i].id);
  };

  // ── Image du bloc affiché (ajoutée dans l'éditeur du site) : à la place de son texte, éteinte au changement de slide ──
  const imageOn = !!remote?.show_image;
  const toggleImage = () =>
    run('image', async () => {
      if (!screenId) return;
      const id = screenId;
      const t0 = Date.now();
      const data = await setImage(id, !imageOn);
      const t1 = Date.now();
      if (idRef.current === id) {
        setRemote(data);
        setOffset(data.now - (t0 + t1) / 2);
      }
    });

  // ── Tableau blanc : à la place de la slide ; choisir une slide (ou « Revenir à ») le quitte ──
  const boardOn = !!remote?.whiteboard?.on;
  const openBoard = () =>
    run('show:board', async () => {
      if (!screenId) return;
      const id = screenId;
      if (!boardOn) {
        const t0 = Date.now();
        const data = await whiteboardAction(id, 'show');
        const t1 = Date.now();
        if (idRef.current === id) {
          setRemote(data);
          setOffset(data.now - (t0 + t1) / 2);
        }
      }
      // « screen » est réservé par React Navigation (navigation imbriquée) : il serait retiré des params.
      router.push({ pathname: '/tv/tableau', params: { tv: id } });
    });

  const present = remote?.roster.filter((p) => p.attendance === 'present').length ?? 0;
  const enrolled = remote?.roster.filter((p) => p.attendance !== 'absent').length ?? 0;

  const pairing = !!screens && (!screens.length || adding);
  const next = slides[at + 1];

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader title="Écran TV" back />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: pageBottomInset(insets.bottom) }]}
        keyboardShouldPersistTaps="handled"
        // Appairage : le code et le nom de l'écran restent visibles au-dessus du clavier (pavé numérique sans touche OK :
        // on le ferme en glissant).
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.muted} />}>
        {/* Dans l'ordre d'un cours : le cours et l'appel, ce qui passe sur la TV, le timer ; les écrans tout en bas. */}
        {session ? (
          <View style={styles.course}>
            <Text style={[styles.eyebrow, { color: c.link }]}>COURS</Text>
            <Text style={[styles.courseTitle, { color: c.text }]}>
              {session.type} · {session.start} – {session.end}
            </Text>
            <Text style={[styles.muted, { color: c.muted }]}>{longDate(session.day)}</Text>
          </View>
        ) : null}

        {session ? (
          <HapticPressable
            onPress={() => setRoster(true)}
            accessibilityRole="button"
            style={[styles.roll, softShadow, { backgroundColor: c.primary }]}>
            <View style={[styles.rollIcon, { backgroundColor: withAlpha(c.onPrimary, 0.12) }]}>
              <AppIcon icon={UserCheck} size={20} color={c.accent} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.rollTitle, { color: c.onPrimary }]}>Faire l’appel</Text>
              <Text style={[styles.muted, { color: c.onPrimaryMuted }]}>
                {remote && onThis
                  ? `${present} présent${present > 1 ? 's' : ''} sur ${enrolled} inscrit${enrolled > 1 ? 's' : ''} · en direct sur la TV`
                  : 'Présents et absents de la séance'}
              </Text>
            </View>
            <AppIcon icon={ChevronRight} size={20} color={c.onPrimaryMuted} />
          </HapticPressable>
        ) : null}

        {screens === undefined ? (
          <ActivityIndicator color={c.link} style={styles.spinner} />
        ) : listError ? (
          <EmptyState icon={Tv} title="Écran TV indisponible" body={listError} />
        ) : pairing ? (
          <PairForm
            boxId={box.id}
            first={!screens.length}
            onPaired={paired}
            onCancel={screens.length ? () => setAdding(false) : undefined}
          />
        ) : (
          <>
            {/* Plusieurs écrans : celui qu'on pilote. */}
            {screens.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {screens.map((s) => {
                  const on = s.id === screenId;
                  return (
                    <HapticPressable
                      key={s.id}
                      onPress={() => setScreenId(s.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={[
                        styles.chip,
                        on
                          ? { backgroundColor: c.primary, borderColor: c.primary }
                          : { backgroundColor: c.surface, borderColor: c.border },
                      ]}>
                      <View style={[styles.dot, { backgroundColor: s.online ? SUCCESS : c.muted }]} />
                      <Text style={[styles.chipText, { color: on ? c.onPrimary : c.text }]} numberOfLines={1}>
                        {s.name}
                      </Text>
                    </HapticPressable>
                  );
                })}
              </ScrollView>
            ) : null}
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
                    ? `${shown.title} · ${shown.start_time} – ${shown.end_time}, ${longDate(shown.day)}.`
                    : 'Choisis le cours à afficher sur la TV.'}
                </Text>
                {session && screenId ? (
                  <Button
                    label={`Afficher ce cours sur ${remote.name}`}
                    busy={busy === 'show:home'}
                    onPress={() => void show(screenId, null)}
                  />
                ) : (
                  <Text style={[styles.muted, { color: c.muted }]}>
                    Ouvre une séance dans le Planning puis touche TV.
                  </Text>
                )}
              </View>
            ) : (
              <>
                {shown?.cancelled ? (
                  <View style={[styles.banner, { backgroundColor: tint(c.danger, 0.88, c.surface) }]}>
                    <Text style={[styles.bannerText, { color: c.danger }]}>Ce cours est annulé.</Text>
                  </View>
                ) : null}

                {/* Ce qui passe sur la TV : l'accueil puis une slide par bloc. */}
                <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
                  <View style={styles.cardHead}>
                    <Text style={[styles.cardTitle, styles.flex, { color: c.text }]}>Sur la TV</Text>
                    {/* Un seul écran : son état ici (plusieurs : les pastilles du haut). */}
                    {screen && screens.length === 1 ? (
                      <View style={styles.status}>
                        <View style={[styles.dot, { backgroundColor: screen.online ? SUCCESS : c.muted }]} />
                        <Text style={[styles.statusText, { color: c.muted }]} numberOfLines={1}>
                          {screen.name}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  {/* Pour toutes les slides : les inscrits ne sont qu'à l'accueil, le leaderboard aussi sur la slide de son bloc. */}
                  <View style={styles.panels}>
                    <Text style={[styles.panelsLabel, { color: c.muted }]}>Afficher</Text>
                    {(['roster', 'board'] as const).map((k) => {
                      const shownPanel = panels[k];
                      const label = k === 'roster' ? 'Inscrits' : 'Leaderboard';
                      return (
                        <HapticPressable
                          key={k}
                          onPress={() => togglePanel(k)}
                          disabled={!!busy}
                          accessibilityRole="switch"
                          accessibilityState={{ checked: shownPanel }}
                          accessibilityLabel={`${label} sur la TV`}
                          style={[
                            styles.chip,
                            styles.panelChip,
                            shownPanel
                              ? { backgroundColor: c.raised, borderColor: c.border }
                              : { backgroundColor: 'transparent', borderColor: c.border, borderStyle: 'dashed' },
                          ]}>
                          {busy === 'panel:' + k ? (
                            <ActivityIndicator size="small" color={c.link} />
                          ) : (
                            <AppIcon icon={shownPanel ? Eye : EyeOff} size={15} color={shownPanel ? c.link : c.muted} />
                          )}
                          <Text
                            style={[styles.chipText, { color: shownPanel ? c.text : c.muted }, !shownPanel && styles.struck]}>
                            {label}
                          </Text>
                        </HapticPressable>
                      );
                    })}
                  </View>
                  {slides.map((s, i) => {
                    const on = !boardOn && i === at;
                    const key = 'show:' + (s.id ?? 'home');
                    return (
                      <View key={s.id ?? 'home'} style={styles.slideGroup}>
                        <HapticPressable
                          onPress={() => go(i)}
                          disabled={!!busy || on}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          style={[
                            styles.slide,
                            {
                              borderColor: on ? c.accent : c.border,
                              backgroundColor: on ? tint(c.accent, 0.85, c.surface) : c.surface,
                            },
                          ]}>
                          <View style={[styles.slideBar, { backgroundColor: s.color ?? c.primary }]} />
                          <View style={styles.flex}>
                            <Text style={[styles.slideTitle, { color: c.text }]} numberOfLines={1}>
                              {s.label}
                            </Text>
                            {s.sub ? (
                              <Text style={[styles.slideSub, { color: c.muted }]} numberOfLines={1}>
                                {s.sub}
                              </Text>
                            ) : null}
                          </View>
                          {/* Bloc avec une image pour la TV : on l'allume une fois sa slide affichée. */}
                          {s.image && !on ? <AppIcon icon={ImageIcon} size={16} color={c.muted} /> : null}
                          {busy === key ? (
                            <ActivityIndicator color={c.link} />
                          ) : on ? (
                            <View style={[styles.pill, { backgroundColor: c.primary }]}>
                              <Text style={[styles.pillText, { color: c.onPrimary }]}>À L’ÉCRAN</Text>
                            </View>
                          ) : null}
                        </HapticPressable>
                        {/* Slide affichée avec une image : à la place du texte sur la TV (le timer reste). */}
                        {on && s.image ? (
                          <HapticPressable
                            onPress={toggleImage}
                            disabled={!!busy}
                            accessibilityRole="switch"
                            accessibilityState={{ checked: imageOn }}
                            accessibilityLabel="Image du bloc sur la TV"
                            style={[
                              styles.imageRow,
                              imageOn
                                ? { backgroundColor: tint(c.accent, 0.85, c.surface), borderColor: c.accent }
                                : { backgroundColor: c.raised, borderColor: c.border },
                            ]}>
                            <Image
                              source={{ uri: tvImageUrl(s.image) }}
                              style={[styles.imageThumb, { backgroundColor: c.primary }]}
                              resizeMode="contain"
                              accessibilityIgnoresInvertColors
                            />
                            <View style={styles.flex}>
                              <Text style={[styles.slideTitle, { color: c.text }]} numberOfLines={1}>
                                Image
                              </Text>
                              <Text style={[styles.slideSub, { color: c.muted }]} numberOfLines={2}>
                                {imageOn ? 'À la place du texte' : 'La TV montre le texte'}
                              </Text>
                            </View>
                            {busy === 'image' ? (
                              <ActivityIndicator color={c.link} />
                            ) : (
                              <View
                                style={[
                                  styles.imageToggle,
                                  imageOn
                                    ? { backgroundColor: c.primary, borderColor: c.primary }
                                    : { backgroundColor: c.surface, borderColor: c.border },
                                ]}>
                                <AppIcon icon={imageOn ? Eye : EyeOff} size={14} color={imageOn ? c.accent : c.muted} />
                                <Text style={[styles.chipText, { color: imageOn ? c.onPrimary : c.text }]}>
                                  {imageOn ? 'Affichée' : 'Afficher'}
                                </Text>
                              </View>
                            )}
                          </HapticPressable>
                        ) : null}
                      </View>
                    );
                  })}
                  <HapticPressable
                    onPress={openBoard}
                    disabled={!!busy}
                    accessibilityRole="button"
                    accessibilityState={{ selected: boardOn }}
                    accessibilityHint="Ouvre le tableau pour dessiner sur la TV"
                    style={[
                      styles.slide,
                      {
                        borderColor: boardOn ? c.accent : c.border,
                        backgroundColor: boardOn ? tint(c.accent, 0.85, c.surface) : c.surface,
                      },
                    ]}>
                    <View style={[styles.slideIcon, { backgroundColor: c.primary }]}>
                      <AppIcon icon={Pencil} size={15} color={c.accent} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={[styles.slideTitle, { color: c.text }]} numberOfLines={1}>
                        Tableau
                      </Text>
                      <Text style={[styles.slideSub, { color: c.muted }]} numberOfLines={1}>
                        Dessiner en direct sur la TV
                      </Text>
                    </View>
                    {busy === 'show:board' ? (
                      <ActivityIndicator color={c.link} />
                    ) : boardOn ? (
                      <View style={[styles.pill, { backgroundColor: c.primary }]}>
                        <Text style={[styles.pillText, { color: c.onPrimary }]}>À L’ÉCRAN</Text>
                      </View>
                    ) : (
                      <AppIcon icon={ChevronRight} size={18} color={c.muted} />
                    )}
                  </HapticPressable>
                  {!remote.blocks.length ? (
                    <Text style={[styles.muted, { color: c.muted }]}>
                      {remote.hidden?.length
                        ? 'Les blocs de ce cours sont masqués sur la TV : elle affiche l’accueil seulement.'
                        : 'Pas de programmation publiée pour ce cours : la TV affiche l’accueil seulement.'}
                    </Text>
                  ) : null}
                  {remote.blocks.length && remote.hidden?.length ? (
                    <Text style={[styles.muted, { color: c.muted }]}>
                      Masqué sur la TV : {remote.hidden.join(', ')} (réglage de la box).
                    </Text>
                  ) : null}
                  {boardOn ? (
                    <View style={styles.nav}>
                      <HapticPressable
                        onPress={() => go(at)}
                        disabled={!!busy}
                        accessibilityRole="button"
                        style={[styles.backBtn, { backgroundColor: c.raised, borderColor: c.border }]}>
                        <AppIcon icon={ChevronLeft} size={18} color={c.text} />
                        <Text style={[styles.nextText, { color: c.text }]} numberOfLines={1}>
                          {slides[at]?.label ?? 'Accueil'}
                        </Text>
                      </HapticPressable>
                      <HapticPressable
                        onPress={openBoard}
                        disabled={!!busy}
                        accessibilityRole="button"
                        style={[styles.nextBtn, { backgroundColor: c.primary }]}>
                        <AppIcon icon={Pencil} size={18} color={c.accent} />
                        <Text style={[styles.nextText, { color: c.onPrimary }]}>Dessiner</Text>
                      </HapticPressable>
                    </View>
                  ) : slides.length > 1 ? (
                    <View style={styles.nav}>
                      <RoundBtn
                        icon={ChevronLeft}
                        label="Slide précédente"
                        light
                        disabled={!!busy || at === 0}
                        onPress={() => go(at - 1)}
                      />
                      <HapticPressable
                        onPress={() => go(at + 1)}
                        disabled={!!busy || !next}
                        accessibilityRole="button"
                        accessibilityLabel={next ? `Slide suivante : ${next.label}` : 'Dernière slide'}
                        style={[styles.nextBtn, { backgroundColor: c.primary, opacity: next ? 1 : 0.4 }]}>
                        <Text style={[styles.nextText, { color: c.onPrimary }]} numberOfLines={1}>
                          {next ? `Suivant · ${next.label}` : 'Dernière slide'}
                        </Text>
                        {next ? <AppIcon icon={ChevronRight} size={20} color={c.onPrimary} /> : null}
                      </HapticPressable>
                    </View>
                  ) : null}
                </View>

                {/* Timer */}
                <View style={[styles.timer, softShadow, { backgroundColor: c.primary }]}>
                  <Text style={[styles.timerHead, { color: c.onPrimary }]}>Timer</Text>
                  {/* Style du timer sur la TV (slides des blocs et accueil), comme Écran TV › Apparence du site. */}
                  {admin ? (
                    <View style={styles.panels} accessibilityRole="radiogroup">
                        <Text style={[styles.panelsLabel, { color: c.onPrimaryMuted }]}>Affichage</Text>
                        {(['side', 'top'] as const).map((mode) => {
                          const on = mode === slideTimer;
                          return (
                            <HapticPressable
                              key={mode}
                              onPress={() => setLook(mode)}
                              disabled={!!busy}
                              accessibilityRole="radio"
                              accessibilityState={{ checked: on }}
                              accessibilityHint="Style du timer sur la TV, pour tous les écrans de la box"
                              style={[
                                styles.chip,
                                styles.panelChip,
                                on
                                  ? { backgroundColor: c.accent, borderColor: c.accent }
                                  : { backgroundColor: 'transparent', borderColor: withAlpha(c.onPrimary, 0.3) },
                              ]}>
                              {busy === 'look:' + mode ? (
                                <ActivityIndicator size="small" color={c.onPrimary} />
                              ) : (
                                <AppIcon
                                  icon={mode === 'side' ? PanelRight : PanelTop}
                                  size={15}
                                  color={on ? c.onAccent : c.onPrimary}
                                />
                              )}
                              <Text style={[styles.chipText, { color: on ? c.onAccent : c.onPrimary }]}>
                                {mode === 'side' ? 'En colonne' : 'Classique'}
                              </Text>
                            </HapticPressable>
                          );
                        })}
                    </View>
                  ) : null}
                  {/* Timers des blocs, chrono perso chargé, puis « + Chrono » pour en créer un. */}
                  <View style={styles.wrap}>
                    {timed.map((b) => {
                      const on = b.id === loaded?.id;
                      return (
                        <HapticPressable
                          key={b.id}
                          onPress={() => loadTimer(b.id)}
                          disabled={!!busy}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          style={[
                            styles.chip,
                            on
                              ? { backgroundColor: c.accent, borderColor: c.accent }
                              : { backgroundColor: 'transparent', borderColor: withAlpha(c.onPrimary, 0.3) },
                          ]}>
                          <Text
                            style={[styles.chipText, { color: on ? c.onAccent : c.onPrimary }]}
                            numberOfLines={1}>
                            {names.get(b.id)}
                            {timerSummary(b) ? ` · ${timerSummary(b)}` : ''}
                          </Text>
                        </HapticPressable>
                      );
                    })}
                    {custom ? (
                      <HapticPressable
                        onPress={() => setChrono('edit')}
                        disabled={!!busy}
                        accessibilityRole="button"
                        accessibilityState={{ selected: true }}
                        accessibilityHint="Modifier le chrono"
                        style={[styles.chip, { backgroundColor: c.accent, borderColor: c.accent }]}>
                        <Text style={[styles.chipText, { color: c.onAccent }]} numberOfLines={1}>
                          {custom.name || 'Chrono'} · {customSummary(custom.plan)}
                        </Text>
                      </HapticPressable>
                    ) : null}
                    <HapticPressable
                      onPress={() => setChrono('new')}
                      disabled={!!busy}
                      accessibilityRole="button"
                      accessibilityLabel="Créer un chrono pour la TV"
                      style={[
                        styles.chip,
                        styles.addChip,
                        { borderColor: withAlpha(c.onPrimary, 0.45), opacity: busy ? 0.6 : 1 },
                      ]}>
                      <AppIcon icon={Plus} size={14} color={c.onPrimary} />
                      <Text style={[styles.chipText, { color: c.onPrimary }]}>Chrono</Text>
                    </HapticPressable>
                  </View>

                  {clock ? (
                    <>
                      <Text style={[styles.timerLabel, { color: clock.rest ? c.accent : c.onPrimaryMuted }]}>
                        {clock.countdown != null ? 'PRÊTS ?' : clock.label}
                      </Text>
                      <Text
                        style={[
                          styles.timerTime,
                          { color: clock.countdown != null || clock.rest ? c.accent : c.onPrimary },
                        ]}>
                        {clock.countdown != null ? String(clock.countdown) : clock.shown}
                      </Text>
                      <Text style={[styles.timerSub, { color: c.onPrimaryMuted }]}>
                        {clock.done
                          ? 'Terminé'
                          : clock.countdown != null
                            ? 'Décompte sur la TV'
                            : [
                                clock.running ? 'En cours' : clock.started ? 'En pause' : 'Prêt',
                                clock.segCount > 1 ? clock.sub : '',
                                clock.next ? `Ensuite · ${clock.next}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                      </Text>
                      {clock.progress >= 0 ? (
                        <View style={[styles.track, { backgroundColor: withAlpha(c.onPrimary, 0.18) }]}>
                          <View
                            style={[
                              styles.fill,
                              { backgroundColor: c.accent, width: `${Math.round(clock.progress * 100)}%` },
                            ]}
                          />
                        </View>
                      ) : null}

                      <View style={styles.controls}>
                        {!clock.done ? (
                          <HapticPressable
                            onPress={() => void timer(clock.running ? 'pause' : 'start')}
                            disabled={!!busy}
                            accessibilityRole="button"
                            style={[styles.goBtn, { backgroundColor: c.accent, opacity: busy ? 0.7 : 1 }]}>
                            {busy === 'timer:start' || busy === 'timer:pause' ? (
                              <ActivityIndicator color={c.onAccent} />
                            ) : (
                              <>
                                <AppIcon icon={clock.running ? Pause : Play} size={22} color={c.onAccent} />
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
                            busy={busy === 'timer:reset'}
                            disabled={!!busy}
                            onPress={() => void timer('reset')}
                          />
                        ) : null}
                        {clock.started && !clock.done && (clock.segIndex < clock.segCount - 1 || clock.open) ? (
                          <RoundBtn
                            icon={SkipForward}
                            label={clock.segIndex < clock.segCount - 1 ? 'Phase suivante' : 'Terminer'}
                            busy={busy === 'timer:seg'}
                            disabled={!!busy}
                            onPress={() => void timer('seg', { seg: clock.segIndex + 1 })}
                          />
                        ) : null}
                      </View>
                      {!clock.started ? (
                        <Text style={[styles.timerHint, { color: c.onPrimaryMuted }]}>
                          GO lance un décompte de 10 s sur la TV.
                        </Text>
                      ) : null}
                    </>
                  ) : (
                    <Text style={[styles.timerEmpty, { color: c.onPrimaryMuted }]}>
                      {timed.length
                        ? 'Choisis le timer à afficher, ou crée un chrono.'
                        : 'Aucun bloc chronométré dans cette séance : crée un chrono pour la TV.'}
                    </Text>
                  )}
                </View>
              </>
            )}

            {/* Gestion des écrans, rarement utile pendant un cours. */}
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Text style={[styles.cardTitle, { color: c.text }]}>
                {screens.length > 1 ? 'Écrans connectés' : 'Écran connecté'}
              </Text>
              {screens.map((s) => (
                <View key={s.id} style={styles.screenRow}>
                  <View style={[styles.dot, { backgroundColor: s.online ? SUCCESS : c.muted }]} />
                  <Text style={[styles.screenName, styles.flex, { color: c.text }]} numberOfLines={1}>
                    {s.name}
                    <Text style={{ color: c.muted }}> · {s.online ? 'en ligne' : 'hors ligne'}</Text>
                  </Text>
                  {busy === 'unpair:' + s.id ? (
                    <ActivityIndicator color={c.danger} />
                  ) : (
                    <HapticPressable
                      onPress={() => unpair(s)}
                      disabled={!!busy}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Déconnecter ${s.name}`}>
                      <Text style={[styles.link, { color: c.danger }]}>Déconnecter</Text>
                    </HapticPressable>
                  )}
                </View>
              ))}
              <HapticPressable
                onPress={() => setAdding(true)}
                accessibilityRole="button"
                hitSlop={6}
                style={styles.addRow}>
                <AppIcon icon={Plus} size={16} color={c.link} />
                <Text style={[styles.link, { color: c.link }]}>Connecter un autre écran</Text>
              </HapticPressable>
            </View>
          </>
        )}
      </ScrollView>

      {roster && session ? <SessionRosterSheet session={session} onClose={() => setRoster(false)} /> : null}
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

function RoundBtn({
  icon,
  label,
  onPress,
  busy,
  disabled,
  light,
}: {
  icon: typeof Play;
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  /** Sur une carte claire (sinon sur le bandeau du timer). */
  light?: boolean;
}) {
  const c = useBrand();
  const fg = light ? c.text : c.onPrimary;
  return (
    <HapticPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        styles.round,
        light
          ? { backgroundColor: c.raised, borderColor: c.border }
          : { backgroundColor: withAlpha(c.onPrimary, 0.12), borderColor: withAlpha(c.onPrimary, 0.25) },
        { opacity: disabled && !busy ? 0.4 : 1 },
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : <AppIcon icon={icon} size={20} color={fg} />}
    </HapticPressable>
  );
}

function PairForm({
  boxId,
  first,
  onPaired,
  onCancel,
}: {
  boxId: string;
  first: boolean;
  onPaired: (id: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const c = useBrand();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!/^\d{4}$/.test(code)) {
      setError('Le code affiché sur la TV fait 4 chiffres.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await pairScreen(boxId, code, name);
      await onPaired(id);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.text }]}>{first ? 'Connecter l’écran de la salle' : 'Connecter un écran'}</Text>
      <Text style={[styles.step, { color: c.text }]}>
        1. Sur la TV, ouvre le site de la box et ajoute <Text style={styles.strong}>/tv</Text> à l’adresse. L’adresse
        exacte est sur le site, dans le menu Écran TV.
      </Text>
      <Text style={[styles.step, { color: c.text }]}>2. Saisis le code à 4 chiffres affiché sur la TV.</Text>
      <Field
        label="Code"
        value={code}
        onChangeText={(v) => {
          setCode(v.replace(/\D/g, '').slice(0, 4));
          setError(null);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        maxLength={4}
        placeholder="0000"
        error={error}
        style={styles.codeInput}
      />
      <Field
        label="Nom de l’écran"
        value={name}
        onChangeText={setName}
        maxLength={40}
        placeholder="Salle WOD"
        hint="Facultatif, utile s’il y a plusieurs écrans."
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Connecter" busy={busy} disabled={code.length !== 4} onPress={() => void submit()} />
      {onCancel ? <Button label="Annuler" variant="ghost" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: Spacing.M, gap: Spacing.M },
  spinner: { marginTop: Spacing.XL },
  flex: { flex: 1 },
  course: { gap: 2 },
  eyebrow: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.8,
  },
  courseTitle: { fontFamily: font.semibold, fontSize: FontSize.L, fontWeight: FontWeight.SEMI_BOLD },
  muted: { fontFamily: font.regular, fontSize: FontSize.XS, lineHeight: 18 },
  link: { fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  strong: { fontFamily: font.semibold, fontWeight: FontWeight.SEMI_BOLD },
  card: {
    borderWidth: 1,
    borderRadius: BorderRadius.L,
    padding: Spacing.M,
    gap: Spacing.S,
  },
  cardTitle: { fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  step: { fontFamily: font.regular, fontSize: FontSize.S, lineHeight: 21 },
  codeInput: {
    fontFamily: font.bold,
    fontSize: FontSize.XXL,
    letterSpacing: 8,
    textAlign: 'center',
  },
  chips: { gap: Spacing.XS, paddingRight: Spacing.XS },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.XS },
  chip: {
    height: 34,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 220,
  },
  chipText: { fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM },
  addChip: { backgroundColor: 'transparent', borderStyle: 'dashed' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  screenRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S, minHeight: 32 },
  screenName: { fontFamily: font.medium, fontSize: FontSize.S, fontWeight: FontWeight.MEDIUM },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  banner: { borderRadius: BorderRadius.M, paddingVertical: Spacing.XS, paddingHorizontal: Spacing.S },
  bannerText: { fontFamily: font.semibold, fontSize: FontSize.XS, fontWeight: FontWeight.SEMI_BOLD },
  timer: {
    borderRadius: BorderRadius.XL,
    padding: Spacing.M,
    gap: Spacing.XS,
  },
  timerHead: { fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  timerEmpty: { fontFamily: font.regular, fontSize: FontSize.S, paddingVertical: Spacing.S },
  timerLabel: {
    marginTop: Spacing.XS,
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 1,
    textAlign: 'center',
  },
  timerTime: {
    fontFamily: font.bold,
    fontSize: 64,
    lineHeight: 72,
    fontWeight: FontWeight.EXTRA_BOLD,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  timerSub: { fontFamily: font.regular, fontSize: FontSize.XS, textAlign: 'center' },
  timerHint: { fontFamily: font.regular, fontSize: FontSize.XS, textAlign: 'center' },  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: Spacing.XS },
  fill: { height: 6, borderRadius: 3 },
  controls: {
    marginTop: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.S,
  },
  goBtn: {
    flex: 1,
    height: 56,
    borderRadius: BorderRadius.L,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.XS,
  },
  goText: {
    fontFamily: font.bold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: 1,
  },
  round: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '50%' },
  statusText: { fontFamily: font.medium, fontSize: FontSize.XS, fontWeight: FontWeight.MEDIUM },
  slide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    paddingVertical: Spacing.S,
    paddingRight: Spacing.S,
    overflow: 'hidden',
  },
  slideBar: { width: 4, alignSelf: 'stretch', borderRadius: 2, marginLeft: Spacing.XS },
  slideGroup: { gap: 6 },
  imageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    marginLeft: Spacing.M,
    borderWidth: 1,
    borderRadius: BorderRadius.M,
    padding: Spacing.XS,
    paddingRight: Spacing.S,
  },
  imageThumb: { width: 64, height: 36, borderRadius: 6 },
  imageToggle: {
    height: 30,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slideTitle: { fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  slideSub: { fontFamily: font.regular, fontSize: FontSize.XS },
  pill: { borderRadius: BorderRadius.FULL, paddingHorizontal: Spacing.XS, paddingVertical: 3 },
  pillText: { fontFamily: font.semibold, fontSize: FontSize.XXS, fontWeight: FontWeight.SEMI_BOLD, letterSpacing: 0.6 },
  roll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    borderRadius: BorderRadius.L,
    padding: Spacing.M,
  },
  rollTitle: { fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  nav: { flexDirection: 'row', alignItems: 'center', gap: Spacing.S, marginTop: Spacing.XS },
  nextBtn: {
    flex: 1,
    height: 56,
    borderRadius: BorderRadius.L,
    paddingHorizontal: Spacing.M,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.XS,
  },
  backBtn: {
    flex: 1,
    height: 56,
    borderRadius: BorderRadius.L,
    borderWidth: 1,
    paddingHorizontal: Spacing.S,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  slideIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginLeft: Spacing.XS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: { flexShrink: 1, fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
  panels: { flexDirection: 'row', alignItems: 'center', gap: Spacing.XS },
  panelsLabel: { fontFamily: font.regular, fontSize: FontSize.XS },
  struck: { textDecorationLine: 'line-through' },
  panelChip: { flex: 1, maxWidth: undefined, justifyContent: 'center' },
  rollIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
