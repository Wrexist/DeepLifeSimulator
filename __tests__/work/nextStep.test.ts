/**
 * nextStepCareers - the Work list shrinks with the life (Stage 6, S2 §1).
 *
 * A presentation filter: it decides which careers LEAD, never whether one can
 * be applied to. These pin the three rules (open + pays more, one gate,
 * top-of-ladder) and that the disclosure holds everything else, sorted by
 * ceiling.
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { Career, GameState } from '@/contexts/game/types';
import { nextStepCareers, NEXT_STEP_LIMIT } from '@/lib/work/nextStep';
import { getJobBoard, isEntryTierCareer } from '@/lib/careers/jobMarket';
import { ADVANCED_CAREERS } from '@/lib/careers/advancedCareers';
import { paidWeeklyCareerSalary } from '@/lib/careers/weeklySalary';
import { netWorth } from '@/lib/progress/achievements';

function career(base: Career, id: string, salary: number, requirements: Career['requirements'], extra: Partial<Career> = {}): Career {
  return {
    ...base,
    id,
    level: 0,
    progress: 0,
    applied: false,
    accepted: false,
    requirements,
    levels: [{ ...base.levels[0], name: id, salary }],
    ...extra,
  };
}

describe('nextStepCareers', () => {
  it('fresh and unemployed: up to three open careers lead, nothing shared gates them', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      currentJob: undefined,
      careers: base.careers.map((c) => ({ ...c, applied: false, accepted: false })),
    });
    const plan = nextStepCareers(state);
    expect(plan.currentPay).toBe(0);
    expect(plan.blockNote).toBeNull();
    expect(plan.next.length).toBeGreaterThan(0);
    expect(plan.next.length).toBeLessThanOrEqual(NEXT_STEP_LIMIT);
    // Open careers outrank single-gate ones, so a fresh life leads with jobs
    // it can take today.
    expect(plan.next[0].open).toBe(true);
    for (const s of plan.next) {
      expect(s.open || s.gates.length === 1).toBe(true);
      expect(s.open ? s.startPay > 0 : s.ceiling > 0).toBe(true);
    }
    // Every visible career is in exactly one of the two groups.
    const board = new Set(getJobBoard(state).map((o) => o.careerId));
    const visibleStandard = state.careers.filter((c) => !isEntryTierCareer(c.id) || board.has(c.id));
    expect(plan.next.length + plan.rest.length).toBe(visibleStandard.length + ADVANCED_CAREERS.length);
    const ids = [...plan.next, ...plan.rest].map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('the disclosure is sorted by where each ladder tops out', () => {
    const plan = nextStepCareers(createTestGameState({ currentJob: undefined }));
    const ceilings = plan.rest.map((s) => s.ceiling);
    expect(ceilings).toEqual([...ceilings].sort((a, b) => b - a));
  });

  it('a career held back by ONE requirement leads with that gate; two gates go in the disclosure', () => {
    const base = createTestGameState();
    const template = base.careers[0];
    const held = career(template, 'test_held', 1000, {}, { accepted: true });
    const cheaperOpen = career(template, 'test_open_low', 500, {});
    const oneGate = career(template, 'test_one_gate', 2000, { reputation: 90 });
    const twoGates = career(template, 'test_two_gates', 5000, { reputation: 90, fitness: 90 });
    const state: GameState = createTestGameState({
      currentJob: 'test_held',
      careers: [held, cheaperOpen, oneGate, twoGates],
      stats: { ...base.stats, reputation: 0, fitness: 0 },
    });
    const plan = nextStepCareers(state);
    expect(plan.currentPay).toBe(paidWeeklyCareerSalary(state).total);
    // The held job is the stage, never a row.
    expect([...plan.next, ...plan.rest].map((s) => s.id)).not.toContain('test_held');
    // Closest higher-ceiling career first, with its one gate.
    expect(plan.next[0].id).toBe('test_one_gate');
    expect(plan.next[0].gates).toEqual(['Reputation 90+']);
    expect(plan.rest.map((s) => s.id)).toEqual(expect.arrayContaining(['test_two_gates', 'test_open_low']));
    // A job paying less than today's is not a next step even though it is open.
    expect(plan.next.map((s) => s.id)).not.toContain('test_open_low');
    // The employed state gate is said once, by the plan, not per row.
    expect(plan.blockNote).toMatch(/Quit your current job/);
  });

  it('top of the ladder: the next step is the closest career whose ceiling beats today', () => {
    const base = createTestGameState();
    const software = base.careers.find((c) => c.id === 'software')!;
    const top = software.levels.length - 1;
    const state = createTestGameState({
      currentJob: 'software',
      careers: base.careers.map((c) => (c.id === 'software' ? { ...c, level: top, accepted: true, applied: false } : c)),
    });
    const plan = nextStepCareers(state);
    expect(plan.currentPay).toBeGreaterThan(0);
    expect(plan.next.length).toBeGreaterThan(0);
    for (const s of plan.next) expect(s.ceiling).toBeGreaterThan(plan.currentPay);
    const gated = plan.next.filter((s) => !s.open);
    const ceilings = gated.map((s) => s.ceiling);
    expect(ceilings).toEqual([...ceilings].sort((a, b) => a - b));
  });

  it('a pending application leads', () => {
    const base = createTestGameState();
    const pendingId = base.careers[base.careers.length - 1].id;
    const state = createTestGameState({
      currentJob: undefined,
      careers: base.careers.map((c) => ({ ...c, applied: c.id === pendingId, accepted: false })),
    });
    const plan = nextStepCareers(state);
    expect(plan.next[0].id).toBe(pendingId);
    expect(plan.next[0].pending).toBe(true);
    expect(plan.blockNote).toMatch(/pending/);
  });
});

describe('precomputed net worth (review S5)', () => {
  it('gives the same plan as computing it inside', () => {
    const state = createTestGameState();
    expect(nextStepCareers(state, netWorth(state))).toEqual(nextStepCareers(state));
  });
});
