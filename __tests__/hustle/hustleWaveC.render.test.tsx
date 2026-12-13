/**
 * Stage 7 wave C, Hustle HQ (S3 A8).
 *
 *   - the dashboard stage is the main company's HQ interior, lit iff the
 *     company out-earns its payroll (the company page's rule, `hqStage`);
 *   - several companies: a horizontal pager of HQ stages with labelled dots,
 *     the main (highest take-home) company first;
 *   - no company: the empty stage with founding as its one primary;
 *   - the factory has its baked interior now;
 *   - metrics are white: no identity or semantic tint on a neutral metric,
 *     and the company tile is an HQ thumbnail with no coloured bars;
 *   - the five modals are `Sheet`s and still call the same action handlers;
 *   - founding gets the AcquireSheet only when it is a big purchase.
 */
import React, { useEffect } from 'react';
import { Image } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { businessState } from '@/__tests__/helpers/businessFixture';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { Company, GameState } from '@/contexts/game/types';
import { appStageHue } from '@/lib/config/appIdentity';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import AppStage from '@/components/stage/AppStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import EmptyStage from '@/components/stage/EmptyStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import Sheet from '@/components/ui/Sheet';
import StatStrip from '@/components/ui/StatStrip';
import NumberHero from '@/components/ui/NumberHero';
import ProgressBar from '@/components/ui/ProgressBar';
import SceneCard from '@/components/ui/SceneCard';
import * as HustleActions from '@/contexts/game/actions/HustleActions';
import HustleApp from '@/components/mobile/Hustle/HustleApp';
import DashboardScreen, { takeHomeDelta } from '@/components/mobile/Hustle/screens/DashboardScreen';
import Button from '@/components/ui/Button';
import CreateCompanyScreen, { foundingGetsSheet } from '@/components/mobile/Hustle/screens/CreateCompanyScreen';
import CompanyTile from '@/components/mobile/Hustle/components/CompanyTile';
import AcquireModal from '@/components/mobile/Hustle/modals/AcquireModal';
import HireEmployeeModal from '@/components/mobile/Hustle/modals/HireEmployeeModal';
import IPOModal from '@/components/mobile/Hustle/modals/IPOModal';
import LaunchCampaignModal from '@/components/mobile/Hustle/modals/LaunchCampaignModal';
import ResolveScandalModal from '@/components/mobile/Hustle/modals/ResolveScandalModal';
import { HQ_ART, companyHq, hqIsLit, hqStageParts } from '@/components/mobile/Hustle/utils/hqStage';
import { companyCountEfficiency, companyWeeklyIncomeFor } from '@/lib/economy/passiveIncome';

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
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState, ui: React.ReactElement) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      {ui}
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const company = (
  id: string,
  type: Company['type'],
  weeklyIncome: number,
  employees = 0,
): Company => ({
  id,
  name: `HQ ${id}`,
  type,
  weeklyIncome,
  baseWeeklyIncome: weeklyIncome,
  upgrades: [],
  employees,
  workerSalary: 500,
  workerMultiplier: 1.1,
  marketingLevel: 1,
  miners: {},
  warehouseLevel: 0,
});

const dashboard = (onCreate = jest.fn()) => (
  <DashboardScreen onOpenCompany={() => undefined} onCreateCompany={onCreate} />
);
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);

