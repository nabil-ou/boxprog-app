import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Check, Lock, Share as ShareIcon, Target, Trophy } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { Badge3D, badgeFileUrl, preloadBadge, type Badge3DHandle } from '@/components/badges';
import type { BadgeId } from '@/components/badges/catalog';
import { Button } from '@/components/Button';
import { GoBackButton } from '@/components/GoBackButton';
import { BadgeThumb } from '@/components/profile/BadgeThumb';
import {
  LOCKED_OPACITY,
  lockedBlurRadius,
  tierLook,
  tierShades,
} from '@/components/profile/badgeTierLook';
import { ProgressBar } from '@/components/profile/ProgressBar';
import { TierHalo } from '@/components/profile/TierHalo';
import { shareTrophy } from '@/components/profile/shareTrophy';
import { TierPill } from '@/components/profile/TierPill';
import {
  badgeArtId,
  badgeMark,
  badgePrMovementId,
  type BadgeWithStatus,
  formatTierLabel,
  progressTowards,
  tierGoalLabel,
  tierUnlockedOn,
} from '@/lib/badges';
import {
  formatPrDate,
  formatPrNumber,
  formatPrValue,
  getMovement,
  type PersonalRecord,
  type PrCategory,
  type PrFamilyId,
  type PrMovement,
} from '@/lib/records';
import {
  BorderRadius,
  FontSize,
  FontWeight,
  Spacing,
  font,
  luminance,
  softShadow,
} from '@/lib/theme';
import { useActiveBox, useBrand, useIsCoachingClient } from '@/providers/BoxProvider';

const BADGE_3D_HEIGHT = 300;
/** Boutons ronds retour / partager, posés sur l'écran à la place d'un header. */
const TOP_BUTTON = 40;
const HALO_SIZE = 360;
const TIER_MEDAL = 60;

const CATEGORY_LABELS: Record<PrCategory, string> = {
  lift: 'Force',
  gym: 'Gymnastique',
  cardio: 'Cardio',
  benchmarks: 'Benchmarks',
};

/** Dans « lift », seuls l'épaulé, l'arraché et le jeté relèvent de l'haltérophilie ; squats, presses et soulevés de terre sont de la force. */
const WEIGHTLIFTING: ReadonlySet<PrFamilyId> = new Set(['cleans', 'snatches', 'jerks', 'olympic']);

function categoryLabel(m: PrMovement) {
  return WEIGHTLIFTING.has(m.family) ? 'Haltérophilie' : CATEGORY_LABELS[m.category];
}

/** Visuel d'un palier : couleur si gagné, version grise (ou badge atténué) sinon. */
function TierMedal({
  artId,
  unlocked,
  fallback,
}: {
  artId: BadgeId;
  unlocked: boolean;
  /** affiché si le visuel n'est pas disponible (pas encore en ligne, hors connexion…) */
  fallback: React.ReactNode;
}) {
  const lockedUri = badgeFileUrl(artId, 'thumb_locked.png');
  const colorUri = badgeFileUrl(artId, 'thumb.png');
  const [failed, setFailed] = useState<string[]>([]);
  const gray = !unlocked && !failed.includes(lockedUri);
  const uri = gray ? lockedUri : colorUri;

  if (failed.includes(colorUri) && !gray) return <>{fallback}</>;

  return (
    <Image
      source={{ uri }}
      style={[styles.tierMedal, !unlocked && { opacity: gray ? LOCKED_OPACITY : 0.38 }]}
      blurRadius={unlocked ? 0 : lockedBlurRadius(TIER_MEDAL)}
      resizeMode="contain"
      accessible={false}
      accessibilityIgnoresInvertColors
      onError={() => setFailed((prev) => (prev.includes(uri) ? prev : [...prev, uri]))}
    />
  );
}

