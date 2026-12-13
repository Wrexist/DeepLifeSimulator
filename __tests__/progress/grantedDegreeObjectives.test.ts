/**
 * CEM-3 (swarm 3): the live-ops `educations_completed` objective and the
 * weekly "Scholar" challenge count only degrees GRADUATED on the tick.
 *
 * Seeded, inherited and prestige-granted degrees are written
 * `completed: true, weeksRemaining: undefined`; graduation on the tick leaves
 * `weeksRemaining: 0`. Both readers used to count any `completed` entry, so a
 * life seeded with degrees started with the leg already paid.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { findObjective } from '@/lib/liveops/objectives';
import { getWeeklyChallengeDefinition } from '@/lib/challenges/weeklyChallenges';

const edu = (id: string, extra: Record<string, unknown>) => ({
  id,
  name: id,
  description: '',
  cost: 0,
  duration: 10,
  completed: true,
  ...extra,
});

function withEducations(educations: ReturnType<typeof edu>[]): GameState {
  return createTestGameState({ educations: educations as unknown as GameState['educations'] });
}

const liveRead = (s: GameState) => findObjective('educations_completed')!.read(s);
const scholarRead = (s: GameState) => {
  const def = getWeeklyChallengeDefinition('wc_scholar')!;
  return def.objectives.find((o) => o.id === 'education_2')!.checkCurrent(s);
};

describe('CEM-3: granted degrees do not pay education objectives', () => {
  const seeded = withEducations([edu('university', { weeksRemaining: undefined }), edu('mba', { weeksRemaining: undefined })]);
  const graduated = withEducations([edu('university', { weeksRemaining: 0 })]);

  it('a seeded/granted degree reads 0 on the live-ops objective', () => {
    expect(liveRead(seeded)).toBe(0);
  });

  it('a seeded/granted degree reads 0 on the Scholar challenge', () => {
    expect(scholarRead(seeded)).toBe(0);
  });

  it('a degree graduated on the tick reads 1 on both', () => {
    expect(liveRead(graduated)).toBe(1);
    expect(scholarRead(graduated)).toBe(1);
  });

  it('the labels say what is counted', () => {
    expect(findObjective('educations_completed')!.label).toMatch(/graduate/i);
    const def = getWeeklyChallengeDefinition('wc_scholar')!;
    expect(def.objectives.find((o) => o.id === 'education_2')!.description).toMatch(/graduate/i);
  });
});
