/**
 * SOC-2 (swarm 3): a Spark Rewind takes back the lifetime counts its swipe
 * added, in the same updater. The match roll is deterministic per (life, week,
 * profile), so like -> rewind -> like used to match again every loop and the
 * lifetime counters (three gem achievements) grew while the matches held did not.
 */
import { swipeOnProfile, rewindLastSwipe, subscribeSparkPremium } from '@/contexts/game/actions/SparkActions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';
import { rollMatch } from '@/lib/dating/sparkLogic';

function harness(initial: GameState) {
  let current = initial;
  const setGameState = (updater: unknown) => {
    current = typeof updater === 'function' ? (updater as (s: GameState) => GameState)(current) : (updater as GameState);
  };
  return { setGameState: setGameState as React.Dispatch<React.SetStateAction<GameState>>, get: () => current };
}

/** A Plus subscriber (free rewinds) with top odds. */
function plusLife(): GameState {
  const s = createTestGameState({ weeksLived: 10 });
  s.stats.reputation = 100;
  s.stats.money = 1_000_000;
  const h = harness(s);
  subscribeSparkPremium(h.setGameState, h.get(), 'plus');
  return h.get();
}

const counts = (s: GameState) => ({
  swipes: s.sparkApp!.lifetimeStats.totalSwipes,
  matches: s.sparkApp!.lifetimeStats.totalMatches,
  supers: s.sparkApp!.lifetimeStats.totalSuperLikes,
  datingMatches: (s.datingMatches ?? []).length,
});

describe('SOC-2 - Rewind takes back the lifetime counters', () => {
  it('ten like + rewind loops on a matching profile leave every counter where it started', () => {
    const start = plusLife();
    expect(start.sparkApp!.premium.perks.rewindLastSwipe).toBe(true);
    const profile = DATING_PROFILES.find((p) => rollMatch(start, p, start.weeksLived ?? 0));
    expect(profile).toBeDefined();
    const h = harness(start);
    const before = counts(start);
    for (let i = 0; i < 10; i++) {
      const r = swipeOnProfile(h.setGameState, h.get(), profile!.id, 'right');
      expect(r.matched).toBe(true);
      expect(rewindLastSwipe(h.setGameState, h.get()).success).toBe(true);
    }
    expect(counts(h.get())).toEqual(before);
    expect(h.get().sparkApp!.matches).toHaveLength(0);
  });

  it('a super-like taken back returns its super-like count', () => {
    const h = harness(plusLife());
    const before = counts(h.get());
    swipeOnProfile(h.setGameState, h.get(), DATING_PROFILES[3].id, 'super');
    expect(counts(h.get()).supers).toBe(before.supers + 1);
    rewindLastSwipe(h.setGameState, h.get());
    expect(counts(h.get())).toEqual(before);
  });

  it('a rewound pass gives back only the swipe', () => {
    const h = harness(plusLife());
    swipeOnProfile(h.setGameState, h.get(), DATING_PROFILES[0].id, 'right');
    const afterLike = counts(h.get());
    swipeOnProfile(h.setGameState, h.get(), DATING_PROFILES[1].id, 'left');
    rewindLastSwipe(h.setGameState, h.get());
    expect(counts(h.get())).toEqual(afterLike);
  });

  it('never drives a counter below zero on a legacy save with stale counters', () => {
    const s = plusLife();
    const h = harness(s);
    swipeOnProfile(h.setGameState, h.get(), DATING_PROFILES[2].id, 'left');
    const stale = h.get();
    stale.sparkApp!.lifetimeStats.totalSwipes = 0;
    rewindLastSwipe(h.setGameState, stale);
    expect(h.get().sparkApp!.lifetimeStats.totalSwipes).toBe(0);
  });
});
