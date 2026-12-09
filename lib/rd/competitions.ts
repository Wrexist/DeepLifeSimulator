/**
 * Innovation Competitions
 * 
 * Competitive events for R&D achievements
 */
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';

export type CompetitionType = 'quarterly' | 'annual' | 'industry';

export interface Competition {
  id: string;
  name: string;
  description: string;
  type: CompetitionType;
  startWeek: number;
  endWeek: number;
  entryCost: number;
  /**
   * The score of the MEDIAN rival in this competition's field (ECON-2). The
   * field is fixed per competition - it no longer forms around the player's
   * own score - so a stronger R&D company wins more often, and an entry at
   * exactly the median loses money on average (see `rollCompetitionResult`).
   */
  fieldMedianScore: number;
  prizes: {
    first: number;
    second: number;
    third: number;
  };
  requirements: {
    minTechnologies?: number;
    minPatents?: number;
    companyType?: string;
  };
}

export const COMPETITIONS: Competition[] = [
  {
    id: 'quarterly_innovation',
    name: 'Quarterly Innovation Challenge',
    description: 'Compete with other companies for innovation awards',
    type: 'quarterly',
    startWeek: 1,
    endWeek: 12,
    entryCost: 5000,
    fieldMedianScore: 60,
    prizes: {
      first: 50000,
      second: 25000,
      third: 10000,
    },
    requirements: {
      minTechnologies: 1,
    },
  },
  {
    id: 'annual_tech_awards',
    name: 'Annual Tech Awards',
    description: 'The most prestigious technology competition',
    type: 'annual',
    startWeek: 1,
    endWeek: WEEKS_PER_YEAR,
    entryCost: 20000,
    fieldMedianScore: 250,
    prizes: {
      first: 200000,
      second: 100000,
      third: 50000,
    },
    requirements: {
      minTechnologies: 3,
      minPatents: 1,
    },
  },
  {
    id: 'manufacturing_innovation',
    name: 'Manufacturing Innovation Award',
    description: 'Industry-specific competition for manufacturing companies',
    type: 'industry',
    startWeek: 1,
    endWeek: 26,
    entryCost: 10000,
    fieldMedianScore: 150,
    prizes: {
      first: 75000,
      second: 40000,
      third: 20000,
    },
    requirements: {
      minTechnologies: 2,
      companyType: 'factory',
    },
  },
  {
    id: 'ai_breakthrough',
    name: 'AI Breakthrough Award',
    description: 'Competition for AI/ML innovations',
    type: 'industry',
    startWeek: 1,
    endWeek: 26,
    entryCost: 15000,
    fieldMedianScore: 150,
    prizes: {
      first: 100000,
      second: 50000,
      third: 25000,
    },
    requirements: {
      minTechnologies: 2,
      companyType: 'ai',
    },
  },
  {
    id: 'culinary_innovation',
    name: 'Culinary Innovation Award',
    description: 'Competition for food service innovations',
    type: 'industry',
    startWeek: 1,
    endWeek: 26,
    entryCost: 8000,
    fieldMedianScore: 150,
    prizes: {
      first: 60000,
      second: 30000,
      third: 15000,
    },
    requirements: {
      minTechnologies: 2,
      companyType: 'restaurant',
    },
  },
];

/** Weeks in one quarter: four 13-week quarters make the 52-week year. */
export const QUARTER_WEEKS = 13;

/** How many weeks one cycle of a competition type lasts before it reopens. */
export function competitionCycleLength(type: CompetitionType): number {
  if (type === 'quarterly') return QUARTER_WEEKS;
  if (type === 'annual') return WEEKS_PER_YEAR;
  return 26; // industry
}

/** 1-based week inside the competition's current cycle. */
export function competitionCycleWeek(comp: Pick<Competition, 'type'>, week: number): number {
  const len = competitionCycleLength(comp.type);
  return ((((week - 1) % len) + len) % len) + 1;
}

export function getActiveCompetitions(week: number): Competition[] {
  // ECON-3: quarterly ran on a 52-week cycle, so its 1-12 window opened only
  // in the first quarter of each year (closed 77% of the time). Each type now
  // cycles on its own length: quarterly 13 (weeks 1-12 open, week 13 quiet),
  // annual WEEKS_PER_YEAR, industry 26.
  return COMPETITIONS.filter(comp => {
    const cycleWeek = competitionCycleWeek(comp, week);
    return cycleWeek >= comp.startWeek && cycleWeek <= comp.endWeek;
  });
}

