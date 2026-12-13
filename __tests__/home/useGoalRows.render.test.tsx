/**
 * HOME-16: Home's goal rows re-render only when a row changes, not on every
 * state mutation (they used to select the whole state).
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { useGoalRows } from '@/components/home/useGoalRows';

// `useLiveOps` selects the whole state itself (hooks/useLiveOps.ts, handed off),
// so it is held stable here to measure what useGoalRows adds on its own.
const mockLiveOps = { events: [], all: [], claimable: 0, weeksThisLife: 0, context: {} };
jest.mock('@/hooks/useLiveOps', () => ({ useLiveOps: () => mockLiveOps }));

let renders = 0;
let setState!: ReturnType<typeof useSetGameState>;
function Probe() {
  setState = useSetGameState();
  useGoalRows();
  renders++;
  return null;
}

it('an unrelated state change does not re-render a goal-row reader (useLiveOps held stable)', () => {
  const { unmount } = renderWithProviders(<Probe />);
  try {
    const before = renders;
    act(() => setState((prev) => ({ ...prev, settings: { ...prev.settings, hapticFeedback: !prev.settings?.hapticFeedback } })));
    act(() => setState((prev) => ({ ...prev, lastLogin: (prev.lastLogin ?? 0) + 1 })));
    expect(renders).toBe(before);
  } finally { unmount(); }
});
