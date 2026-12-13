/**
 * LATE-1 UI wiring: executePrestige gates on `prestigeNetWorth` (net worth
 * without the family businesses the life inherited). Home's lead, the
 * modal's confirm, the stats/preview cards and `isPrestigeAvailable` must read
 * the same figure, or Home offers a prestige the model refuses.
 *
 * Stage 5 (immersive): the gradient `PrestigeButton` is gone. Home's lead
 * card shows the prestige only when `isPrestigeAvailable` says so (the lead
 * choice in `app/(tabs)/home.tsx`), and the figure it prints is
 * `prestigeNetWorth` - so the button half of this test now asserts that
 * figure, not the deleted button's "PRESTIGE AVAILABLE!" label.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { executePrestige } from '@/lib/prestige/prestigeExecution';
import { getPrestigeThreshold, isPrestigeAvailable } from '@/lib/prestige/prestigeTypes';
import { netWorth } from '@/lib/progress/achievements';
import { gameAlert } from '@/utils/gameAlert';
import HomeLeadCard from '@/components/home/HomeLeadCard';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { formatMoney } from '@/utils/moneyFormatting';
import { pickHomeLead } from '@/lib/home/rankHomeRows';
import PrestigeModal from '@/components/PrestigeModal';

let mockState: GameState;
const mockExecute = jest.fn();
const mockSave = jest.fn();
jest.mock('@/contexts/game', () => ({
  useGame: () => ({ gameState: mockState, executePrestige: mockExecute, saveGame: mockSave }),
}));
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (sel: (s: GameState) => unknown) => sel(mockState),
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/LifeStoryModal', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ui/ConfettiBurst', () => ({ __esModule: true, default: () => null }));
jest.mock('@/utils/haptics', () => ({ haptic: { light: jest.fn(), heavy: jest.fn(), success: jest.fn() } }));
jest.mock('@/utils/gameAlert', () => ({ gameAlert: jest.fn() }));

/** A life that inherited a $1M/week family bank ($52M of raw net worth) at week 0. */
function inheritedLife(): GameState {
  const base = createTestGameState();
  const founder = createTestGameState({
    weeksLived: 600,
    lifeStartWeek: 0,
    stats: { ...base.stats, money: 1_000 },
    bankSavings: 0,
    loans: [],
    realEstate: [],
    companies: [{ id: 'fam_bank', name: 'Family Bank', weeklyIncome: 1_000_000, foundedWeek: 10, employees: 200 } as never],
    familyBusinesses: [{ companyId: 'fam_bank', foundedGeneration: 1, generationsHeld: 0, brandValue: 0, reputation: 50 }],
  });
  const next = executePrestige(founder, 'reset');
  expect(next).not.toBe(founder);
  return next;
}

function text(renderer: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(renderer.toJSON());
}

/** First tap opens the confirmation step, the second confirms. */
function pressPrestige(modal: TestRenderer.ReactTestRenderer): void {
  const action = () => modal.root.findAll((n) => n.props.testID === 'prestige-primary' && typeof n.props.onPress === 'function' && n.props.accessibilityState !== undefined)[0];
  act(() => { action().props.onPress(); });
  act(() => { action().props.onPress(); });
}

beforeEach(() => {
  mockExecute.mockReset();
  mockSave.mockReset();
  (gameAlert as jest.Mock).mockReset();
});

describe('LATE-1 - every prestige gate agrees with executePrestige on an inherited family business', () => {
  it('raw net worth clears the bar, but the model, isPrestigeAvailable, the button and the modal all refuse', () => {
    mockState = inheritedLife();
    // The trap: the raw figure is over the threshold.
    expect(netWorth(mockState)).toBeGreaterThan(getPrestigeThreshold(1));
    // The model refuses.
    expect(executePrestige(mockState, 'reset')).toBe(mockState);
    // So does the shared gate.
    expect(isPrestigeAvailable(mockState)).toBe(false);

    // Home never picks the prestige lead here (the decision Home makes, review
    // S5)...
    expect(pickHomeLead({ lethalTip: false, prestigeAvailable: isPrestigeAvailable(mockState), hasTip: false })).not.toBe('prestige');
    // ...and the card, if drawn, prints the model's figure, which is under the
    // bar, never the raw net worth that clears it.
    let button!: TestRenderer.ReactTestRenderer;
    act(() => { button = TestRenderer.create(<HomeLeadCard lead="prestige" onPrestige={jest.fn()} onShowGoalDetails={jest.fn()} />); });
    expect(prestigeNetWorth(mockState)).toBeLessThan(getPrestigeThreshold(1));
    expect(text(button)).toContain(formatMoney(prestigeNetWorth(mockState)));
    expect(text(button)).not.toContain(formatMoney(netWorth(mockState)));
    act(() => button.unmount());

    let modal!: TestRenderer.ReactTestRenderer;
    act(() => { modal = TestRenderer.create(<PrestigeModal visible onClose={jest.fn()} />); });
    expect(text(modal)).toContain('Inherited family businesses do not count.');
    pressPrestige(modal);
    expect(mockExecute).not.toHaveBeenCalled();
    expect(gameAlert).toHaveBeenCalledWith('Cannot Prestige', expect.any(String));
    act(() => modal.unmount());
  });

  it('once the life earns the threshold itself, all of them open together', () => {
    const next = inheritedLife();
    mockState = { ...next, weeksLived: (next.weeksLived ?? 0) + 20, stats: { ...next.stats, money: getPrestigeThreshold(1) + 1 } };
    expect(executePrestige(mockState, 'reset')).not.toBe(mockState);
    expect(isPrestigeAvailable(mockState)).toBe(true);

    expect(pickHomeLead({ lethalTip: false, prestigeAvailable: isPrestigeAvailable(mockState), hasTip: false })).toBe('prestige');
    let button!: TestRenderer.ReactTestRenderer;
    act(() => { button = TestRenderer.create(<HomeLeadCard lead="prestige" onPrestige={jest.fn()} onShowGoalDetails={jest.fn()} />); });
    expect(text(button)).toContain('Prestige available');
    expect(text(button)).toContain(formatMoney(prestigeNetWorth(mockState)));
    act(() => button.unmount());

    mockExecute.mockResolvedValue('ok');
    mockSave.mockResolvedValue(true);
    let modal!: TestRenderer.ReactTestRenderer;
    act(() => { modal = TestRenderer.create(<PrestigeModal visible onClose={jest.fn()} />); });
    pressPrestige(modal);
    expect(gameAlert).not.toHaveBeenCalledWith('Cannot Prestige', expect.any(String));
    expect(mockExecute).toHaveBeenCalledTimes(1);
    act(() => modal.unmount());
  });
});
