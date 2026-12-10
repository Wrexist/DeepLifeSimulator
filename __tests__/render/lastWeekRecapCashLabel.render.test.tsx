/**
 * Stage 0 task B (tasks/immersive/audit/S1.md, late-game finding 2): the
 * recap's headline is the measured change in WALLET cash over the week just
 * played (`weekResult.netChange`). In the audit's week it read "+$10,419"
 * while net worth fell $70K, with nothing saying it was cash. It is labelled
 * now, and when net worth holds more than wallet cash the card says the two
 * can move in opposite directions.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import LastWeekRecap from '@/components/LastWeekRecap';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { RECAP_CASH_LABEL, RECAP_NET_WORTH_NOTE } from '@/components/homeMoneyLabels';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(),
}));
jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
jest.mock('@/utils/feedbackSystem', () => ({ useFeedback: () => ({ haptic: jest.fn() }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

function render(bankSavings: number): string {
  const base = createTestGameState();
  mockState = createTestGameState({
    weeksLived: 5,
    stats: { ...base.stats, money: 10_419 },
    bankSavings,
    weekResult: { netChange: 10_419, incomeEarned: 16_000, expensesPaid: 5_581 },
  });
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<LastWeekRecap />);
  });
  const json = JSON.stringify(tree.toJSON());
  act(() => tree.unmount());
  return json;
}

it('labels the headline as cash, with no caveat when net worth is only cash', () => {
  const json = render(0);
  expect(json).toContain(RECAP_CASH_LABEL);
  expect(json).toContain('10,419');
  expect(json).not.toContain(RECAP_NET_WORTH_NOTE);
});

it('explains that net worth can diverge when it holds more than wallet cash', () => {
  const json = render(250_000);
  expect(json).toContain(RECAP_CASH_LABEL);
  expect(json).toContain(RECAP_NET_WORTH_NOTE);
});
