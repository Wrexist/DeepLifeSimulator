/**
 * Swarm 3, report 07: the ledgers and choices that must cross a life boundary.
 *
 * SOC-1  Restart Game carries the paid Life Ambitions, so their gems pay once.
 * SOC-4  Both prestige builders keep the Mindset.
 * SOC-5  Chapter gems and the first-prestige scenario gems pay once per
 *        account (owner decision 1), through `prestige.paidRewardIds` (v60),
 *        which travels with the gems: Restart Game, prestige and heirs.
 */
jest.mock('@/lib/scenarios/scenarioDefinitions', () => {
  const actual = jest.requireActual('@/lib/scenarios/scenarioDefinitions');
  return {
    ...actual,
    // A challenge run that is always complete and pays 100 gems, so the
    // first-prestige bonus can be observed without playing one out.
    getScenario: (id: string) =>
      id === 'test_challenge' ? { id, rewards: { gems: 100 } } : actual.getScenario(id),
    isScenarioCompleted: (id: string, s: unknown) =>
      id === 'test_challenge' ? true : actual.isScenarioCompleted(id, s),
  };
});

import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { initialGameState } from '@/contexts/game/initialState';
import { applyChapterProgress } from '@/contexts/game/actions/weekly/applyChapterProgress';
import { executePrestige, continueAsChild } from '@/lib/prestige/prestigeExecution';
import { getAmbitionCompletion } from '@/lib/ambitions/progress';
import { LIFE_CHAPTERS } from '@/lib/progress/lifeChapters';
import {
  FIRST_PRESTIGE_REWARD_ID,
  chapterRewardFor,
  chapterRewardId,
  paidRewardIdsOf,
} from '@/lib/progress/paidRewards';
import { applyNewLifeCarryOver, extractNewLifeCarryOver } from '@/utils/newLifeCarryOver';

const CHAPTER_ONE = LIFE_CHAPTERS[0];

/** A fresh new-life state, the way `buildNewGameState` starts one. */
function newLife(): GameState {
  return createTestGameState({
    ...(JSON.parse(JSON.stringify(initialGameState)) as GameState),
    completedChapters: [],
  });
}

/** Every chapter-1 goal met in this life (the featureUnlocks.test.ts shape). */
function withChapterOneDone(state: GameState): GameState {
  return {
    ...state,
    weeksLived: 6,
    lifeStartWeek: 0,
    currentJob: 'job-1',
    completedChapters: [],
    stats: { ...state.stats, money: 5_000 },
    lifetimeStatistics: { ...createTestGameState().lifetimeStatistics!, totalMoneyEarned: 5_000 },
  };
}

/** A life over the first prestige threshold, with one adult child and a Mindset. */
function richLife(overrides: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 600,
    lifeStartWeek: 0,
    stats: { ...base.stats, money: 20_000_000 },
    loans: [],
    completedChapters: [CHAPTER_ONE.id, LIFE_CHAPTERS[1].id],
    mindset: { activeTraitId: 'frugal', traits: ['frugal'] },
    family: {
      ...base.family,
      children: [{ id: 'kid-1', name: 'Sam', age: 20, gender: 'male' } as never],
    },
    ...overrides,
  });
}

describe('SOC-1 - Restart Game carries the paid Life Ambitions', () => {
  it('an ambition paid in the outgoing life reads as already claimed in the next', () => {
    const dying = createTestGameState({
      prestige: { claimedAmbitions: ['true_love'] },
      ambitionId: 'true_love',
    });
    const next = applyNewLifeCarryOver(extractNewLifeCarryOver(dying), { ...newLife(), ambitionId: 'true_love' });
    expect(next.prestige?.claimedAmbitions).toContain('true_love');
    expect(getAmbitionCompletion(next)?.alreadyClaimed).toBe(true);
  });

  it('an ambition never paid stays claimable', () => {
    const dying = createTestGameState({ prestige: { claimedAmbitions: ['true_love'] } });
    const next = applyNewLifeCarryOver(extractNewLifeCarryOver(dying), { ...newLife(), ambitionId: 'business_empire' });
    expect(getAmbitionCompletion(next)?.alreadyClaimed).toBe(false);
  });
});

