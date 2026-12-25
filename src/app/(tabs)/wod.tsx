import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { tabBarInset } from '@/components/AppTabBar';
import { CHRONO_MINI_BAR_HEIGHT } from '@/components/chrono/ChronoMiniBar';
import { BlockCard } from '@/components/today/BlockCard';
import { BlockSheet } from '@/components/today/BlockSheet';
import { TodayHeader } from '@/components/today/TodayHeader';
import { useTvBarSpace } from '@/components/tv/TvMiniBar';
import { useFeedbacks } from '@/hooks/useFeedbacks';
import { useScoreSummary } from '@/hooks/useScoreSummary';
import { readStoredTrackId, storeTrackId, useTracks } from '@/hooks/useTracks';
import { useWeek } from '@/hooks/useWeek';
import { mondayOf, todayIso } from '@/lib/dates';
import { Spacing, textStyles } from '@/lib/theme';
import { boxLevel, coachingRunning, feedbackOn, type Block, type Track } from '@/lib/types';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand, useIsCoachingClient } from '@/providers/BoxProvider';
import { useChronoConfig } from '@/providers/ChronoProvider';
import { useChronoRun } from '@/providers/ChronoRunProvider';

function resolveTrack(tracks: Track[] | null, selectedId: string | null, boxId: string): Track | null {
  if (!tracks?.length) return null;
  const chosen = selectedId ? tracks.find((t) => t.id === selectedId) : undefined;
  if (chosen) return chosen;
  // Coaching en cours : le WOD s'ouvre sur la programmation perso. En pause, pas encore commencé ou terminé : sur
  // celle de la box, et la piste perso reste dans le sélecteur (historique, séances déjà publiées).
  const today = todayIso();
  const personal = tracks.find((t) => coachingRunning(t, today));
  if (personal) return personal;
  // Le dernier choix ne rouvre qu'une programmation de la box : une piste perso choisie un jour ne revient pas
  // d'office pendant une pause ou après la fin.
  const stored = readStoredTrackId(boxId);
  return tracks.find((t) => t.id === stored && !t.member_id) ?? tracks.find((t) => t.is_default) ?? tracks[0];
}

export default function WodScreen() {
  const { session } = useAuth();
  const box = useActiveBox();
  const c = useBrand();
  // Client coaché hors box : seule sa piste perso (member_id = id de sa fiche), sans classement de la box.
  const coaching = useIsCoachingClient();
  const insets = useSafeAreaInsets();
  // Barre « Sur la TV » (coachs) : le bas du contenu reste visible au-dessus.
  const tvBar = useTvBarSpace();
  const t = textStyles(c);
  const today = todayIso();
  const params = useLocalSearchParams<{ day?: string; trackId?: string }>();
  const [day, setDay] = useState(today);
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [sheetBlock, setSheetBlock] = useState<Block | null>(null);
  const memberLevel = boxLevel(box, box.my_level);
  const { wodBrief, home: chronoHome } = useChronoConfig();
  const { minimized } = useChronoRun();
  const [focus, setFocus] = useState<{ id: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const blockY = useRef(new Map<string, number>());
  // Un chrono lancé hors des onglets (fiche d'un coaché) ne vise aucun bloc du WOD : ne rien replier.
  const focusId = minimized && !chronoHome ? wodBrief?.blockId : undefined;

  useEffect(() => {
    if (!focusId) return;
    setFocus({ id: focusId });
    // Wait for the other blocks to finish collapsing so the target's offset is final.
    const timer = setTimeout(() => {
      const y = blockY.current.get(focusId);
      if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - Spacing.M), animated: true });
    }, 300);
    return () => clearTimeout(timer);
  }, [focusId]);

  const paramDay = typeof params.day === 'string' ? params.day : Array.isArray(params.day) ? params.day[0] : undefined;
  const paramTrackId =
    typeof params.trackId === 'string' ? params.trackId : Array.isArray(params.trackId) ? params.trackId[0] : undefined;

  useEffect(() => {
    if (paramDay) setDay(paramDay);
    if (paramTrackId) {
      setSelectedTrackId(paramTrackId);
      storeTrackId(box.id, paramTrackId);
    }
  }, [paramDay, paramTrackId, box.id]);

  const monday = mondayOf(day);
  const { tracks } = useTracks(box.id, coaching ? box.my_coaching : session?.user.id);
  const track = resolveTrack(tracks, selectedTrackId, box.id);
  const trackId = track?.id ?? null;
  const { days: week, loading, error } = useWeek(box.id, monday, trackId);
  const blocks = useMemo(() => week?.find((d) => d.day === day)?.blocks ?? [], [week, day]);

  const scoreIds = useMemo(() => blocks.filter((b) => b.score_type).map((b) => b.id), [blocks]);
  const feedbackKinds = box.feedback_kinds;
  const feedbackIds = useMemo(
    () => blocks.filter((b) => feedbackOn(b, { feedback_kinds: feedbackKinds })).map((b) => b.id),
    [blocks, feedbackKinds],
  );
  const scores = useScoreSummary(scoreIds);
  const feedbacks = useFeedbacks(feedbackIds);

  const selectTrack = (next: Track) => {
    setSelectedTrackId(next.id);
    storeTrackId(box.id, next.id);
  };

  const closeSheet = () => {
    setSheetBlock(null);
    scores.reload();
    feedbacks.reload();
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <TodayHeader
        tracks={tracks || []}
        selectedTrackId={trackId}
        onSelectTrack={selectTrack}
        day={day}
        today={today}
        onDayChange={setDay}
      />

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.body,
          {
            paddingBottom:
              tabBarInset(insets.bottom) + (minimized ? CHRONO_MINI_BAR_HEIGHT + Spacing.S : 0) + tvBar,
          },
        ]}
        keyboardShouldPersistTaps="handled">
        {!tracks || (loading && !week) ? (
          <ActivityIndicator color={c.link} style={styles.spinner} />
        ) : error ? (
          <Text style={[t.body, styles.empty, { color: c.danger }]}>{error}</Text>
        ) : !blocks.length ? (
          <Text style={[t.body, styles.empty]}>
            {coaching ? 'Ton coach n’a pas publié de séance pour ce jour.' : 'Pas de programmation publiée pour ce jour.'}
          </Text>
        ) : (
          blocks.map((b) => (
            <View key={b.id} onLayout={(e) => blockY.current.set(b.id, e.nativeEvent.layout.y)}>
              <BlockCard
                block={b}
                memberLevel={memberLevel}
                kindColors={box.kind_colors}
                box={box}
                myScore={scores.mine.get(b.id)}
                scoreCount={scores.count.get(b.id) || 0}
                myFeedback={feedbacks.mine.get(b.id)}
                onNote={() => setSheetBlock(b)}
                onScores={coaching ? undefined : () => router.push(`/scores/${b.id}`)}
                focus={focus}
              />
            </View>
          ))
        )}
      </ScrollView>

      {sheetBlock ? (
        <BlockSheet
          key={sheetBlock.id}
          block={sheetBlock}
          myFeedback={feedbacks.mine.get(sheetBlock.id)}
          memberLevel={memberLevel}
          onClose={closeSheet}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    padding: Spacing.M,
    gap: Spacing.S,
  },
  spinner: {
    marginTop: Spacing.XXL,
  },
  empty: {
    marginTop: Spacing.XL,
    textAlign: 'center',
    paddingHorizontal: Spacing.S,
  },
});
