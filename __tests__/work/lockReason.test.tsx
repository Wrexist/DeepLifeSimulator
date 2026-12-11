import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import Work from '@/app/(tabs)/work';

/**
 * PLAY-3: the Work board's lock-reason chain had no reputation branch, so a
 * reputation-gated card (Campaign Volunteer, Reputation 20+) fell through to
 * the generic fallback and told an unemployed player with nothing pending
 * "Another application is pending."
 */
function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState) {
  const { renderer, unmount } = renderWithProviders(
    <>
      <Seed state={state} />
      <Work />
    </>,
  );
  act(() => {});
  // Stage 6: careers that are not a next step live in the "Switch careers"
  // disclosure, collapsed by default. Open it; the reason chain is the same.
  const fold = renderer.root.findAll(
    (n) => typeof n.props.accessibilityLabel === 'string' && /^Switch careers/.test(n.props.accessibilityLabel) && typeof n.props.onPress === 'function',
  )[0];
  if (fold) act(() => { fold.props.onPress(); });
  return { json: () => JSON.stringify(renderer.toJSON()), unmount };
}

describe('Work board - reputation-gated careers say why they are locked (PLAY-3)', () => {
  it('names the reputation shortfall instead of a pending application', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      currentJob: undefined,
      isRetired: false,
      careers: base.careers.map((c) => ({ ...c, applied: false, accepted: false })),
      stats: { ...base.stats, reputation: 0 },
    });
    const { json, unmount } = mount(state);
    const out = json();
    expect(out).toContain('Campaign Volunteer');
    expect(out).toContain('Reach Reputation 20 (you have 0).');
    expect(out).not.toContain('Another application is pending.');
    unmount();
  });
});
