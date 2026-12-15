/**
 * Stage 7 wave D, Statistics (audit/S3.md §B9). Apple Health DNA: flat, the
 * numbers white, category colour only on small glyphs and rings, and a signed
 * change the one number allowed a colour.
 *
 *   - no rendered number wears success / danger / info / gold, on the overview,
 *     Planning, Milestones or the earnings detail, except a signed change;
 *   - the net-worth stage draws a real chart from `netWorthHistory`;
 *   - long values wrap to two lines at `numberStyles.medium` instead of an
 *     ellipsis.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import StatStrip from '@/components/ui/StatStrip';
import TrendChart from '@/components/ui/TrendChart';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { numberStyles } from '@/lib/config/hierarchy';
import SegmentedControl from '@/components/ui/SegmentedControl';
import NumberHero from '@/components/ui/NumberHero';
import StatisticsApp from '@/components/computer/StatisticsApp';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));
jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <StatisticsApp onBack={() => undefined} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const NW_HISTORY = [
  { week: 10, value: 5_000 },
  { week: 20, value: 7_500 },
  { week: 30, value: 6_200 },
  { week: 40, value: 12_345_678 },
];

function statsState(): GameState {
  const base = createTestGameState();
  return createTestGameState({
    lifetimeStatistics: {
      ...(base.lifetimeStatistics ?? {}),
      totalMoneyEarned: 13_790,
      totalMoneySpent: 4_200,
      highestSalary: 3_750,
      peakNetWorth: 12_345_678,
      peakNetWorthWeek: 40,
      weeklyEarningsHistory: [
        { week: 10, value: 900 },
        { week: 20, value: 1_400 },
        { week: 30, value: 1_234_567 },
      ],
      netWorthHistory: NW_HISTORY,
    } as GameState['lifetimeStatistics'],
  });
}

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: ReactTestInstance): string =>
  [n.props.children].flat(Infinity).filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root: ReactTestInstance) => root.findAll((n) => (n.type as unknown) === 'Text');
const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const pressable = (root: ReactTestInstance, label: string) =>
  root.findAll((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label)[0];

const LOUD = new Set<string>([accent.success, accent.danger, accent.dangerText, accent.info, accent.gold, accent.warning]);

/** A number painted in a semantic or category colour that is not a signed change. */
function loudNumbers(root: ReactTestInstance): string[] {
  return texts(root)
    .filter((t) => {
      const s = textOf(t).trim();
      if (!/\d/.test(s)) return false;
      if (/^[+\-−]/.test(s)) return false; // a signed change may wear colour
      return LOUD.has(String(flat(t.props.style).color));
    })
    .map((t) => textOf(t));
}

function switchTab(root: ReactTestInstance, key: string) {
  const control = root.findAllByType(SegmentedControl)[0];
  act(() => { control.props.onChange(key); });
}

describe('Statistics: numbers are white', () => {
  it('no number on any tab wears a semantic or category colour unless it is signed', () => {
    const { root, unmount } = mount(statsState());
    expect(loudNumbers(root)).toEqual([]);
    for (const tab of ['systems', 'milestones', 'planning']) {
      switchTab(root, tab);
      expect({ tab, loud: loudNumbers(root) }).toEqual({ tab, loud: [] });
    }
    switchTab(root, 'overview');
    press(pressable(root, 'Weekly earnings detail'));
    expect(loudNumbers(root)).toEqual([]);
    unmount();
  });
});

