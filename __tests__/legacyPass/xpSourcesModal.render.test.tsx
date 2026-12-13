/**
 * Swarm 3 F2-2 (SOC-7, screen half). The Legacy Pass screen says where XP
 * comes from, right under "N XP to next tier", using the line built from the
 * award table so it cannot name a number the game does not pay.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import LegacyPassModal from '@/components/LegacyPassModal';
import { MAX_TIER, XP_PER_TIER, getCurrentSeasonId, legacyPassXpSourcesLine } from '@/lib/legacyPass/legacyPass';

let mockState: GameState;
const mockSetGameState = jest.fn((updater: (prev: GameState) => GameState) => {
  mockState = updater(mockState);
});

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  useSetGameState: () => mockSetGameState,
  shallowEqual: jest.fn(),
}));
jest.mock('@/contexts/game/GameActionsContext', () => ({
  useGameActions: () => ({ saveGame: jest.fn() }),
}));
jest.mock('@/services/SubscriptionService', () => ({
  subscriptionService: { hasPremiumAccess: () => false },
}));

const stateWithXp = (xp: number): GameState =>
  createTestGameState({
    legacyPass: {
      seasonId: getCurrentSeasonId(),
      premiumOwned: false,
      claimedFreeTiers: [],
      claimedPremiumTiers: [],
      ownedCosmetics: [],
      xp,
    },
  });

const mounted: TestRenderer.ReactTestRenderer[] = [];
afterEach(() => {
  while (mounted.length) act(() => mounted.pop()!.unmount());
});

function renderModal(state: GameState) {
  mockState = state;
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<LegacyPassModal visible onClose={() => {}} onSubscribe={jest.fn()} />);
  });
  mounted.push(tree);
  return tree;
}

const byID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props?.testID === id);
const textOf = (n: ReactTestInstance) =>
  [n.props.children].flat(Infinity).filter((c) => typeof c === 'string').join('');

describe('Legacy Pass XP sources line (F2-2)', () => {
  it('renders the shared line directly after the XP-to-next-tier line', () => {
    const tree = renderModal(stateWithXp(XP_PER_TIER + 20));
    const [sources] = byID(tree.root, 'legacy-pass-xp-sources');
    expect(sources).toBeDefined();
    expect(textOf(sources)).toBe(legacyPassXpSourcesLine());
    const progress = byID(tree.root, 'legacy-pass-progress')[0];
    const ids = progress.findAll((n) => typeof n.props?.testID === 'string' && typeof n.type === 'string')
      .map((n) => n.props.testID as string);
    const next = ids.indexOf('legacy-pass-next');
    expect(next).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('legacy-pass-xp-sources')).toBeGreaterThan(next);
  });

  it('is hidden at max tier, where XP no longer moves anything', () => {
    const tree = renderModal(stateWithXp(XP_PER_TIER * (MAX_TIER + 2)));
    expect(byID(tree.root, 'legacy-pass-xp-sources')).toHaveLength(0);
  });
});
