import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ChevronRight, Timer, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE, AppIcon } from '@/components/AppIcon';
import { pageBottomInset } from '@/components/AppTabBar';
import { Avatar } from '@/components/Avatar';
import { CHRONO_MINI_BAR_HEIGHT } from '@/components/chrono/ChronoMiniBar';
import { BlockNote } from '@/components/coaching/BlockNote';
import { BlockResult } from '@/components/coaching/BlockResult';
import { CoachingNoteCard } from '@/components/coaching/CoachingNoteCard';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { BlockCard } from '@/components/today/BlockCard';
import { DateScroller } from '@/components/today/DateScroller';
import {
  isAdmin,
  isStaff,
  loadBlockNotes,
  loadBlockResults,
  loadCoachee,
  loadLastFeedback,
  loadPersonalTrack,
  loadTrackDays,
  type BlockResult as Result,
  type Coachee,
  type LastFeedback,
} from '@/lib/coaching';
import { addDays, fmtDateTime, longDate, mondayOf, todayIso } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow, tint } from '@/lib/theme';
import { boxLevel, type Track, type WorkoutDay } from '@/lib/types';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';
import { useChronoConfig } from '@/providers/ChronoProvider';
import { useChronoRun } from '@/providers/ChronoRunProvider';

/** Les charges `@mouvement:70%` restent en pourcentage : les PR du coach ne valent pas pour son client. */
const NO_RECORDS: Record<string, number> = {};

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Espace d'un client coaché : sa programmation perso, ses retours dans chaque bloc et les notes de coaching.
 * Un client hors box n'a pas de compte : ni retours ni profil, mais le coach suit sa séance et prend ses notes ici.
 */
