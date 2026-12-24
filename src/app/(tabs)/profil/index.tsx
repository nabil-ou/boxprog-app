import { router } from 'expo-router';
import { Camera, ChartNoAxesColumn, Settings, Trophy, User } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_ICON_STROKE } from '@/components/AppIcon';
import { tabBarInset } from '@/components/AppTabBar';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { FormError } from '@/components/FormError';
import { HapticPressable } from '@/components/HapticPressable';
import { PrimaryHeader } from '@/components/PrimaryHeader';
import { AthleteSheet } from '@/components/profile/AthleteSheet';
import { BadgesPreview } from '@/components/profile/BadgesPreview';
import { ObjectivesSection } from '@/components/profile/ObjectivesSection';
import { ProfileShortcut } from '@/components/profile/ProfileShortcut';
import { SessionStatsCard } from '@/components/profile/SessionStatsCard';
import { useTvBarSpace } from '@/components/tv/TvMiniBar';
import {
  loadAthlete,
  saveAthlete,
  type Athlete,
  type AthleteInput,
} from '@/lib/athlete';
import {
  CameraPermissionError,
  CameraUnavailableError,
  openAppSettings,
  pickAvatarJpeg,
  removeAvatar,
  uploadAvatar,
  type AvatarSource,
} from '@/lib/avatar';
import { BorderRadius, FontSize, FontWeight, Spacing, font, softShadow } from '@/lib/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useActiveBox, useBrand, useIsCoachingClient } from '@/providers/BoxProvider';

