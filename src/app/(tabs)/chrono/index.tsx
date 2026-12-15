import { router } from 'expo-router';

import { ModeHome } from '@/components/chrono/ModeHome';
import type { HomeFormat } from '@/lib/chrono/types';
import { useChronoConfig } from '@/providers/ChronoProvider';

export default function ChronoHomeScreen() {
  const { cfg, openFormat, openEmpty, openFavorite, deleteFavorite, setHome } = useChronoConfig();

  const goSetup = () => {
    // Lancé depuis l'onglet : réduit, le chrono revient au WOD.
    setHome(null);
    router.push('/(tabs)/chrono/setup');
  };

  const onSelect = (format: HomeFormat) => {
    openFormat(format);
    goSetup();
  };

  const onCreate = () => {
    openEmpty();
    goSetup();
  };

  const onOpenFavorite = (id: string) => {
    openFavorite(id);
    goSetup();
  };

  return (
    <>
      <ModeHome
        onSelect={onSelect}
        onCreate={onCreate}
        favorites={cfg.favs}
        onOpenFavorite={onOpenFavorite}
        onDeleteFavorite={deleteFavorite}
      />
    </>
  );
}