describe('hqStage rules (pure)', () => {
  it('lit only when weekly income beats payroll', () => {
    expect(hqIsLit(5_000, 0)).toBe(true);
    expect(hqIsLit(5_000, 5_000)).toBe(false);
    expect(hqIsLit(100, 5_000)).toBe(false);
    expect(hqIsLit(Number.NaN, 0)).toBe(false);
  });

  it('the lit rule reads the effective paycheck: portfolio efficiency applied from four companies up', () => {
    expect(companyCountEfficiency(4)).toBeLessThan(1);
    type Companies = NonNullable<GameState['companies']>;
    const one = { id: 'c1', name: 'A', type: 'factory' } as unknown as Companies[number];
    const many: Companies = [1, 2, 3, 4].map((i) => ({ ...one, id: `c${i}` }));
    const state = createTestGameState({ companies: many });
    const hq = companyHq(state, many[0]);
    expect(hq.weekly).toBe(companyWeeklyIncomeFor(state, many[0], companyCountEfficiency(4)));
  });

  it('every industry has a baked HQ; the factory lights its window and screen', () => {
    expect(HQ_ART.factory).toBe('businessFactory');
    for (const key of Object.values(HQ_ART)) expect(studioNightArt[key].base).toBeTruthy();
    const parts = hqStageParts('businessFactory', true);
    expect(parts.map((p) => p.part).sort()).toEqual(['screen', 'window']);
    expect(parts.every((p) => p.active)).toBe(true);
    expect(hqStageParts('businessFactory', false).every((p) => !p.active)).toBe(true);
  });

  it('a founding gets the sheet only at >= 5% of cash', () => {
    expect(foundingGetsSheet(50_000, 1_000_000)).toBe(true);
    expect(foundingGetsSheet(49_999, 1_000_000)).toBe(false);
    expect(foundingGetsSheet(50_000, 10_000_000)).toBe(false);
  });
});

describe('Hustle dashboard: the HQ stage', () => {
  it('one profitable company: its HQ, lit, with the take-home caption; no SceneCard', () => {
    const c = company('a', 'restaurant', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), dashboard());
    expect(root.findAllByType(SceneCard)).toHaveLength(0);
    const [stage, ...rest] = root.findAllByType(AppStage);
    expect(rest).toHaveLength(0);
    expect(stage.props.hue).toBe(appStageHue('company'));
    expect(stage.props.source).toBe(studioNightArt.businessRestaurant.base);
    expect(stage.props.masks.length).toBeGreaterThan(0);
    expect(stage.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(stage.props.number.label).toBe('Take-home per week');
    // No staff, no payroll: no second number restating the first (acceptance §4).
    expect(stage.props.number.delta).toBeUndefined();
    unmount();
  });

  it('the take-home delta names the payroll it nets out, and only when there is one', () => {
    expect(takeHomeDelta(8_000, 0)).toBeUndefined();
    expect(takeHomeDelta(8_000, 2_000)).toEqual({ value: 6_000, caption: 'net of $2,000 payroll' });
    expect(takeHomeDelta(100, 5_000)).toEqual({ value: -4_900, caption: 'net of $5,000 payroll' });
    const c = company('a', 'factory', 100, 10);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), dashboard());
    const [stage] = root.findAllByType(AppStage);
    expect(stage.props.number.delta.caption).toMatch(/^net of \$[\d,]+ payroll$/);
    unmount();
  });

  it('the section action fits beside its title: a short label, the full action spoken', () => {
    const c = company('a', 'restaurant', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), dashboard());
    const btn = root.findAllByType(Button).find((b) => b.props.testID === 'hustle-found-company')!;
    expect(btn.props.label).toBe('New company');
    expect(btn.props.accessibilityLabel).toBe('Found a company');
    unmount();
  });

  it('a company losing money to payroll stands dark', () => {
    // 10 staff at $500/wk = $5,000 payroll against $100 of income.
    const c = company('a', 'factory', 100, 10);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), dashboard());
    const [stage] = root.findAllByType(AppStage);
    expect(stage.props.source).toBe(studioNightArt.businessFactory.base);
    expect(stage.props.masks.length).toBeGreaterThan(0);
    expect(stage.props.masks.some((m: { active: boolean }) => m.active)).toBe(false);
    unmount();
  });

  it('two companies: a pager of HQs, main company first, with labelled dots', () => {
    const small = company('small', 'bank', 1_000);
    const big = company('big', 'ai', 9_000);
    const { root, unmount } = mount(createTestGameState({ companies: [small, big] }), dashboard());
    expect(byTestID(root, 'hustle-hq-pager').length).toBeGreaterThan(0);
    // No "adjustable" role without increment/decrement; the labelled tabs move between HQs.
    expect(root.findAll((n) => n.props.accessibilityRole === 'adjustable')).toHaveLength(0);
    const pages = root.findAllByType(AppStage);
    expect(pages.map((p) => p.props.testID)).toEqual(['hustle-hq-big', 'hustle-hq-small']);
    expect(pages[0].props.source).toBe(studioNightArt.businessAi.base);
    expect(pages[1].props.source).toBe(studioNightArt.businessBank.base);
    // The number is said once, above the pager, not on each page.
    expect(pages.every((p) => p.props.number === undefined)).toBe(true);
    expect(root.findAllByType(NumberHero).filter((n) => n.props.testID === 'hustle-take-home')).toHaveLength(1);
    const dots = root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('hustle-hq-dot-') && typeof n.props.onPress === 'function');
    expect(dots.map((d) => d.props.accessibilityLabel)).toEqual(['HQ big headquarters', 'HQ small headquarters']);
    unmount();
  });

  it('no company: the empty stage, whose one primary founds a company', () => {
    const onCreate = jest.fn();
    const { root, unmount } = mount(createTestGameState({ companies: [] }), dashboard(onCreate));
    const [empty] = root.findAllByType(EmptyStage);
    expect(empty).toBeTruthy();
    expect(root.findAllByType(AppStage)).toHaveLength(0);
    act(() => empty.props.action.onPress());
    expect(onCreate).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('metrics are white: no tinted stat, no coloured bars on the tile', () => {
    const c = company('a', 'restaurant', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), dashboard());
    const items = root.findAllByType(StatStrip).flatMap((n) => n.props.items as { tint?: string }[]);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.tint === undefined)).toBe(true);
    const [tile] = root.findAllByType(CompanyTile);
    expect(tile.findAllByType(ProgressBar)).toHaveLength(0);
    const thumbs = tile.findAllByType(Image);
    expect(thumbs.map((t) => t.props.source)).toContain(studioNightArt.businessRestaurant.base);
    unmount();
  });
});

