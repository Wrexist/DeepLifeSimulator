/**
 * WLP-9 (swarm 3): the parenting quota read "3/3 this week" with all three
 * actions still left, where every other "N/M this week" in the app means used.
 * It says what is left now.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createTestGameState } from '../helpers/createTestGameState';
import type { ChildInfo, GameState } from '@/contexts/game/types';

let mockGameState: GameState;
const mockSetGameState = jest.fn((updater: GameState | ((prev: GameState) => GameState)) => {
  mockGameState = typeof updater === 'function' ? updater(mockGameState) : updater;
});

jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({
    gameState: mockGameState,
    setGameState: mockSetGameState,
    saveGame: jest.fn(),
    moveInTogether: jest.fn(),
    haveChild: jest.fn(),
  }),
}));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FamilyTab = require('@/components/FamilyTab').default;

const kid = (parenting?: ChildInfo['parenting']): ChildInfo =>
  ({ id: 'kid_jordan', name: 'Kid Jordan', age: 8, gender: 'male', happiness: 50, relationshipScore: 80, parenting }) as ChildInfo;

function stateWith(child: ChildInfo): GameState {
  const base = createTestGameState();
  return {
    ...base,
    weeksLived: 40,
    stats: { ...base.stats, money: 20000, energy: 100 },
    family: { ...base.family, children: [child] },
  };
}

function openSheetTexts(): string[] {
  let renderer: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    renderer = TestRenderer.create(<FamilyTab embedded />);
  });
  const figure = renderer!.root.find(
    (n) => n.props?.testID === 'family-figure-press-kid_jordan' && typeof n.props?.onPress === 'function',
  );
  act(() => figure.props.onPress());
  const texts = renderer!.root
    .findAll((n) => n.props?.children !== undefined && typeof n.type === 'string')
    .map((n) => [].concat(n.props.children).filter((c) => typeof c === 'string' || typeof c === 'number').join(''));
  act(() => renderer!.unmount());
  return texts;
}

describe('WLP-9: the parenting quota says what is left', () => {
  it('nothing used: "3 left this week", never "3/3 this week"', () => {
    mockGameState = stateWith(kid());
    const texts = openSheetTexts();
    expect(texts).toContain('3 left this week');
    expect(texts).not.toContain('3/3 this week');
  });

  it('one used this week: "2 left this week"', () => {
    mockGameState = stateWith(kid({ weekStamp: 40, actionsThisWeek: 1 } as ChildInfo['parenting']));
    expect(openSheetTexts()).toContain('2 left this week');
  });
});
