/**
 * Stage 8 (S2 M6): the birth moment. Presentation only: it reads the life's
 * children and the session record, and shows the M-kit MilestoneSheet in the
 * LIFE_MILESTONE slot for a child born after this session started.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import {
  HANDOFF_SETTLE_MS,
  INTERRUPTION_PRIORITY,
  InterruptionProvider,
  useInterruptionSlot,
  useInterruptionState,
} from '@/contexts/InterruptionContext';
import BirthMilestone, { BIRTH_MILESTONE_ID, buildBirthMoment, birthParentOf } from '@/components/moments/BirthMilestone';
import { resetSessionMoments } from '@/lib/moments/sessionMoments';
import { resetCueHistory } from '@/utils/cue';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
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
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

// ---- A tiny external store, the shape GameProvider exposes.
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
  return {
    store,
    set: (next: GameState) => act(() => store.setGameState(next)),
  };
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
function mount(initial: GameState, opts: { blocked?: boolean; held?: boolean } = {}) {
  const s = makeStore(initial);
  let held = !!opts.held;
  const ui = (blocked: boolean) => (
    <GameStoreContext.Provider value={s.store}>
      <InterruptionProvider>
        <Blocker wants={blocked} />
        <BirthMilestone held={held} />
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
  return {
    r,
    ...s,
    unblock: () => act(() => r.update(ui(false))),
    release: () => {
      held = false;
      act(() => r.update(ui(false)));
    },
  };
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

const spouse: Relationship = {
  id: 'rel_alex',
  name: 'Alex',
  type: 'spouse',
  relationshipScore: 80,
  personality: 'Kind',
  gender: 'male',
  age: 30,
};

function child(id: string, name: string, week: number, extra: Partial<ChildInfo> = {}): ChildInfo {
  return {
    id,
    name,
    type: 'child',
    relationshipScore: 50,
    personality: 'Curious',
    gender: 'female',
    age: 0,
    birthWeeksLived: week,
    ...extra,
  };
}

function life(weeksLived: number, relationships: Relationship[]): GameState {
  return createTestGameState({ lineageId: 'lin-birth', generationNumber: 1, weeksLived, relationships });
}

beforeEach(() => {
  jest.useFakeTimers();
  resetSessionMoments();
  resetCueHistory();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('BirthMilestone', () => {
  it('shows nothing on load, even with a child born this very week', () => {
    const { r } = mount(life(200, [spouse, child('child_200_a_rel_alex', 'Sam', 200)]));
    expect(sheetOpen(r)).toBe(false);
    expect(probe(r)).toBe('none');
  });

  it('shows a birth that happens during the session, in the LIFE_MILESTONE slot', () => {
    const { r, set } = mount(life(200, [spouse]));
    set(life(201, [spouse, child('child_201_a_rel_alex', 'Sam', 201)]));
    settle();
    expect(probe(r)).toBe(`${BIRTH_MILESTONE_ID}:child_201_a_rel_alex`);
    expect(sheetOpen(r)).toBe(true);
    expect(textOf(r, 'birth-milestone-title')).toBe('Sam is born');
    expect(hostById(r, 'birth-figure-child_201_a_rel_alex')).toHaveLength(1);
  });

  it('shows once: dismissed, it never comes back this session', () => {
    const { r, set } = mount(life(200, [spouse]));
    const born = life(201, [spouse, child('child_201_a_rel_alex', 'Sam', 201)]);
    set(born);
    settle();
    const [cta] = r.root.findAll((n) => n.props.testID === 'birth-milestone-primary' && typeof n.props.onPress === 'function');
    act(() => cta.props.onPress());
    settle();
    expect(probe(r)).toBe('none');
    set({ ...born, weeksLived: 202 });
    settle();
    expect(probe(r)).toBe('none');
  });

  it('waits behind a higher claim and is still shown once it clears (deferred, never lost)', () => {
    const { r, set, unblock } = mount(life(200, [spouse]), { blocked: true });
    set(life(201, [spouse, child('child_201_a_rel_alex', 'Sam', 201)]));
    settle();
    expect(probe(r)).toBe('death');
    expect(sheetOpen(r)).toBe(false);
    // A later week, still the same session.
    set(life(203, [spouse, child('child_201_a_rel_alex', 'Sam', 201)]));
    unblock();
    settle();
    expect(probe(r)).toBe(`${BIRTH_MILESTONE_ID}:child_201_a_rel_alex`);
    expect(sheetOpen(r)).toBe(true);
  });

  it('twins are one sheet naming both', () => {
    const { r, set } = mount(life(200, [spouse]));
    set(
      life(201, [
        spouse,
        child('child_201_a_rel_alex', 'Sam', 201),
        child('child_201_b_rel_alex', 'Leo', 201, { gender: 'male' }),
      ]),
    );
    settle();
    expect(textOf(r, 'birth-milestone-title')).toBe('Sam and Leo are born');
    expect(hostById(r, 'birth-figure-child_201_a_rel_alex')).toHaveLength(1);
    expect(hostById(r, 'birth-figure-child_201_b_rel_alex')).toHaveLength(1);
  });

  it('a different life (next generation) baselines on its own and shows its history to nobody', () => {
    const { r, set } = mount(life(200, [spouse]));
    set(
      createTestGameState({
        lineageId: 'lin-birth',
        generationNumber: 2,
        weeksLived: 500,
        relationships: [child('child_500_x_rel_z', 'Old', 500)],
      }),
    );
    settle();
    expect(sheetOpen(r)).toBe(false);
  });
});

describe('BirthMilestone handoffs (review findings)', () => {
  const press = (r: ReactTestRenderer) => {
    const [cta] = r.root.findAll((n) => n.props.testID === 'birth-milestone-primary' && typeof n.props.onPress === 'function');
    act(() => cta.props.onPress());
  };

  it('a second birth waits for the first sheet to finish closing, then claims its own slot', () => {
    const { r, set } = mount(life(200, [spouse]));
    const a = child('child_201_a_rel_alex', 'Sam', 201);
    const b = child('child_203_b_rel_alex', 'Leo', 203, { gender: 'male' });
    set(life(201, [spouse, a]));
    settle();
    // Deferred past its week: the second birth lands while the first is still up.
    set(life(203, [spouse, a, b]));
    settle();
    expect(textOf(r, 'birth-milestone-title')).toBe('Sam is born');
    press(r);
    // Inside the exit window the first group stays drawn and nothing claims.
    act(() => {
      jest.advanceTimersByTime(MODAL_HANDOFF_MS - 50);
    });
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(false);
    expect(textOf(r, 'birth-milestone-title')).not.toBe('Leo is born');
    act(() => {
      jest.advanceTimersByTime(100);
    });
    settle();
    expect(probe(r)).toBe(`${BIRTH_MILESTONE_ID}:child_203_b_rel_alex`);
    expect(textOf(r, 'birth-milestone-title')).toBe('Leo is born');
  });

  it('held (the wedding is up or still closing): claims nothing, then shows once released', () => {
    const { r, set, release } = mount(life(200, [spouse]), { held: true });
    set(life(201, [spouse, child('child_201_a_rel_alex', 'Sam', 201)]));
    settle();
    expect(probe(r)).toBe('none');
    expect(sheetOpen(r)).toBe(false);
    release();
    settle();
    expect(probe(r)).toBe(`${BIRTH_MILESTONE_ID}:child_201_a_rel_alex`);
    expect(sheetOpen(r)).toBe(true);
  });
});

describe('buildBirthMoment', () => {
  it('names the other parent and the ordinal, and adds motes only for the first child', () => {
    const rels = [spouse, child('child_201_a_rel_alex', 'Sam', 201)];
    const m = buildBirthMoment(['child_201_a_rel_alex'], rels, 27.6);
    expect(m).not.toBeNull();
    expect(m?.accentLine).toBe('A baby girl, to you and Alex');
    expect(m?.number.format?.(m.number.value)).toBe('Child 1');
    expect(m?.number.from).toBeUndefined();
    expect(m?.firstChild).toBe(true);
    expect(m?.stats).toEqual([
      { label: 'Children', value: '1' },
      { label: 'Your age', value: '27' },
    ]);
  });

  it('a second child is "Child 2" with no motes', () => {
    const rels = [spouse, child('older', 'Mia', 50), child('child_201_a_rel_alex', 'Sam', 201, { gender: 'male' })];
    const m = buildBirthMoment(['child_201_a_rel_alex'], rels, 30);
    expect(m?.number.format?.(m.number.value)).toBe('Child 2');
    expect(m?.firstChild).toBe(false);
    expect(m?.accentLine).toBe('A baby boy, to you and Alex');
  });

  it('shows the top inherited trait when the genes are readable', () => {
    const rels = [spouse, child('child_201_a_rel_alex', 'Sam', 201, { geneticTraits: ['not-a-trait'] })];
    const none = buildBirthMoment(['child_201_a_rel_alex'], rels, 30);
    expect(none?.stats.map((s) => s.label)).not.toContain('Inherited');
    // A positive trait outranks a negative one listed first.
    const genes = [spouse, child('child_201_a_rel_alex', 'Sam', 201, { geneticTraits: ['weak_immune_system', 'quick_learner'] })];
    const m = buildBirthMoment(['child_201_a_rel_alex'], genes, 30);
    expect(m?.stats).toContainEqual({ label: 'Inherited', value: 'Quick Learner' });
    expect(m?.stats).toHaveLength(3);
  });

  it('omits the accent line when the other parent cannot be named', () => {
    const rels = [child('child_201_a_rel_gone', 'Sam', 201)];
    const m = buildBirthMoment(['child_201_a_rel_gone'], rels, 30);
    expect(m?.accentLine).toBeUndefined();
    expect(birthParentOf({ id: 'child_201_a_rel_gone' }, rels)).toBeNull();
  });

  it('twins: "Twins, to you and Alex" and "Children 1 and 2"', () => {
    const rels = [spouse, child('child_201_a_rel_alex', 'Sam', 201), child('child_201_b_rel_alex', 'Leo', 201)];
    const m = buildBirthMoment(['child_201_a_rel_alex', 'child_201_b_rel_alex'], rels, 30);
    expect(m?.title).toBe('Sam and Leo are born');
    expect(m?.accentLine).toBe('Twins, to you and Alex');
    expect(m?.number.format?.(m.number.value)).toBe('Children 1 and 2');
  });

  it('is null when the ids are not children any more', () => {
    expect(buildBirthMoment(['gone'], [spouse], 30)).toBeNull();
  });
});
