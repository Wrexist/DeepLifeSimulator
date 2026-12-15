/**
 * The screens that read v61 `history` through the shared TrendChart:
 *   - Statistics net worth: the weekly series when it has 2+ points, the
 *     every-10-weeks samples otherwise, and no line at all under 2 points.
 *   - Crypto coin chart: the real price history, scrubbable.
 *   - Stocks: recorded prices on the rows and the detail (scrubbable), an
 *     honest empty line for an unrecorded symbol, and the portfolio line from
 *     recorded weekly values. No seeded "illustrative" curve anywhere.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, HistoryPoint } from '@/contexts/game/types';
import TrendChart from '@/components/ui/TrendChart';
import StatisticsApp from '@/components/computer/StatisticsApp';
import StocksApp from '@/components/mobile/StocksApp';
import BitcoinMiningApp from '@/components/computer/BitcoinMiningApp';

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

function Seed({ mutate }: { mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(mutate);
  }, [set, mutate]);
  return null;
}

function mount(screen: React.ReactElement, mutate: (s: GameState) => GameState) {
  const r = renderWithProviders(
    <>
      <Seed mutate={mutate} />
      {screen}
    </>,
  );
  act(() => {});
  return r;
}

const charts = (root: ReactTestInstance, testID?: string) =>
  root.findAll((n) => n.type === TrendChart && (testID === undefined || n.props.testID === testID));
const texts = (root: ReactTestInstance) =>
  root.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));

const series = (start: number, values: number[]): HistoryPoint[] => values.map((v, i) => [start + i, v]);

describe('Statistics net worth', () => {
  it('draws the weekly history when it has 2+ points, over the 10-week samples', () => {
    const r = mount(<StatisticsApp onBack={() => undefined} />, (s) => ({
      ...s,
      weeksLived: 300,
      history: { netWorth: series(296, [1_000, 1_200, 1_100, 1_500, 1_700]) },
    }));
    const hero = charts(r.renderer.root, 'statistics-networth-chart')[0];
    expect(hero.props.points.map((p: { value: number }) => p.value)).toEqual([1_000, 1_200, 1_100, 1_500, 1_700]);
    expect(texts(r.renderer.root)).toContain('Over 4 weeks');
    r.unmount();
  });

  it('falls back to the 10-week samples for a save with no history', () => {
    const base = createTestGameState();
    const r = mount(<StatisticsApp onBack={() => undefined} />, (s) => ({
      ...s,
      history: undefined,
      lifetimeStatistics: {
        ...(s.lifetimeStatistics ?? base.lifetimeStatistics!),
        netWorthHistory: [
          { week: 10, value: 5_000 },
          { week: 20, value: 7_500 },
        ],
      },
    }));
    const hero = charts(r.renderer.root, 'statistics-networth-chart')[0];
    expect(hero.props.points).toEqual([
      { week: 10, value: 5_000 },
      { week: 20, value: 7_500 },
    ]);
    r.unmount();
  });

  it('with under 2 points there is no line, only the honest empty line', () => {
    const base = createTestGameState();
    const r = mount(<StatisticsApp onBack={() => undefined} />, (s) => ({
      ...s,
      history: { netWorth: series(300, [1_000]) },
      lifetimeStatistics: { ...(s.lifetimeStatistics ?? base.lifetimeStatistics!), netWorthHistory: [] },
    }));
    expect(r.renderer.root.findAll((n) => (n.type as unknown) === 'Polyline')).toHaveLength(0);
    expect(texts(r.renderer.root)).toContain('Chart after 2 weeks of data');
    r.unmount();
  });

  it('the net-worth detail chart scrubs', () => {
    const r = mount(<StatisticsApp onBack={() => undefined} />, (s) => ({
      ...s,
      history: { netWorth: series(296, [1_000, 1_200, 1_100]) },
    }));
    const open = r.renderer.root.findAll(
      (n) => n.props.accessibilityLabel === 'Net worth detail' && typeof n.props.onPress === 'function',
    )[0];
    act(() => open.props.onPress());
    const detail = charts(r.renderer.root, 'statistics-metric-chart')[0];
    expect(detail.props.scrub).toBe(true);
    expect(detail.props.points).toHaveLength(3);
    r.unmount();
  });
});

describe('Crypto coin chart', () => {
  it('draws the real price history and scrubs it', () => {
    const r = mount(<BitcoinMiningApp onBack={() => undefined} />, (s) => s);
    const row = r.renderer.root.findAll((n) => n.props.testID === 'coin-row-btc' && typeof n.props.onPress === 'function')[0];
    expect(row).toBeTruthy();
    act(() => row.props.onPress());
    const chart = charts(r.renderer.root, 'crypto-coin-trend')[0];
    expect(chart).toBeTruthy();
    expect(chart.props.scrub).toBe(true);
    for (const p of chart.props.points as { week: number; value: number }[]) {
      expect(Number.isFinite(p.week)).toBe(true);
      expect(Number.isFinite(p.value)).toBe(true);
    }
    r.unmount();
  });
});

describe('Stocks', () => {
  const holdTsla = (s: GameState): GameState => ({
    ...s,
    weeksLived: 400,
    stocks: {
      ...(s.stocks ?? { watchlist: [] }),
      holdings: [{ symbol: 'TSLA', shares: 4, averagePrice: 100, currentPrice: 130 }],
      watchlist: [],
    },
    history: {
      stocks: { TSLA: series(397, [120, 125, 122, 130]) },
      portfolio: series(397, [480, 500, 488, 520]),
    },
  });

  it('the rows and the portfolio line draw recorded points, never a seeded curve', () => {
    const r = mount(<StocksApp onBack={() => undefined} />, holdTsla);
    const shown = texts(r.renderer.root);
    expect(shown.join(' ')).not.toMatch(/Illustrative/);
    const tab = r.renderer.root.findAll(
      (n) => typeof n.props.onPress === 'function' && /Portfolio/.test(String(n.props.accessibilityLabel ?? '')),
    )[0];
    if (tab) act(() => tab.props.onPress());
    const portfolio = charts(r.renderer.root, 'stocks-portfolio-chart');
    expect(portfolio).toHaveLength(1);
    expect(portfolio[0].props.points.map((p: { value: number }) => p.value)).toEqual([480, 500, 488, 520]);
    const rowCharts = r.renderer.root.findAll(
      (n) => n.type === TrendChart && n.props.label === 'Price' && n.props.points.length >= 2,
    );
    expect(rowCharts.length).toBeGreaterThan(0);
    expect(rowCharts[0].props.points.map((p: { value: number }) => p.value)).toEqual([120, 125, 122, 130]);
    r.unmount();
  });

  it('the detail chart shows the recorded prices and scrubs; an unrecorded symbol says how history starts', () => {
    const r = mount(<StocksApp onBack={() => undefined} />, holdTsla);
    const openRow = (symbol: string) => {
      const row = r.renderer.root.findAll(
        (n) =>
          typeof n.props.onPress === 'function' &&
          n.props.accessibilityRole === 'button' &&
          String(n.props.accessibilityLabel ?? '').startsWith(`${symbol}, `),
      )[0];
      expect(row).toBeDefined();
      act(() => row.props.onPress());
    };
    openRow('TSLA');
    const detail = charts(r.renderer.root, 'stock-detail-chart')[0];
    expect(detail.props.scrub).toBe(true);
    expect(detail.props.points.map((p: { value: number }) => p.value)).toEqual([120, 125, 122, 130]);
    r.unmount();

    // A symbol nobody holds or watches has no recorded prices.
    const r2 = mount(<StocksApp onBack={() => undefined} />, (s) => ({ ...s, history: undefined }));
    const any = r2.renderer.root.findAll(
      (n) =>
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button' &&
        /^[A-Z.]+, /.test(String(n.props.accessibilityLabel ?? '')),
    )[0];
    act(() => any.props.onPress());
    expect(r2.renderer.root.findAll((n) => (n.type as unknown) === 'Polyline')).toHaveLength(0);
    expect(texts(r2.renderer.root)).toContain('Price history is recorded weekly for stocks you hold or watch.');
    r2.unmount();
  });
});
