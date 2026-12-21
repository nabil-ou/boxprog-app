import { Check, ChevronLeft, Clock, Tv, UserPlus, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/AppIcon';
import { HapticPressable } from '@/components/HapticPressable';
import { Avatar } from '@/components/Avatar';
import { PrSearch } from '@/components/records/PrSearch';
import { useSheetDrag } from '@/hooks/useSheetDrag';
import {
  admitFromWaitlist,
  loadRoster,
  markAttendance,
  sessionDurationMin,
  staffBookMember,
  type AttendanceState,
  type RosterEntry,
  type RosterStatus,
  type Session,
} from '@/lib/booking';
import { splitName } from '@/lib/athlete';
import { loadBoxMembers, norm, type BoxMember } from '@/lib/coaching';
import { longDate, todayIso } from '@/lib/dates';
import { errMsg } from '@/lib/supabase';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  font,
  softShadow,
  textStyles,
  tint,
} from '@/lib/theme';
import { useActiveBox, useBrand } from '@/providers/BoxProvider';

const SUCCESS = '#16A34A';
/** Résultats affichés d'un coup dans la recherche d'adhérents : au-delà, on affine. */
const MAX_RESULTS = 50;

/** Nom d'un membre tel que l'appel l'affiche (session_roster : nom dans la box, sinon nom du profil). */
const rosterName = (m: Pick<BoxMember, 'display_name' | 'full_name'>) =>
  m.display_name?.trim() || m.full_name?.trim() || 'Adhérent';