export default function CoachingClientScreen() {
  const { userId: rawId } = useLocalSearchParams<{ userId: string }>();
  const userId = param(rawId) ?? '';
  const c = useBrand();
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const staff = isStaff(box.my_role);
  const admin = isAdmin(box.my_role);
  const today = todayIso();
  const { minimized } = useChronoRun();
  const { setHome } = useChronoConfig();
  // Le chrono d'un bloc s'ouvre au-dessus de cette fiche, et y revient une fois réduit.
  const chronoHome = useMemo<Href>(() => ({ pathname: '/coaching/[userId]', params: { userId } }), [userId]);

  const [member, setMember] = useState<Coachee | null | undefined>(undefined);
  const [track, setTrack] = useState<Track | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [last, setLast] = useState<LastFeedback | null>(null);
  const [day, setDay] = useState(today);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    if (!staff) router.back();
  }, [staff]);

  const load = useCallback(async () => {
    setError('');
    try {
      const [m, t] = await Promise.all([loadCoachee(box.id, userId), loadPersonalTrack(box.id, userId)]);
      setMember(m);
      setTrack(t);
      // Secondaire : sans lui, la fiche reste utilisable. Un client hors box sans l'app ne laisse pas de retour.
      if (m?.account_id) loadLastFeedback(box.id, m.account_id).then(setLast, () => setLast(null));
    } catch (e) {
      setError(errMsg(e));
      setMember(null);
      setTrack(null);
    }
  }, [box.id, userId]);

  useEffect(() => {
    if (staff && userId) void load();
  }, [staff, userId, load]);

  const name = member?.name ?? '';
  const loading = member === undefined || track === undefined;

  const ready = !loading && member && track;

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader
        title={name || 'Coaching'}
        back
        right={
          // Accès direct au chrono, même quand la séance n'en a pas de programmé.
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Ouvrir le chrono"
            hitSlop={6}
            onPress={() => {
              setHome(chronoHome);
              router.push('/chrono-home');
            }}
            style={({ pressed }) => [
              styles.chronoBtn,
              { backgroundColor: c.accent, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}>
            <Timer size={20} color={c.onAccent} strokeWidth={APP_ICON_STROKE} />
          </HapticPressable>
        }
      />
      {ready ? (
        <View style={[styles.scrollerBand, { backgroundColor: c.primary }]}>
          <DateScroller value={day} today={today} onChange={setDay} />
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.body,
          {
            // Le chrono réduit flotte en bas de la fiche : le dernier bloc doit rester visible au-dessus.
            paddingBottom: pageBottomInset(insets.bottom) + (minimized ? CHRONO_MINI_BAR_HEIGHT + Spacing.S : 0),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets>
        {loading ? (
          <ActivityIndicator color={c.link} style={styles.spinner} />
        ) : error ? (
          <Text style={[styles.message, { color: c.danger }]}>{error}</Text>
        ) : !member ? (
          <Text style={[styles.message, { color: c.muted }]}>Ce membre ne fait plus partie de la box.</Text>
        ) : !track ? (
          <Text style={[styles.message, { color: c.muted }]}>
            {admin ? `${name} n’a pas de programmation perso.` : `La programmation perso de ${name} ne t’a pas été confiée.`}
          </Text>
        ) : (
          <>
            <MemberRow member={member} />
            <CoachingNoteCard trackId={track.id} name={name} />
            {last ? (
              <HapticPressable
                accessibilityRole="button"
                onPress={() => {
                  if (last.track_id === track.id) setDay(last.day);
                  else router.push({ pathname: '/(tabs)/wod', params: { day: last.day, trackId: last.track_id } });
                }}
                style={({ pressed }) => [
                  styles.last,
                  { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 },
                ]}>
                <Text style={[styles.meta, styles.flex, { color: c.text }]} numberOfLines={1}>
                  Dernier retour : {longDate(last.day).toLowerCase()}
                  {last.track_id === track.id ? '' : ' (programmation générale)'}
                </Text>
                <AppIcon icon={ChevronRight} size={16} color={c.link} />
              </HapticPressable>
            ) : null}
            <TrackDay
              track={track}
              member={member}
              day={day}
              today={today}
              chronoHome={chronoHome}
              onViewImage={setViewing}
            />
          </>
        )}
      </ScrollView>

      <Modal visible={viewing !== null} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <View style={styles.viewer}>
          <HapticPressable style={styles.fill} onPress={() => setViewing(null)} accessibilityLabel="Fermer la photo">
            {viewing ? <Image source={{ uri: viewing }} style={styles.fill} resizeMode="contain" /> : null}
          </HapticPressable>
          <HapticPressable
            onPress={() => setViewing(null)}
            hitSlop={12}
            accessibilityLabel="Fermer"
            style={[styles.viewerClose, { top: insets.top + Spacing.S }]}>
            <AppIcon icon={X} size={20} color="#FFFFFF" />
          </HapticPressable>
        </View>
      </Modal>
    </View>
  );
}

function MemberRow({ member }: { member: Coachee }) {
  const c = useBrand();
  const box = useActiveBox();
  const name = member.name;
  const category = member.sex === 'F' ? 'Femmes' : member.sex === 'H' ? 'Hommes' : 'Catégorie non précisée';
  if (member.external) {
    // Pas d'adhésion, donc pas de fiche adhérent à ouvrir.
    return (
      <View style={[styles.member, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Avatar name={name} uri={null} size={48} />
        <View style={styles.memberText}>
          <Text style={[styles.eyebrow, { color: c.muted }]}>COACHING PERSO · HORS BOX</Text>
          <Text style={[styles.memberName, { color: c.text }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[styles.meta, { color: c.muted }]}>
            {boxLevel(box, member.default_level)} · {category}
          </Text>
          <Text style={[styles.meta, { color: c.muted }]}>
            {member.app_access ? 'Accès à l’app' : member.account_id ? 'Accès à l’app retiré' : 'Pas d’accès à l’app'}
          </Text>
        </View>
      </View>
    );
  }
  return (
    <HapticPressable
      accessibilityRole="button"
      accessibilityHint="Ouvre son profil"
      onPress={() => router.push({ pathname: '/adherent/[userId]', params: { userId: member.user_id } })}
      style={({ pressed }) => [
        styles.member,
        softShadow,
        { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.9 : 1 },
      ]}>
      <Avatar name={name} uri={member.avatar_url} size={48} />
      <View style={styles.memberText}>
        <Text style={[styles.eyebrow, { color: c.muted }]}>COACHING PERSO</Text>
        <Text style={[styles.memberName, { color: c.text }]} numberOfLines={1}>
          {name}
        </Text>
        <Text style={[styles.meta, { color: c.muted }]}>
          {boxLevel(box, member.default_level)} · {category}
        </Text>
      </View>
      <Text style={[styles.meta, { color: c.link }]}>Profil</Text>
      <AppIcon icon={ChevronRight} size={16} color={c.link} />
    </HapticPressable>
  );
}

/** Séance du jour de la programmation perso, brouillons compris : dans chaque bloc, le retour de l'adhérent et la note de coaching. */
function TrackDay({
  track,
  member,
  day,
  today,
  chronoHome,
  onViewImage,
}: {
  track: Track;
  member: Coachee;
  day: string;
  today: string;
  chronoHome: Href;
  onViewImage: (uri: string) => void;
}) {
  const c = useBrand();
  const box = useActiveBox();
  const monday = mondayOf(day);
  const [week, setWeek] = useState<WorkoutDay[] | null>(null);
  const [error, setError] = useState('');
  // null : migration des notes absente.
  const [notes, setNotes] = useState<Map<string, string> | null>(new Map());
  const [results, setResults] = useState<Map<string, Result>>(new Map());

  useEffect(() => {
    let live = true;
    setWeek(null);
    setError('');
    loadTrackDays(box.id, track.id, monday, addDays(monday, 6))
      .then(async (days) => {
        const ids = days.flatMap((d) => d.blocks.map((b) => b.id));
        const [n, r] = await Promise.all([
          loadBlockNotes(track.id, ids),
          member.account_id ? loadBlockResults(member.account_id, ids) : new Map<string, Result>(),
        ]);
        if (!live) return;
        setNotes(n);
        setResults(r);
        setWeek(days);
      })
      .catch((e) => {
        if (!live) return;
        setError(errMsg(e));
        setWeek([]);
      });
    return () => {
      live = false;
    };
  }, [box.id, track.id, member.account_id, monday]);

  const current = useMemo(() => week?.find((d) => d.day === day) ?? null, [week, day]);
  const blocks = current?.blocks ?? [];
  const level = boxLevel(box, member.default_level);
  const firstName = member.name.split(/\s+/)[0];

  const status = !current?.blocks.length
    ? null
    : !current.publish_at
      ? { label: 'Brouillon · pas encore publié', color: c.muted }
      : Date.parse(current.publish_at) > Date.now()
        ? { label: `Publication ${fmtDateTime(current.publish_at)}`, color: '#C2410C' }
        : { label: 'Publié', color: '#16A34A' };

  return (
    <View style={styles.day}>
      <View style={styles.dayHead}>
        <Text style={[styles.dayTitle, { color: c.text }]} numberOfLines={1}>
          {day === today ? 'Aujourd’hui' : longDate(day)}
        </Text>
        {status ? (
          <View style={[styles.status, { backgroundColor: tint(status.color, 0.88, c.background) }]}>
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
        ) : null}
      </View>

      {week === null ? (
        <ActivityIndicator color={c.link} style={styles.spinner} />
      ) : error ? (
        <Text style={[styles.message, { color: c.danger }]}>{error}</Text>
      ) : !blocks.length ? (
        <Text style={[styles.message, { color: c.muted }]}>
          Rien de programmé ce jour. La programmation se construit depuis le site.
        </Text>
      ) : (
        blocks.map((b) => (
          <BlockCard
            key={b.id}
            block={b}
            memberLevel={level}
            kindColors={box.kind_colors}
            box={box}
            records={NO_RECORDS}
            preview
            chronoHome={chronoHome}
            actions={
              results.has(b.id) || notes ? (
                <>
                  {results.has(b.id) ? (
                    <BlockResult
                      result={results.get(b.id)!}
                      scoreType={b.score_type}
                      name={firstName}
                      onViewImage={onViewImage}
                    />
                  ) : null}
                  {notes ? (
                    <BlockNote
                      blockId={b.id}
                      name={firstName}
                      value={notes.get(b.id) ?? ''}
                      onSaved={(body) =>
                        setNotes((m) => {
                          const next = new Map(m ?? []);
                          if (body) next.set(b.id, body);
                          else next.delete(b.id);
                          return next;
                        })
                      }
                    />
                  ) : null}
                </>
              ) : undefined
            }
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chronoBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    // Ombre légère : le bouton se détache du bandeau sans peser.
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },
  scrollerBand: {
    paddingTop: Spacing.XS,
  },
  body: {
    padding: Spacing.M,
    gap: Spacing.S,
  },
  spinner: {
    marginTop: Spacing.XL,
  },
  message: {
    textAlign: 'center',
    marginTop: Spacing.L,
    fontFamily: font.regular,
    fontSize: FontSize.S,
    lineHeight: 20,
  },
  last: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
    paddingHorizontal: Spacing.M,
    minHeight: 44,
    borderRadius: BorderRadius.L,
    borderWidth: StyleSheet.hairlineWidth,
  },
  flex: {
    flex: 1,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    padding: Spacing.S,
    paddingRight: Spacing.M,
    borderRadius: BorderRadius.L,
    borderWidth: StyleSheet.hairlineWidth,
  },
  memberText: {
    flex: 1,
    gap: 1,
  },
  eyebrow: {
    fontFamily: font.medium,
    fontSize: 11,
    fontWeight: FontWeight.MEDIUM,
    letterSpacing: 0.6,
  },
  memberName: {
    fontFamily: font.semibold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  meta: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    lineHeight: 16,
  },
  day: {
    gap: Spacing.S,
    marginTop: Spacing.XS,
  },
  dayHead: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.XS,
  },
  dayTitle: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: -0.5,
    flexShrink: 1,
  },
  status: {
    paddingHorizontal: Spacing.XS,
    paddingVertical: 3,
    borderRadius: BorderRadius.FULL,
  },
  statusText: {
    fontFamily: font.medium,
    fontSize: 11,
    fontWeight: FontWeight.MEDIUM,
  },
  viewer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  fill: {
    flex: 1,
  },
  viewerClose: {
    position: 'absolute',
    right: Spacing.M,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