describe('Statistics: the net-worth stage has a real chart', () => {
  it('draws the line from netWorthHistory, with its low and high named', () => {
    const { root, unmount } = mount(statsState());
    // The shared TrendChart (Immersive 2) carries the testID on its host View.
    const [chart, ...rest] = root.findAll((n) => n.props.testID === 'statistics-networth-chart' && (n.type as unknown) === 'View');
    expect(chart).toBeDefined();
    expect(rest).toHaveLength(0);
    // One vertex per snapshot on the line.
    const [line] = chart.findAll((n) => (n.type as unknown) === 'Polyline');
    expect(String(line.props.points).trim().split(/\s+/)).toHaveLength(NW_HISTORY.length);
    const all = texts(root).map(textOf).join(' | ');
    expect(all).toMatch(/Low \$5,000/);
    expect(all).toMatch(/High \$12\.35M/);
    // The caption names the span the snapshots cover (one every 10 weeks), not their count.
    const span = NW_HISTORY[NW_HISTORY.length - 1].week - NW_HISTORY[0].week;
    expect(all).toContain(`Over ${span} weeks`);
    expect(all).not.toMatch(/weeks sampled/);
    unmount();
  });

  it('draws no chart until two snapshots exist', () => {
    const base = createTestGameState();
    const { root, unmount } = mount(
      createTestGameState({
        lifetimeStatistics: { ...(base.lifetimeStatistics ?? {}), netWorthHistory: [{ week: 10, value: 5_000 }] } as GameState['lifetimeStatistics'],
      }),
    );
    // No line from one point: the shared TrendChart shows its empty line instead.
    expect(root.findAll((n) => (n.type as unknown) === 'Polyline' && n.props.stroke !== undefined && String(n.parent?.parent?.parent?.props.testID ?? '').startsWith('statistics-networth'))).toHaveLength(0);
    expect(root.findAll((n) => n.props.testID === 'statistics-networth-chart-empty' && (n.type as unknown) === 'Text')).toHaveLength(1);
    unmount();
  });
});

describe('Statistics: the net-worth detail reads one series (juror P2-7)', () => {
  it('with weekly history, the chart, Samples and the snapshot list all read it', () => {
    const weekly: [number, number][] = [[41, 100_000], [42, 101_000], [43, 99_000], [44, 105_000], [45, 110_000]];
    const state: GameState = { ...statsState(), history: { netWorth: weekly } };
    const { root, unmount } = mount(state);
    press(pressable(root, 'Net worth detail'));
    // The chart measures its width from layout, so read the points it was given.
    const chart = root.findAll((n) => n.type === TrendChart && n.props.testID === 'statistics-metric-chart')[0];
    expect(chart.props.points).toEqual(weekly.map(([week, value]) => ({ week, value })));
    const snaps = root
      .findAll((n) => typeof n.type === 'string' && /^statistics-snapshot-\d+$/.test(String(n.props.testID)))
      .map((n) => n.props.testID);
    // Newest first, one row per weekly point, none from the 10-week samples.
    expect(snaps).toEqual(weekly.map(([w]) => `statistics-snapshot-${w}`).reverse());
    const items = root.findAllByType(StatStrip).flatMap((x) => x.props.items as { label: string; value: unknown }[]);
    expect(items.find((i) => i.label === 'Samples')?.value).toBe(weekly.length);
    unmount();
  });

  it('without weekly history, the 10-week snapshots feed both', () => {
    const { root, unmount } = mount(statsState());
    press(pressable(root, 'Net worth detail'));
    const snaps = root.findAll((n) => typeof n.type === 'string' && /^statistics-snapshot-\d+$/.test(String(n.props.testID)));
    expect(snaps).toHaveLength(NW_HISTORY.length);
    unmount();
  });
});

describe('Statistics: long values wrap instead of truncating', () => {
  it('the weekly-earnings figure is numberStyles.medium on up to two lines', () => {
    const { root, unmount } = mount(statsState());
    const current = texts(root).find((t) => /\/wk$/.test(textOf(t)) && t.props.numberOfLines !== undefined)!;
    expect(current).toBeDefined();
    expect(current.props.numberOfLines).toBe(2);
    const st = flat(current.props.style);
    expect(st.fontSize).toBe(numberStyles.medium.fontSize);
    expect(st.lineHeight).toBe(numberStyles.medium.lineHeight);
    unmount();
  });

  it('no money value in the cards is clamped to one line', () => {
    const { root, unmount } = mount(statsState());
    // The stage's NumberHero is the shared primitive's own one-line headline.
    const inHero = (n: ReactTestInstance): boolean => {
      for (let p: ReactTestInstance | null = n; p; p = p.parent) if (p.type === NumberHero) return true;
      return false;
    };
    const clamped = texts(root).filter(
      (t) => /\$/.test(textOf(t)) && t.props.numberOfLines === 1 && !t.props.adjustsFontSizeToFit && !inHero(t),
    );
    expect(clamped.map(textOf)).toEqual([]);
    unmount();
  });
});