export function SessionRosterSheet({
  session,
  onClose,
  onTv,
  onChanged,
}: {
  session: Session;
  onClose: () => void;
  /** Bouton TV de l'en-tête : ouvre la télécommande de l'écran de la salle pour ce cours. */
  onTv?: () => void;
  /** Après un changement des inscrits (appel, entrée, ajout) : pour mettre à jour les compteurs du planning. */
  onChanged?: () => void;
}) {
  const c = useBrand();
  const t = textStyles(c);
  const box = useActiveBox();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const progress = useSharedValue(0);

  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [spotlight, setSpotlight] = useState<RosterEntry | null>(null);
  // Ajout d'un adhérent : la fiche passe de l'appel à une recherche parmi les membres de la box.
  const [adding, setAdding] = useState(false);
  const [members, setMembers] = useState<BoxMember[] | null>(null);
  const [membersError, setMembersError] = useState('');
  const [query, setQuery] = useState('');

  const duration = sessionDurationMin(session.start, session.end);
  const booked = roster.filter((r) => r.status === 'booked');
  const waitlist = roster.filter((r) => r.status === 'waitlist');
  const occupying = booked.filter((r) => r.attendance !== 'absent').length;
  const presentCount = booked.filter((r) => r.attendance === 'present').length;
  const hasRoom = session.capacity == null || occupying < session.capacity;
  // Comme sur le site : on inscrit à un cours du jour ou à venir, pas à un cours passé.
  const canAdd = !loading && !error && session.day >= todayIso();

  const inSession = useMemo(() => {
    const map = new Map<string, RosterStatus>();
    for (const r of roster) if (r.userId) map.set(r.userId, r.status);
    return map;
  }, [roster]);

  // Adhésions actives, par nom ; chaque mot tapé doit se retrouver dans le nom (sans accents ni casse).
  const candidates = useMemo(() => {
    if (!members) return [];
    const words = norm(query.trim()).split(/\s+/).filter(Boolean);
    return members
      .filter((m) => m.status === 'active')
      .map((m) => ({ member: m, name: rosterName(m), hay: norm(`${m.display_name ?? ''} ${m.full_name ?? ''}`) }))
      .filter((x) => words.every((w) => x.hay.includes(w)))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [members, query]);

  const reload = useCallback(async () => {
    setError('');
    try {
      setRoster(await loadRoster(session.id, session.day));
    } catch (e) {
      setRoster([]);
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [session.id, session.day]);

  useEffect(() => {
    progress.value = withTiming(1, { duration: 280 });
  }, [progress]);

  useEffect(() => {
    setLoading(true);
    void reload();
  }, [reload]);

  const close = () => {
    progress.value = withTiming(0, { duration: 220 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };
  const { dragY, dragProps } = useSheetDrag(close);

  const runAction = async (key: string, fn: () => Promise<void>, failTitle = 'Appel impossible') => {
    if (busyId) return;
    setBusyId(key);
    try {
      await fn();
      await reload();
      onChanged?.();
    } catch (e) {
      Alert.alert(failTitle, errMsg(e));
    } finally {
      setBusyId(null);
    }
  };

  const loadMembers = useCallback(async () => {
    setMembersError('');
    try {
      setMembers(await loadBoxMembers(box.id));
    } catch (e) {
      setMembersError(errMsg(e));
    }
  }, [box.id]);

  const openAdd = () => {
    setQuery('');
    setAdding(true);
    if (!members) void loadMembers();
  };
  const backToRoll = () => setAdding(false);

  const addMember = (member: BoxMember) => {
    const name = rosterName(member);
    Alert.alert(
      `Ajouter ${name} ?`,
      hasRoom
        ? `${session.type} · ${longDate(session.day)} à ${session.start}`
        : `Le cours est complet : ${name} ira en liste d’attente.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Ajouter',
          onPress: () =>
            void runAction(
              `add-${member.user_id}`,
              async () => {
                const status = await staffBookMember(session.id, session.day, member.user_id);
                setAdding(false);
                if (status === 'waitlist') {
                  Alert.alert(
                    'Cours complet',
                    `${name} est en liste d’attente. Marque un absent pour libérer une place, puis « Faire entrer ».`,
                  );
                }
              },
              'Ajout impossible',
            ),
        },
      ],
    );
  };

  const setAttendance = (person: RosterEntry, state: AttendanceState) => {
    if (!person.userId) return;
    void runAction(`${person.userId}-${state}`, () =>
      markAttendance(session.id, session.day, person.userId!, state),
    );
  };

  const admit = (person: RosterEntry) => {
    if (!person.userId) return;
    void runAction(`admit-${person.userId}`, () =>
      admitFromWaitlist(session.id, session.day, person.userId!),
    );
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * (1 - Math.min(dragY.value / height, 1)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height + dragY.value }],
  }));

  return (
    <Modal
      visible
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={adding ? backToRoll : close}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropStyle]}>
          <HapticPressable style={styles.fill} onPress={close} accessibilityLabel="Fermer" />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            adding && styles.sheetTall,
            sheetStyle,
            {
              backgroundColor: c.surface,
              paddingBottom: Math.max(insets.bottom, Spacing.M),
            },
          ]}>
          <View style={styles.grab} {...dragProps}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />

            <View style={styles.head}>
              {adding ? (
                <HapticPressable
                  onPress={backToRoll}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel="Retour à l’appel"
                  style={[styles.closeBtn, softShadow, { backgroundColor: c.raised, borderColor: c.border }]}>
                  <AppIcon icon={ChevronLeft} size={18} color={c.text} />
                </HapticPressable>
              ) : null}
              <View style={styles.headText}>
                <Text style={[styles.eyebrow, { color: c.accent }]}>
                  {adding ? 'AJOUTER UN ADHÉRENT' : 'APPEL'}
                </Text>
                <Text style={[styles.title, { color: c.text }]}>{session.type}</Text>
                <Text style={[t.body, { color: c.muted }]}>
                  {adding ? `${longDate(session.day)} · ${session.start}` : longDate(session.day)}
                </Text>
              </View>
              {onTv && !adding ? (
                <HapticPressable
                  onPress={onTv}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Afficher ce cours sur l’écran TV"
                  style={[styles.tvBtn, softShadow, { backgroundColor: c.primary }]}>
                  <AppIcon icon={Tv} size={16} color={c.onPrimary} />
                  <Text style={[styles.tvLabel, { color: c.onPrimary }]}>TV</Text>
                </HapticPressable>
              ) : null}
              <HapticPressable
                onPress={close}
                hitSlop={12}
                accessibilityLabel="Fermer"
                style={[styles.closeBtn, softShadow, { backgroundColor: c.raised, borderColor: c.border }]}>
                <AppIcon icon={X} size={18} color={c.muted} />
              </HapticPressable>
            </View>
          </View>

          {adding ? (
            <View style={styles.addBody}>
              <PrSearch
                value={query}
                onChangeText={setQuery}
                placeholder="Rechercher un adhérent"
                autoFocus
              />
              <ScrollView
                style={styles.fill}
                contentContainerStyle={styles.results}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}>
                {members == null ? (
                  membersError ? (
                    <Text style={[styles.empty, { color: c.danger }]}>{membersError}</Text>
                  ) : (
                    <Text style={[styles.empty, { color: c.muted }]}>Chargement…</Text>
                  )
                ) : candidates.length === 0 ? (
                  <Text style={[styles.empty, { color: c.muted }]}>
                    {query.trim() ? 'Aucun adhérent trouvé' : 'Aucun adhérent dans la box'}
                  </Text>
                ) : (
                  <>
                    {candidates.slice(0, MAX_RESULTS).map(({ member, name }) => (
                      <MemberPickRow
                        key={member.user_id}
                        name={name}
                        avatarUrl={member.avatar_url}
                        state={inSession.get(member.user_id) ?? null}
                        busy={busyId != null}
                        onAdd={() => addMember(member)}
                      />
                    ))}
                    {candidates.length > MAX_RESULTS ? (
                      <Text style={[styles.emptyInline, { color: c.muted }]}>
                        {candidates.length - MAX_RESULTS} autres : tape un nom pour affiner.
                      </Text>
                    ) : null}
                  </>
                )}
              </ScrollView>
            </View>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.body}
              showsVerticalScrollIndicator={false}>
              <View style={styles.metaRow}>
                <AppIcon icon={Clock} size={18} color={c.muted} />
                <Text style={[styles.metaTime, { color: c.text }]}>
                  {session.start} — {session.end}
                </Text>
                <View style={[styles.durationPill, { backgroundColor: tint(c.accent, 0.85, c.raised) }]}>
                  <Text style={[styles.durationText, { color: c.ink }]}>{duration} min</Text>
                </View>
              </View>

              {session.coachName ? (
                <View style={styles.coachRow}>
                  <Avatar name={session.coachName} uri={session.coachAvatarUrl} size={40} />
                  <View style={styles.coachText}>
                    <Text style={[styles.coachName, { color: c.text }]}>{session.coachName}</Text>
                    <Text style={[styles.coachRole, { color: c.muted }]}>Coach</Text>
                  </View>
                </View>
              ) : null}

              <View style={[styles.divider, { backgroundColor: c.border }]} />

              {loading ? (
                <Text style={[styles.empty, { color: c.muted }]}>Chargement…</Text>
              ) : error ? (
                <Text style={[styles.empty, { color: c.danger }]}>{error}</Text>
              ) : (
                <>
                  <View style={styles.section}>
                    <View style={styles.sectionHead}>
                      <Text style={[styles.sectionLabel, { color: c.text }]}>Inscrits</Text>
                      <Text style={[styles.capacity, { color: c.text }]}>
                        {session.capacity == null
                          ? `${presentCount} présent${presentCount > 1 ? 's' : ''}`
                          : `${presentCount} présent${presentCount > 1 ? 's' : ''} · ${occupying} / ${session.capacity}`}
                      </Text>
                    </View>
                    {booked.length === 0 ? (
                      <Text style={[styles.emptyInline, { color: c.muted }]}>Aucun inscrit</Text>
                    ) : (
                      booked.map((person, index) => (
                        <BookedRow
                          key={person.userId ?? `trial-${person.displayName}-${index}`}
                          person={person}
                          busy={busyId != null}
                          onOpen={() => setSpotlight(person)}
                          onPresent={() => setAttendance(person, 'present')}
                          onAbsent={() => setAttendance(person, 'absent')}
                        />
                      ))
                    )}
                    {canAdd ? (
                      <HapticPressable
                        onPress={openAdd}
                        disabled={busyId != null}
                        accessibilityRole="button"
                        accessibilityLabel="Ajouter un adhérent au cours"
                        style={styles.personRow}>
                        <View style={[styles.addCircle, { borderColor: c.link }]}>
                          <AppIcon icon={UserPlus} size={16} color={c.link} />
                        </View>
                        <Text style={[styles.addLabel, { color: c.link }]}>Ajouter un adhérent</Text>
                      </HapticPressable>
                    ) : null}
                  </View>

                  <View style={styles.section}>
                    <View style={styles.sectionHead}>
                      <Text style={[styles.sectionLabel, { color: c.text }]}>Liste d’attente</Text>
                      <Text style={[styles.capacity, { color: c.text }]}>{waitlist.length}</Text>
                    </View>
                    {waitlist.length === 0 ? (
                      <Text style={[styles.emptyInline, { color: c.muted }]}>Personne en attente</Text>
                    ) : (
                      waitlist.map((person, index) => (
                        <WaitlistRow
                          key={person.userId ?? `wait-${person.displayName}-${index}`}
                          person={person}
                          rank={index + 1}
                          canAdmit={hasRoom && Boolean(person.userId)}
                          busy={busyId != null}
                          onOpen={() => setSpotlight(person)}
                          onAdmit={() => admit(person)}
                        />
                      ))
                    )}
                  </View>
                </>
              )}
            </ScrollView>
          )}
        </Animated.View>
        {spotlight ? <PersonSpotlight person={spotlight} onClose={() => setSpotlight(null)} /> : null}
      </View>
    </Modal>
  );
}

function PersonSpotlight({ person, onClose }: { person: RosterEntry; onClose: () => void }) {
  const { firstName, lastName } = splitName(person.displayName);
  const given = firstName || person.displayName;

  return (
    <View style={styles.spotlight}>
      <HapticPressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityLabel="Fermer la photo"
      />
      <View style={styles.spotlightBody} pointerEvents="none">
        <Avatar name={person.displayName} uri={person.avatarUrl} size={220} />
        <Text style={styles.spotlightName}>{given}</Text>
        {lastName ? <Text style={styles.spotlightLast}>{lastName}</Text> : null}
      </View>
    </View>
  );
}

function BookedRow({
  person,
  busy,
  onOpen,
  onPresent,
  onAbsent,
}: {
  person: RosterEntry;
  busy: boolean;
  onOpen: () => void;
  onPresent: () => void;
  onAbsent: () => void;
}) {
  const c = useBrand();
  const isTrial = !person.userId;
  const present = person.attendance === 'present';
  const absent = person.attendance === 'absent';

  return (
    <View style={styles.personRow}>
      <HapticPressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Photo de ${person.displayName}`}
        style={styles.identity}>
        <Avatar name={person.displayName} uri={person.avatarUrl} size={36} />
        <View style={styles.personText}>
          <Text style={[styles.personName, { color: c.text }]} numberOfLines={1}>
            {person.displayName}
          </Text>
          {isTrial ? (
            <Text style={[styles.personHint, { color: c.muted }]}>Essai</Text>
          ) : present ? (
            <Text style={[styles.personHint, { color: SUCCESS }]}>Présent</Text>
          ) : absent ? (
            <Text style={[styles.personHint, { color: c.danger }]}>Absent</Text>
          ) : (
            <Text style={[styles.personHint, { color: c.muted }]}>Pas encore d’appel</Text>
          )}
        </View>
      </HapticPressable>
      {!isTrial ? (
        <View style={styles.actions}>
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Présent"
            disabled={busy}
            onPress={onPresent}
            style={[
              styles.actionBtn,
              {
                backgroundColor: present ? SUCCESS : c.raised,
                borderColor: present ? SUCCESS : c.border,
                opacity: busy ? 0.6 : 1,
              },
            ]}>
            <AppIcon icon={Check} size={16} color={present ? '#fff' : c.text} />
          </HapticPressable>
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Absent"
            disabled={busy}
            onPress={onAbsent}
            style={[
              styles.actionBtn,
              {
                backgroundColor: absent ? c.danger : c.raised,
                borderColor: absent ? c.danger : c.border,
                opacity: busy ? 0.6 : 1,
              },
            ]}>
            <AppIcon icon={X} size={16} color={absent ? '#fff' : c.text} />
          </HapticPressable>
        </View>
      ) : null}
    </View>
  );
}

function WaitlistRow({
  person,
  rank,
  canAdmit,
  busy,
  onOpen,
  onAdmit,
}: {
  person: RosterEntry;
  rank: number;
  canAdmit: boolean;
  busy: boolean;
  onOpen: () => void;
  onAdmit: () => void;
}) {
  const c = useBrand();
  return (
    <View style={styles.personRow}>
      <Text style={[styles.rank, { color: c.muted }]}>{rank}</Text>
      <HapticPressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Photo de ${person.displayName}`}
        style={styles.identity}>
        <Avatar name={person.displayName} uri={person.avatarUrl} size={36} />
        <Text style={[styles.personName, { color: c.text }]} numberOfLines={1}>
          {person.displayName}
        </Text>
      </HapticPressable>
      <HapticPressable
        accessibilityRole="button"
        accessibilityLabel="Faire entrer"
        accessibilityState={{ disabled: !canAdmit || busy }}
        disabled={!canAdmit || busy}
        onPress={onAdmit}
        style={[
          styles.admitBtn,
          softShadow,
          {
            backgroundColor: canAdmit ? c.primary : c.raised,
            opacity: busy ? 0.6 : 1,
          },
        ]}>
        <AppIcon icon={UserPlus} size={14} color={canAdmit ? c.onPrimary : c.muted} />
        <Text style={[styles.admitLabel, { color: canAdmit ? c.onPrimary : c.muted }]}>
          Faire entrer
        </Text>
      </HapticPressable>
    </View>
  );
}

/** Résultat de la recherche d'adhérents : « Ajouter », ou sa place s'il est déjà au cours. */
function MemberPickRow({
  name,
  avatarUrl,
  state,
  busy,
  onAdd,
}: {
  name: string;
  avatarUrl: string | null;
  state: RosterStatus | null;
  busy: boolean;
  onAdd: () => void;
}) {
  const c = useBrand();
  const free = state == null;
  return (
    <HapticPressable
      onPress={onAdd}
      disabled={!free || busy}
      accessibilityRole="button"
      accessibilityLabel={free ? `Ajouter ${name}` : name}
      accessibilityState={{ disabled: !free || busy }}
      style={styles.personRow}>
      <Avatar name={name} uri={avatarUrl} size={36} />
      <View style={styles.personText}>
        <Text style={[styles.personName, { color: free ? c.text : c.muted }]} numberOfLines={1}>
          {name}
        </Text>
        {state === 'booked' ? (
          <Text style={[styles.personHint, { color: c.muted }]}>Déjà inscrit</Text>
        ) : state === 'waitlist' ? (
          <Text style={[styles.personHint, { color: c.muted }]}>En liste d’attente</Text>
        ) : null}
      </View>
      {free ? (
        <View style={[styles.admitBtn, softShadow, { backgroundColor: c.primary, opacity: busy ? 0.6 : 1 }]}>
          <AppIcon icon={UserPlus} size={14} color={c.onPrimary} />
          <Text style={[styles.admitLabel, { color: c.onPrimary }]}>Ajouter</Text>
        </View>
      ) : null}
    </HapticPressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  fill: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    borderTopLeftRadius: BorderRadius.XXL,
    borderTopRightRadius: BorderRadius.XXL,
    maxHeight: '88%',
    paddingHorizontal: Spacing.M,
    gap: Spacing.S,
  },
  // Recherche : hauteur fixe, pour que la fiche ne saute pas à chaque lettre tapée.
  sheetTall: {
    height: '88%',
  },
  addBody: {
    flex: 1,
    gap: Spacing.S,
  },
  results: {
    gap: Spacing.XS,
    paddingBottom: Spacing.S,
  },
  addCircle: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  grab: {
    gap: Spacing.S,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: Spacing.S,
    marginBottom: Spacing.XS,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.S,
  },
  headText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.8,
  },
  title: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXL,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: -0.5,
  },
  tvBtn: {
    height: 36,
    paddingHorizontal: Spacing.S,
    borderRadius: BorderRadius.FULL,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tvLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 0.6,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: { flexGrow: 0 },
  body: {
    gap: Spacing.M,
    paddingBottom: Spacing.S,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.XS,
  },
  metaTime: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  durationPill: {
    paddingHorizontal: Spacing.S,
    paddingVertical: 4,
    borderRadius: BorderRadius.FULL,
  },
  durationText: {
    fontFamily: font.medium,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.MEDIUM,
  },
  coachRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
  },
  coachText: { gap: 2 },
  coachName: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  coachRole: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  section: {
    gap: Spacing.XS,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.XXS,
    gap: Spacing.S,
  },
  sectionLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.S,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  capacity: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    textAlign: 'right',
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    minHeight: 52,
  },
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    minHeight: 52,
  },
  spotlight: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.L,
  },
  spotlightBody: {
    alignItems: 'center',
    gap: Spacing.M,
    paddingHorizontal: Spacing.L,
  },
  spotlightName: {
    color: '#FFFFFF',
    fontFamily: font.semibold,
    fontSize: 40,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: -0.6,
    textAlign: 'center',
  },
  spotlightLast: {
    color: 'rgba(255,255,255,0.72)',
    fontFamily: font.medium,
    fontSize: FontSize.L,
    fontWeight: FontWeight.MEDIUM,
    textAlign: 'center',
    marginTop: -Spacing.XS,
  },
  personText: {
    flex: 1,
    gap: 2,
  },
  rank: {
    width: 20,
    fontFamily: font.medium,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.MEDIUM,
    textAlign: 'center',
  },
  personName: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
    fontWeight: FontWeight.MEDIUM,
  },
  personHint: {
    fontFamily: font.regular,
    fontSize: FontSize.XXS + 1,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.XS,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  admitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.S,
    minHeight: 36,
    borderRadius: BorderRadius.L,
  },
  admitLabel: {
    fontFamily: font.semibold,
    fontSize: FontSize.XXS + 1,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  empty: {
    textAlign: 'center',
    fontFamily: font.regular,
    fontSize: FontSize.S,
    paddingVertical: Spacing.L,
  },
  emptyInline: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    paddingVertical: Spacing.XS,
  },
});
