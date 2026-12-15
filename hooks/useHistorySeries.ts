/**
 * One recorded weekly series (v61 `history`) for a chart, subscribed narrowly:
 * the component re-renders when the history object changes (once a tick), not
 * on every state write. Juror P2-8: cash, health, happiness, energy and
 * company revenue were recorded and drawn nowhere.
 */
import { useMemo } from 'react';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { readSeries, type CoreSeriesKey, type SeriesPoint } from '@/lib/history/ring';

export function useHistorySeries(key: CoreSeriesKey): { points: SeriesPoint[]; lifeStartWeek: number | undefined } {
  const history = useGameSelector((s) => s.history);
  const lifeStartWeek = useGameSelector((s) => s.lifeStartWeek);
  const points = useMemo(() => readSeries(history, key), [history, key]);
  return { points, lifeStartWeek };
}

/** A 0-100 vital, as a chart reads it. */
export const formatVitalPoint = (n: number): string => `${Math.round(n)}`;
