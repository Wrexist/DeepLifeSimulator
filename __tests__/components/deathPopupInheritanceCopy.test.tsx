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

function SeedDeath() {
  const { setGameState } = useGame();
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      weeksLived: 2_000,
      stats: { ...prev.stats, health: 0, money: 2_000_000 },
      family: { ...prev.family, children: [adult] },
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
    // The estate and the heirs live on the Legacy tab.
    const legacyTab = renderer.root.findAll(
      (n) => n.props?.accessibilityRole === 'tab' && n.props?.accessibilityState?.selected === false && typeof n.props?.onPress === 'function',
    )[0];
    expect(legacyTab).toBeDefined();
    act(() => {
      legacyTab.props.onPress();
    });
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain('Your Estate');
    expect(json).not.toContain('Inheritance Breakdown');
    expect(json).toMatch(/Your heir receives 10% of the estate/);
    expect(json).toContain('do not inherit your properties or other companies');

    // The heir card's amount is `calculateChildInheritance` on the estate, for
    // the adult child settled exactly as the transition settles them (SOC-1).
    const state = latest ?? createTestGameState();
    const settled = settleAdultOutcome(adult, state);
    const expected = calculateChildInheritance(computeInheritance(state).totalNetWorth, settled);
    expect(expected).toBeGreaterThan(0);
    expect(json).toContain(formatMoney(expected));
    unmount();
  });
});
