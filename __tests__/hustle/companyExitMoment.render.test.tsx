/**
 * IM3 "#6": a company changing hands is a moment on its own HQ interior.
 * Listed and Acquired celebrate (lights come on, the number counts up); Sold
 * is the solemn frame (lit regions go dark, the proceeds settled). None claims
 * the interruption queue: the player started all three. The hosts open them
 * only after the action committed, and the sale path still sells.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import MomentSheet from '@/components/stage/MomentSheet';
import CompanyExitMoment, { exitArt, type CompanyExit } from '@/components/mobile/Hustle/CompanyExitMoment';
import CompanyDetailScreen from '@/components/mobile/Hustle/screens/CompanyDetailScreen';
import { HQ_ART, hqSource } from '@/components/mobile/Hustle/utils/hqStage';
import { quoteCompanySaleValue } from '@/contexts/game/company';
import { businessState } from '@/__tests__/helpers/businessFixture';
import AcquireModal from '@/components/mobile/Hustle/modals/AcquireModal';
import { acquisitionWeeklyGain } from '@/contexts/game/actions/HustleActions';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn((_t: string, _m?: string, buttons?: { onPress?: () => void }[]) => {
    buttons?.[buttons.length - 1]?.onPress?.();
  }),
}));

const mountExit = (exit: CompanyExit) => renderWithProviders(<CompanyExitMoment exit={exit} visible onClose={() => {}} />);

describe('CompanyExitMoment', () => {
  it('Listed: celebrate on the HQ with its lights on, the cash raised counting from 0, moneyIn sized by net worth', () => {
    const view = mountExit({ kind: 'listed', name: 'Acme', industry: 'ai', raised: 2_500_000, sharePrice: 12.5, keptPercent: 75, netWorthBefore: 4_000_000 });
    const s = view.renderer.root.findByType(MilestoneSheet);
    expect(s.props.tone).toBe('celebrate');
    expect(s.props.interrupt).toBe(false);
    expect(s.props.kicker).toBe('Listed');
    expect(s.props.cue).toBe('moneyIn');
    expect(s.props.cueOptions).toEqual(expect.objectContaining({ amount: 2_500_000, netWorth: 4_000_000 }));
    expect(s.props.asset).toBe(hqSource(HQ_ART.ai));
    expect(s.props.masks.length).toBeGreaterThan(0);
    expect(s.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(s.props.number).toEqual(expect.objectContaining({ value: 2_500_000, from: 0 }));
    expect(s.props.stats.map((x: { value: string }) => x.value)).toEqual(expect.arrayContaining(['75%', '25%']));
    view.unmount();
  });

  it('Acquired: the target lights up, the weekly gain counts up, cue purchase', () => {
    const view = mountExit({ kind: 'acquired', name: 'Acme', targetName: 'Beta Bank', targetIndustry: 'bank', askingPrice: 900_000, weeklyGain: 3_000, sharePoints: 4 });
    const s = view.renderer.root.findByType(MilestoneSheet);
    expect(s.props.kicker).toBe('Acquired');
    expect(s.props.cue).toBe('purchase');
    expect(s.props.asset).toBe(hqSource(HQ_ART.bank));
    expect(s.props.number.format(3_000)).toBe('+$3,000/wk');
    expect(s.props.title).toBe('Beta Bank');
    view.unmount();
  });

  it('Sold: the solemn frame, regions lit so they can go dark, proceeds settled, one primary', () => {
    const view = mountExit({ kind: 'sold', name: 'Acme', industry: 'restaurant', proceeds: 400_000, netWorthBefore: 1_000_000 });
    const s = view.renderer.root.findByType(MomentSheet);
    expect(s.props.mode).toBe('solemn');
    expect(s.props.cue).toBe('moneyIn');
    expect(s.props.kicker).toBe('Sold');
    expect(s.props.primaryLabel).toBe('Continue');
    expect(s.props.secondary).toBeUndefined();
    expect(s.props.number.from).toBeUndefined();
    expect(s.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    view.unmount();
  });

  it('an unknown industry falls back to the default office', () => {
    expect(exitArt(undefined)).toBe(HQ_ART.realestate);
    expect(exitArt('mystery')).toBe(HQ_ART.realestate);
  });
});

let getState: () => GameState;
function Seed({ state, children }: { state: GameState; children: React.ReactNode }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(() => state); }, [set, state]);
  return <>{children}</>;
}

describe('the sale hands its moment to the host after it committed', () => {
  it('sells exactly as before, then calls onSold with what the sale paid', () => {
    const state = businessState();
    const company = state.companies[0];
    const quote = quoteCompanySaleValue(state, company.id)!;
    const onSold = jest.fn();
    const onBack = jest.fn();
    const view = renderWithProviders(
      <Seed state={state}>
        <CompanyDetailScreen
          companyId={company.id}
          onBack={onBack}
          onOpenHire={() => {}}
          onOpenCampaign={() => {}}
          onOpenScandal={() => {}}
          onOpenIPO={() => {}}
          onOpenAcquisitions={() => {}}
          onSold={onSold}
        />
      </Seed>,
    );
    act(() => {});
    const before = getState().stats.money;
    // The sale lives in the collapsed "Growth & markets" department.
    const growth = view.renderer.root.findAll((n) => typeof n.props.accessibilityLabel === 'string'
      && n.props.accessibilityLabel.startsWith('Growth') && typeof n.props.onPress === 'function')[0];
    if (growth?.props.accessibilityState?.expanded === false) act(() => growth.props.onPress());
    const sell = view.renderer.root.findAll((n) => n.props.title === 'Sell company' && typeof n.props.onPress === 'function')[0];
    expect(sell).toBeTruthy();
    act(() => sell.props.onPress());
    expect(getState().companies.some((c) => c.id === company.id)).toBe(false);
    expect(getState().stats.money).toBe(before + quote);
    expect(onSold).toHaveBeenCalledWith(expect.objectContaining({ kind: 'sold', name: company.name, proceeds: quote }));
    view.unmount();
  });
});

describe('the acquisition hands its moment to the host after it committed', () => {
  it('accepts exactly as before, then calls onAcquired with the offer figures (no result line)', () => {
    const state = businessState();
    const offer = state.hustleApp!.companies.factory.pendingAcquisitions[0];
    const onAcquired = jest.fn();
    const view = renderWithProviders(
      <Seed state={state}>
        <AcquireModal visible companyId="factory" onDismiss={() => {}} onAcquired={onAcquired} />
      </Seed>,
    );
    act(() => {});
    const before = getState().stats.money;
    const buy = view.renderer.root.findAll((n) => n.props.label === 'Buy' && typeof n.props.onPress === 'function')[0];
    act(() => buy.props.onPress());
    act(() => {});
    expect(getState().stats.money).toBe(before - offer.askingPrice);
    expect(onAcquired).toHaveBeenCalledTimes(1);
    expect(onAcquired).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'acquired',
      targetName: 'Ironworks',
      askingPrice: offer.askingPrice,
      weeklyGain: acquisitionWeeklyGain(offer.estimatedAnnualRevenue),
    }));
    expect(JSON.stringify(view.renderer.toJSON())).not.toContain('Weekly company revenue has increased');
    view.unmount();
  });
});
