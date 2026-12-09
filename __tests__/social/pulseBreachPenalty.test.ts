/**
 * TICK-1: a Pulse brand-deal breach penalty is a CHARGE, not negative income.
 *
 * The auto-breach on an active scandal used to do `pulseEarnings -= penalty`.
 * That figure is folded into `baseTotalIncome`, so the penalty was multiplied
 * by every income multiplier (x3 with gold multiplier + tycoon), it shrank the
 * taxable base (a -$6,000 week paid no tax on an $8,000 salary), and the jail
 * gate replaced the whole figure with 0, so a jailed player's deal was dropped
 * and the penalty never charged.
 *
 * The tick result now carries the penalty separately (`breachPenaltyUSD`) and
 * the week loop charges it flat after the money writeback via `chargeOrDefer`.
 */

/* eslint-disable import/first -- jest.mock goes above the imports, matching the stress suites. */

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState, PulseActiveScandal } from '@/contexts/game/types';
import { processPulseWeeklyTick } from '@/lib/social/pulseTick';
import { computeWeeklyIncome } from '@/contexts/game/actions/weekly/applyIncome';
import { createTestGameState } from '../helpers/createTestGameState';

const DEAL_PAYMENT = 20_000;
const PENALTY = DEAL_PAYMENT / 2;

const SCANDAL: PulseActiveScandal = {
  id: 'sc-tick1',
  type: 'bad_take',
  severity: 60,
  weeksRemaining: 4,
  startedWeek: 198,
  reputationLossThisWeek: 5,
  followerLossThisWeek: 1_000,
  headline: 'Influencer under fire',
};

const DEAL = {
  id: 'deal-tick1',
  brandName: 'Nova Athletics',
  payment: DEAL_PAYMENT,
  postsRequired: 3,
  postsDelivered: 0,
  expiresAt: 400,
  expiresIn: 8,
};

function socialMediaFor(base: GameState, withDeal: boolean): GameState['socialMedia'] {
  return {
    ...(base.socialMedia ?? {}),
    followers: 50_000,
    activeScandal: SCANDAL,
    scandalHistory: [],
    activeBrandDeals: withDeal ? [DEAL] : [],
    brandInbox: { pending: [], declined: [], history: [] },
    notifications: [],
  } as never;
}

describe('processPulseWeeklyTick reports the breach penalty apart from earnings', () => {
  it('earnings stay non-negative and the penalty is its own figure', () => {
    const base = createTestGameState({ weeksLived: 200 });
    const state = createTestGameState({ weeksLived: 200, socialMedia: socialMediaFor(base, true) });
    const result = processPulseWeeklyTick(state, 201);
    expect(result.pulseEarnings).toBeGreaterThanOrEqual(0);
    expect(result.breachPenaltyUSD).toBe(PENALTY);
    expect(result.socialMedia.activeBrandDeals ?? []).toHaveLength(0);
  });

  it('no breach, no penalty', () => {
    const base = createTestGameState({ weeksLived: 200 });
    const sm = { ...(socialMediaFor(base, true) as object), activeScandal: null } as never;
    const result = processPulseWeeklyTick(createTestGameState({ weeksLived: 200, socialMedia: sm }), 201);
    expect(result.breachPenaltyUSD).toBe(0);
  });
});

describe('computeWeeklyIncome never amplifies a negative Pulse figure', () => {
  it('with x3 gold multipliers, $8,000 salary is $24,000 whatever Pulse reports below zero', () => {
    const prevState = createTestGameState({
      weeksLived: 200,
      relationships: [],
      perks: {},
      goldUpgrades: { multiplier: true, tycoon: true },
      prestige: { unlockedBonuses: [] },
    });
    const run = (pulseEarnings: number) => computeWeeklyIncome({
      prevState,
      careerSalary: 8000,
      passiveIncome: 0,
      pulseEarnings,
      weeksLivedNow: 200,
      unlockedBonuses: [],
    }).totalIncome;
    expect(run(0)).toBe(24_000);
    expect(run(-PENALTY)).toBe(24_000);
  });
});

// ── Through the real weekly tick ─────────────────────────────────────────

const { act } = TestRenderer;
const h = React.createElement;

let captured: {
  state: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  game: ReturnType<typeof useGameActions>;
} | null = null;

function ProbeComponent() {
  const { gameState, setGameState } = useGameState();
  const game = useGameActions();
  captured = { state: gameState, setGameState, game };
  return null;
}

interface Week { money: number; overdue: number; recapNet: number; deals: number }

function oneWeek(cash: number, withDeal: boolean, jailWeeks = 0): Week {
  captured = null;
  let root: { unmount: () => void } | undefined;
  act(() => {
    root = TestRenderer.create(
      h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent))),
    );
  });
  try {
    act(() => captured!.setGameState((prev) => ({
      ...prev,
      lineageId: 'pulse-breach-tick-test',
      weeksLived: 200,
      date: { ...prev.date, age: 25, year: 2032 },
      stats: { ...prev.stats, money: cash, health: 60, happiness: 60, energy: 40, fitness: 50, reputation: 50 },
      currentJob: undefined,
      careers: [],
      educations: [],
      dietPlans: [],
      loans: [],
      realEstate: [],
      overdueBalance: 0,
      rental: undefined,
      jailWeeks,
      socialMedia: socialMediaFor(prev, withDeal),
    })));
    act(() => { captured!.game.nextWeek(); });
    const state = captured!.state;
    expect(state.weeksLived).toBe(201);
    return {
      money: state.stats.money,
      overdue: state.overdueBalance ?? 0,
      recapNet: state.weekResult?.netChange ?? NaN,
      deals: (state.socialMedia?.activeBrandDeals ?? []).length,
    };
  } finally {
    act(() => root?.unmount());
  }
}

describe('the weekly tick charges a breach penalty flat', () => {
  jest.setTimeout(60000);

  it('takes exactly the penalty from cash and reports it in the recap', () => {
    const control = oneWeek(100_000, false);
    const breach = oneWeek(100_000, true);
    expect(breach.deals).toBe(0);
    expect(control.money - breach.money).toBe(PENALTY);
    expect(control.recapNet - breach.recapNet).toBe(PENALTY);
    expect(breach.overdue).toBe(control.overdue);
  });

  it('defers what cash cannot cover into arrears instead of forgiving it', () => {
    const control = oneWeek(0, false);
    const breach = oneWeek(0, true);
    const fromCash = control.money - breach.money;
    expect(fromCash + (breach.overdue - control.overdue)).toBe(PENALTY);
  });

  it('is still charged while jailed', () => {
    const control = oneWeek(100_000, false, 3);
    const breach = oneWeek(100_000, true, 3);
    expect(breach.deals).toBe(0);
    expect(control.money - breach.money).toBe(PENALTY);
  });
});
