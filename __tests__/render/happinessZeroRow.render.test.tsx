/* eslint-disable import/first -- jest.mock must run before these imports */
/**
 * VIS2-26: the "Nobody close yet" happiness income row has value 0 and printed
 * a green "+0". Zero has no direction: it reads "0" in the neutral text colour.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { accent } from '@/lib/config/theme';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(() => false),
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState }),
}));

import HappinessBreakdownModal from '@/components/HappinessBreakdownModal';

it('a life with nobody close shows a neutral "0", not a green "+0"', () => {
  mockState = createTestGameState({ currentJob: undefined, relationships: [] });
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => { tree = TestRenderer.create(<HappinessBreakdownModal visible onClose={() => {}} />); });
  const json = JSON.stringify(tree.toJSON());
  expect(json).toContain('Nobody close yet');
  expect(json).not.toContain('"+0"');
  const zero = tree.root.findAllByType(Text).find((t) => t.props.children === '0');
  expect(zero).toBeDefined();
  const style = zero!.props.style;
  const merged = Array.isArray(style) ? Object.assign({}, ...style.flat(Infinity).filter(Boolean)) : style;
  expect(merged.color).not.toBe(accent.success);
  act(() => tree.unmount());
});
