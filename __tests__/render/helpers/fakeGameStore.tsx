import React from 'react';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { createTestGameState, type TestGameStateOverrides } from '../../helpers/createTestGameState';

/**
 * A static game store for render tests of store-reading primitives (Sheet's
 * dark-mode read and nested AlertHost) without the whole provider tree.
 */
export function fakeGameStore(overrides: TestGameStateOverrides = {}): GameStore {
  const state = createTestGameState(overrides);
  return {
    subscribe: () => () => {},
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
}

export function WithGameStore({
  store,
  children,
}: {
  store: GameStore;
  children: React.ReactNode;
}) {
  return <GameStoreContext.Provider value={store}>{children}</GameStoreContext.Provider>;
}
