/**
 * Juror P2-8: cash, health, happiness, energy and company revenue were
 * recorded in v61 `history` and drawn nowhere. Each now has a small,
 * scrubbable TrendChart on the screen that explains it, only with 2+ points.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { businessState } from '@/__tests__/helpers/businessFixture';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, HistoryPoint, LifeHistory } from '@/contexts/game/types';
import TrendChart from '@/components/ui/TrendChart';
import HealthBreakdownModal from '@/components/HealthBreakdownModal';
import HappinessBreakdownModal from '@/components/HappinessBreakdownModal';
import EnergyBreakdownModal from '@/components/EnergyBreakdownModal';
import MoneyBreakdownModal from '@/components/MoneyBreakdownModal';
import CompanyDetailScreen from '@/components/mobile/Hustle/screens/CompanyDetailScreen';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

function Seed({ state, children }: { state: GameState; children: React.ReactNode }) {
  const set = useSetGameState();
  useEffect(() => { set(() => state); }, [set, state]);
  return <>{children}</>;
}

const series = (start: number, values: number[]): HistoryPoint[] => values.map((v, i) => [start + i, v]);
const charts = (root: ReactTestInstance, testID: string) =>
  root.findAll((n) => n.type === TrendChart && n.props.testID === testID);

function withHistory(history: LifeHistory, base: GameState = createTestGameState({ weeksLived: 210, lifeStartWeek: 100 })): GameState {
  return { ...base, history };
}

const FULL: LifeHistory = {
  health: series(200, [70, 68, 66, 69]),
  happiness: series(200, [55, 60, 58]),
  energy: series(200, [80, 40, 90]),
  cash: series(200, [1_000, 1_400, 900, 2_000]),
};

const MODALS: [string, React.ComponentType<{ visible: boolean; onClose: () => void }>, keyof LifeHistory, string][] = [
  ['Health', HealthBreakdownModal, 'health', 'Health'],
  ['Happiness', HappinessBreakdownModal, 'happiness', 'Happiness'],
  ['Energy', EnergyBreakdownModal, 'energy', 'Energy'],
  ['Money', MoneyBreakdownModal, 'cash', 'Cash'],
];

describe.each(MODALS)('%s breakdown', (_name, Modal, key, label) => {
  it('draws the recorded weekly values, scrubbable, with 2+ points', () => {
    const view = renderWithProviders(<Seed state={withHistory(FULL)}><Modal visible onClose={() => {}} /></Seed>);
    act(() => {});
    const [chart] = charts(view.renderer.root, 'stat-breakdown-history-chart');
    expect(chart).toBeDefined();
    expect(chart.props.label).toBe(label);
    expect(chart.props.scrub).toBe(true);
    expect(chart.props.lifeStartWeek).toBe(100);
    const points = (FULL[key] as HistoryPoint[]).map(([week, value]) => ({ week, value }));
    expect(chart.props.points).toEqual(points);
    view.unmount();
  });

  it('draws nothing, not even its card, under two points', () => {
    const one: LifeHistory = { [key]: series(200, [50]) };
    const view = renderWithProviders(<Seed state={withHistory(one)}><Modal visible onClose={() => {}} /></Seed>);
    act(() => {});
    expect(charts(view.renderer.root, 'stat-breakdown-history-chart')).toHaveLength(0);
    expect(view.renderer.root.findAll((n) => n.props.testID === 'stat-breakdown-history')).toHaveLength(0);
    view.unmount();
  });
});

describe('Hustle company detail', () => {
  const mountCompany = (state: GameState) => {
    const view = renderWithProviders(
      <Seed state={state}>
        <CompanyDetailScreen
          companyId={state.companies[0].id}
          onBack={() => {}}
          onOpenHire={() => {}}
          onOpenCampaign={() => {}}
          onOpenScandal={() => {}}
          onOpenIPO={() => {}}
          onOpenAcquisitions={() => {}}
        />
      </Seed>,
    );
    act(() => {});
    return view;
  };

  it('draws the recorded weekly company revenue, captioned as all companies', () => {
    const base = businessState();
    const revenue = series(200, [3_000, 3_200, 3_500]);
    const view = mountCompany({ ...base, history: { companyRevenue: revenue } });
    const [chart] = charts(view.renderer.root, 'company-revenue-chart');
    expect(chart).toBeDefined();
    expect(chart.props.scrub).toBe(true);
    expect(chart.props.points).toEqual(revenue.map(([week, value]) => ({ week, value })));
    const card = view.renderer.root.findAll((n) => n.props.testID === 'company-revenue-history' && typeof n.type === 'string')[0];
    const words = card.findAll((n) => (n.type as unknown) === 'Text').map((n) => [n.props.children].flat().join(''));
    expect(words).toContain('Revenue from all your companies, by week');
    view.unmount();
  });

  it('shows no revenue card before two recorded weeks', () => {
    const base = businessState();
    const view = mountCompany({ ...base, history: { companyRevenue: series(200, [3_000]) } });
    expect(charts(view.renderer.root, 'company-revenue-chart')).toHaveLength(0);
    expect(view.renderer.root.findAll((n) => n.props.testID === 'company-revenue-history')).toHaveLength(0);
    view.unmount();
  });
});
