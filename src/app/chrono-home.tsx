import { router } from 'expo-router';

import { ModeHome } from '@/components/chrono/ModeHome';
import type { HomeFormat } from '@/lib/chrono/types';
import { useChronoConfig } from '@/providers/ChronoProvider';

/**
 * Accueil du chrono ouvert hors des onglets (header de la fiche d'un coaché), pour un bloc sans chrono programmé :
 * formats, favoris et chrono personnalisé, comme l'onglet Chrono, mais le retour et la réduction ramènent à la fiche.
 * La page d'origine (`home`) est posée par celle qui ouvre cet accueil.
 */
export default function ChronoHomeOutsideTabs() {
  const { cfg, openFormat, openEmpty, openFavorite, deleteFavorite } = useChronoConfig();

  const goSetup = () => router.push('/chrono-setup');

  return (
    <ModeHome
      onSelect={(format: HomeFormat) => {
        openFormat(format);
        goSetup();
      }}
      onCreate={() => {
        openEmpty();
        goSetup();
      }}
      favorites={cfg.favs}
      onOpenFavorite={(id) => {
        openFavorite(id);
        goSetup();
      }}
      onDeleteFavorite={deleteFavorite}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)/chrono');
      }}
    />
  );
}
