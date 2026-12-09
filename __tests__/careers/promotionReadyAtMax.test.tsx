/**
 * PLAY-2: at the top of a ladder, progress stays at 100 - and Home's tip, the
 * weekly recap badge and the review beat all read that as "Promotion ready",
 * every week, forever, while the Work tab said "Top of the ladder".
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { Career, GameState } from '@/contexts/game/types';
import {
  isPromotionReady,
  isAtTopOfLadder,
  recapPromotionBadge,
  recapCareerProgressPercent,
} from '@/lib/careers/promotionState';
import { useContextualTip, __resetTipDismissalCacheForTests } from '@/components/ContextualTip';
import { isPositiveWeek } from '@/lib/review/inAppReview';
import LastWeekRecap from '@/components/LastWeekRecap';

let mockState: GameState;
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  shallowEqual: jest.fn(),
}));
jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ isDark: true }) }));
jest.mock('@/utils/feedbackSystem', () => ({ useFeedback: () => ({ haptic: jest.fn() }) }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));


/** A real ladder from the factory, placed at `level` with full progress. */
function employedAt(level: 'top' | 'below'): GameState {
  const base = createTestGameState();
  const template = base.careers.find((c) => (c.levels?.length ?? 0) >= 2) as Career;
  const levels = template.levels;
  const career: Career = {
    ...template,
    accepted: true,
    applied: true,
    progress: 100,
    performance: 80,
    startedWeeksLived: undefined,
    level: level === 'top' ? levels.length - 1 : levels.length - 2,
  };
  return createTestGameState({
    careers: base.careers.map((c) => (c.id === career.id ? career : c)),
    currentJob: career.id,
    weeksLived: 400,
    stats: { ...base.stats, health: 90, happiness: 90, energy: 90, money: 5_000 },
    weekResult: { netChange: 100, incomeEarned: 500, expensesPaid: 400, careerProgressPercent: 100 },
  });
}

const careerOf = (s: GameState) => s.careers.find((c) => c.id === s.currentJob) as Career;

function tipFor(state: GameState): string | null {
  let tip: string | null = null;
  const Probe = () => {
    tip = useContextualTip(state).activeTip;
    return null;
  };
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<Probe />);
  });
  act(() => r.unmount());
  return tip;
}

function recapJson(state: GameState): string {
  mockState = state;
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<LastWeekRecap />);
  });
  const json = JSON.stringify(r.toJSON());
  act(() => r.unmount());
  return json;
}

beforeEach(() => __resetTipDismissalCacheForTests());

describe('top of the ladder', () => {
  const top = employedAt('top');
  const below = employedAt('below');

  it('isPromotionReady is false on the last rung at 100%, true one rung below', () => {
    expect(isAtTopOfLadder(careerOf(top))).toBe(true);
    expect(isPromotionReady(careerOf(top), top.weeksLived)).toBe(false);
    expect(isPromotionReady(careerOf(below), below.weeksLived)).toBe(true);
  });

  it('Home tip: no promotion tip at the top, still one below it', () => {
    expect(tipFor(top)).toBeNull();
    expect(tipFor(below)).toBe('promotion_ready');
  });

  it('recap: no "Promotion ready" badge at the top', () => {
    expect(recapPromotionBadge(100, careerOf(top))).toBe('none');
    expect(recapJson(top)).not.toContain('Promotion ready');
    expect(recapJson(below)).toContain('Promotion ready');
  });

  it('review: a maxed career is not a celebration every week', () => {
    expect(isPositiveWeek(top)).toBe(false);
    expect(isPositiveWeek(below)).toBe(true);
  });

  it('the tick value helper stores 0 on the last rung', () => {
    expect(recapCareerProgressPercent(careerOf(top))).toBe(0);
    expect(recapCareerProgressPercent(careerOf(below))).toBe(100);
  });
});

describe('VIS-7: the recap card keeps to two semantic colours', () => {
  it('renders no violet, teal or italic styles', () => {
    const json = recapJson({
      ...employedAt('below'),
      playStreak: { count: 3 } as GameState['playStreak'],
      weekResult: {
        netChange: 197, incomeEarned: 500, expensesPaid: 303, careerProgressPercent: 11,
        luckyBonus: 55, streakBonus: 20, cliffhangerTeaser: 'You received an urgent call...',
      },
    });
    expect(json).toContain('You received an urgent call');
    for (const banned of ['#A78BFA', '#C4B5FD', '#6D28D9', '#5EEAD4', 'italic']) {
      expect(json).not.toContain(banned);
    }
  });
});
