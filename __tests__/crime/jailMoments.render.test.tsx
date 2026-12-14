/**
 * IM3-06 ("#7"): arrest is a solemn moment before the jail view, release a
 * quiet one. Owner default for crime: solemn, no red, `failure` cue, never a
 * celebration cue. And IM3-14: retiring is a moment, not a toast.
 * Presentation only: the arrest, the bail and the retirement commit exactly as
 * before; the moments open after.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import MomentSheet from '@/components/stage/MomentSheet';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import {
  ArrestMoment,
  ReleaseMoment,
  arrestArtKey,
  arrestLitParts,
  sentenceLabel,
} from '@/components/jail/JailMoments';
import JailScreen from '@/components/jail/JailScreen';
import ElderCard, { retirementMomentView } from '@/components/ElderCard';
import { computeBailCost } from '@/lib/config/gameConstants';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { gameAlert } from '@/utils/gameAlert';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
jest.mock('@/utils/gameAlert', () => ({
  ...jest.requireActual('@/utils/gameAlert'),
  gameAlert: jest.fn(),
}));

/** The nearest pressable ancestor of the first host Text whose content matches. */
function pressableByText(root: ReactTestInstance, re: RegExp): ReactTestInstance | undefined {
  const text = root.findAll((n) => (n.type as unknown) === 'Text' && re.test(([] as unknown[]).concat(n.props.children).join('')))[0];
  let node: ReactTestInstance | null = text ?? null;
  while (node && typeof node.props.onPress !== 'function') node = node.parent;
  return node ?? undefined;
}

let getState: () => GameState;
function Seed({ state, children }: { state: GameState; children: React.ReactNode }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => { set(() => state); }, [set, state]);
  return <>{children}</>;
}

beforeEach(() => { (gameAlert as jest.Mock).mockClear(); });

describe('ArrestMoment', () => {
  it('solemn, failure cue, the workplace lights on so they go out, the sentence as the number, one primary', () => {
    const view = renderWithProviders(
      <ArrestMoment visible onContinue={() => {}} jobId="car_theft" jobName="Car theft" weeks={3} bailCost={2_500} />,
    );
    const s = view.renderer.root.findByType(MomentSheet);
    expect(s.props.mode).toBe('solemn');
    expect(s.props.cue).toBe('failure');
    expect(['levelUp', 'purchase', 'moneyIn']).not.toContain(s.props.cue);
    expect(s.props.motes).toBeFalsy();
    expect(s.props.kicker).toBe('Arrested');
    expect(s.props.primaryLabel).toBe('Continue');
    expect(s.props.secondary).toBeUndefined();
    expect(s.props.asset).toBe(studioNightArt.workVehicle.base);
    expect(s.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(s.props.number.value).toBe(3);
    expect(s.props.number.format(3)).toBe('3 weeks');
    expect(s.props.stats).toEqual([{ label: 'Sentence', value: '3 weeks' }, { label: 'Bail', value: '$2,500' }]);
    expect(String(s.props.title)).not.toMatch(/!/);
    view.unmount();
  });

  it('an unmapped job stands in the city at night', () => {
    expect(arrestArtKey('mystery')).toBe('city');
    expect(arrestLitParts('city').map((p) => p.part)).toEqual(['window']);
    expect(sentenceLabel(1)).toBe('1 week');
  });
});

describe('ReleaseMoment', () => {
  it('bail: quiet celebrate, confirm cue, the home window lights, no queue claim', () => {
    const view = renderWithProviders(
      <ReleaseMoment visible onClose={() => {}} via="bail" sceneId="room" bailPaid={1_200} />,
    );
    const s = view.renderer.root.findByType(MomentSheet);
    expect(s.props.shown).toBe(true);
    expect(s.props.mode).toBe('celebrate');
    expect(s.props.cue).toBe('confirm');
    expect(s.props.motes).toBeFalsy();
    expect(s.props.kicker).toBe('Released');
    expect(s.props.title).toBe('Bail posted');
    expect(s.props.asset).toBe(studioNightArt.room.base);
    expect(s.props.masks.map((m: { part: string; active: boolean }) => [m.part, m.active])).toEqual([['window', true]]);
    expect(s.props.stats).toEqual([{ label: 'Bail paid', value: '$1,200' }]);
    view.unmount();
  });

  it('no home: the keys, nothing lit', () => {
    const view = renderWithProviders(<ReleaseMoment visible onClose={() => {}} via="bail" sceneId="city" />);
    const s = view.renderer.root.findByType(MomentSheet);
    expect(s.props.asset).toBe(studioNightArt.keys.base);
    expect(s.props.masks).toBeUndefined();
    view.unmount();
  });
});

describe('JailScreen bail hands the release to its host', () => {
  it('posts bail exactly as before, reports the cost, and shows no alert', () => {
    const base = createTestGameState();
    const state: GameState = { ...base, jailWeeks: 4, stats: { ...base.stats, money: 1_000_000 } };
    const bail = computeBailCost(4, calculateNetWorth(state));
    const onBailPosted = jest.fn();
    const view = renderWithProviders(<Seed state={state}><JailScreen onBailPosted={onBailPosted} /></Seed>);
    act(() => {});
    const before = getState().stats.money;
    const pay = pressableByText(view.renderer.root, /^Pay bail/);
    if (!pay) throw new Error('no Pay bail button');
    act(() => pay.props.onPress());
    expect(onBailPosted).toHaveBeenCalledWith(bail);
    expect(getState().jailWeeks).toBe(0);
    expect(getState().stats.money).toBe(before - bail);
    expect(gameAlert).not.toHaveBeenCalledWith('Bail posted', expect.anything());
    view.unmount();
  });
});

describe('Retirement', () => {
  it('retirementMomentView reads the life records', () => {
    const base = createTestGameState();
    const state: GameState = {
      ...base,
      lifetimeStatistics: {
        ...base.lifetimeStatistics!,
        careerHistory: [
          { job: 'retail', weeks: 104, earnings: 1, startWeek: 0, endWeek: 104, title: 'Cashier' },
          { job: 'office', weeks: 52, earnings: 1, startWeek: 104, title: 'Manager' },
        ],
      },
    };
    const v = retirementMomentView(state, 800);
    expect(v.pensionWeekly).toBe(800);
    expect(v.yearsWorked).toBe(3);
    expect(v.lastTitle).toBe('Manager');
  });

  it('Retire now retires as before and opens the moment instead of a toast', () => {
    const base = createTestGameState();
    // Age 70: eligible on age alone.
    const state: GameState = { ...base, weeksLived: (70 - 18) * 52, lifeStartWeek: 0, retiredAtWeek: undefined };
    const view = renderWithProviders(<Seed state={state}><ElderCard /></Seed>);
    act(() => {});
    const retire = pressableByText(view.renderer.root, /^Retire now$/);
    if (!retire) throw new Error('no Retire now button');
    act(() => retire.props.onPress());
    act(() => {});
    expect(getState().retiredAtWeek).toBeDefined();
    const s = view.renderer.root.findByType(MilestoneSheet);
    expect(s.props.visible).toBe(true);
    expect(s.props.interrupt).toBe(false);
    expect(s.props.cue).toBe('levelUp');
    expect(s.props.motes).toBeFalsy();
    expect(s.props.asset).toBe(studioNightArt.hourglass.base);
    expect(s.props.number.from).toBe(0);
    expect(JSON.stringify(view.renderer.toJSON())).not.toContain('You have retired.');
    view.unmount();
  });
});
