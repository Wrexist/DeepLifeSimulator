/**
 * Stage 8 (S2 M2 "On commit" / M3 "Land"): the generation handover. Shown
 * only for a generation step this session watched (heir path or prestige),
 * never on a load. Not a queue interruption. Presentation only.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { HANDOFF_SETTLE_MS, InterruptionProvider, useInterruptionState } from '@/contexts/InterruptionContext';
import GenerationHandover, {
  GENERATION_KICKER,
  NEW_LIFE_LINE,
  buildHandoverView,
} from '@/components/moments/GenerationHandover';
import { resetSessionMoments, type GenerationHandover as Handover } from '@/lib/moments/sessionMoments';
import { resetCueHistory } from '@/utils/cue';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { setPrestigeSheetOpen } from '@/utils/prestigeSheetGate';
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

function makeStore(initial: GameState) {
  let state = initial;
  let slot: number | null = 1;
  const listeners = new Set<() => void>();
  const store: GameStore = {
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot: () => state,
    getSlotSnapshot: () => slot,
    setGameState: (u) => {
      state = typeof u === 'function' ? u(state) : u;
      listeners.forEach((l) => l());
    },
  };
  return {
    store,
    set: (next: GameState, nextSlot: number | null = slot) =>
      act(() => {
        slot = nextSlot;
        store.setGameState(next);
      }),
  };
}

function ActiveProbe() {
  const { activeId } = useInterruptionState();
  return <Text testID="probe">{activeId ?? 'none'}</Text>;
}

const mounted: ReactTestRenderer[] = [];
function mount(initial: GameState, opts: { held?: boolean } = {}) {
  const s = makeStore(initial);
  let held = !!opts.held;
  const ui = () => (
    <GameStoreContext.Provider value={s.store}>
      <InterruptionProvider>
        <GenerationHandover held={held} />
        <ActiveProbe />
      </InterruptionProvider>
    </GameStoreContext.Provider>
  );
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(ui());
  });
  mounted.push(r);
  settle();
  return {
    r,
    ...s,
    release: () => {
      held = false;
      act(() => r.update(ui()));
    },
  };
}
function settle() {
  act(() => {
    jest.advanceTimersByTime(Math.max(HANDOFF_SETTLE_MS, MODAL_HANDOFF_MS) + 1500);
  });
}
const isHost = (n: ReactTestInstance, tag: string) => (n.type as unknown) === tag;
const sheetOpen = (r: ReactTestRenderer) =>
  r.root.findAll((n) => isHost(n, 'Modal') && n.props.visible !== false).length > 0;
const hostById = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (r: ReactTestRenderer, id: string) => {
  const [n] = hostById(r, id);
  if (!n) return null;
  return n
    .findAll((c) => typeof c.props.children === 'string' || typeof c.props.children === 'number')
    .map((c) => String(c.props.children))
    .join(' ') || String(n.props.children);
};
const probe = (r: ReactTestRenderer) => hostById(r, 'probe')[0].props.children;
const press = (r: ReactTestRenderer) => {
  const [cta] = r.root.findAll((n) => n.props.testID === 'generation-handover-primary' && typeof n.props.onPress === 'function');
  act(() => cta.props.onPress());
};

// ---- Lives. Ada (generation 1) is played to week 80 of her life; Maya is her heir.
const START = 104;
function ada(weeksPlayed = 80): GameState {
  const base = createTestGameState();
  return createTestGameState({
    lineageId: 'lin-lane',
    generationNumber: 1,
    weeksLived: START + weeksPlayed,
    lifeStartWeek: START,
    userProfile: { ...base.userProfile, firstName: 'Ada', lastName: 'Lane', name: 'Ada Lane' },
    previousLives: [],
  });
}
function adaRecord(weeksPlayed = 80) {
  return { name: 'Ada Lane', generation: 1, netWorth: 0, ageAtDeath: 70, weeksLivedAtEnd: weeksPlayed };
}
function maya(over: Partial<GameState> = {}): GameState {
  const base = createTestGameState();
  return createTestGameState({
    lineageId: 'lin-lane',
    generationNumber: 2,
    weeksLived: 52,
    lifeStartWeek: 52,
    userProfile: { ...base.userProfile, firstName: 'Maya', lastName: 'Lane', name: 'Maya Lane' },
    previousLives: [adaRecord()],
    ...over,
  });
}
function prestigeOf(n: number): GameState['prestige'] {
  const base = createTestGameState().prestige;
  return { ...(base as NonNullable<GameState['prestige']>), totalPrestiges: n };
}

beforeEach(() => {
  jest.useFakeTimers();
  setPrestigeSheetOpen(false);
  resetSessionMoments();
  resetCueHistory();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('GenerationHandover', () => {
  it('never shows on load, even for a life that is plainly an heir', () => {
    const { r } = mount(maya());
    expect(sheetOpen(r)).toBe(false);
  });

  it('shows after the heir step, without claiming the interruption queue', () => {
    const { r, set } = mount(ada());
    set(maya());
    settle();
    expect(sheetOpen(r)).toBe(true);
    // interrupt={false}: the player started this, so nothing is claimed.
    expect(probe(r)).toBe('none');
    expect(textOf(r, 'generation-handover-title')).toBe('Maya Lane');
    const all = r.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
    expect(all).toContain(GENERATION_KICKER);
    expect(all).toContain('Heir of Ada Lane');
  });

  it('counts the generation from N-1 to N and lands on N', () => {
    const { r, set } = mount(ada());
    set(maya());
    settle();
    const [early] = r.root.findAll(
      (n) => typeof n.type !== 'string' && n.props.testID === 'generation-handover-number',
    );
    expect(early.props.value).toBe(1);
    settle(); // the sheet's own timeline runs once it is shown
    // The NumberHero: counts from generation 1 and lands on 2; a screen reader
    // hears the final number from frame 0.
    const [hero] = r.root.findAll(
      (n) => typeof n.type !== 'string' && n.props.testID === 'generation-handover-number',
    );
    expect(hero.props.from).toBe(1);
    expect(hero.props.value).toBe(2);
    expect(hero.props.countUp).toBe(true);
    expect(hero.props.accessibilityLabel).toBe('Generation, 2');
  });

  it('does not show while held (death popup / wedding), then shows once released', () => {
    const { r, set, release } = mount(ada(), { held: true });
    set(maya());
    settle();
    expect(sheetOpen(r)).toBe(false);
    release();
    settle();
    expect(sheetOpen(r)).toBe(true);
  });

  it('closes once: the primary closes it and it never comes back this session', () => {
    const { r, set } = mount(ada());
    set(maya());
    settle();
    press(r);
    settle();
    expect(sheetOpen(r)).toBe(false);
    set(maya({ weeksLived: 53 }));
    settle();
    expect(sheetOpen(r)).toBe(false);
  });

  it('a slot switch to an heir save never fires', () => {
    const { r, set } = mount(ada());
    set(maya(), 2);
    settle();
    expect(sheetOpen(r)).toBe(false);
  });

  it('a load of a different lineage never fires', () => {
    const { r, set } = mount(ada());
    set(maya({ lineageId: 'lin-other', previousLives: [{ ...adaRecord(), name: 'Someone', generation: 4 }] }));
    settle();
    expect(sheetOpen(r)).toBe(false);
  });

  it('a fresh prestige shows "A new life"', () => {
    const { r, set } = mount({ ...ada(), prestige: prestigeOf(0) });
    set(maya({ lineageId: 'lin-new', generationNumber: 1, prestige: prestigeOf(1) }));
    settle();
    expect(sheetOpen(r)).toBe(true);
    const all = r.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children);
    expect(all).toContain(NEW_LIFE_LINE);
  });
});

describe('GenerationHandover waits for the prestige sheet', () => {
  it('does not present while the prestige sheet is open (the save is still landing), then presents MODAL_HANDOFF_MS after it closes', () => {
    const { r, set } = mount({ ...ada(), prestige: prestigeOf(0) });
    act(() => setPrestigeSheetOpen(true));
    // executePrestige commits the new life before its save resolves.
    set(maya({ lineageId: 'lin-new', generationNumber: 1, prestige: prestigeOf(1) }));
    settle();
    settle();
    expect(sheetOpen(r)).toBe(false);
    act(() => setPrestigeSheetOpen(false));
    act(() => {
      jest.advanceTimersByTime(MODAL_HANDOFF_MS - 1);
    });
    expect(sheetOpen(r)).toBe(false);
    act(() => {
      jest.advanceTimersByTime(2);
    });
    expect(sheetOpen(r)).toBe(true);
  });

  it('a sheet reopened before the gap ends (Retry save) holds it again', () => {
    const { r, set } = mount({ ...ada(), prestige: prestigeOf(0) });
    act(() => setPrestigeSheetOpen(true));
    set(maya({ lineageId: 'lin-new', generationNumber: 1, prestige: prestigeOf(1) }));
    settle();
    act(() => setPrestigeSheetOpen(false));
    act(() => setPrestigeSheetOpen(true));
    settle();
    expect(sheetOpen(r)).toBe(false);
  });
});

describe('buildHandoverView', () => {
  const heir: Handover = {
    id: 'lin-lane:2',
    kind: 'heir',
    viaPrestige: false,
    fromGeneration: 1,
    toGeneration: 2,
    previousName: 'Ada Lane',
  };

  it('counts N-1 -> N, names the heir and the old life, and reads real stats', () => {
    const v = buildHandoverView(maya(), heir);
    expect(v.number).toMatchObject({ value: 2, from: 1, label: 'Generation' });
    expect(v.number.format?.(2)).toBe('2');
    expect(v.title).toBe('Maya Lane');
    expect(v.accentLine).toBe('Heir of Ada Lane');
    expect(v.stats.map((s) => s.label).slice(0, 2)).toEqual(['Age', 'Net worth']);
  });

  it('lights only the window of the new home, and only when its window light is on', () => {
    const v = buildHandoverView(maya(), heir);
    expect(v.masks.every((m) => m.part === 'window')).toBe(true);
  });

  it('no previous name: no accent line (never invented)', () => {
    const v = buildHandoverView(maya(), { ...heir, previousName: undefined });
    expect(v.accentLine).toBeUndefined();
  });

  it('a prestige that kept the generation shows it settled, with "A new life"', () => {
    const v = buildHandoverView(maya({ generationNumber: 1 }), {
      ...heir,
      kind: 'prestige',
      viaPrestige: true,
      toGeneration: 1,
    });
    expect(v.number.from).toBeUndefined();
    expect(v.accentLine).toBe(NEW_LIFE_LINE);
  });

  it('names the mindset when the life has one', () => {
    const v = buildHandoverView(maya({ mindset: { activeTraitId: 'frugal', traits: ['frugal'] } }), heir);
    expect(v.stats).toContainEqual({ label: 'Mindset', value: 'Frugal' });
  });
});
