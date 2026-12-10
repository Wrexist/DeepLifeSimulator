/**
 * Jury pass 2, E4: Chapter 3 no longer needs a romance, and Home points a
 * player stuck on the last Chapter 2 goal at Contacts.
 *
 * `ch3_partner` keeps its id but passes on a partner OR two bonds at 60. Its
 * progress is recomputed from state and the reward is paid once per chapter id
 * (`completedChapters`), so a looser check cannot double-pay.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState, Relationship } from '@/contexts/game/types';
import {
  LIFE_CHAPTERS,
  isCloseBondLastChapterTwoGoal,
} from '@/lib/progress/lifeChapters';
import { applyChapterProgress } from '@/contexts/game/actions/weekly/applyChapterProgress';
import { GOAL_CATALOGUE } from '@/lib/goals/catalogue';
import { recommendGoals } from '@/lib/goals/engine';

const ch3 = LIFE_CHAPTERS.find((c) => c.id === 'ch3_on_the_rise')!;
const goal = ch3.goals.find((g) => g.id === 'ch3_partner')!;

function person(id: string, type: Relationship['type'], score: number): Relationship {
  return {
    id, name: id, type, relationshipScore: score, personality: 'kind',
    gender: 'female', age: 50,
  } as Relationship;
}

function withPeople(relationships: Relationship[], extra: Partial<GameState> = {}): GameState {
  return createTestGameState({ relationships, ...extra });
}

describe('ch3_partner: a partner OR two close bonds', () => {
  it('keeps its id', () => {
    expect(goal).toBeDefined();
  });

  it('is satisfied by a partner alone', () => {
    const s = withPeople([person('p', 'partner', 20), person('mom', 'parent', 10)]);
    expect(goal.checkComplete(s)).toBe(true);
    expect(goal.checkProgress(s)).toBe(1);
  });

  it('is satisfied by a spouse on the family record', () => {
    const base = createTestGameState({ relationships: [] });
    const s = createTestGameState({
      relationships: [],
      family: { ...base.family, spouse: person('sp', 'spouse', 70) },
    });
    expect(goal.checkComplete(s)).toBe(true);
  });

  it('is satisfied by two bonds at 60 with no partner', () => {
    const s = withPeople([person('mom', 'parent', 60), person('dad', 'parent', 72)]);
    expect(goal.checkComplete(s)).toBe(true);
    expect(goal.checkProgress(s)).toBe(1);
  });

  it('is NOT satisfied by one bond at 60, and reads half way', () => {
    const s = withPeople([person('mom', 'parent', 80), person('dad', 'parent', 59)]);
    expect(goal.checkComplete(s)).toBe(false);
    expect(goal.checkProgress(s)).toBe(0.5);
  });

  it('reads 0 with nobody close', () => {
    const s = withPeople([person('mom', 'parent', 50), person('dad', 'parent', 50)]);
    expect(goal.checkComplete(s)).toBe(false);
    expect(goal.checkProgress(s)).toBe(0);
  });

  it('has plain copy that names both paths and the measure', () => {
    expect(goal.title).not.toMatch(/[—–]/);
    expect(goal.description).not.toMatch(/[—–]/);
    expect(goal.description).toMatch(/partner/i);
    expect(goal.description).toMatch(/two relationships to 60/i);
  });

  it('pays the Chapter 3 bundle once, keyed by the chapter id', () => {
    // Every Chapter 3 goal met, the relationship one by two close parents.
    const base = createTestGameState();
    const s = createTestGameState({
      weeksLived: 20,
      lifeStartWeek: 0,
      completedChapters: ['ch1_fresh_start', 'ch2_settling_in'],
      currentJob: 'janitor',
      careers: base.careers.map((c) =>
        c.id === 'janitor' ? { ...c, accepted: true, applied: true, level: 2 } : c,
      ),
      stats: { ...base.stats, money: 20_000 },
      stocks: { ...base.stocks, holdings: [{ symbol: 'AAA', shares: 1, averagePrice: 10, currentPrice: 10 }] } as GameState['stocks'],
      relationships: [person('mom', 'parent', 65), person('dad', 'parent', 65)],
    });
    expect(ch3.goals.filter((g) => !g.checkComplete(s)).map((g) => g.id)).toEqual([]);
    const first = applyChapterProgress({ state: s });
    expect(first.newlyCompleted).toEqual(['ch3_on_the_rise']);
    expect(first.moneyReward).toBeGreaterThan(0);

    const recorded = { ...s, completedChapters: [...(s.completedChapters ?? []), ...first.newlyCompleted] };
    const again = applyChapterProgress({ state: recorded });
    expect(again.newlyCompleted).not.toContain('ch3_on_the_rise');
  });
});

/** A Chapter 2 life with job, savings and home done, and closeness as given. */
function chapterTwo(relationships: Relationship[], extra: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 10,
    lifeStartWeek: 0,
    completedChapters: ['ch1_fresh_start'],
    currentJob: 'janitor',
    careers: base.careers.map((c) =>
      c.id === 'janitor' ? { ...c, accepted: true, applied: true, level: 1 } : c,
    ),
    stats: { ...base.stats, money: 5_000, health: 90, happiness: 90 },
    rental: { tierId: 'shared-room', startedWeek: 0 },
    overdueBalance: 0,
    relationships,
    ...extra,
  });
}

