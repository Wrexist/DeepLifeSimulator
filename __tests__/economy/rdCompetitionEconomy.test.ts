/**
 * ECON-2: R&D competitions paid more than their fee on average, a low score
 * won more often (rivals formed around the player's own score), and the result
 * was an unseeded roll that a reload could re-draw.
 */
import { processCompetitionResults } from '@/contexts/game/actions/RDActions';
import { COMPETITIONS, COMPETITION_FIELD_SIZE, rollCompetitionResult } from '@/lib/rd/competitions';
import { mulberry32 } from '@/utils/seededRoll';
import { createTestGameState } from '../helpers/createTestGameState';
import type { Company, CompetitionEntry, GameState } from '@/contexts/game/types';

const QUARTERLY = COMPETITIONS.find((c) => c.id === 'quarterly_innovation')!;

function savedState(lineageId: string): GameState {
  const entry: CompetitionEntry = {
    competitionId: QUARTERLY.id,
    competitionName: QUARTERLY.name,
    entryWeek: 1000,
    endWeek: 1005,
    score: QUARTERLY.fieldMedianScore,
    completed: false,
  };
  const company = { id: 'factory', name: 'Co', type: 'factory', competitionHistory: [entry] } as unknown as Company;
  return createTestGameState({
    lineageId,
    weeksLived: 1005,
    stats: { ...createTestGameState().stats, money: 10_000 },
    companies: [company] as never,
  });
}

function resolve(state: GameState): GameState {
  let s = state;
  processCompetitionResults(((u: unknown) => {
    s = typeof u === 'function' ? (u as (p: GameState) => GameState)(s) : (u as GameState);
  }) as React.Dispatch<React.SetStateAction<GameState>>);
  return s;
}

describe('ECON-2 R&D competition economy', () => {
  it('resolving the same saved entry twice gives the same rank and prize (no reload reroll)', () => {
    for (const lineage of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
      const saved = savedState(lineage);
      const first = resolve(saved);
      const second = resolve(saved);
      expect(second.companies[0].competitionHistory).toEqual(first.companies[0].competitionHistory);
      expect(second.stats.money).toBe(first.stats.money);
      expect(first.companies[0].competitionHistory![0].completed).toBe(true);
    }
  });

  it('different lives get different results for the same entry', () => {
    const ranks = new Set<number>();
    for (let i = 0; i < 40; i++) {
      ranks.add(resolve(savedState(`life-${i}`)).companies[0].competitionHistory![0].rank!);
    }
    expect(ranks.size).toBeGreaterThan(1);
  });

  it.each(COMPETITIONS.map((c) => [c.id, c] as const))('%s: a median-score entry loses money on average', (_id, comp) => {
    const rng = mulberry32(12345);
    const N = 20_000;
    let total = 0;
    for (let n = 0; n < N; n++) {
      total += rollCompetitionResult(comp, comp.fieldMedianScore, () => rng()).prize;
    }
    expect(total / N).toBeLessThan(comp.entryCost);
    // The closed form the catalogue is tuned against.
    const p = 0.5 ** COMPETITION_FIELD_SIZE;
    const ev = p * (comp.prizes.first + 7 * comp.prizes.second + 21 * comp.prizes.third);
    expect(ev).toBeLessThan(comp.entryCost);
  });

  it('a higher score never lowers the win rate (and never ranks worse on the same roll)', () => {
    const rng = mulberry32(777);
    for (const comp of COMPETITIONS) {
      const scores = [0, 10, 30, 60, 100, 150, 250, 400, 1000, 5000];
      const wins = scores.map(() => 0);
      for (let n = 0; n < 3000; n++) {
        const draws = Array.from({ length: COMPETITION_FIELD_SIZE }, () => rng());
        let prevRank = Infinity;
        scores.forEach((score, k) => {
          const { rank } = rollCompetitionResult(comp, score, (i) => draws[i]);
          expect(rank).toBeLessThanOrEqual(prevRank);
          prevRank = rank;
          if (rank === 1) wins[k]++;
        });
      }
      for (let k = 1; k < wins.length; k++) expect(wins[k]).toBeGreaterThanOrEqual(wins[k - 1]);
    }
  });
});