/**
 * The absolute week an entry made in `entryWeek` is judged: the week after
 * the window it was entered in closes. For a quarterly competition that week
 * is the quiet 13th week, so its result lands before the next window opens.
 * Annual (weeks 1-52 of 52) and industry (1-26 of 26) windows have no gap:
 * their result lands in week 1 of the next window, and the next cycle's entry
 * opens once that pending entry is judged (`hasPendingCompetitionEntry` and
 * the per-advance processor serialise the two). Either way it no longer waits
 * a flat `endWeek - startWeek` weeks (11 for a quarterly, which ran into the
 * next quarter).
 */
export function competitionResultWeek(comp: Pick<Competition, 'type' | 'endWeek'>, entryWeek: number): number {
  return entryWeek + Math.max(1, comp.endWeek - competitionCycleWeek(comp, entryWeek) + 1);
}

/** Rivals in every competition's field. */
export const COMPETITION_FIELD_SIZE = 7;

/**
 * Resolve one entry against a FIXED field (ECON-2).
 *
 * The old field was 3-10 rivals drawn at +/-25% of the player's OWN score and
 * floored, with ties going to the player: the player's score never mattered,
 * the floor pulled rivals down, and every competition paid more than its fee
 * on average (a low-scoring company did best). Now each of
 * `COMPETITION_FIELD_SIZE` rivals scores `fieldMedianScore * 4^(2u-1)` (log-
 * uniform from a quarter to four times the median, median = fieldMedianScore),
 * independent of the player. Rank = 1 + rivals strictly above the player, so
 * for a fixed roll a higher score can never rank worse.
 *
 * At exactly the median each rival beats the player with p = 1/2, so the
 * expected prize is (first + 7*second + 21*third) / 128, below the fee for
 * every competition in `COMPETITIONS` (pinned by
 * `__tests__/economy/rdCompetitionEconomy.test.ts`).
 *
 * `roll(i)` must return a uniform [0,1) draw per rival index; the caller seeds
 * it from the life and the entry so the result is reproducible from a save.
 */
export function rollCompetitionResult(
  comp: Pick<Competition, 'fieldMedianScore' | 'prizes'>,
  score: number,
  roll: (rivalIndex: number) => number,
): { rank: number; prize: number } {
  const playerScore = Number.isFinite(score) ? score : 0;
  let above = 0;
  for (let i = 0; i < COMPETITION_FIELD_SIZE; i++) {
    const rival = comp.fieldMedianScore * Math.pow(4, 2 * roll(i) - 1);
    if (rival > playerScore) above++;
  }
  const rank = above + 1;
  const prize = rank === 1 ? comp.prizes.first : rank === 2 ? comp.prizes.second : rank === 3 ? comp.prizes.third : 0;
  return { rank, prize };
}

export function canEnterCompetition(
  competition: Competition,
  company: { type: string; unlockedTechnologies?: string[]; patents?: { duration: number }[] }
): boolean {
  if (competition.requirements.companyType && company.type !== competition.requirements.companyType) {
    return false;
  }

  const techCount = company.unlockedTechnologies?.length || 0;
  if (competition.requirements.minTechnologies && techCount < competition.requirements.minTechnologies) {
    return false;
  }

  const activePatents = company.patents?.filter(p => p.duration > 0).length || 0;
  if (competition.requirements.minPatents && activePatents < competition.requirements.minPatents) {
    return false;
  }

  return true;
}

export function calculateCompetitionScore(
  company: { unlockedTechnologies?: string[]; patents?: { weeklyIncome: number; duration: number }[] }
): number {
  let score = 0;

  // Score from technologies (10 points each)
  score += (company.unlockedTechnologies?.length || 0) * 10;

  // Score from patents (based on income)
  if (company.patents) {
    score += company.patents
      .filter(p => p.duration > 0)
      .reduce((sum, p) => sum + Math.floor(p.weeklyIncome / 10), 0);
  }

  return score;
}

