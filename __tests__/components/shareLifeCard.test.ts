/**
 * UX-1: the Share Life card is posted publicly, so its text must match the game.
 * It used to read `stats.age` (no such field -> "Age Unknown" on every card),
 * print the career id ("Fast_food"), say "1 children" / "1 kids deep", and
 * format a negative net worth as "$-45000".
 */
import { buildShareLifeSummary } from '@/components/ShareLifeCard';
import { createTestGameState } from '../helpers/createTestGameState';
import { getAge } from '@/lib/progress/lifeChapters';
import type { GameState } from '@/contexts/game/types';

function person(id: string, name: string, type: 'spouse' | 'child', age: number) {
  return { id, name, type, relationshipScore: 70, personality: 'kind', gender: 'female' as const, age };
}

function stateWith(): GameState {
  const base = createTestGameState();
  const careers = base.careers.map((c) =>
    c.id === 'fast_food' ? { ...c, accepted: true, level: 0 } : { ...c, accepted: false },
  );
  return createTestGameState({
    careers,
    currentJob: 'fast_food',
    date: { age: 27 },
    weeksLived: 9 * 52,
    lifeStartWeek: 0,
    stats: { money: -45_000 },
    bankSavings: 0,
    realEstate: [],
    family: { spouse: person('sp', 'Sam', 'spouse', 30), children: [person('c1', 'Kid', 'child', 3)] },
  });
}

describe('ShareLifeCard summary (UX-1)', () => {
  it('prints the real age, the job title, singular child copy and signed money', () => {
    const state = stateWith();
    const summary = buildShareLifeSummary(state);
    const fastFood = state.careers.find((c) => c.id === 'fast_food');

    expect(getAge(state)).toBe(27);
    expect(summary.shareText).toContain('Age 27');
    expect(summary.shareText).not.toContain('Age Unknown');
    expect(summary.careerName).toBe(fastFood?.levels[0].name);
    expect(summary.shareText).not.toContain('Fast_food');
    expect(summary.shareText).toContain('1 child');
    expect(summary.shareText).not.toContain('1 children');
    expect(summary.tagline).toContain('1 kid deep');
    expect(summary.netWorth).toBeLessThan(0);
    expect(summary.shareText).not.toContain('$-');
  });

  it('says Unemployed with no accepted career', () => {
    const base = createTestGameState();
    const state = createTestGameState({ careers: base.careers.map((c) => ({ ...c, accepted: false })) });
    expect(buildShareLifeSummary(state).careerName).toBe('Unemployed');
  });
});
