/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * HOME-3: the Happiness breakdown projects next week the way the tick applies
 * it. Decay first at full strength, then the week's other rows as ONE net move,
 * scaled by the happiness taper when it is a gain (GameActionsContext, the
 * Program 14 block). It used to add the raw rows, so at 80 with +13 housing it
 * promised 92 where the tick gives about 89.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { makeRealEstate } from '../helpers/makeRealEstate';
import { projectWeeklyHappiness } from '@/lib/economy/happinessProjection';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { projectWeeklyVitalDrift } from '@/lib/economy/vitalDrift';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(() => false),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState }),
}));

import HappinessBreakdownModal from '@/components/HappinessBreakdownModal';

describe('projectWeeklyHappiness', () => {
  it('matches the tick at 80: decay at full strength, the net gain tapered', () => {
    // The report's numbers: +13 housing, +2 bond, -1 job, -1 decay.
    const afterDecay = 79;
    expect(projectWeeklyHappiness(80, -1, 14)).toBeCloseTo(afterDecay + scaledHappinessGain(afterDecay, 14), 6);
    expect(projectWeeklyHappiness(80, -1, 14)).toBeLessThan(93);
    expect(projectWeeklyHappiness(80, -1, 14)).toBeGreaterThan(89);
  });

  it('pays full value below 55 and never scales a loss', () => {
    expect(projectWeeklyHappiness(40, -2, 5)).toBe(43);
    expect(projectWeeklyHappiness(90, -1, -6)).toBe(83);
  });

  it('stays inside 0-100', () => {
    expect(projectWeeklyHappiness(100, 0, 50)).toBe(100);
    expect(projectWeeklyHappiness(3, -4, -10)).toBe(0);
  });
});

describe('the Happiness breakdown sheet', () => {
  function render(state: GameState) {
    mockState = state;
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<HappinessBreakdownModal visible onClose={() => {}} />); });
    const json = JSON.stringify(tree.toJSON());
    act(() => tree.unmount());
    return json;
  }

  it('at 80 with a +13 home shows the tapered projection and says why', () => {
    const state = createTestGameState({
      currentJob: undefined,
      relationships: [],
      realEstate: [makeRealEstate({ currentResidence: true, weeklyHappiness: 13 })],
    });
    state.stats = { ...state.stats, happiness: 80 };
    const json = render(state);
    const decay = projectWeeklyVitalDrift(state).causes.find((c) => c.id === 'decay')?.happiness ?? 0;
    const expected = Math.round(projectWeeklyHappiness(80, Math.min(0, decay), 13));
    const raw = Math.round(80 + decay + 13);
    expect(expected).toBeLessThan(raw);
    expect(json).toContain(`Projected Next Week: ${expected} / 100`);
    expect(json).not.toContain(`Projected Next Week: ${raw} / 100`);
    // The hero sub-line (exact string); the summary bullet carries a longer one.
    expect(json).toContain('"Gains count for less the happier you are"');
  });

  it('below the taper the line is absent', () => {
    const state = createTestGameState({
      currentJob: undefined,
      relationships: [],
      realEstate: [makeRealEstate({ currentResidence: true, weeklyHappiness: 5 })],
    });
    state.stats = { ...state.stats, happiness: 30 };
    expect(render(state)).not.toContain('"Gains count for less the happier you are"');
  });
});
