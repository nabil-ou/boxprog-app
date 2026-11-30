import { router } from 'expo-router';
import { useState } from 'react';

import { AppDrawer } from '@/components/AppDrawer';
import { ModeHome } from '@/components/chrono/ModeHome';
import type { HomeFormat } from '@/lib/chrono/types';
import { useChronoConfig } from '@/providers/ChronoProvider';

export default function ChronoHomeScreen() {
  const { cfg, openFormat, openEmpty, openFavorite, deleteFavorite } = useChronoConfig();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const goSetup = () => router.push('/(tabs)/chrono/setup');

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
        onOpenMenu={() => setDrawerOpen(true)}
        favorites={cfg.favs}
        onOpenFavorite={onOpenFavorite}
        onDeleteFavorite={deleteFavorite}
      />
      <AppDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
