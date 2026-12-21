/**
 * Stage 8 (S2 M2): the shared heir picker. Presentation only: it draws the
 * candidates as free-standing busts (no plinth), reports a choice through `onSelect`, and shows the
 * chosen heir's facts. The commit button belongs to the caller.
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { colors } from '@/lib/config/theme';
import HeirPicker, {
  HEIR_DIM_OPACITY,
  HEIR_EMPTY,
  HEIR_HINT,
  HEIR_STEP_SCALE,
  HEIR_STEP_Y,
  heirFigureLabel,
  type HeirCandidate,
  type HeirPickerProps,
} from '@/components/heir/HeirPicker';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { duration } from '@/lib/config/motion';
import { createTestGameState } from '../helpers/createTestGameState';

const mockFire = jest.fn();
jest.mock('@/hooks/useCue', () => ({
  __esModule: true,
  useCue: () => mockFire,
  default: () => mockFire,
}));
jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

function store(state: GameState): GameStore {
  return {
    subscribe: () => () => undefined,
    getSnapshot: () => state,
    getSlotSnapshot: () => 1,
    setGameState: () => undefined,
  };
}

const maya: HeirCandidate = {
  id: 'kid-maya',
  name: 'Maya',
  age: 19,
  gender: 'female',
  line: 'Age 19 · Studying medicine',
  inheritance: 1_200_000,
  genes: ['Quick learner', 'Tall', 'Charming'],
};
const leo: HeirCandidate = { id: 'kid-leo', name: 'Leo', age: 12, gender: 'male', inheritance: 400_000 };
const player = { name: 'Ada Lane', profile: {}, sex: 'female', age: 71 };

const mounted: ReactTestRenderer[] = [];
function mount(over: Partial<HeirPickerProps> = {}, state: GameState = createTestGameState()) {
  const onSelect = jest.fn();
  const s = store(state);
  let props: HeirPickerProps = { candidates: [maya, leo], selectedId: null, onSelect, player, ...over };
  const ui = () => (
    <GameStoreContext.Provider value={s}>
      <HeirPicker {...props} />
    </GameStoreContext.Provider>
  );
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(ui());
  });
  mounted.push(r);
  return {
    r,
    onSelect,
    rerender: (next: Partial<HeirPickerProps>) => {
      props = { ...props, ...next };
      act(() => r.update(ui()));
    },
  };
}

// StyleSheet.flatten is the identity in jest.setup: flatten by hand.
type Style = Record<string, unknown>;
const flat = (style: unknown): Style =>
  Array.isArray(style)
    ? style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {})
    : style && typeof style === 'object'
      ? (style as Style)
      : {};
const hosts = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const pressable = (r: ReactTestRenderer, id: string): ReactTestInstance =>
  r.root.findAll((n) => n.props.testID === id && typeof n.props.onPress === 'function')[0];
const textIn = (r: ReactTestRenderer, id: string) =>
  hosts(r, id)
    .map((n) => n.findAll((c) => typeof c.props.children === 'string').map((c) => c.props.children))
    .flat()
    .join(' ');
// Animated is mocked in jest.setup (values never run), so motion is asserted
// on intent: which timings start, which values are set, which ranges map.
type MockValue = { setValue: jest.Mock; interpolate: jest.Mock };
const values = (): MockValue[] =>
  (Animated.Value as unknown as jest.Mock).mock.results.map((x) => x.value as MockValue);
const mapsTo = (range: number[]) =>
  values().some((v) =>
    v.interpolate.mock.calls.some(
      ([cfg]: [{ outputRange?: number[] }]) => JSON.stringify(cfg?.outputRange) === JSON.stringify(range),
    ),
  );
const timingsTo = (timing: jest.Mock, toValue: number) =>
  timing.mock.calls.filter(([, cfg]) => cfg?.toValue === toValue && cfg?.duration === duration.reveal).length;
const setTo = (to: number) => values().some((v) => v.setValue.mock.calls.some(([x]: [number]) => x === to));

beforeEach(() => {
  jest.useFakeTimers();
  mockFire.mockClear();
  (useReducedMotion as jest.Mock).mockReturnValue(false);
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('HeirPicker', () => {
  it('stands every candidate and the player as busts, with no plinth', () => {
    const { r } = mount();
    expect(hosts(r, 'heir-picker-plinth')).toHaveLength(0);
    expect(hosts(r, 'heir-figure-body-kid-maya')).toHaveLength(1);
    expect(hosts(r, 'heir-figure-body-kid-leo')).toHaveLength(1);
    const [p] = hosts(r, 'heir-picker-player');
    expect(p.props.accessibilityLabel).toBe('Ada Lane, age 71');
    // The player is not a choice.
    expect(r.root.findAll((n) => n.props.testID === 'heir-picker-player' && typeof n.props.onPress === 'function')).toHaveLength(0);
  });

  it('with nothing selected: a plain hint and no facts card', () => {
    const { r } = mount();
    expect(textIn(r, 'heir-picker-hint')).toBe(HEIR_HINT);
    expect(hosts(r, 'heir-picker-facts')).toHaveLength(0);
  });

  it('tapping a figure reports the choice and fires the select cue', () => {
    const { r, onSelect } = mount();
    act(() => pressable(r, 'heir-figure-kid-leo').props.onPress());
    expect(onSelect).toHaveBeenCalledWith('kid-leo');
    expect(mockFire).toHaveBeenCalledWith('select');
  });

  it('the selected heir steps forward with the active glow; the others dim', () => {
    // Already a jest.fn in jest.setup: read its calls (a spy's restore would
    // drop the mock's implementation for later tests).
    const timing = Animated.timing as unknown as jest.Mock;
    const { r, rerender } = mount();
    expect(hosts(r, 'heir-figure-glow-kid-maya')).toHaveLength(0);
    timing.mockClear();
    rerender({ selectedId: 'kid-maya' });
    // The step: translateY 0 -> -6 and scale 1 -> 1.06, driven over `reveal`.
    expect(mapsTo([0, HEIR_STEP_Y])).toBe(true);
    expect(mapsTo([1, HEIR_STEP_SCALE])).toBe(true);
    expect(timingsTo(timing, 1)).toBeGreaterThanOrEqual(1);
    // Leo dims to 0.6.
    expect(timingsTo(timing, HEIR_DIM_OPACITY)).toBe(1);
    expect(hosts(r, 'heir-figure-glow-kid-maya')).toHaveLength(1);
    expect(hosts(r, 'heir-figure-glow-kid-leo')).toHaveLength(0);
  });

  it('shows the selected heir’s facts: name, line, inheritance, genes, mindset', () => {
    const { r } = mount({ selectedId: 'kid-maya', mindsetLine: 'Inherits your Frugal mindset' });
    expect(textIn(r, 'heir-picker-name')).toBe('Maya');
    const facts = textIn(r, 'heir-picker-facts');
    expect(facts).toContain('Age 19 · Studying medicine');
    expect(facts).toContain('Inherits');
    expect(facts).toContain('$1.2M');
    expect(textIn(r, 'heir-picker-genes')).toContain('Quick learner');
    expect(textIn(r, 'heir-picker-mindset')).toBe('Inherits your Frugal mindset');
    expect(hosts(r, 'heir-picker-hint')).toHaveLength(0);
  });

  it('every figure is a button with its label and selected state', () => {
    const { r } = mount({ selectedId: 'kid-maya' });
    const m = pressable(r, 'heir-figure-kid-maya');
    expect(m.props.accessibilityRole).toBe('button');
    expect(m.props.accessibilityLabel).toBe('Maya, age 19, inherits $1.2M');
    expect(m.props.accessibilityState).toEqual({ selected: true });
    expect(pressable(r, 'heir-figure-kid-leo').props.accessibilityState).toEqual({ selected: false });
    expect(heirFigureLabel(leo)).toBe('Leo, age 12, inherits $400K');
  });

  it('no candidates: the empty stage and one line', () => {
    const { r } = mount({ candidates: [] });
    expect(hosts(r, 'heir-picker-plinth')).toHaveLength(0);
    expect(hosts(r, 'heir-picker-row')).toHaveLength(0);
    expect(textIn(r, 'heir-picker-empty')).toBe(HEIR_EMPTY);
    expect(hosts(r, 'heir-picker-hint')).toHaveLength(0);
    expect(hosts(r, 'heir-picker-facts')).toHaveLength(0);
  });

  it('Reduce Motion: the end state at once, no step or dim animation', () => {
    (useReducedMotion as jest.Mock).mockReturnValue(true);
    // Already a jest.fn in jest.setup: read its calls (a spy's restore would
    // drop the mock's implementation for later tests).
    const timing = Animated.timing as unknown as jest.Mock;
    const { r, rerender } = mount();
    timing.mockClear();
    rerender({ selectedId: 'kid-maya' });
    expect(timingsTo(timing, HEIR_DIM_OPACITY)).toBe(0);
    expect(timingsTo(timing, 1)).toBe(0);
    expect(setTo(HEIR_DIM_OPACITY)).toBe(true);
    expect(setTo(1)).toBe(true);
    expect(hosts(r, 'heir-figure-glow-kid-maya')).toHaveLength(1);
    // The cue is feedback, not motion: still fired on a choice.
    act(() => pressable(r, 'heir-figure-kid-leo').props.onPress());
    expect(mockFire).toHaveBeenCalledWith('select');
  });

  it('light theme: the facts read in dark-surface colours (both hosts are dark)', () => {
    const light = createTestGameState();
    light.settings = { ...light.settings, darkMode: false };
    const { r } = mount({ selectedId: 'kid-maya', mindsetLine: 'Inherits your Frugal mindset' }, light);
    const colorOf = (n: ReactTestInstance) => flat(n.props.style).color;
    const textsIn = (id: string) =>
      hosts(r, id).flatMap((n) => n.findAll((c) => (c.type as unknown) === 'Text'));
    expect(colorOf(textsIn('heir-picker-name')[0])).toBe(colors.dark.text);
    const inherits = textsIn('heir-picker-inherits');
    expect(inherits.map(colorOf)).toEqual([colors.dark.textSecondary, colors.dark.text]);
    for (const t of textsIn('heir-picker-genes')) expect(colorOf(t)).toBe(colors.dark.textSecondary);
    expect(colorOf(textsIn('heir-picker-mindset')[0])).toBe(colors.dark.textMuted);
    // Nothing in the facts card uses the light palette's dark-on-light ink.
    for (const t of textsIn('heir-picker-facts')) expect(colorOf(t)).not.toBe(colors.light.text);
  });

  it('a large family scrolls sideways: every one of 8 figures is in the row and selectable', () => {
    const eight: HeirCandidate[] = Array.from({ length: 8 }, (_, i) => ({
      id: `kid-${i}`,
      name: `Kid ${i}`,
      age: 20 + i,
      inheritance: 1000 * (i + 1),
    }));
    const { r, onSelect } = mount({ candidates: eight });
    const [row] = hosts(r, 'heir-picker-row');
    expect(row.props.horizontal).toBe(true);
    expect(row.props.showsHorizontalScrollIndicator).toBe(false);
    for (const c of eight) {
      expect(row.findAll((n) => typeof n.type === 'string' && n.props.testID === `heir-figure-body-${c.id}`)).toHaveLength(1);
      const p = pressable(r, `heir-figure-${c.id}`);
      act(() => p.props.onPress());
      expect(onSelect).toHaveBeenLastCalledWith(c.id);
    }
    // Centred while it fits, start-aligned once it overflows.
    const content = flat(row.props.contentContainerStyle);
    expect(content.flexGrow).toBe(1);
    expect(content.justifyContent).toBe('center');
  });
});
