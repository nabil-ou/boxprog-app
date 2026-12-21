import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Eraser, MoveUpRight, Pencil, Slash, Timer, Trash2, Undo2, X } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { BOARD_TIMER_W, TvBoardTimer } from '@/components/tv/TvBoardTimer';
import { isAdmin, isStaff } from '@/lib/coaching';
import { errMsg } from '@/lib/supabase';
import { FontSize, FontWeight, font, withAlpha } from '@/lib/theme';
import {
  joinScreenChannel,
  loadRemote,
  tvBoardTimer,
  strokeHit,
  strokePath,
  whiteboardAction,
  WB_FIXED,
  WB_H,
  WB_W,
  WB_W_TIMER,
  WB_WIDTHS,
  type TvInk,
  type TvPaired,
  type TvSlideTimer,
  type TvStroke,
  type TvTimer,
} from '@/lib/tv';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

type Tool = TvStroke['tool'] | 'eraser';

// Le tableau de l'app est sombre, comme celui de la TV par défaut : « ink » y est blanc.
const SCREEN_BG = '#0E1014';
const BOARD_BG = '#1D2129';
const INK = '#FFFFFF';
const BAR_H = 52;
const GAP = 10;
/** Distance minimale entre deux points d'un trait au stylo, en px du tableau de la TV. */
const MIN_STEP = 4;
/** Trait en cours envoyé à la TV au plus toutes les … ms. */
const LIVE_MS = 60;

const TOOLS: { id: Tool; icon: typeof Pencil; label: string }[] = [
  { id: 'pen', icon: Pencil, label: 'Stylo' },
  { id: 'line', icon: Slash, label: 'Ligne droite' },
  { id: 'arrow', icon: MoveUpRight, label: 'Flèche' },
  { id: 'eraser', icon: Eraser, label: 'Gomme' },
];
const COLORS: { id: TvInk; label: string }[] = [
  { id: 'ink', label: 'Blanc (couleur du texte de la TV)' },
  { id: 'accent', label: 'Couleur de la box' },
  { id: 'red', label: 'Rouge' },
  { id: 'blue', label: 'Bleu' },
  { id: 'green', label: 'Vert' },
];

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/**
 * Tableau blanc de l'écran TV : le coach dessine (stylo, ligne, flèche, gomme) et la TV l'affiche en direct.
 * Le trait en cours part sur le canal Realtime de l'écran ; terminé, il est enregistré (tv_whiteboard).
 * Le bouton Chrono ouvre le timer de l'écran en colonne à droite du tableau, sans rien cacher du dessin : la TV
 * l'affiche dans son en-tête (Classique) ou dans sa colonne de droite (En colonne) ; le tableau rétrécit alors ici
 * comme sur la TV.
 *
 * Au format de la TV, donc en paysage : sur une tablette tenue en paysage, tel quel ; sinon (téléphone, l'app
 * reste en portrait) tout l'écran est tourné d'un quart de tour et se tient à l'horizontale, encoche à gauche.
 */
