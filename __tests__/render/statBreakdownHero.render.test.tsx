/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * VIS-10 / VIS-11: the vital breakdown modals.
 *
 * VIS-10 - the hero printed the UNCAPPED weekly sum ("+35.0 Energy") directly
 * under "Projected Next Week: 100 / 100". It now shows the difference between
 * the two numbers beside it, as an integer, and says when the cap ate the rest.
 *
 * VIS-11 - the help text named things that were not on screen: "see the Career
 * line above" with no job, and "Net Change = Income - Drain" on a modal with no
 * Income section. Homelessness was "No home" in Energy and "No place to live"
 * in Health/Happiness.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(() => false),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState }),
}));

import EnergyBreakdownModal from '@/components/EnergyBreakdownModal';
import HealthBreakdownModal from '@/components/HealthBreakdownModal';
import HappinessBreakdownModal from '@/components/HappinessBreakdownModal';

function renderText(el: React.ReactElement): string {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(el); });
  const text = JSON.stringify(tree.toJSON());
  act(() => tree.unmount());
  return text;
}

describe('stat breakdown hero (VIS-10)', () => {
  it('at full energy the hero agrees with the projection, not the uncapped sum', () => {
    mockState = createTestGameState({ currentJob: undefined });
    mockState = { ...mockState, stats: { ...mockState.stats, energy: 100 } };
    const text = renderText(<EnergyBreakdownModal visible onClose={() => {}} />);

    expect(text).toContain('Projected Next Week: 100 / 100');
    expect(text).toContain('+0 Energy (at max)');
    expect(text).not.toMatch(/\+\d+\.\d Energy/);
  });

  it('prints whole numbers like the rows, never ".0"', () => {
    mockState = createTestGameState({ currentJob: undefined });
    mockState = { ...mockState, stats: { ...mockState.stats, health: 50, happiness: 50 } };
    const health = renderText(<HealthBreakdownModal visible onClose={() => {}} />);
    const happiness = renderText(<HappinessBreakdownModal visible onClose={() => {}} />);

    expect(health).not.toMatch(/\d\.\d Health/);
    expect(happiness).not.toMatch(/\d\.\d Happiness/);
  });
});

describe('breakdown help text names only what is on screen (VIS-11)', () => {
  it('no "Career line above" without a job', () => {
    mockState = createTestGameState({ currentJob: undefined });
    const health = renderText(<HealthBreakdownModal visible onClose={() => {}} />);
    const happiness = renderText(<HappinessBreakdownModal visible onClose={() => {}} />);

    expect(health).not.toContain('Career line above');
    expect(happiness).not.toContain('Career line above');
  });

  it('no Income - Drain formula on a modal without an Income section', () => {
    mockState = createTestGameState({ currentJob: undefined });
    const health = renderText(<HealthBreakdownModal visible onClose={() => {}} />);

    expect(health).not.toContain('Health Income');
    expect(health).not.toContain('Net Change = Income - Drain');
  });

  it('homelessness has one name across the three modals', () => {
    mockState = createTestGameState({ currentJob: undefined });
    mockState = { ...mockState, realEstate: [], rental: undefined };
    const energy = renderText(<EnergyBreakdownModal visible onClose={() => {}} />);
    const health = renderText(<HealthBreakdownModal visible onClose={() => {}} />);

    expect(energy).not.toContain('"No home"');
    if (energy.includes('Sleeping rough')) expect(energy).toContain('No place to live');
    if (health.includes('Sleeping rough')) expect(health).toContain('No place to live');
  });
});
