/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * IM4-01: the HUD breakdown sheets as waterfalls.
 *
 *   - each vital sheet draws a waterfall whose end bar is the projection the
 *     hero prints, and a "why it moved" line naming the biggest driver;
 *   - the waterfall carries a text summary for screen readers;
 *   - the "How X works" essay is collapsed by default;
 *   - Money's hero is a neutral NumberHero (no green), and last week's cash
 *     flow is a waterfall read from `weekResult`.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { __resetSectionCollapseForTests } from '@/utils/sectionCollapse';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(() => false),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

import HealthBreakdownModal from '@/components/HealthBreakdownModal';
import HappinessBreakdownModal from '@/components/HappinessBreakdownModal';
import EnergyBreakdownModal from '@/components/EnergyBreakdownModal';
import MoneyBreakdownModal from '@/components/MoneyBreakdownModal';
import Waterfall from '@/components/ui/Waterfall';
import NumberHero from '@/components/ui/NumberHero';
import StatBreakdownModal from '@/components/ui/StatBreakdownModal';

beforeEach(() => __resetSectionCollapseForTests());

function render(el: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(el); });
  return tree;
}

const textOf = (node: ReactTestInstance): string =>
  node
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [].concat(n.props.children).filter((c) => typeof c === 'string' || typeof c === 'number').join(''))
    .join('|');

function homelessJobless(): GameState {
  const s = createTestGameState({ currentJob: undefined, realEstate: [], rental: undefined, relationships: [] });
  return { ...s, stats: { ...s.stats, health: 60, happiness: 60, energy: 50 } };
}

describe.each([
  ['Health', HealthBreakdownModal, 'How health works', "Paused educations don't affect health"],
  ['Happiness', HappinessBreakdownModal, 'How happiness works', "Paused educations don't affect happiness"],
  ['Energy', EnergyBreakdownModal, 'How energy works', "Paused educations don't drain energy"],
] as const)('%s breakdown sheet', (_name, Modal, essayTitle, essayLine) => {
  it('draws a waterfall that ends on the hero projection, with a text summary', () => {
    mockState = homelessJobless();
    const tree = render(<Modal visible onClose={() => {}} />);
    const sheet = tree.root.findByType(StatBreakdownModal);
    const projected = String(sheet.props.hero.subLines[0].text).match(/Projected Next Week: (\d+)/)![1];
    const wf = tree.root.findByType(Waterfall);
    const bars = wf.props.model.bars;
    expect(bars[bars.length - 1]).toMatchObject({ kind: 'end', to: Number(projected) });
    expect(bars[0]).toMatchObject({ kind: 'start' });
    const summary = tree.root.findAll((n) => n.props.testID === 'stat-breakdown-waterfall' && n.props.accessibilityRole === 'image')[0];
    expect(summary.props.accessibilityLabel).toMatch(/^Now \d+\./);
    expect(summary.props.accessibilityLabel).toContain(`Next week ${projected}.`);
    act(() => tree.unmount());
  });

  it('says why it moved in one plain line', () => {
    mockState = homelessJobless();
    const tree = render(<Modal visible onClose={() => {}} />);
    const reason = tree.root.findAll((n) => n.props.testID === 'stat-breakdown-reason' && (n.type as unknown) === 'Text')[0];
    const line = [].concat(reason.props.children).join('');
    expect(line).toMatch(/^(Down \d+|Up \d+|Stays at \d+|No change) next week\./);
    expect(line).not.toMatch(/[!—]/);
    act(() => tree.unmount());
  });

  it('keeps the explainer behind a collapsed disclosure', () => {
    mockState = homelessJobless();
    const tree = render(<Modal visible onClose={() => {}} />);
    const all = textOf(tree.root);
    expect(all).toContain(essayTitle);
    expect(all).not.toContain(essayLine);
    act(() => tree.unmount());
  });
});

describe('the homeless, jobless life names its biggest drain', () => {
  it('Health: the housing penalty or decay, never a gain', () => {
    mockState = homelessJobless();
    const tree = render(<HealthBreakdownModal visible onClose={() => {}} />);
    const sheet = tree.root.findByType(StatBreakdownModal);
    expect(sheet.props.reason).toMatch(/^Down \d+ next week\. Biggest drain: /);
    act(() => tree.unmount());
  });
});

describe('Money sheet', () => {
  it('the cash hero is a neutral NumberHero, never green', () => {
    mockState = createTestGameState();
    mockState = { ...mockState, stats: { ...mockState.stats, money: 9_282_000 }, weekResult: undefined };
    const tree = render(<MoneyBreakdownModal visible onClose={() => {}} />);
    const hero = tree.root.findByType(NumberHero);
    expect(hero.props.value).toBe(9_282_000);
    expect(hero.props.tint).toBeUndefined();
    const json = JSON.stringify(tree.toJSON());
    expect(json).not.toContain('#22C55E');
    expect(json).not.toContain('#16A34A');
    // No week played yet: no cash-flow chart.
    expect(tree.root.findAllByType(Waterfall)).toHaveLength(0);
    act(() => tree.unmount());
  });

  it("draws last week's cash flow from weekResult, ending on the tick's net", () => {
    mockState = createTestGameState();
    mockState = {
      ...mockState,
      weekResult: { incomeEarned: 1_500, expensesPaid: 600, netChange: 900, luckyBonus: 100 },
    };
    const tree = render(<MoneyBreakdownModal visible onClose={() => {}} />);
    const wf = tree.root.findByType(Waterfall);
    expect(wf.props.model.bars.map((b: { id: string; value: number }) => [b.id, b.value])).toEqual([
      ['pay', 1_400],
      ['lucky', 100],
      ['expenses', -600],
      ['end', 900],
    ]);
    expect(textOf(tree.root)).toContain("Last week's cash flow");
    act(() => tree.unmount());
  });
});
