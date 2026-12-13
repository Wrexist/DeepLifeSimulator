/**
 * VIS-6: the first-session coach's CTA was blue, then green, then gold with
 * dark text - the new player's most important button changed colour three
 * times in two minutes. It is now the brand primary on every step (the same
 * fill as the HUD's Next week, which the coach points at); the per-step tone
 * survives only on the small badge icon.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import FirstSessionCoach from '@/components/FirstSessionCoach';
import type { GameState } from '@/contexts/game/types';
import { actionColors } from '@/lib/config/theme';
import { createTestGameState } from '../helpers/createTestGameState';

/** The jest RN mock's StyleSheet.flatten is the identity; merge arrays here. */
type Style = Record<string, unknown>;
function flatten(style: unknown): Style {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
}

// Housed, so these pin the plain steps; the homeless copy (D6) is covered by
// firstSessionCoachHousing.render.test.tsx.
const HOUSED = { tierId: 'shared-room', startedWeek: 0 };
let mockState: GameState;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/utils/storageWrapper', () => ({ lazyAsyncStorage: {
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}),
} }));
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(),
}));

it('uses one CTA fill for the find-work, advance and paid steps', async () => {
  // Walks the steps the way a player does, on one mounted coach (the coach
  // anchors its window on the life it first saw).
  mockState = createTestGameState({ rental: HOUSED, currentJob: undefined });
  mockState = { ...mockState,
    lifetimeStatistics: { ...mockState.lifetimeStatistics!, totalWeeksWorked: 0 },
    weekResult: { incomeEarned: 30 },
  };
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(<FirstSessionCoach />); });
  const update = async (state: GameState) => {
    mockState = state;
    await act(async () => { tree.update(<FirstSessionCoach />); });
  };

  const fills: unknown[] = [];
  const textColors: unknown[] = [];
  const read = (cta: string) => {
    const button = tree.root.findByProps({ accessibilityLabel: cta });
    // The CTA is a Pressable: resolve its style function in the resting state.
    const style = typeof button.props.style === 'function' ? button.props.style({ pressed: false }) : button.props.style;
    fills.push(flatten(style).backgroundColor);
    const label = button.findAll((n) => n.props.children === cta && n.props.style !== undefined)[0];
    textColors.push(flatten(label.props.style).color);
    return button;
  };

  read('Find a job');
  const career = mockState.careers[0];
  await update({ ...mockState, currentJob: career.id, careers: [{ ...career, applied: true, accepted: true }] });
  act(() => read('Got it').props.onPress());
  await update({ ...mockState,
    lifetimeStatistics: { ...mockState.lifetimeStatistics!, totalWeeksWorked: 1 },
    weekResult: { incomeEarned: 140 },
  });
  read('Start playing');
  act(() => tree.unmount());

  expect(fills).toEqual([actionColors.primary, actionColors.primary, actionColors.primary]);
  expect(new Set(textColors).size).toBe(1);
});
