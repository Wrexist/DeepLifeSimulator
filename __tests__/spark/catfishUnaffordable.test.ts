/**
 * SOC-10: "Send money" to a catfish with too little cash used to record a
 * $500 `fell_for_it` loss (and take -2 reputation) even though
 * `applyMoneyDelta` rejected the debit and no money moved.
 */
import { fallForCatfish } from '@/contexts/game/actions/SparkActions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';

function makeHarness(initial: GameState) {
  let current = initial;
  const setGameState: React.Dispatch<React.SetStateAction<GameState>> = (updater) => {
    current = typeof updater === 'function' ? updater(current) : updater;
  };
  return { setGameState, getState: () => current };
}

const PROFILE_ID = DATING_PROFILES[0].id;

describe('fallForCatfish affordability (SOC-10)', () => {
  it('refuses when the player cannot cover the loss: no record, no rep hit, no money change', () => {
    const state = createTestGameState({ weeksLived: 3 });
    state.stats.money = 100;
    state.stats.reputation = 40;
    const { setGameState, getState } = makeHarness(state);

    fallForCatfish(setGameState, state, PROFILE_ID, 500);

    const after = getState();
    expect(after.stats.money).toBe(100);
    expect(after.stats.reputation).toBe(40);
    expect(
      (after.sparkApp?.catfishRecords ?? []).filter((r) => r.profileId === PROFILE_ID),
    ).toHaveLength(0);
  });

  it('still charges and records the loss when the player can afford it', () => {
    const state = createTestGameState({ weeksLived: 3 });
    state.stats.money = 1000;
    state.stats.reputation = 40;
    const { setGameState, getState } = makeHarness(state);

    fallForCatfish(setGameState, state, PROFILE_ID, 500);

    const after = getState();
    expect(after.stats.money).toBe(500);
    expect(after.stats.reputation).toBe(38);
    const records = (after.sparkApp?.catfishRecords ?? []).filter((r) => r.profileId === PROFILE_ID);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ outcome: 'fell_for_it', moneyLost: 500 });
  });
});
