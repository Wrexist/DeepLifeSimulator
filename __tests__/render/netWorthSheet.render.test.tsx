/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * HOME-8: the Net Worth sheet is a Sheet with a white NumberHero, neutral rows,
 * and red only on what is owed. It was a BaseModal with a green total card and
 * nine category hues.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { accent, financeColors } from '@/lib/config/theme';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(() => false),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState }),
}));

import NetWorthBreakdownModal from '@/components/NetWorthBreakdownModal';
import Sheet from '@/components/ui/Sheet';
import NumberHero from '@/components/ui/NumberHero';

function render() {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(<NetWorthBreakdownModal visible onClose={() => {}} />); });
  return tree;
}

it('is a Sheet with an untinted NumberHero for the total', () => {
  mockState = createTestGameState();
  mockState.stats = { ...mockState.stats, money: 12_345 };
  const tree = render();
  expect(tree.root.findAllByType(Sheet)).toHaveLength(1);
  const hero = tree.root.findByType(NumberHero);
  expect(hero.props.tint).toBeUndefined();
  const json = JSON.stringify(tree.toJSON()).toLowerCase();
  // The old green card and category hues are gone.
  for (const hex of ['#064e3b', '#6ee7b7', '#0ea5e9', '#ec4899', financeColors.property.toLowerCase(), financeColors.business.toLowerCase()]) {
    expect(json).not.toContain(hex);
  }
  act(() => tree.unmount());
});

it('shows what is owed in red, and nothing else in green', () => {
  mockState = createTestGameState();
  mockState.stats = { ...mockState.stats, money: 1_000 };
  mockState.overdueBalance = 400;
  const tree = render();
  const owed = tree.root.findAllByProps({ testID: 'net-worth-liabilities' });
  expect(owed.length).toBeGreaterThan(0);
  const style = owed[0].props.style;
  const merged = Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style;
  expect(merged.color).toBe(accent.dangerText);
  expect(JSON.stringify(tree.toJSON())).not.toContain(accent.success);
  act(() => tree.unmount());
});