describe('SOC-5 - chapter gems pay once per account', () => {
  it('a first life is paid the full reward', () => {
    const result = applyChapterProgress({ state: withChapterOneDone(newLife()) });
    expect(result.newlyCompleted).toEqual([CHAPTER_ONE.id]);
    expect(result.moneyReward).toBeGreaterThan(0);
    expect(result.gemReward).toBeGreaterThan(0);
  });

  it('after Restart Game the chapter pays its cash again but not its gems', () => {
    const dying = createTestGameState({ completedChapters: [CHAPTER_ONE.id] });
    const carry = extractNewLifeCarryOver(dying);
    expect(carry.claims?.paidRewardIds).toContain(chapterRewardId(CHAPTER_ONE.id));

    const next = applyNewLifeCarryOver(carry, newLife());
    const result = applyChapterProgress({ state: withChapterOneDone(next) });
    expect(result.newlyCompleted).toEqual([CHAPTER_ONE.id]); // the unlock spine still advances
    expect(result.moneyReward).toBe(chapterRewardFor(null, CHAPTER_ONE).money);
    expect(result.gemReward).toBe(0);
    expect(result.notifications[0].message).not.toMatch(/gems/);
  });

  it('a Restart from a life that never finished the chapter leaves its gems payable', () => {
    const next = applyNewLifeCarryOver(extractNewLifeCarryOver(createTestGameState({ completedChapters: [] })), newLife());
    expect(applyChapterProgress({ state: withChapterOneDone(next) }).gemReward).toBeGreaterThan(0);
  });

  it('a prestige reset records the chapters the life paid', () => {
    const next = executePrestige(richLife(), 'reset');
    expect(next.prestige?.paidRewardIds).toEqual(
      expect.arrayContaining([chapterRewardId(CHAPTER_ONE.id), chapterRewardId(LIFE_CHAPTERS[1].id), FIRST_PRESTIGE_REWARD_ID]),
    );
    expect(next.completedChapters ?? []).toEqual([]);
    expect(applyChapterProgress({ state: withChapterOneDone(next) }).gemReward).toBe(0);
  });

  it('an heir from the death screen inherits the record', () => {
    const heir = continueAsChild(richLife(), 'kid-1');
    expect(heir.prestige?.paidRewardIds).toContain(chapterRewardId(CHAPTER_ONE.id));
    expect(applyChapterProgress({ state: withChapterOneDone(heir) }).gemReward).toBe(0);
  });

  it('the record keeps growing across lives and never loses an id', () => {
    const second = executePrestige(richLife({ completedChapters: [CHAPTER_ONE.id] }), 'reset');
    const carry = extractNewLifeCarryOver({ ...second, completedChapters: [LIFE_CHAPTERS[2].id] });
    const third = applyNewLifeCarryOver(carry, newLife());
    expect(paidRewardIdsOf(third)).toEqual(
      expect.arrayContaining([chapterRewardId(CHAPTER_ONE.id), chapterRewardId(LIFE_CHAPTERS[2].id), FIRST_PRESTIGE_REWARD_ID]),
    );
  });
});

describe('SOC-5 - the first-prestige scenario gems pay once per account', () => {
  it('the first prestige pays them', () => {
    const life = richLife({ scenarioId: 'test_challenge' });
    const next = executePrestige(life, 'reset');
    expect(next.stats.gems).toBe((life.stats.gems ?? 0) + 100);
  });

  it('a Restart after that prestige does not re-arm them', () => {
    const afterPrestige = executePrestige(richLife({ scenarioId: 'test_challenge' }), 'reset');
    // Restart Game: the dynasty (and `totalPrestiges`) resets, the gems carry.
    const restarted = applyNewLifeCarryOver(
      extractNewLifeCarryOver(afterPrestige),
      { ...newLife(), scenarioId: 'test_challenge' },
    );
    expect(restarted.prestige?.totalPrestiges ?? 0).toBe(0);
    const life = { ...richLife({ scenarioId: 'test_challenge' }), prestige: restarted.prestige, stats: { ...richLife().stats, gems: restarted.stats.gems } };
    const next = executePrestige(life, 'reset');
    expect(next.prestige?.prestigeLevel).toBe(1);
    expect(next.stats.gems).toBe(restarted.stats.gems);
  });

  it('an existing save that already prestiged resolves as paid without any stored record', () => {
    const veteran = createTestGameState({ prestige: { totalPrestiges: 2 } });
    expect(veteran.prestige?.paidRewardIds).toBeUndefined();
    expect(paidRewardIdsOf(veteran)).toContain(FIRST_PRESTIGE_REWARD_ID);
    const carry = extractNewLifeCarryOver(veteran);
    expect(carry.claims?.paidRewardIds).toContain(FIRST_PRESTIGE_REWARD_ID);
  });
});

describe('SOC-4 - prestige keeps the Mindset', () => {
  it.each(['reset', 'child'] as const)('on the %s path', (path) => {
    const life = richLife();
    const next = executePrestige(life, path, path === 'child' ? 'kid-1' : undefined);
    expect(next.prestige?.prestigeLevel).toBe(1);
    expect(next.mindset?.activeTraitId).toBe('frugal');
    // A copy, not the outgoing life's object.
    expect(next.mindset).not.toBe(life.mindset);
  });

  it('a life without a Mindset stays without one', () => {
    const next = executePrestige(richLife({ mindset: { traits: [], activeTraitId: undefined } }), 'reset');
    expect(next.mindset?.activeTraitId).toBeUndefined();
  });
});
