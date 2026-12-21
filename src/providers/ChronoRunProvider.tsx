import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { useChronoRunner } from '@/hooks/useChronoRunner';
import type { RunSnapshot } from '@/lib/chrono/types';
import { useChronoConfig } from '@/providers/ChronoProvider';

interface ChronoRunControls {
  begin: () => boolean;
  reset: () => void;
  togglePause: () => void;
  /** Passe à la partie suivante (départ, phase d'intervalle, round d'EMOM, bloc) ; termine la séance à la dernière. */
  skip: () => void;
  /** Synchronous: true from `begin` until `reset`, even when the session is done. */
  isRunning: () => boolean;
  minimized: boolean;
  setMinimized: (minimized: boolean) => void;
}

const ControlsContext = createContext<ChronoRunControls | null>(null);
// The snapshot changes on every tick: kept apart so control-only consumers don't re-render.
const SnapContext = createContext<RunSnapshot | null>(null);

export function useChronoRun() {
  const ctx = useContext(ControlsContext);
  if (!ctx) throw new Error('useChronoRun hors ChronoRunProvider');
  return ctx;
}

export function useChronoSnap() {
  const ctx = useContext(SnapContext);
  if (!ctx) throw new Error('useChronoSnap hors ChronoRunProvider');
  return ctx;
}

/** Keeps the running chrono alive outside the full-screen board, so it can be minimized. */
export function ChronoRunProvider({ children }: { children: ReactNode }) {
  const { cfg } = useChronoConfig();
  const { snap, begin, reset, togglePause, skip, isRunning } = useChronoRunner(cfg);
  const [minimized, setMinimized] = useState(false);

  const controls = useMemo(
    () => ({ begin, reset, togglePause, skip, isRunning, minimized, setMinimized }),
    [begin, reset, togglePause, skip, isRunning, minimized],
  );

  return (
    <ControlsContext.Provider value={controls}>
      <SnapContext.Provider value={snap}>{children}</SnapContext.Provider>
    </ControlsContext.Provider>
  );
}