describe('Hustle modals are Sheets and call the same handlers', () => {
  const state = () => {
    const s = businessState();
    const o = s.hustleApp!.companies.factory;
    o.activeScandal = { id: 'sc', kind: 'product_defect', headline: 'Recall looms', severity: 60, startedWeek: 104, reputationImpact: -5 } as never;
    return s;
  };
  afterEach(() => jest.restoreAllMocks());

  const press = (root: ReactTestInstance, label: string) => {
    const node = root.find((n) => typeof n.props.onPress === 'function' && n.props.accessibilityLabel === label && (n.type as unknown) !== 'View');
    act(() => node.props.onPress());
  };
  const fail = { success: false, message: 'nope' };

  it('IPO', () => {
    const spy = jest.spyOn(HustleActions, 'launchIPO').mockReturnValue(fail as never);
    jest.spyOn(HustleActions, 'quoteIPO').mockReturnValue({ success: true, sharePrice: 10, cashRaised: 1000, message: '' } as never);
    const { root, unmount } = mount(state(), <IPOModal visible companyId="factory" onDismiss={() => undefined} />);
    expect(root.findAllByType(Sheet)).toHaveLength(1);
    press(root, 'IPO My Factory with 25% float');
    expect(spy).toHaveBeenCalledWith(expect.any(Function), expect.anything(), 'factory', 25);
    unmount();
  });

  it('Acquire', () => {
    const spy = jest.spyOn(HustleActions, 'acceptAcquisition').mockReturnValue(fail as never);
    const { root, unmount } = mount(state(), <AcquireModal visible companyId="factory" onDismiss={() => undefined} />);
    expect(root.findAllByType(Sheet)).toHaveLength(1);
    press(root, 'Accept Ironworks');
    expect(spy).toHaveBeenCalledWith(expect.any(Function), expect.anything(), 'factory', 'offer');
    unmount();
  });

  it('Hire', () => {
    const spy = jest.spyOn(HustleActions, 'hireCandidate').mockReturnValue(fail as never);
    const { root, unmount } = mount(state(), <HireEmployeeModal visible companyId="factory" onDismiss={() => undefined} />);
    expect(root.findAllByType(Sheet)).toHaveLength(1);
    const [radio] = root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
    act(() => radio.props.onPress());
    press(root, 'Send offer');
    expect(spy).toHaveBeenCalledWith(expect.any(Function), expect.anything(), 'factory', expect.any(String), expect.any(Number), 0);
    unmount();
  });

  it('Campaign', () => {
    const spy = jest.spyOn(HustleActions, 'launchCampaign').mockReturnValue({ status: 'rejected', message: 'nope' } as never);
    const { root, unmount } = mount(state(), <LaunchCampaignModal visible companyId="factory" onDismiss={() => undefined} />);
    expect(root.findAllByType(Sheet)).toHaveLength(1);
    const [radio] = root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
    act(() => radio.props.onPress());
    press(root, 'Launch campaign');
    expect(spy).toHaveBeenCalledWith(expect.any(Function), expect.anything(), 'factory', 'social', expect.any(Number), 4);
    unmount();
  });

  it('Scandal', () => {
    const spy = jest.spyOn(HustleActions, 'resolveScandal').mockReturnValue(fail as never);
    const { root, unmount } = mount(state(), <ResolveScandalModal visible companyId="factory" onDismiss={() => undefined} />);
    expect(root.findAllByType(Sheet)).toHaveLength(1);
    press(root, 'Public apology');
    expect(spy).toHaveBeenCalledWith(expect.any(Function), expect.anything(), 'factory', 'apology');
    unmount();
  });
});

