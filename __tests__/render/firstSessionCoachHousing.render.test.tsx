/**
 * D6 (jury 2026-12-09): a life with no home loses ~10 happiness a week, and a
 * new player learned the $45 room existed from the obituary. The numbers stay;
 * the first-session coach now names the room while the player is homeless, and
 * the steps whose CTA has no action of their own send the player to Housing.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import FirstSessionCoach, { COACH_HOUSING_ROUTE } from '@/components/FirstSessionCoach';
import type { GameState } from '@/contexts/game/types';
import { CHEAPEST_ROOM } from '@/lib/goals/vitalAlerts';
import { createTestGameState } from '../helpers/createTestGameState';

let mockState: GameState;
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/utils/storageWrapper', () => ({ lazyAsyncStorage: {
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}),
} }));
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(),
}));

const fresh = (over: Partial<GameState> = {}): GameState => {
  const base = createTestGameState({ currentJob: undefined });
  return {
    ...base,
    realEstate: [],
    rental: undefined,
    lifetimeStatistics: { ...base.lifetimeStatistics!, totalWeeksWorked: 0 },
    weekResult: { incomeEarned: 0 },
    ...over,
  };
};

const hired = (s: GameState): GameState => {
  const career = s.careers[0];
  return { ...s, currentJob: career.id, careers: [{ ...career, applied: true, accepted: true }] };
};

const render = async () => {
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => { tree = TestRenderer.create(<FirstSessionCoach />); });
  return tree;
};
const text = (tree: TestRenderer.ReactTestRenderer) => JSON.stringify(tree.toJSON());

beforeEach(() => mockPush.mockClear());

it('the route is the one the Home no_home tip uses', () => {
  expect(COACH_HOUSING_ROUTE).toBe('/(tabs)/life?segment=shop');
});

it('names the cheapest room on the first step when homeless', async () => {
  mockState = fresh();
  const tree = await render();
  expect(text(tree)).toContain('Choose your first job');
  expect(text(tree)).toContain(`$${CHEAPEST_ROOM.weeklyRent}/wk`);
  expect(CHEAPEST_ROOM.weeklyRent).toBe(45);
  act(() => tree.unmount());
});

it('says nothing about rooms once the player has a home', async () => {
  mockState = fresh({ rental: { tierId: 'shared-room', startedWeek: 0 } });
  const tree = await render();
  expect(text(tree)).toContain('Choose your first job');
  expect(text(tree)).not.toContain('/wk');
  act(() => tree.unmount());
});

it('hired but homeless: the room is the next action and the CTA opens Housing', async () => {
  mockState = hired(fresh());
  const tree = await render();
  expect(text(tree)).toContain('Hired. Now find a place to live');
  expect(text(tree)).toContain(`$${CHEAPEST_ROOM.weeklyRent}/wk`);
  act(() => tree.root.findByProps({ accessibilityLabel: 'Find a room' }).props.onPress());
  expect(mockPush).toHaveBeenCalledWith(COACH_HOUSING_ROUTE);
  // The card stays up, and flips to the plain step once a room is rented.
  expect(tree.toJSON()).not.toBeNull();
  mockState = { ...mockState, rental: { tierId: 'shared-room', startedWeek: 0 } };
  await act(async () => { tree.update(<FirstSessionCoach />); });
  expect(text(tree)).toContain('Hired. Now live a week');
  expect(text(tree)).not.toContain('/wk');
  act(() => tree.unmount());
});

it('housed and hired: unchanged "live a week" step', async () => {
  mockState = hired(fresh({ rental: { tierId: 'shared-room', startedWeek: 0 } }));
  const tree = await render();
  expect(text(tree)).toContain('Hired. Now live a week');
  act(() => tree.root.findByProps({ accessibilityLabel: 'Got it' }).props.onPress());
  expect(mockPush).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('first paid week while homeless: the payoff names the room and its CTA opens Housing', async () => {
  const s = hired(fresh());
  mockState = s;
  const tree = await render();
  mockState = {
    ...s,
    lifetimeStatistics: { ...s.lifetimeStatistics!, totalWeeksWorked: 1 },
    weekResult: { incomeEarned: 110 },
  };
  await act(async () => { tree.update(<FirstSessionCoach />); });
  expect(text(tree)).toContain('Your first paid week');
  expect(text(tree)).toContain(`$${CHEAPEST_ROOM.weeklyRent}/wk`);
  act(() => tree.root.findByProps({ accessibilityLabel: 'Find a room' }).props.onPress());
  expect(mockPush).toHaveBeenCalledWith(COACH_HOUSING_ROUTE);
  expect(tree.toJSON()).toBeNull();
  act(() => tree.unmount());
});
