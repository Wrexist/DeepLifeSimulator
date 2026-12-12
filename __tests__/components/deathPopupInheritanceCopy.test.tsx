import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup from '@/components/DeathPopup';
import type { ChildInfo, GameState } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { calculateChildInheritance } from '@/lib/prestige/childStats';
import { computeInheritance } from '@/lib/legacy/inheritance';
import { settleAdultOutcome } from '@/lib/legacy/childSimulation';
import { formatMoney } from '@/utils/moneyFormatting';

/**
 * SOC-4: the death screen listed the whole estate under "Inheritance
 * Breakdown" while the heir receives a cash share of it and none of the assets.
 * The section is the estate now, the share is stated from the real payout
 * function, and the heir card's figure comes from that same function.
 */
const adult: ChildInfo = {
  id: 'adult-heir',
  name: 'Ada',
  type: 'child',
  relationshipScore: 70,
  personality: 'Calm',
  gender: 'female',
  age: 24,
};

const DEFAULT_KIDS = [adult];
function SeedDeath({ kids = DEFAULT_KIDS }: { kids?: ChildInfo[] }) {
  const { setGameState } = useGame();
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      weeksLived: 2_000,
      stats: { ...prev.stats, health: 0, money: 2_000_000 },
      family: { ...prev.family, children: kids },
    }));
  }, [setGameState, kids]);
  return null;
}

let latest: GameState | null = null;
function Capture() {
  const { gameState } = useGame();
  latest = gameState;
  return null;
}

describe('SOC-4 - the death screen is honest about the inheritance', () => {
  it('titles the estate, states the share, and quotes the real payout on the heir card', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <Capture />
        <DeathPopup />
      </>,
    );
    act(() => {});
    // One scroll now (S2 M1): the estate and the heir picker are on it.
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain('Your estate');
    expect(json).not.toContain('Inheritance Breakdown');
    expect(json).toMatch(/Your heir receives 10% of the estate/);
    expect(json).toContain('do not inherit your properties or other companies');

    // The heir card's amount is `calculateChildInheritance` on the estate, for
    // the adult child settled exactly as the transition settles them (SOC-1).
    const state = latest ?? createTestGameState();
    const settled = settleAdultOutcome(adult, state);
    const expected = calculateChildInheritance(computeInheritance(state).totalNetWorth, settled);
    expect(expected).toBeGreaterThan(0);
    expect(json).toContain(formatMoney(computeInheritance(state).totalNetWorth));
    // The heir picker is handed exactly that figure for the heir.
    const picker = renderer.root.find((n) => n.props?.testID === 'death-heir-picker' && Array.isArray(n.props?.candidates));
    expect(picker.props.candidates).toHaveLength(1);
    expect(picker.props.candidates[0].inheritance).toBe(expected);
    unmount();
  });

  it('quotes what the heir is actually paid: the estate share plus their own savings (the PrestigeModal figure)', () => {
    const saver: ChildInfo = {
      ...adult,
      id: 'saver-heir',
      savings: 12_345,
      educationLevel: 'university',
      careerPath: 'professional',
    };
    const kids = [saver];
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath kids={kids} />
        <Capture />
        <DeathPopup />
      </>,
    );
    act(() => {});
    const state = latest ?? createTestGameState();
    const settled = settleAdultOutcome(saver, state);
    const estate = computeInheritance(state).totalNetWorth;
    // createChildGameState: max(0, share) + max(0, savings). PrestigeModal's
    // heirCandidates use the same sum.
    const paid = Math.max(0, calculateChildInheritance(estate, settled)) + Math.max(0, saver.savings || 0);
    const prestigeFigure = Math.max(0, calculateChildInheritance(estate, saver)) + Math.max(0, saver.savings || 0);
    expect(paid).toBe(prestigeFigure);
    const picker = renderer.root.find((n) => n.props?.testID === 'death-heir-picker' && Array.isArray(n.props?.candidates));
    expect(picker.props.candidates[0].inheritance).toBe(paid);
    expect(picker.props.candidates[0].inheritance).toBeGreaterThan(calculateChildInheritance(estate, settled));
    unmount();
  });
});