export default function TvWhiteboardScreen() {
  const c = useBrand();
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const params = useLocalSearchParams<{ tv?: string }>();
  const screenId = typeof params.tv === 'string' ? params.tv : '';
  const staff = isStaff(box.my_role);

  useEffect(() => {
    if (!staff || !screenId) router.back();
  }, [staff, screenId]);

  // Contenu de l'écran (timer, blocs) pour le panneau Chrono ; heure du serveur - heure du téléphone (ms).
  const [tv, setTv] = useState<TvPaired | null>(null);
  const [offset, setOffset] = useState(0);
  const [timerOpen, setTimerOpen] = useState(false);
  // Chrono En colonne lancé : sur la TV il prend la droite et le tableau rétrécit, à la même échelle ; ici aussi.
  const wbW = tv && tvBoardTimer(tv.timer, tv.blocks, tv.box.tv?.slide_timer) === 'side' ? WB_W_TIMER : WB_W;

  // ── Mise en page en paysage ──
  const rotated = H > W;
  const cw0 = rotated ? H : W;
  const ch0 = rotated ? W : H;
  const pad = rotated
    ? { l: insets.top, r: insets.bottom, t: Math.max(insets.right, 6), b: Math.max(insets.left, 6) }
    : { l: insets.left, r: insets.right, t: insets.top, b: insets.bottom };
  const areaW = cw0 - pad.l - pad.r - 2 * GAP;
  const areaH = ch0 - pad.t - pad.b - BAR_H - 2 * GAP;
  // Chrono ouvert : sa colonne à droite, le tableau dans la place qui reste, aligné en haut avec elle ; les deux
  // centrés ensemble.
  const colW = timerOpen ? BOARD_TIMER_W + GAP : 0;
  const boardW = Math.max(1, Math.min(areaW - colW, (areaH * wbW) / WB_H));
  const boardH = (boardW * WB_H) / wbW;
  const boardX = pad.l + GAP + (areaW - boardW - colW) / 2;
  const boardY = pad.t + BAR_H + GAP + (timerOpen ? 0 : (areaH - boardH) / 2);

  /** Point touché → coordonnées du tableau (entiers, dans le cadre). */
  const toBoard = (e: GestureResponderEvent): [number, number] => {
    const { pageX, pageY } = e.nativeEvent;
    const u = rotated ? pageY : pageX;
    const v = rotated ? W - pageX : pageY;
    const x = ((u - boardX) / boardW) * wbW;
    const y = ((v - boardY) / boardH) * WB_H;
    return [Math.round(Math.max(0, Math.min(wbW, x))), Math.round(Math.max(0, Math.min(WB_H, y)))];
  };

  // ── Traits : ceux du serveur, les miens pas encore confirmés, ceux que je viens d'effacer ──
  const [server, setServer] = useState<TvStroke[]>([]);
  const [pending, setPending] = useState<TvStroke[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [current, setCurrent] = useState<TvStroke | null>(null);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState<TvInk>('ink');
  const [size, setSize] = useState<TvStroke['size']>(1);
  const mine = useRef<string[]>([]);
  // Confirmation et erreurs dessinées dans l'écran tourné : une alerte système resterait en portrait.
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showNotice = useCallback((msg: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(msg);
    noticeTimer.current = setTimeout(() => setNotice(null), 5000);
  }, []);
  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
  }, []);

  // Réponses dans le désordre (relecture et enregistrement en parallèle) : la plus récente demande gagne.
  const lastApplied = useRef(0);
  const applyServer = useCallback((data: TvPaired, startedAt: number) => {
    if (startedAt < lastApplied.current) return;
    lastApplied.current = startedAt;
    setTv(data);
    setOffset(data.now - (startedAt + Date.now()) / 2);
    const strokes = data.whiteboard?.strokes ?? [];
    setServer(strokes);
    const ids = new Set(strokes.map((s) => s.id));
    setPending((cur) => (cur.some((s) => ids.has(s.id)) ? cur.filter((s) => !ids.has(s.id)) : cur));
    // La TV a quitté le tableau (slide choisie par un autre coach) : on reste ici, le dessin suit.
  }, []);

  const loading = useRef(false);
  const again = useRef(false);
  const reload = useCallback(async () => {
    if (!screenId) return;
    if (loading.current) {
      again.current = true;
      return;
    }
    loading.current = true;
    try {
      const t = Date.now();
      applyServer(await loadRemote(screenId), t);
    } catch {
      // Hors ligne un instant : la prochaine relecture rattrapera.
    } finally {
      loading.current = false;
      if (again.current) {
        again.current = false;
        void reload();
      }
    }
  }, [screenId, applyServer]);

  const channel = useRef<ReturnType<typeof joinScreenChannel> | null>(null);
  useEffect(() => {
    if (!screenId) return;
    void reload();
    const ch = joinScreenChannel(screenId, () => void reload());
    channel.current = ch;
    return () => {
      ch.leave();
      channel.current = null;
    };
  }, [screenId, reload]);

  // Enregistrements l'un après l'autre, dans l'ordre des gestes.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const send = useCallback(
    (fn: () => Promise<TvPaired>, revert: () => void) => {
      queue.current = queue.current.then(async () => {
        const t = Date.now();
        try {
          applyServer(await fn(), t);
        } catch (e) {
          revert();
          showNotice(errMsg(e));
        }
      });
    },
    [applyServer, showNotice],
  );

  const shown = useMemo(() => {
    const ids = new Set(server.map((s) => s.id));
    return [...server, ...pending.filter((s) => !ids.has(s.id))].filter((s) => !removed.has(s.id));
  }, [server, pending, removed]);

  // Gomme passée plusieurs fois sur le même trait avant le rendu suivant : une seule demande.
  const erasing = useRef(new Set<string>());
  const erase = (ids: string[]) => {
    const fresh = ids.filter((id) => !erasing.current.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => erasing.current.add(id));
    setRemoved((cur) => new Set([...cur, ...fresh]));
    for (const id of fresh) {
      send(
        () => whiteboardAction(screenId, 'remove', { id }),
        () => {
          erasing.current.delete(id);
          setRemoved((cur) => new Set([...cur].filter((x) => x !== id)));
        },
      );
    }
  };

  // ── Geste en cours ──
  const drawing = useRef<TvStroke | null>(null);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushLive = (now = false) => {
    const flush = () => {
      liveTimer.current = null;
      if (drawing.current) channel.current?.send('ink', { stroke: drawing.current });
    };
    if (now) {
      if (liveTimer.current) clearTimeout(liveTimer.current);
      flush();
    } else if (!liveTimer.current) {
      liveTimer.current = setTimeout(flush, LIVE_MS);
    }
  };

  const eraseAt = (x: number, y: number) => {
    // Le doigt est large : une marge d'environ 12 points à l'écran.
    const slop = (12 * wbW) / boardW;
    erase(shown.filter((s) => strokeHit(s, x, y, slop)).map((s) => s.id));
  };

  const onGrant = (e: GestureResponderEvent) => {
    const [x, y] = toBoard(e);
    if (tool === 'eraser') {
      eraseAt(x, y);
      return;
    }
    const s: TvStroke = { id: newId(), tool, color, size, pts: tool === 'pen' ? [x, y] : [x, y, x, y] };
    drawing.current = s;
    setCurrent(s);
    pushLive();
  };

  const onMove = (e: GestureResponderEvent) => {
    const [x, y] = toBoard(e);
    if (tool === 'eraser') {
      eraseAt(x, y);
      return;
    }
    const s = drawing.current;
    if (!s) return;
    let pts: number[];
    if (s.tool === 'pen') {
      const n = s.pts.length;
      if (Math.hypot(x - s.pts[n - 2], y - s.pts[n - 1]) < MIN_STEP || n >= 4000) return;
      pts = [...s.pts, x, y];
    } else {
      pts = [s.pts[0], s.pts[1], x, y];
    }
    const next = { ...s, pts };
    drawing.current = next;
    setCurrent(next);
    pushLive();
  };

  const onEnd = () => {
    const s = drawing.current;
    drawing.current = null;
    setCurrent(null);
    if (!s) return;
    pushLive(true);
    setPending((cur) => [...cur, s]);
    mine.current.push(s.id);
    send(
      () => whiteboardAction(screenId, 'add', { stroke: s }),
      () => setPending((cur) => cur.filter((x) => x.id !== s.id)),
    );
  };

  const undo = () => {
    const visible = new Set(shown.map((s) => s.id));
    while (mine.current.length) {
      const id = mine.current.pop()!;
      if (visible.has(id)) {
        erase([id]);
        return;
      }
    }
  };

  const clearAll = () => {
    setConfirmClear(false);
    const ids = shown.map((s) => s.id);
    setRemoved((cur) => new Set([...cur, ...ids]));
    mine.current = [];
    send(
      () => whiteboardAction(screenId, 'clear'),
      () => setRemoved((cur) => new Set([...cur].filter((x) => !ids.includes(x)))),
    );
  };

  const onTimer = useCallback((r: { timer: TvTimer; now: number }, t0: number) => {
    setTv((cur) => (cur ? { ...cur, timer: r.timer } : cur));
    setOffset(r.now - (t0 + Date.now()) / 2);
  }, []);
  const onLook = useCallback((mode: TvSlideTimer) => {
    setTv((cur) => (cur ? { ...cur, box: { ...cur.box, tv: { ...cur.box.tv, slide_timer: mode } } } : cur));
  }, []);
  const timerRunning = tv?.timer.started != null;

  const accent = c.accent;
  const inkOf = useCallback((k: TvInk) => (k === 'ink' ? INK : k === 'accent' ? accent : WB_FIXED[k]), [accent]);
  const canUndo = mine.current.some((id) => shown.some((s) => s.id === id));

  return (
    <View style={[styles.root, { backgroundColor: SCREEN_BG }]}>
      <StatusBar style="light" hidden />
      <View
        style={[
          styles.stage,
          rotated
            ? { width: cw0, height: ch0, left: (W - cw0) / 2, top: (H - ch0) / 2, transform: [{ rotate: '90deg' }] }
            : { width: W, height: H, left: 0, top: 0 },
        ]}>
        {/* Barre d'outils */}
        <View style={[styles.bar, { left: pad.l + GAP, right: pad.r + GAP, top: pad.t, height: BAR_H }]}>
          <ToolBtn icon={X} label="Fermer le tableau" onPress={() => router.back()} />
          <View style={styles.sep} />
          {TOOLS.map((t) => (
            <ToolBtn key={t.id} icon={t.icon} label={t.label} on={tool === t.id} onPress={() => setTool(t.id)} />
          ))}
          <View style={styles.sep} />
          {COLORS.map((k) => {
            const on = color === k.id && tool !== 'eraser';
            return (
              <HapticPressable
                key={k.id}
                onPress={() => {
                  setColor(k.id);
                  if (tool === 'eraser') setTool('pen');
                }}
                accessibilityRole="button"
                accessibilityLabel={k.label}
                accessibilityState={{ selected: on }}
                style={[styles.btn, on && { borderColor: withAlpha('#FFFFFF', 0.9) }]}>
                <View style={[styles.swatch, { backgroundColor: inkOf(k.id) }]} />
              </HapticPressable>
            );
          })}
          <View style={styles.sep} />
          {([1, 2] as const).map((w) => {
            const on = size === w && tool !== 'eraser';
            return (
              <HapticPressable
                key={w}
                onPress={() => {
                  setSize(w);
                  if (tool === 'eraser') setTool('pen');
                }}
                accessibilityRole="button"
                accessibilityLabel={w === 1 ? 'Trait fin' : 'Trait épais'}
                accessibilityState={{ selected: on }}
                style={[styles.btn, on && { borderColor: withAlpha('#FFFFFF', 0.9) }]}>
                <View style={{ width: w === 1 ? 7 : 15, height: w === 1 ? 7 : 15, borderRadius: 8, backgroundColor: inkOf(color) }} />
              </HapticPressable>
            );
          })}
          <View style={styles.flex} />
          <ToolBtn
            icon={Timer}
            label={timerRunning ? 'Chrono (en cours sur la TV)' : 'Chrono'}
            on={timerOpen}
            tint={timerRunning ? accent : undefined}
            onPress={() => setTimerOpen((o) => !o)}
          />
          <View style={styles.sep} />
          <ToolBtn icon={Undo2} label="Annuler mon dernier trait" disabled={!canUndo} onPress={undo} />
          <ToolBtn icon={Trash2} label="Tout effacer" disabled={!shown.length} onPress={() => setConfirmClear(true)} />
        </View>

        {/* Tableau */}
        <View
          style={[styles.board, { left: boardX, top: boardY, width: boardW, height: boardH, backgroundColor: BOARD_BG }]}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={onMove}
          onResponderRelease={onEnd}
          onResponderTerminate={onEnd}>
          <Strokes strokes={shown} width={boardW} height={boardH} vbW={wbW} inkOf={inkOf} />
          {current ? <Strokes strokes={[current]} width={boardW} height={boardH} vbW={wbW} inkOf={inkOf} /> : null}
          {!shown.length && !current ? (
            <View style={styles.hintWrap} pointerEvents="none">
              <Text style={styles.hint}>Dessine ici : la TV l’affiche en direct.</Text>
            </View>
          ) : null}
          {notice ? (
            <View style={styles.noticeWrap} pointerEvents="none">
              <Text style={styles.notice} accessibilityLiveRegion="polite">
                {notice}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Chrono : en colonne à droite du tableau, comme sur la TV. */}
        {timerOpen ? (
          <TvBoardTimer
            screenId={screenId}
            boxId={box.id}
            admin={isAdmin(box.my_role)}
            remote={tv}
            offset={offset}
            onTimer={onTimer}
            onLook={onLook}
            onError={showNotice}
            onClose={() => setTimerOpen(false)}
            style={{ left: boardX + boardW + GAP, top: pad.t + BAR_H + GAP, height: areaH }}
          />
        ) : null}

        {confirmClear ? (
          <Pressable
            style={styles.backdrop}
            onPress={() => setConfirmClear(false)}
            accessibilityRole="button"
            accessibilityLabel="Garder le dessin">
            <Pressable style={styles.dialog} accessibilityViewIsModal>
              <Text style={styles.dialogTitle}>Effacer tout le tableau ?</Text>
              <Text style={styles.dialogText}>Le dessin disparaît aussi de la TV.</Text>
              <View style={styles.dialogRow}>
                <HapticPressable
                  onPress={() => setConfirmClear(false)}
                  accessibilityRole="button"
                  style={[styles.dialogBtn, { backgroundColor: withAlpha('#FFFFFF', 0.1) }]}>
                  <Text style={styles.dialogBtnText}>Garder</Text>
                </HapticPressable>
                <HapticPressable
                  onPress={clearAll}
                  accessibilityRole="button"
                  style={[styles.dialogBtn, { backgroundColor: WB_FIXED.red }]}>
                  <Text style={styles.dialogBtnText}>Tout effacer</Text>
                </HapticPressable>
              </View>
            </Pressable>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const Strokes = memo(function Strokes({
  strokes,
  width,
  height,
  vbW,
  inkOf,
}: {
  strokes: TvStroke[];
  width: number;
  height: number;
  /** Largeur visible, en coordonnées du tableau (WB_W, ou WB_W_TIMER à côté du chrono). */
  vbW: number;
  inkOf: (k: TvInk) => string;
}) {
  return (
    <Svg width={width} height={height} viewBox={`0 0 ${vbW} ${WB_H}`} style={StyleSheet.absoluteFill} pointerEvents="none">
      {strokes.map((s) => (
        <Path
          key={s.id}
          d={strokePath(s)}
          stroke={inkOf(s.color)}
          strokeWidth={WB_WIDTHS[s.size]}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
});

function ToolBtn({
  icon,
  label,
  onPress,
  on,
  disabled,
  tint,
}: {
  icon: typeof Pencil;
  label: string;
  onPress: () => void;
  on?: boolean;
  disabled?: boolean;
  /** Couleur de l'icône (blanc par défaut). */
  tint?: string;
}) {
  return (
    <HapticPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!on, disabled: !!disabled }}
      style={[
        styles.btn,
        on && { backgroundColor: withAlpha('#FFFFFF', 0.16), borderColor: withAlpha('#FFFFFF', 0.9) },
        { opacity: disabled ? 0.35 : 1 },
      ]}>
      <AppIcon icon={icon} size={20} color={tint ?? '#FFFFFF'} />
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  stage: { position: 'absolute' },
  bar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 4 },
  sep: { width: 1, height: 24, marginHorizontal: 6, backgroundColor: withAlpha('#FFFFFF', 0.18) },
  btn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: withAlpha('#FFFFFF', 0.35) },
  board: { position: 'absolute', borderRadius: 14, overflow: 'hidden' },
  hintWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  hint: {
    color: withAlpha('#FFFFFF', 0.35),
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  noticeWrap: { position: 'absolute', left: 12, right: 12, bottom: 12, alignItems: 'center' },
  notice: {
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#3A1D21',
    color: '#FFD9DC',
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    textAlign: 'center',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  dialog: { width: 320, padding: 20, gap: 6, borderRadius: 18, backgroundColor: '#262B34' },
  dialogTitle: { color: '#FFFFFF', fontFamily: font.semibold, fontSize: FontSize.M, fontWeight: FontWeight.SEMI_BOLD },
  dialogText: {
    color: withAlpha('#FFFFFF', 0.65),
    fontFamily: font.regular,
    fontSize: FontSize.S,
    fontWeight: FontWeight.NORMAL,
  },
  dialogRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  dialogBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dialogBtnText: { color: '#FFFFFF', fontFamily: font.semibold, fontSize: FontSize.S, fontWeight: FontWeight.SEMI_BOLD },
});