describe('Home nudge toward Contacts (now_call_someone)', () => {
  const nudge = GOAL_CATALOGUE.find((g) => g.id === 'now_call_someone')!;

  it('exists, is a NOW goal and routes to Apps', () => {
    expect(nudge).toBeDefined();
    expect(nudge.horizon).toBe('now');
    expect(nudge.route).toBe('/(tabs)/apps?app=contacts');
    expect(nudge.rationale).toMatch(/Contacts/);
    expect(`${nudge.title} ${nudge.rationale}`).not.toMatch(/[—–]/);
  });

  it('appears when the close-bond goal is the only open Chapter 2 goal', () => {
    const s = chapterTwo([person('mom', 'parent', 50), person('dad', 'parent', 40)]);
    expect(isCloseBondLastChapterTwoGoal(s)).toBe(true);
    const rec = recommendGoals(s);
    expect(rec[0]?.id).toBe('now_call_someone');
    expect(rec[0]?.current).toBe(50);
    expect(rec[0]?.target).toBe(60);
  });

  it('does not appear while another Chapter 2 goal is still open', () => {
    const base = createTestGameState();
    const unhoused = chapterTwo([person('mom', 'parent', 50)], { rental: undefined, realEstate: [] });
    expect(isCloseBondLastChapterTwoGoal(unhoused)).toBe(false);
    expect(nudge.isEligible(unhoused)).toBe(false);

    const broke = chapterTwo([person('mom', 'parent', 50)], { stats: { ...base.stats, money: 100 } });
    expect(nudge.isEligible(broke)).toBe(false);

    const unpromoted = chapterTwo([person('mom', 'parent', 50)], {
      careers: base.careers.map((c) =>
        c.id === 'janitor' ? { ...c, accepted: true, applied: true, level: 0, progress: 10 } : c,
      ),
    });
    expect(nudge.isEligible(unpromoted)).toBe(false);
  });

  it('does not appear once a bond reaches 60', () => {
    const s = chapterTwo([person('mom', 'parent', 60)]);
    expect(nudge.isEligible(s)).toBe(false);
  });

  it('does not appear outside Chapter 2', () => {
    const ch1 = chapterTwo([person('mom', 'parent', 50)], { completedChapters: [] });
    expect(nudge.isEligible(ch1)).toBe(false);
    const ch3Life = chapterTwo([person('mom', 'parent', 50)], {
      weeksLived: 20,
      completedChapters: ['ch1_fresh_start', 'ch2_settling_in'],
    });
    expect(nudge.isEligible(ch3Life)).toBe(false);
  });

  it('never outranks a failing life', () => {
    const base = createTestGameState();
    const sick = chapterTwo([person('mom', 'parent', 50)], { stats: { ...base.stats, money: 5_000, health: 20, happiness: 90 } });
    expect(recommendGoals(sick)[0]?.id).toBe('now_recover_health');
  });
});
