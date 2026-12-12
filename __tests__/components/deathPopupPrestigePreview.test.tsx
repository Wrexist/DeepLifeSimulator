import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup from '@/components/DeathPopup';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { calculatePrestigePoints } from '@/lib/prestige/prestigePoints';
import { defaultPrestigeData, getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';

/**
 * LATE-10 (swarm pass 2): the death screen's "Prestige Points Earned" block
 * was measured on the ESTATE value, which leaves out family businesses. A
 * first-life founder whose net worth clears the threshold only with the
 * family business saw no block at all, although `executePrestige` would have
 * paid. It now reads `prestigeNetWorth`, the figure the model gates on.
 */
function SeedDeath() {
  const { setGameState } = useGame();
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      weeksLived: 2_000,
      generationNumber: 1,
      stats: { ...prev.stats, health: 0, money: 2_000_000 },
      // $200k/week -> valued at $10.4M, designated as a family business.
      companies: [{ id: 'fam', name: 'Fam Co', type: 'factory', weeklyIncome: 200_000, foundedWeek: 10 }] as never,
      company: undefined,
      familyBusinesses: [
        { companyId: 'fam', foundedGeneration: 1, generationsHeld: 0, brandValue: 0, reputation: 50 },
      ],
    }));
  }, [setGameState]);
  return null;
}

let latest: GameState | null = null;
function Capture() {
  const { gameState } = useGame();
  latest = gameState;
  return null;
}

describe('LATE-10 - the prestige preview uses the prestige net worth', () => {
  it('shows the block when only the family business clears the threshold', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <Capture />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const state = latest ?? createTestGameState();
    const threshold = getPrestigeThreshold(0);
    // Premise: the estate is below the threshold, the prestige figure above it.
    expect(computeInheritance(state).totalNetWorth).toBeLessThan(threshold);
    expect(prestigeNetWorth(state)).toBeGreaterThanOrEqual(threshold);

    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain('Prestige points earned');
    const expected = calculatePrestigePoints(
      state,
      prestigeNetWorth(state),
      state.prestige || defaultPrestigeData,
      'reset',
    ).total;
    expect(expected).toBeGreaterThan(0);
    expect(json).toContain(`"${expected.toLocaleString('en-US')} pts"`);
    unmount();
  });
});