export default function ProfileScreen() {
  const { session } = useAuth();
  const box = useActiveBox();
  const c = useBrand();
  // Client coaché hors box : ni séances réservées, ni badges de présence, ni statistiques.
  const coaching = useIsCoachingClient();
  const insets = useSafeAreaInsets();
  // Barre « Sur la TV » (coachs) : le bas du contenu reste visible au-dessus.
  const tvBar = useTvBarSpace();
  const userId = session?.user.id;
  const [athlete, setAthlete] = useState<Athlete | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const fallback = (session?.user.user_metadata?.full_name as string) || '';
    loadAthlete(userId, fallback).then(
      (next) => {
        if (!alive) return;
        setAthlete(next);
        setError(null);
      },
      (err: unknown) => {
        if (alive) setError(err instanceof Error ? err.message : 'Impossible de charger le profil');
      },
    );
    return () => {
      alive = false;
    };
  }, [userId, session?.user.user_metadata?.full_name]);

  const changePhoto = async (source: AvatarSource) => {
    if (!userId) return;
    setPhotoBusy(true);
    setError(null);
    try {
      const picked = await pickAvatarJpeg(source);
      if (picked.status !== 'picked') return;
      const url = await uploadAvatar(userId, picked.uri);
      setAthlete((current) => (current ? { ...current, avatarUrl: url } : current));
    } catch (err) {
      if (err instanceof CameraPermissionError) {
        Alert.alert(
          'Appareil photo bloqué',
          'Autorise l’accès à l’appareil photo dans les réglages pour prendre une photo.',
          [
            { text: 'Annuler', style: 'cancel' },
            { text: 'Ouvrir les réglages', onPress: () => openAppSettings() },
          ],
        );
      } else if (err instanceof CameraUnavailableError) {
        Alert.alert(
          'Appareil photo indisponible',
          'Cet appareil n’a pas d’appareil photo. Choisis plutôt une photo dans la galerie.',
        );
      } else {
        setError(err instanceof Error ? err.message : 'Impossible de mettre la photo à jour');
      }
    } finally {
      setPhotoBusy(false);
    }
  };

  const clearPhoto = async () => {
    if (!userId) return;
    setPhotoBusy(true);
    setError(null);
    try {
      await removeAvatar(userId);
      setAthlete((current) => (current ? { ...current, avatarUrl: null } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de retirer la photo');
    } finally {
      setPhotoBusy(false);
    }
  };

  // Même menu que Nudge : ActionSheetIOS évite le plantage Alert → galerie.
  const onPhoto = () => {
    if (!athlete || photoBusy) return;
    const actions: { label: string; run: () => void; destructive?: boolean }[] = [
      { label: 'Prendre une photo', run: () => void changePhoto('camera') },
      { label: 'Choisir dans la galerie', run: () => void changePhoto('library') },
    ];
    if (athlete.avatarUrl) {
      actions.push({ label: 'Retirer la photo', run: () => void clearPhoto(), destructive: true });
    }

    if (Platform.OS === 'ios') {
      const destructiveIndex = actions.findIndex((action) => action.destructive);
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [...actions.map((action) => action.label), 'Annuler'],
          cancelButtonIndex: actions.length,
          destructiveButtonIndex: destructiveIndex >= 0 ? destructiveIndex : undefined,
        },
        (index) => actions[index]?.run(),
      );
      return;
    }

    Alert.alert(
      athlete.avatarUrl ? 'Changer la photo' : 'Ajouter une photo',
      undefined,
      actions.map((action) => ({
        text: action.label,
        style: action.destructive ? ('destructive' as const) : ('default' as const),
        onPress: action.run,
      })),
      { cancelable: true },
    );
  };

  const onSave = async (input: AthleteInput) => {
    if (!userId) return 'Session expirée';
    try {
      const fullName = await saveAthlete(userId, input);
      setAthlete((current) =>
        current
          ? {
              ...current,
              ...input,
              fullName,
            }
          : current,
      );
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Impossible d’enregistrer la fiche';
    }
  };

  const name = athlete?.fullName.trim() || 'Ton nom';

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <PrimaryHeader
        title="Profil"
        icon={User}
        right={
          <HapticPressable
            accessibilityRole="button"
            accessibilityLabel="Paramètres"
            hitSlop={8}
            onPress={() => router.push('/(tabs)/profil/parametres')}>
            <Settings size={22} color={c.onPrimary} strokeWidth={APP_ICON_STROKE} />
          </HapticPressable>
        }
      />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: tabBarInset(insets.bottom) + tvBar }]}
        showsVerticalScrollIndicator={false}>
        {error ? <FormError message={error} /> : null}
        {!athlete && !error ? (
          <ActivityIndicator color={c.link} style={{ marginTop: Spacing.XL }} />
        ) : athlete ? (
          <>
            <View style={[styles.identity, softShadow, { backgroundColor: c.surface }]}>
              <HapticPressable
                accessibilityRole="button"
                accessibilityLabel="Photo de profil"
                onPress={onPhoto}
                disabled={photoBusy}>
                <Avatar name={name} uri={athlete.avatarUrl} size={72} />
                <View style={[styles.badge, { backgroundColor: c.accent, borderColor: c.surface }]}>
                  {photoBusy ? (
                    <ActivityIndicator color={c.onAccent} size="small" />
                  ) : (
                    <Camera size={12} color={c.onAccent} strokeWidth={APP_ICON_STROKE} />
                  )}
                </View>
              </HapticPressable>
              <View style={styles.identityBody}>
                <Text
                  style={[styles.name, { color: athlete.fullName.trim() ? c.text : c.muted }]}
                  numberOfLines={1}>
                  {name}
                </Text>
                <Button
                  label="Modifier ma fiche"
                  variant="outline"
                  onPress={() => setEditing(true)}
                  style={styles.editBtn}
                />
              </View>
            </View>

            <View style={styles.shortcuts}>
              <ProfileShortcut
                label="Mes PR"
                icon={Trophy}
                onPress={() => router.push('/(tabs)/records')}
              />
              {coaching ? null : (
                <ProfileShortcut
                  label="Statistiques"
                  icon={ChartNoAxesColumn}
                  onPress={() => router.push('/(tabs)/profil/statistiques')}
                />
              )}
            </View>

            {coaching ? null : (
              <>
                <SessionStatsCard boxId={box.id} />
                <BadgesPreview />
                <ObjectivesSection />
              </>
            )}
          </>
        ) : null}
      </ScrollView>
      {editing && athlete ? (
        <AthleteSheet
          initial={{
            firstName: athlete.firstName,
            lastName: athlete.lastName,
            birthDate: athlete.birthDate,
            heightCm: athlete.heightCm,
            weightKg: athlete.weightKg,
          }}
          onClose={() => setEditing(false)}
          onSave={onSave}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: {
    padding: Spacing.M,
    gap: Spacing.M,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.M,
    borderRadius: BorderRadius.XL,
    padding: Spacing.M,
  },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: BorderRadius.FULL,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityBody: {
    flex: 1,
    gap: Spacing.XS,
  },
  name: {
    fontFamily: font.semibold,
    fontSize: FontSize.L,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  editBtn: {
    alignSelf: 'flex-start',
    minHeight: 36,
    paddingVertical: Spacing.XS,
    paddingHorizontal: Spacing.S,
  },
  shortcuts: {
    flexDirection: 'row',
    gap: Spacing.S,
  },
});
