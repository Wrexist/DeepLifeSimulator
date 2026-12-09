/**
 * Swarm pass 2, driven through the REAL production `nextWeek()` tick (same
 * harness as auditFixesTick.test.ts).
 *
 * EDGE-4 - a terminal illness's countdown holds still while jailed (the
 *          prison infirmary keeps you stable). Its only cure lives on the
 *          Health tab, which jail hides, so a poor prisoner used to watch it
 *          run out.
 * EDGE-5 - a jailed week earns no promotion progress and no coursework. The
 *          student loan is still charged.
 * RACE-5 - the income aggregation is guarded: if it throws, the week still
 *          advances instead of rolling back to prevState.
 */
import React from 'react';
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { Disease, Education, GameState } from '@/contexts/game/types';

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

// RACE-5: flip `incomeThrows` to make the income aggregation throw.
let incomeThrows = false;
jest.mock('@/contexts/game/actions/weekly/applyIncome', () => {
  const actual = jest.requireActual('@/contexts/game/actions/weekly/applyIncome');
  return {
    ...actual,
    computeWeeklyIncome: (...args: Parameters<typeof actual.computeWeeklyIncome>) => {
      if (incomeThrows) throw new Error('boom: income');
      return actual.computeWeeklyIncome(...args);
    },
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');

const { act } = TestRenderer;
const h = React.createElement;

type Probe = {
  state: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  nextWeek: () => Promise<void> | void;
};

let captured: Probe | null = null;

function ProbeComponent() {
  const { gameState, setGameState } = useGameState();
  const actions = useGameActions();
  captured = { state: gameState, setGameState, nextWeek: actions.nextWeek as () => Promise<void> | void };
  return null;
}

function mountGame(): { root: { unmount: () => void } } {
  captured = null;
  let root: { unmount: () => void } | undefined;
  act(() => {
    root = TestRenderer.create(
      h(UIUXProvider as React.ComponentType<{ children?: React.ReactNode }>, null,
        h(GameProvider as React.ComponentType<{ children?: React.ReactNode }>, null, h(ProbeComponent))),
    );
  });
  return { root: root! };
}

async function apply(mutate: (prev: GameState) => GameState) {
  await act(async () => {
    captured!.setGameState(mutate);
    await Promise.resolve();
  });
}

async function tick() {
  await act(async () => {
    await captured!.nextWeek();
    await Promise.resolve();
  });
}

const organFailure = (weeksUntilDeath: number): Disease => ({
  id: 'organ_failure',
  name: 'Organ Failure',
  severity: 'critical',
  effects: { health: -1 },
  curable: true,
  treatmentRequired: true,
  weeksUntilDeath,
  contractedWeek: 290,
});

const edu = (extra: Partial<Education> = {}): Education => ({
  id: 'edu_x', name: 'X', description: '', cost: 0, duration: 10, completed: false, weeksRemaining: 1, ...extra,
});

describe('jail freezes the clocks a prisoner cannot act on', () => {
  jest.setTimeout(120_000);
  let mounted: { root: { unmount: () => void } } | null = null;

  afterEach(() => {
    incomeThrows = false;
    if (mounted) {
      act(() => mounted!.root.unmount());
      mounted = null;
    }
    captured = null;
  });

  it('EDGE-4: a terminal illness does not count down in jail, and resumes after release', async () => {
    mounted = mountGame();
    await apply((prev) => ({
      ...prev,
      weeksLived: 300,
      jailWeeks: 20,
      stats: { ...prev.stats, health: 90, happiness: 90, energy: 90, money: 10_000 },
      diseases: [organFailure(1)],
    }));
    await tick();
    expect(captured!.state.jailWeeks).toBe(19);
    expect(captured!.state.showDeathPopup).toBe(false);
    expect(captured!.state.diseases.find((d) => d.id === 'organ_failure')?.weeksUntilDeath).toBe(1);

    // Free: the countdown resumes (the cure is reachable again).
    await apply((prev) => ({ ...prev, jailWeeks: 0, diseases: [organFailure(3)] }));
    await tick();
    expect(captured!.state.diseases.find((d) => d.id === 'organ_failure')?.weeksUntilDeath).toBe(2);
  });

  it('EDGE-5: no promotion progress and no coursework in jail; the student loan is still charged', async () => {
    mounted = mountGame();
    await apply((prev) => ({
      ...prev,
      weeksLived: 300,
      jailWeeks: 10,
      currentJob: prev.careers[0].id,
      stats: { ...prev.stats, health: 90, happiness: 90, energy: 90, money: 10_000 },
      careers: prev.careers.map((c, i) => (i === 0 ? { ...c, accepted: true, applied: true, level: 0, progress: 0 } : c)),
      educations: [edu({ studentLoan: { amount: 1_000, remaining: 1_000, weeklyPayment: 50 } })],
    }));
    await tick();
    const s = captured!.state;
    expect(s.jailWeeks).toBe(9);
    expect(s.careers[0].progress ?? 0).toBe(0);
    const e = s.educations.find((x) => x.id === 'edu_x')!;
    expect(e.completed).toBe(false);
    expect(e.weeksRemaining).toBe(1);
    expect(e.studentLoan?.remaining).toBe(950);
  });

  it('EDGE-5 control: the same career and course advance when free', async () => {
    mounted = mountGame();
    await apply((prev) => ({
      ...prev,
      weeksLived: 300,
      jailWeeks: 0,
      currentJob: prev.careers[0].id,
      stats: { ...prev.stats, health: 90, happiness: 90, energy: 90, money: 10_000 },
      careers: prev.careers.map((c, i) => (i === 0 ? { ...c, accepted: true, applied: true, level: 0, progress: 0 } : c)),
      educations: [edu()],
    }));
    await tick();
    expect(captured!.state.careers[0].progress ?? 0).toBeGreaterThan(0);
    expect(captured!.state.educations.find((x) => x.id === 'edu_x')!.completed).toBe(true);
  });

  it('RACE-5: a throw in the income aggregation degrades income only; the week advances', async () => {
    mounted = mountGame();
    await apply((prev) => ({ ...prev, weeksLived: 300, stats: { ...prev.stats, health: 90, happiness: 90, energy: 90 } }));
    incomeThrows = true;
    await tick();
    expect(captured!.state.weeksLived).toBe(301);
  });
});
