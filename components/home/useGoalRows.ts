/**
 * Goal rows for Home, without re-rendering on every state change (HOME-16).
 *
 * `NextGoalRow` and `GoalsLead` selected the WHOLE state and rebuilt
 * `buildGoalRows` in a memo keyed on it, so every mutation (a cash change, a
 * save stamp) re-rendered both. The rows are plain data, so the selector
 * returns them as one string key - the way Home joins `rankHomeRows` - and the
 * component re-renders only when a row actually changes.
 */
import { useMemo } from 'react';
import { buildGoalRows, type GoalsCardRow } from '@/components/GoalsCard';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { useLiveOps } from '@/hooks/useLiveOps';

export function useGoalRows(): GoalsCardRow[] {
  const { events } = useLiveOps();
  const key = useGameSelector((s) => JSON.stringify(buildGoalRows(s, events)));
  return useMemo(() => JSON.parse(key) as GoalsCardRow[], [key]);
}
