/**
 * PLAY-1: the NOW goal must point at the vital that is actually lethal.
 *
 * `now_recover_health` was `120 + (60 - health)` and `now_lift_happiness`
 * `90 + (45 - happiness)`, so health 16 (164) always beat happiness 0 (135)
 * and Home read "Get your health back up" while happiness ran out the clock.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { GOAL_CATALOGUE } from '@/lib/goals/catalogue';
import { primaryGoal } from '@/lib/goals/engine';

const def = (id: string) => {
  const d = GOAL_CATALOGUE.find((g) => g.id === id);
  if (!d) throw new Error(`missing goal ${id}`);
  return d;
};
const prio = (id: string, s: GameState) => def(id).priority(s);

const state = (health: number, happiness: number, extra: Partial<GameState> = {}) =>
  createTestGameState({ ...extra, stats: { health, happiness, money: 5_000, energy: 80 } });

describe('vital NOW goals rank by lethality', () => {
  it('happiness at 0 outranks health above 0', () => {
    const s = state(16, 0, { happinessZeroWeeks: 2 });
    expect(prio('now_lift_happiness', s)).toBeGreaterThan(prio('now_recover_health', s));
    expect(primaryGoal(s)?.id).toBe('now_lift_happiness');
  });

  it('a vital at 0 outranks even arrears', () => {
    const s = state(60, 0, { overdueBalance: 500 });
    expect(primaryGoal(s)?.id).toBe('now_lift_happiness');
  });

  it('health at 0 outranks happiness above 0', () => {
    const s = state(0, 10, { healthZeroWeeks: 1 });
    expect(primaryGoal(s)?.id).toBe('now_recover_health');
  });

  it('among non-zero vitals the lower one leads', () => {
    expect(primaryGoal(state(30, 10))?.id).toBe('now_lift_happiness');
    expect(primaryGoal(state(10, 30))?.id).toBe('now_recover_health');
  });
});
