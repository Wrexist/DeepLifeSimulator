/**
 * Home's zone-3 recap row (immersive Stage 5, S1 §2): LastWeekRecap's compact
 * variant is one line, "+$30 · -5 happiness · -3 health", and a chevron that
 * expands to the existing full recap. Same gates as the card: nothing to say,
 * no row.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import DepthCard from '@/components/ui/DepthCard';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(),
}));
jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
jest.mock('@/utils/feedbackSystem', () => ({ useFeedback: () => ({ haptic: jest.fn() }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
let mockDrift = { health: 0, happiness: 0 };
jest.mock('@/lib/economy/vitalDrift', () => ({
  projectWeeklyVitalDrift: () => mockDrift,
  driftDrainLabels: () => ['No home'],
}));

// eslint-disable-next-line import/first
import LastWeekRecap, { recapSummaryLine } from '@/components/LastWeekRecap';

function render(el: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(el);
  });
  return tree;
}

describe('recapSummaryLine', () => {
  it('money, then each vital drifting enough to name', () => {
    expect(recapSummaryLine({ moneyMoved: true, net: 30, happinessDrift: -5, healthDrift: -3 })).toBe('+$30 cash · each week -5 happiness, -3 health');
    expect(recapSummaryLine({ moneyMoved: true, net: -1200, happinessDrift: -1, healthDrift: 0 })).toBe('-$1,200 cash');
    expect(recapSummaryLine({ moneyMoved: false, net: 0, happinessDrift: 0, healthDrift: 0 })).toBe('A quiet week for your wallet');
  });
});

describe('LastWeekRecap variant="compact"', () => {
  beforeEach(() => {
    mockDrift = { health: -3, happiness: -5 };
    mockState = createTestGameState({
      weeksLived: 5,
      weekResult: { netChange: 30, incomeEarned: 500, expensesPaid: 470 },
    });
  });

  it('is one e1 line with a chevron, and expands to the full recap', () => {
    const tree = render(<LastWeekRecap variant="compact" />);
    const row = tree.root.findByType(DepthCard);
    expect(row.props.level ?? 'e1').toBe('e1');
    const json = () => JSON.stringify(tree.toJSON());
    expect(json()).toContain('+$30 cash · each week -5 happiness, -3 health');
    expect(json()).not.toContain('YOUR WEEK, LIVED');

    const toggle = tree.root.find((n) => n.props.accessibilityLabel === 'Your week: +$30 cash · each week -5 happiness, -3 health' && typeof n.props.onPress === 'function');
    expect(toggle.props.accessibilityState).toEqual({ expanded: false });
    act(() => toggle.props.onPress());
    expect(json()).toContain('YOUR WEEK, LIVED');
    act(() => toggle.props.onPress());
    expect(json()).not.toContain('YOUR WEEK, LIVED');
    act(() => tree.unmount());
  });

  it('renders nothing when the card would render nothing', () => {
    mockState = createTestGameState({ weeksLived: 5, weekResult: undefined });
    const tree = render(<LastWeekRecap variant="compact" />);
    expect(tree.toJSON()).toBeNull();
    act(() => tree.unmount());
  });

  it('the default is still the full card', () => {
    const tree = render(<LastWeekRecap />);
    expect(JSON.stringify(tree.toJSON())).toContain('YOUR WEEK, LIVED');
    expect(tree.root.findAllByType(DepthCard)).toHaveLength(0);
    act(() => tree.unmount());
  });
});
