/**
 * Immersive 2 Stage C (IM3-01): the life milestone sheets. Each kind renders
 * its own object and number, one sheet per week in the LIFE_MILESTONE slot,
 * nothing on load, and it waits behind a higher claim.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { Career, Education, GameState } from '@/contexts/game/types';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import {
  HANDOFF_SETTLE_MS,
  INTERRUPTION_PRIORITY,
  InterruptionProvider,
  useInterruptionSlot,
  useInterruptionState,
} from '@/contexts/InterruptionContext';
import LifeMilestones, { LIFE_MILESTONE_ID, buildLifeMilestoneMoment } from '@/components/moments/LifeMilestones';
import { lifeMilestoneFoldsBanner, resetLifeMilestones } from '@/lib/moments/lifeMilestones';
import { resetCueHistory } from '@/utils/cue';
import { LIFE_AMBITIONS } from '@/lib/ambitions/catalog';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

function makeStore(initial: GameState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const store: GameStore = {
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => 1,
    setGameState: (u) => {
      state = typeof u === 'function' ? u(state) : u;
      listeners.forEach((l) => l());
    },
  };
  return { store, set: (next: GameState) => act(() => store.setGameState(next)) };
}

function ActiveProbe() {
  const { activeId } = useInterruptionState();
  return <Text testID="probe">{activeId ?? 'none'}</Text>;
}
function Blocker({ wants }: { wants: boolean }) {
  useInterruptionSlot('death', INTERRUPTION_PRIORITY.DEATH, wants, { countsTowardBudget: false });
  return null;
}

const mounted: ReactTestRenderer[] = [];
function mount(initial: GameState, opts: { blocked?: boolean } = {}) {
  const s = makeStore(initial);
  const ui = (blocked: boolean) => (
    <GameStoreContext.Provider value={s.store}>
      <InterruptionProvider>
        <Blocker wants={blocked} />
        <LifeMilestones />
        <ActiveProbe />
      </InterruptionProvider>
    </GameStoreContext.Provider>
  );
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(ui(!!opts.blocked));
  });
  mounted.push(r);
  settle();
  return { r, ...s, unblock: () => act(() => r.update(ui(false))) };
}
function settle() {
  act(() => {
    jest.advanceTimersByTime(HANDOFF_SETTLE_MS + 50);
  });
}
const isHost = (n: ReactTestInstance, tag: string) => (n.type as unknown) === tag;
const sheetOpen = (r: ReactTestRenderer) =>
  r.root.findAll((n) => isHost(n, 'Modal') && n.props.visible !== false).length > 0;
const hostById = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (r: ReactTestRenderer, id: string) => {
  const [n] = hostById(r, id);
  return n ? String(n.props.children) : null;
};
const probe = (r: ReactTestRenderer) => hostById(r, 'probe')[0].props.children;
const press = (r: ReactTestRenderer) => {
  const [cta] = r.root.findAll((n) => n.props.testID === 'life-milestone-primary' && typeof n.props.onPress === 'function');
  act(() => cta.props.onPress());
};

const DEGREE: Education = {
  id: 'bsc_test',
  name: 'Computer Science degree',
  description: '',
  cost: 0,
  duration: 120,
  completed: true,
  weeksRemaining: 0,
  gpa: 3.6,
};

function life(weeksLived: number, extra: Partial<GameState> = {}): GameState {
  return createTestGameState({ lineageId: 'lin-life', generationNumber: 1, weeksLived, ...extra });
}

/** A copy of a stored career, employed at level 0. */
function hiredState(weeksLived: number): GameState {
  const base = life(weeksLived);
  const career = (base.careers ?? []).find((c) => Array.isArray(c.levels) && c.levels.length > 1 && c.levels[0].salary > 0) as Career;
  return life(weeksLived, {
    currentJob: career.id,
    careers: (base.careers ?? []).map((c) => (c.id === career.id ? { ...c, level: 0, accepted: true } : c)),
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  resetLifeMilestones();
  resetCueHistory();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('LifeMilestones', () => {
  it('shows nothing on load, even for a degree finished this very week', () => {
    const { r } = mount(life(300, { educations: [DEGREE] }));
    expect(sheetOpen(r)).toBe(false);
    expect(probe(r)).toBe('none');
  });

  it('a graduation that lands this session is a sheet in the LIFE_MILESTONE slot', () => {
    const { r, set } = mount(life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] }));
    set(life(301, { educations: [DEGREE] }));
    settle();
    expect(probe(r)).toBe(`${LIFE_MILESTONE_ID}:graduation:bsc_test`);
    expect(sheetOpen(r)).toBe(true);
    expect(textOf(r, 'life-milestone-title')).toBe('Computer Science degree');
    expect(hostById(r, 'life-milestone-art')).not.toHaveLength(0);
  });

  it('one per week: a week with a degree and a hire shows the degree only, once', () => {
    const before = life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] });
    const { r, set } = mount(before);
    const hired = hiredState(301);
    set({ ...hired, educations: [DEGREE] });
    settle();
    expect(textOf(r, 'life-milestone-title')).toBe('Computer Science degree');
    press(r);
    settle();
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(false);
  });

  it('P2-1: a presented sheet folds its banner; a held one keeps it', () => {
    const { r, set, unblock } = mount(life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] }), {
      blocked: true,
    });
    set(life(301, { educations: [DEGREE] }));
    settle();
    expect(sheetOpen(r)).toBe(false);
    // Deferred behind another claim: the banner must still show.
    expect(lifeMilestoneFoldsBanner('lin-life:1', 301, 'education-complete-bsc_test')).toBe(false);
    unblock();
    settle();
    expect(sheetOpen(r)).toBe(true);
    expect(lifeMilestoneFoldsBanner('lin-life:1', 301, 'education-complete-bsc_test')).toBe(true);
  });

  it('P2-1: a held sheet unmounted before it showed (death next week) leaves the banner', () => {
    const { r, set } = mount(life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] }), {
      blocked: true,
    });
    set(life(301, { educations: [DEGREE] }));
    settle();
    act(() => r.unmount());
    mounted.splice(mounted.indexOf(r), 1);
    expect(lifeMilestoneFoldsBanner('lin-life:1', 301, 'education-complete-bsc_test')).toBe(false);
  });

  it('waits behind a higher claim and shows once it clears', () => {
    const { r, set, unblock } = mount(life(300), { blocked: true });
    set(hiredState(301));
    settle();
    expect(probe(r)).toBe('death');
    expect(sheetOpen(r)).toBe(false);
    unblock();
    settle();
    expect(sheetOpen(r)).toBe(true);
    expect(hostById(r, 'life-milestone-number').length).toBeGreaterThan(0);
  });

  it('a rewind and replay of the week does not show it again', () => {
    const { r, set } = mount(life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] }));
    set(life(301, { educations: [DEGREE] }));
    settle();
    press(r);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    set(life(299, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 2 }] }));
    set(life(300, { educations: [{ ...DEGREE, completed: false, weeksRemaining: 1 }] }));
    set(life(301, { educations: [DEGREE] }));
    settle();
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(false);
  });
});