describe('Founding a company: the AcquireSheet on a big founding only', () => {
  const founder = (money: number): GameState => {
    const s = createTestGameState({ companies: [] });
    return {
      ...s,
      stats: { ...s.stats, money },
      educations: [{ id: 'entrepreneurship', name: 'Entrepreneurship', description: '', cost: 0, duration: 52, weeksRemaining: 0, completed: true }],
    } as GameState;
  };
  const foundFactory = (root: ReactTestInstance) => {
    const radio = root.find((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function' && /^Manufacturing/.test(n.props.accessibilityLabel));
    act(() => radio.props.onPress());
    const confirm = root.find((n) => n.props.accessibilityLabel === 'Found this company' && typeof n.props.onPress === 'function' && (n.type as unknown) !== 'View');
    act(() => confirm.props.onPress());
    act(() => {});
  };

  it('a big founding hands over the moment with the real cash before/after', () => {
    const onCreated = jest.fn();
    const { root, unmount } = mount(founder(1_000_000), <CreateCompanyScreen onBack={() => undefined} onCreated={onCreated} />);
    foundFactory(root);
    expect(onCreated).toHaveBeenCalledTimes(1);
    const [, moment] = onCreated.mock.calls[0];
    expect(moment).toEqual(expect.objectContaining({ industry: 'factory', before: 1_000_000 }));
    expect(moment.after).toBeLessThan(1_000_000);
    unmount();
  });

  it('a small founding has no moment', () => {
    const onCreated = jest.fn();
    const { root, unmount } = mount(founder(10_000_000), <CreateCompanyScreen onBack={() => undefined} onCreated={onCreated} />);
    foundFactory(root);
    expect(onCreated).toHaveBeenCalledTimes(1);
    expect(onCreated.mock.calls[0][1]).toBeUndefined();
    unmount();
  });

  it('HustleApp opens "Open for business" with the lit HQ after the handoff', () => {
    jest.useFakeTimers();
    try {
      const { root, unmount } = mount(founder(1_000_000), <HustleApp onBack={() => undefined} />);
      const empty = root.findAllByType(EmptyStage)[0];
      act(() => empty.props.action.onPress());
      foundFactory(root);
      let [sheet] = root.findAllByType(AcquireSheet);
      expect(sheet.props.visible).toBe(false);
      act(() => { jest.advanceTimersByTime(MODAL_HANDOFF_MS); });
      [sheet] = root.findAllByType(AcquireSheet);
      expect(sheet.props.visible).toBe(true);
      expect(sheet.props.title).toBe('Open for business');
      expect(sheet.props.asset).toBe(studioNightArt.businessFactory.base);
      expect(sheet.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
      expect(sheet.props.cash.before).toBe(1_000_000);
      expect(sheet.props.cash.after).toBeLessThan(1_000_000);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it('HustleApp shows no sheet for a small founding', () => {
    jest.useFakeTimers();
    try {
      const { root, unmount } = mount(founder(10_000_000), <HustleApp onBack={() => undefined} />);
      act(() => root.findAllByType(EmptyStage)[0].props.action.onPress());
      foundFactory(root);
      act(() => { jest.advanceTimersByTime(MODAL_HANDOFF_MS); });
      expect(root.findAllByType(AcquireSheet)).toHaveLength(0);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });
});
