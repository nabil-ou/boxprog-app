import { useEffect, useMemo, useState } from 'react';

import { customSummary, timerSummary, tvBlockNames, tvClock, tvTimerPlan, type TvPaired } from '@/lib/tv';

/**
 * Timer chargé sur l'écran TV, vu de l'app (télécommande, tableau) : noms des blocs, blocs chronométrés, bloc ou
 * chrono perso chargé, son titre (« WOD · AMRAP 14' ») et son état à l'heure du serveur (`offset` : heure du
 * serveur - heure du téléphone, en ms).
 * Le composant qui l'utilise se redessine 4 fois par seconde tant que le timer tourne.
 */
export function useTvTimer(remote: TvPaired | null, offset: number) {
  const names = useMemo(() => tvBlockNames(remote?.blocks ?? []), [remote?.blocks]);
  const loaded = remote?.blocks.find((b) => b.id === remote.timer.block);
  // Chrono créé depuis la télécommande, sans bloc.
  const custom = remote?.timer.plan ? { name: remote.timer.name ?? '', plan: remote.timer.plan } : null;
  const plan = useMemo(() => (remote ? tvTimerPlan(loaded, remote.timer) : []), [loaded, remote]);
  const timed = (remote?.blocks ?? []).filter((b) => b.timer_format);

  const running = remote?.timer.started != null;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [running]);

  const clock = plan.length && remote ? tvClock(plan, remote.timer, Date.now() + offset) : null;
  const title = custom
    ? `${custom.name || 'Chrono'} · ${customSummary(custom.plan)}`
    : loaded
      ? `${names.get(loaded.id) ?? loaded.title} · ${timerSummary(loaded)}`
      : '';
  return { names, loaded, custom, timed, clock, title };
}