/** Trophée en grand : badge 3D sur son halo, niveaux, record. */
export function TrophyDetail({
  badge,
  rows,
  owner = 'me',
  showRecords = true,
  objective,
  onOpenPr,
}: {
  badge: BadgeWithStatus | undefined;
  /** PR à l'origine du trophée, pour dater chaque niveau. */
  rows: PersonalRecord[] | null;
  /** `member` : trophée d'un autre adhérent, en lecture seule (ni objectif ni partage). */
  owner?: 'me' | 'member';
  /** false : l'adhérent ne partage que sa collection, ni record ni accès à ses PR. */
  showRecords?: boolean;
  objective?: { pinned: boolean; onChange: (on: boolean) => void };
  onOpenPr: () => void;
}) {
  const c = useBrand();
  const box = useActiveBox();
  // Client coaché hors box : son sexe vient de sa fiche, que seul le coach modifie.
  const coaching = useIsCoachingClient();
  const insets = useSafeAreaInsets();
  const mine = owner === 'me';
  const dark = luminance(c.background) < 0.2;
  const [art3dFailed, setArt3dFailed] = useState(false);
  /** Palier choisi dans « Ma progression » (null = palier atteint). */
  const [shownTier, setShownTier] = useState<number | null>(null);
  /** Palier réellement à l'écran en 3D : le halo change de couleur avec lui, pas au tap. */
  const [tierOnScreen, setTierOnScreen] = useState<number | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const trophy3d = useRef<Badge3DHandle>(null);
  const [sharing, setSharing] = useState(false);

  // Paliers débloqués : téléchargés dès l'ouverture, puis préparés sur le GPU par Badge3D
  // pendant que le badge est au repos, pour passer de l'un à l'autre sans à-coup.
  const movementId = badge?.movementId;
  const reachedTier = badge?.tierIndex ?? -1;
  const unlockedArtIds = useMemo(() => {
    if (!movementId) return [];
    const ids: string[] = [];
    for (let i = 0; i <= reachedTier; i++) {
      const art = badgeArtId(movementId, i);
      if (art) ids.push(art);
    }
    return ids;
  }, [movementId, reachedTier]);
  useEffect(() => {
    for (const art of unlockedArtIds) preloadBadge(art);
  }, [unlockedArtIds]);

  if (!badge) {
    return (
      <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top + Spacing.XS }]}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        <View style={styles.topBarInline}>
          <View style={[styles.topButton, softShadow, { backgroundColor: c.surface }]}>
            <GoBackButton color={c.text} />
          </View>
        </View>
        <Text style={[styles.missing, { color: c.muted }]}>Trophée introuvable</Text>
      </View>
    );
  }

  const locked = badge.tierIndex < 0;
  const canBeObjective = objective != null && badge.nextTarget != null;
  const movement = getMovement(badgePrMovementId(badge, null));
  const category = movement ? categoryLabel(movement) : null;

  const selected = shownTier ?? Math.max(badge.tierIndex, 0);
  const selectedUnlocked = badge.tierIndex >= selected;
  const selectedTarget = badge.tiers[selected];
  const unlockedOn = selectedUnlocked
    ? tierUnlockedOn(rows, badge, selectedTarget)
    : null;

  // Badge 3D du palier choisi ; sinon (verrouillé, pas de visuel, échec) la vignette 2D.
  const art3dId = locked || art3dFailed ? null : badgeArtId(badge.movementId, selected);
  const haloTier = art3dId
    ? (tierOnScreen ?? selected)
    : selectedUnlocked
      ? selected
      : -1;

  const nextIndex = badge.nextTarget != null ? badge.tierIndex + 1 : null;

  const showTier = (index: number) => {
    setShownTier(index);
    // Instantané : un scroll animé (~300 ms) donne l'impression que le badge 3D s'arrête.
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const onBadgeShown = (artId: string) => {
    const index = badge.tiers.findIndex((_, i) => badgeArtId(badge.movementId, i) === artId);
    if (index >= 0) setTierOnScreen(index);
  };

  // Partage le niveau affiché (texte + image du trophée tel qu'il est à l'écran).
  const share = async () => {
    if (sharing) return;
    const tier = art3dId ? (tierOnScreen ?? selected) : selected;
    setSharing(true);
    await shareTrophy({
      message: `Trophée ${badge.name} débloqué sur ${box.name} : niveau ${tierLook(tier).label} (${formatTierLabel(
        badge.tiers[tier],
        badge.unit,
      )}) 💪`,
      artId: badgeArtId(badge.movementId, tier),
      snapshot: art3dId ? () => trophy3d.current?.snapshot() ?? Promise.resolve(null) : undefined,
    });
    setSharing(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + Spacing.XS,
            paddingBottom: Math.max(insets.bottom, Spacing.M) + Spacing.XL,
          },
        ]}
        showsVerticalScrollIndicator={false}>
        {/* même hauteur que les boutons du haut : la catégorie s'aligne entre eux */}
        <View style={styles.eyebrowRow}>
          {category ? (
            <>
              <View style={[styles.eyebrowLine, { backgroundColor: c.border }]} />
              <Text style={[styles.eyebrow, { color: c.secondary }]}>
                {category.toUpperCase()}
              </Text>
              <View style={[styles.eyebrowLine, { backgroundColor: c.border }]} />
            </>
          ) : null}
        </View>

        <View style={styles.hero}>
          <View style={styles.halo} pointerEvents="none">
            <TierHalo tierIndex={haloTier} size={HALO_SIZE} dark={dark} />
          </View>
          {art3dId ? (
            <Badge3D
              ref={trophy3d}
              id={art3dId}
              height={BADGE_3D_HEIGHT}
              warmIds={unlockedArtIds}
              onShown={onBadgeShown}
              onError={() => setArt3dFailed(true)}
            />
          ) : (
            <BadgeThumb
              badge={{ ...badge, tierIndex: selectedUnlocked ? selected : -1 }}
              size={180}
              showLabel={false}
            />
          )}
        </View>

        <TierPill tierIndex={selected} unlocked={selectedUnlocked} style={styles.pill} />

        <View style={styles.titleBlock}>
          <Text style={[styles.name, { color: c.text }]}>{badge.name}</Text>
          <Text style={[styles.goal, { color: c.secondary }]}>
            {tierGoalLabel(selectedTarget, badge.unit)}
          </Text>
          {badge.scale ? (
            <Text style={[styles.scale, { color: c.muted }]}>
              {badge.scale.sex === 'F' ? 'Barème femmes' : 'Barème hommes'}
              {badge.scale.assumed ? ' (sexe non renseigné)' : ''}
            </Text>
          ) : null}
        </View>

        <View style={[styles.statsCard, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
          {showRecords ? (
            <>
              <View style={styles.stat}>
                <Text style={[styles.statLabel, { color: c.secondary }]}>{mine ? 'Mon record' : 'Son record'}</Text>
                <Text style={[styles.statValue, { color: c.text }]}>
                  {badge.best > 0 ? formatPrValue(badge.best, badge.unit) : '—'}
                </Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: c.border }]} />
            </>
          ) : null}
          <View style={styles.stat}>
            <Text style={[styles.statLabel, { color: c.secondary }]}>
              {selectedUnlocked ? 'Débloqué le' : 'Objectif'}
            </Text>
            <Text style={[styles.statValue, { color: c.text }]}>
              {selectedUnlocked
                ? unlockedOn
                  ? formatPrDate(unlockedOn)
                  : '—'
                : formatTierLabel(selectedTarget, badge.unit)}
            </Text>
          </View>
        </View>

        <View style={styles.sectionRow}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>{mine ? 'Ma progression' : 'Sa progression'}</Text>
          <View style={[styles.sectionLine, { backgroundColor: c.border }]} />
        </View>

        <View style={styles.tierRow}>
          {badge.tiers.map((target, index) => {
            const done = badge.tierIndex >= index;
            const isSelected = selected === index;
            const tl = tierLook(index);
            const ts = tierShades(tl, c.surface, dark);
            const artId = badgeArtId(badge.movementId, index);
            // pièce aux couleurs du niveau, pour les trophées sans visuel (ou visuel indisponible)
            const coin = (
              <View
                style={[
                  styles.tierCoin,
                  done
                    ? { backgroundColor: ts.soft, borderColor: tl.metal }
                    : { backgroundColor: c.raised, borderColor: c.border },
                ]}>
                <Text style={[styles.tierCoinTxt, { color: done ? ts.ink : c.muted }]}>
                  {badgeMark(badge)}
                </Text>
              </View>
            );
            return (
              <Pressable
                key={`${badge.id}-${target}`}
                disabled={!done}
                onPress={() => showTier(index)}
                accessibilityRole={done ? 'button' : undefined}
                accessibilityLabel={`Niveau ${tl.label}, ${formatTierLabel(target, badge.unit)}, ${
                  done ? 'débloqué' : 'à débloquer'
                }`}
                accessibilityState={done ? { selected: isSelected } : undefined}
                accessibilityHint={done ? 'Affiche ce niveau' : undefined}
                style={({ pressed }) => [
                  styles.tierCell,
                  isSelected
                    ? { backgroundColor: ts.softer, borderColor: ts.border }
                    : { borderColor: 'transparent' },
                  pressed && { opacity: 0.7 },
                ]}>
                {artId ? (
                  <TierMedal artId={artId} unlocked={done} fallback={coin} />
                ) : (
                  coin
                )}
                <View
                  style={[
                    styles.tierState,
                    { backgroundColor: done ? tl.metal : 'transparent' },
                  ]}>
                  {done ? (
                    <Check size={10} color="#FFFFFF" strokeWidth={3.4} />
                  ) : (
                    <Lock size={12} color={c.muted} strokeWidth={2.4} />
                  )}
                </View>
                <Text
                  style={[
                    styles.tierLabel,
                    { color: isSelected ? ts.ink : done ? c.text : c.muted },
                  ]}>
                  {tl.label.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.nextCard, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={[styles.nextIcon, { backgroundColor: c.raised }]}>
            {nextIndex != null ? (
              <Lock size={20} color={c.text} strokeWidth={APP_ICON_STROKE} />
            ) : (
              <Trophy size={20} color={tierLook(3).metal} strokeWidth={APP_ICON_STROKE} />
            )}
          </View>
          <View style={[styles.nextDivider, { backgroundColor: c.border }]} />
          <View style={styles.nextBody}>
            {nextIndex != null && badge.nextTarget != null ? (
              <>
                <Text style={[styles.nextTitle, { color: c.text }]}>Prochain niveau</Text>
                {showRecords ? (
                  <View style={styles.nextProgress}>
                    <View style={styles.nextBar}>
                      <ProgressBar
                        value={progressTowards(badge.best, badge.nextTarget, badge.unit)}
                        height={8}
                      />
                    </View>
                    <Text style={[styles.nextCount, { color: c.secondary }]}>
                      <Text style={[styles.nextCountStrong, { color: c.text }]}>
                        {badge.best > 0 ? formatPrNumber(badge.best, badge.unit) : 0}
                      </Text>
                      {' / '}
                      {formatPrValue(badge.nextTarget, badge.unit)}
                    </Text>
                  </View>
                ) : (
                  <Text style={[styles.nextCount, { color: c.secondary }]}>
                    {formatTierLabel(badge.nextTarget, badge.unit)}
                  </Text>
                )}
              </>
            ) : (
              <>
                <Text style={[styles.nextTitle, { color: c.text }]}>Tous les niveaux débloqués</Text>
              </>
            )}
          </View>
        </View>

        {canBeObjective ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => objective.onChange(!objective.pinned)}
            style={[styles.objectiveRow, softShadow, { backgroundColor: c.surface, borderColor: c.border }]}>
            <View style={[styles.targetIcon, { backgroundColor: c.raised }]}>
              <Target size={18} color={c.accent} strokeWidth={APP_ICON_STROKE} />
            </View>
            <Text style={[styles.objectiveLabel, { color: c.text }]}>En faire mon objectif</Text>
            <Switch
              value={objective.pinned}
              onValueChange={objective.onChange}
              trackColor={{ false: c.border, true: c.accent }}
              thumbColor={c.surface}
            />
          </Pressable>
        ) : null}

        {showRecords ? (
          <Button
            label={mine ? (locked ? 'Ajouter un PR' : 'Voir / ajouter un PR') : 'Voir ses PR'}
            onPress={onOpenPr}
          />
        ) : null}
        {badge.note ? <Text style={[styles.footnote, { color: c.muted }]}>{badge.note}</Text> : null}
        {mine && badge.scale?.assumed && coaching ? (
          <Text style={[styles.footnote, { color: c.muted }]}>
            Barème hommes par défaut. Demande à ton coach d’indiquer ta catégorie sur ta fiche pour le barème adapté.
          </Text>
        ) : mine && badge.scale?.assumed ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/(tabs)/profil/informations')}
            hitSlop={6}>
            <Text style={[styles.footnote, { color: c.muted }]}>
              Barème hommes par défaut.{' '}
              <Text style={[styles.footnoteLink, { color: c.link }]}>Indique ton sexe dans tes informations personnelles</Text>
              {' '}pour le barème adapté.
            </Text>
          </Pressable>
        ) : null}
        {mine ? (
          <Text style={[styles.footnote, { color: c.muted }]}>
            Les trophées se débloquent automatiquement selon ton meilleur PR
          </Text>
        ) : null}
      </ScrollView>

      <View style={[styles.topBar, { top: insets.top + Spacing.XS }]} pointerEvents="box-none">
        <View style={[styles.topButton, softShadow, { backgroundColor: c.surface }]}>
          <GoBackButton color={c.text} />
        </View>
        {locked || !mine ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Partager ce trophée"
            hitSlop={8}
            disabled={sharing}
            onPress={() => void share()}
            style={({ pressed }) => [
              styles.topButton,
              softShadow,
              { backgroundColor: c.surface, opacity: pressed || sharing ? 0.6 : 1 },
            ]}>
            <ShareIcon size={19} color={c.text} strokeWidth={APP_ICON_STROKE} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: Spacing.M,
    gap: Spacing.M,
    alignItems: 'stretch',
  },
  missing: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
    textAlign: 'center',
    marginTop: Spacing.XL,
  },
  topBar: {
    position: 'absolute',
    left: Spacing.M,
    right: Spacing.M,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  topBarInline: {
    paddingHorizontal: Spacing.M,
    alignItems: 'flex-start',
  },
  topButton: {
    width: TOP_BUTTON,
    height: TOP_BUTTON,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrowRow: {
    height: TOP_BUTTON,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.S,
    // laisse la place des boutons ronds de chaque côté
    paddingHorizontal: TOP_BUTTON + Spacing.XS,
  },
  eyebrowLine: {
    flex: 1,
    maxWidth: 72,
    height: StyleSheet.hairlineWidth,
  },
  eyebrow: {
    fontFamily: font.semibold,
    fontSize: FontSize.XS,
    fontWeight: FontWeight.SEMI_BOLD,
    letterSpacing: 2.4,
  },
  hero: {
    height: BADGE_3D_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -Spacing.XS,
  },
  halo: {
    position: 'absolute',
    top: (BADGE_3D_HEIGHT - HALO_SIZE) / 2,
    alignSelf: 'center',
  },
  pill: {
    marginTop: -Spacing.S,
  },
  titleBlock: {
    alignItems: 'center',
    gap: 2,
    marginTop: -Spacing.XS,
  },
  name: {
    fontFamily: font.bold,
    fontSize: FontSize.XXXL,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: -0.6,
    lineHeight: 38,
    textAlign: 'center',
  },
  goal: {
    fontFamily: font.regular,
    fontSize: FontSize.M,
    textAlign: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.XL,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.M,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  statLabel: {
    fontFamily: font.regular,
    fontSize: FontSize.S,
  },
  statValue: {
    fontFamily: font.bold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.EXTRA_BOLD,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    marginTop: Spacing.XS,
  },
  sectionTitle: {
    fontFamily: font.bold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.EXTRA_BOLD,
  },
  sectionLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  tierRow: {
    flexDirection: 'row',
    gap: Spacing.XS,
  },
  tierCell: {
    flex: 1,
    alignItems: 'center',
    gap: Spacing.XXS,
    paddingTop: Spacing.S,
    paddingBottom: Spacing.S,
    borderRadius: BorderRadius.L,
    borderWidth: 1.5,
  },
  tierMedal: {
    width: TIER_MEDAL,
    height: TIER_MEDAL,
  },
  tierCoin: {
    width: TIER_MEDAL - 8,
    height: TIER_MEDAL - 8,
    marginVertical: 4,
    borderRadius: BorderRadius.FULL,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierCoinTxt: {
    fontFamily: font.bold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.EXTRA_BOLD,
  },
  tierState: {
    width: 18,
    height: 18,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierLabel: {
    fontFamily: font.bold,
    fontSize: FontSize.XXS,
    fontWeight: FontWeight.EXTRA_BOLD,
    letterSpacing: 1.2,
  },
  nextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.M,
    borderRadius: BorderRadius.XL,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.M,
  },
  nextIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.L,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
  },
  nextBody: {
    flex: 1,
    gap: 2,
  },
  nextTitle: {
    fontFamily: font.bold,
    fontSize: FontSize.M,
    fontWeight: FontWeight.EXTRA_BOLD,
  },
  nextProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    marginTop: Spacing.XS,
  },
  nextBar: {
    flex: 1,
  },
  nextCount: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
  },
  nextCountStrong: {
    fontFamily: font.bold,
    fontWeight: FontWeight.EXTRA_BOLD,
  },
  objectiveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.S,
    borderRadius: BorderRadius.XL,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.M,
  },
  targetIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.FULL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  objectiveLabel: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: FontSize.S,
  },
  footnote: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    textAlign: 'center',
  },
  footnoteLink: {
    fontFamily: font.semibold,
    textDecorationLine: 'underline',
  },
  scale: {
    fontFamily: font.regular,
    fontSize: FontSize.XS,
    textAlign: 'center',
    marginTop: 2,
  },
});