describe('buildLifeMilestoneMoment', () => {
  const state = life(400, { educations: [DEGREE] });

  it('graduation: the diploma, the GPA as the number, motes for the first degree', () => {
    const m = buildLifeMilestoneMoment({ kind: 'graduation', id: 'graduation:bsc_test', refId: 'bsc_test', week: 400 }, state);
    expect(m?.art).toBe('diploma');
    expect(m?.number?.value).toBe(3.6);
    expect(m?.number?.format?.(3.6)).toBe('3.60');
    expect(m?.motes).toBe(true);
  });

  it('hired: the briefcase and the weekly pay counting from 0', () => {
    const s = hiredState(400);
    const m = buildLifeMilestoneMoment({ kind: 'hired', id: `hired:${s.currentJob}:400`, refId: s.currentJob ?? null, week: 400 }, s);
    expect(m?.art).toBe('briefcase');
    expect(m?.number?.from).toBe(0);
    expect(m?.number?.value).toBeGreaterThan(0);
    expect(m?.motes).toBe(false);
  });

  it('hired: null once the job is no longer held', () => {
    const s = hiredState(400);
    expect(buildLifeMilestoneMoment({ kind: 'hired', id: 'hired:x:400', refId: s.currentJob ?? null, week: 400 }, { ...s, currentJob: undefined })).toBeNull();
  });

  it('first million: the safe, net worth counting, once-a-life motes', () => {
    const m = buildLifeMilestoneMoment({ kind: 'first-million', id: 'first-million', refId: null, week: 400 }, state);
    expect(m?.art).toBe('safe');
    expect(m?.number?.value).toBeGreaterThanOrEqual(1_000_000);
    expect(m?.motes).toBe(true);
  });

  it('ambition: the crown and the reward', () => {
    const a = LIFE_AMBITIONS[0];
    const m = buildLifeMilestoneMoment({ kind: 'ambition', id: `ambition:${a.id}`, refId: a.id, week: 400 }, state);
    expect(m?.art).toBe('crown');
    expect(m?.title).toBe(a.name);
  });

  it('chapter: the book stack, the reward, and the next chapter', () => {
    const m = buildLifeMilestoneMoment({ kind: 'chapter', id: 'chapter:ch1_fresh_start', refId: 'ch1_fresh_start', week: 400 }, state);
    expect(m?.art).toBe('bookStack');
    expect(m?.kicker).toBe('Chapter 1 complete');
    expect(m?.number?.value).toBeGreaterThan(0);
    expect(m?.stats.find((s) => s.label === 'Next')).toBeTruthy();
  });

  it('copy has no exclamation marks or em dashes', () => {
    const kinds = [
      buildLifeMilestoneMoment({ kind: 'graduation', id: 'g', refId: 'bsc_test', week: 1 }, state),
      buildLifeMilestoneMoment({ kind: 'first-million', id: 'f', refId: null, week: 1 }, state),
      buildLifeMilestoneMoment({ kind: 'chapter', id: 'c', refId: 'ch1_fresh_start', week: 1 }, state),
    ];
    for (const m of kinds) {
      const text = [m?.kicker, m?.title, m?.accentLine, ...(m?.stats ?? []).map((s) => `${s.label} ${s.value}`)].join(' ');
      expect(text).not.toMatch(/[!—]/);
    }
  });
});
