/**
 * The "Get qualified" SOON goal — Master Program 10 (2026-09-03).
 *
 * The measured entry-tier life: a janitor tops out at $200/wk by week ~80,
 * banks ~$120/wk, and the home feed never points at the first rung off the
 * ladder even though the cheapest certificate ($12k) is affordable from week
 * ~20. The goal is eligible for exactly that player and for nobody who has
 * already started or finished a programme.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { GOAL_CATALOGUE } from '@/lib/goals/catalogue';
import { recommendGoals } from '@/lib/goals/engine';
import { EDUCATION_PROGRAMS } from '@/lib/education/programs';

const goal = GOAL_CATALOGUE.find((g) => g.id === 'soon_get_qualified');
if (!goal) throw new Error('soon_get_qualified missing from the catalogue');

/** A janitor at the ladder ceiling, tier 2 by wealth, with $9k and no schooling. */
function ceilingJanitor(extra: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    currentJob: 'janitor',
    careers: base.careers.map((c) =>
      c.id === 'janitor' ? { ...c, accepted: true, applied: true, level: 5, currentLevel: 5 } : c,
    ),
    stats: { ...base.stats, money: 9_000 },
    educations: [],
    completedChapters: ['ch1_fresh_start', 'ch2_settling_in'],
    ...extra,
  });
}

describe('soon_get_qualified', () => {
  it('is eligible for an entry-ladder worker with the Education app open and no schooling', () => {
    expect(goal!.isEligible(ceilingJanitor())).toBe(true);
  });

  it('measures cash against the cheapest paid programme, so the bar moves with saving', () => {
    const cheapest = Math.min(...EDUCATION_PROGRAMS.filter((p) => p.cost > 0).map((p) => p.cost));
    expect(goal!.measure(ceilingJanitor())).toEqual({ current: 9_000, target: cheapest });
    expect(goal!.measure(ceilingJanitor({ stats: { ...createTestGameState().stats, money: 11_000 } })).current).toBe(11_000);
  });

  it('is not offered before the Education app unlocks', () => {
    expect(goal!.isEligible(ceilingJanitor({ completedChapters: [], stats: { ...createTestGameState().stats, money: 900 } }))).toBe(false);
  });

  it('is not offered to a player who is studying or already qualified', () => {
    const studying = ceilingJanitor({
      educations: [{ id: 'police_academy', name: 'Police Academy', completed: false, weeksRemaining: 12 } as any],
    });
    expect(goal!.isEligible(studying)).toBe(false);
    const graduate = ceilingJanitor({
      educations: [{ id: 'police_academy', name: 'Police Academy', completed: true, weeksRemaining: 0 } as any],
    });
    expect(goal!.isEligible(graduate)).toBe(false);
  });

  it('is not offered to someone already on a degree ladder', () => {
    const base = createTestGameState();
    const teacher = ceilingJanitor({
      currentJob: 'teacher',
      careers: base.careers.map((c) =>
        c.id === 'teacher' ? { ...c, accepted: true, applied: true, level: 2, currentLevel: 2 } : c,
      ),
    });
    expect(goal!.isEligible(teacher)).toBe(false);
  });

  it('reaches the home feed for the measured ceiling janitor', () => {
    // `recommendGoals` returns the three spotlighted goals (NOW / SOON /
    // DREAM); the SOON slot rotates on an 8-week window (Program 9), so the
    // state is pinned at a week where the rotation lands on this goal's turn
    // is not something a unit test should know. Assert the weaker, stable
    // property: for this player the goal is in the recommendation at week 0.
    const rec = recommendGoals(ceilingJanitor());
    expect(rec.map((g) => g.id)).toContain('soon_get_qualified');
  });
});

/**
 * Jury pass 2, E5: the "janitor dead zone" (weeks 120-250 with no promotion,
 * move or tier change) was measured on scripted personas that never act on a
 * goal. The game already has the pointer for that life; this pins that it is
 * actually ON the Home feed, in the SOON slot, for an AVERAGE WORKER-shaped
 * state: janitor at the last rung, no schooling, chapter spine stuck at 1, and
 * the tier carried by wealth and the 120-week hatch.
 */
describe('soon_get_qualified reaches the SOON spotlight for a topped-out entry career', () => {
  function averageWorkerAt(weeks: number, money: number): GameState {
    const base = createTestGameState();
    return createTestGameState({
      weeksLived: weeks,
      lifeStartWeek: 0,
      currentJob: 'janitor',
      careers: base.careers.map((c) =>
        c.id === 'janitor'
          ? { ...c, accepted: true, applied: true, level: (c.levels?.length ?? 1) - 1, progress: 0 }
          : c,
      ),
      stats: { ...base.stats, money, health: 70, happiness: 70 },
      rental: { tierId: 'shared-room', startedWeek: 0 },
      educations: [],
      completedChapters: ['ch1_fresh_start'],
    });
  }

  const soonAt = (s: GameState) => recommendGoals(s).find((g) => g.horizon === 'soon')?.id;

  it('the state really is topped out (no promotion goal competes)', () => {
    const s = averageWorkerAt(150, 30_000);
    expect(GOAL_CATALOGUE.find((g) => g.id === 'soon_promotion')!.isEligible(s)).toBe(false);
    expect(goal!.isEligible(s)).toBe(true);
  });

  it('holds the SOON slot every week from 120 to 250 once the course is affordable', () => {
    const misses: number[] = [];
    for (let w = 120; w <= 250; w++) {
      if (soonAt(averageWorkerAt(w, 30_000)) !== 'soon_get_qualified') misses.push(w);
    }
    expect(misses).toEqual([]);
  });

  it('while still saving for it, takes its turn in every full spotlight rotation', () => {
    // Below 60% of the course price the SOON slot rotates (Program 9) through
    // every eligible SOON goal, one per 8-week window. Priority does not change
    // how often a goal gets a turn, only the order, so the property to pin is
    // "at least once per rotation", where a rotation is as many windows as
    // there are eligible SOON goals (four here: qualify, property, partner,
    // friendships).
    const probe = averageWorkerAt(150, 3_000);
    const rotation = GOAL_CATALOGUE.filter((g) => g.horizon === 'soon' && g.isEligible(probe)).length;
    expect(rotation).toBeGreaterThan(1);
    const shown: boolean[] = [];
    for (let w = 120; w <= 250; w += 8) {
      shown.push(soonAt(averageWorkerAt(w, 3_000)) === 'soon_get_qualified');
    }
    for (let i = 0; i + rotation <= shown.length; i++) {
      expect(shown.slice(i, i + rotation)).toContain(true);
    }
  });
});
