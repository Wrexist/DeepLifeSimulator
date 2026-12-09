/**
 * PLAY-1: Home must say which vital is killing the character and how long is
 * left, and it must not be dismissable into silence.
 *
 * Playtest: happiness hit 0 in week ~17 while health sat at 16. Home led with
 * "Health is low" and "Get your health back up 16 / 60", the countdown lived
 * only on the Health screen, and four weeks later the character died "of a
 * broken spirit". The default Quick Play life (no home) also died of zero
 * happiness around week 15 and first heard of the $45 room in its obituary.
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ContextualTip,
  pickContextualTip,
  useContextualTip,
  __resetTipDismissalCacheForTests,
  type ContextualTipInput,
} from '@/components/ContextualTip';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import Home from '@/app/(tabs)/home';
import { HOUSING_WARNING_WEEKS, mostUrgentVital, weeksToRecover } from '@/lib/goals/vitalAlerts';

type TipApi = ReturnType<typeof useContextualTip>;

function probe(state: unknown, outlook?: Parameters<typeof useContextualTip>[1]) {
  const ref: { current: TipApi | null } = { current: null };
  const Probe = () => {
    ref.current = useContextualTip(state, outlook);
    return null;
  };
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<Probe />);
  });
  return { ref, unmount: () => act(() => renderer.unmount()) };
}

function textOf(el: React.ReactElement): string {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(el);
  });
  const json = JSON.stringify(r.toJSON());
  act(() => r.unmount());
  return json;
}

const base = createTestGameState();
const withStats = (stats: Partial<GameState['stats']>, extra: Partial<GameState> = {}) =>
  createTestGameState({ ...extra, stats: { ...base.stats, money: 5_000, energy: 80, ...stats } });

const input = (over: Partial<ContextualTipInput>): ContextualTipInput => ({
  health: 80,
  happiness: 80,
  energy: 80,
  money: 5_000,
  homeless: false,
  promotionReady: false,
  ...over,
});

beforeEach(() => {
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => null);
  __resetTipDismissalCacheForTests();
});

describe('the lethal vital leads, with its countdown', () => {
  it('happiness 0 beats health 16, and says "2 weeks"', () => {
    const state = withStats({ health: 16, happiness: 0 }, { happinessZeroWeeks: 2 });
    const { ref, unmount } = probe(state);
    expect(ref.current?.activeTip).toBe('zero_happiness');
    expect(ref.current?.tipDetail?.weeksLeft).toBe(2);
    const json = textOf(<ContextualTip type="zero_happiness" detail={ref.current?.tipDetail} />);
    expect(json).toContain('Happiness is 0: 2 weeks to recover');
    unmount();
  });

  it('health 0 on its third zero week says "1 week"', () => {
    const state = withStats({ health: 0, happiness: 50 }, { healthZeroWeeks: 3 });
    const { ref, unmount } = probe(state);
    expect(ref.current?.activeTip).toBe('zero_health');
    const json = textOf(<ContextualTip type="zero_health" detail={ref.current?.tipDetail} />);
    expect(json).toContain('Health is 0: 1 week to recover');
    unmount();
  });

  it('between two vitals at 0, the one with less time left leads', () => {
    expect(pickContextualTip(input({ health: 0, happiness: 0, healthZeroWeeks: 1, happinessZeroWeeks: 3 }))?.type)
      .toBe('zero_happiness');
    expect(pickContextualTip(input({ health: 0, happiness: 0, healthZeroWeeks: 2, happinessZeroWeeks: 2 }))?.type)
      .toBe('zero_health');
  });

  it('among non-zero critical vitals, the lower one leads (ties: health)', () => {
    expect(pickContextualTip(input({ health: 18, happiness: 5 }))?.type).toBe('low_happiness');
    expect(pickContextualTip(input({ health: 5, happiness: 18 }))?.type).toBe('low_health');
    expect(pickContextualTip(input({ health: 10, happiness: 10 }))?.type).toBe('low_health');
  });

  it('the countdown tip cannot be dismissed and has no close button', () => {
    const state = withStats({ health: 50, happiness: 0 }, { happinessZeroWeeks: 1 });
    const { ref, unmount } = probe(state);
    act(() => ref.current?.dismissTip('zero_happiness'));
    expect(ref.current?.activeTip).toBe('zero_happiness');
    const json = textOf(<ContextualTip type="zero_happiness" detail={{ weeksLeft: 3 }} onDismiss={() => {}} />);
    expect(json).not.toContain('Dismiss tip');
    unmount();
  });

  it('a homeless character at 0 is told about the room too', () => {
    const json = textOf(<ContextualTip type="zero_happiness" detail={{ weeksLeft: 3, homeless: true }} />);
    expect(json).toContain('No home costs 4 happiness a week');
    expect(json).toContain('$45/wk');
  });

  it('shares its arithmetic with the Health card', () => {
    expect(weeksToRecover(0)).toBe(4);
    expect(weeksToRecover(2)).toBe(2);
    expect(weeksToRecover(3)).toBe(1);
    expect(weeksToRecover(9)).toBe(1);
    expect(mostUrgentVital({ health: 16, happiness: 0, happinessZeroWeeks: 2 })?.stat).toBe('happiness');
  });
});

describe('the early housing warning', () => {
  it('fires for a homeless life sliding to 0 within the warning window, and routes to the Market', () => {
    const pick = pickContextualTip(
      input({ happiness: 60, homeless: true, outlook: { homeless: true, healthDrift: -3, happinessDrift: -10 } }),
    );
    expect(pick?.type).toBe('no_home');
    expect(pick?.detail).toEqual({ stat: 'happiness', weeksToZero: 6 });
    const json = textOf(<ContextualTip type="no_home" detail={pick?.detail} />);
    expect(json).toContain('happiness hits 0 in about 6 weeks');
    expect(json).toContain('Shared Room is $45/wk');
  });

  it('stays quiet while the slide is far off, or once there is a home', () => {
    const far = (HOUSING_WARNING_WEEKS + 2) * 10;
    expect(pickContextualTip(
      input({ happiness: far, homeless: true, outlook: { homeless: true, healthDrift: 0, happinessDrift: -10 } }),
    )).toBeNull();
    expect(pickContextualTip(
      input({ happiness: 60, homeless: false, outlook: { homeless: false, healthDrift: 0, happinessDrift: -10 } }),
    )).toBeNull();
  });
});

/** Home itself, on the real provider tree. */
function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(mutate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

describe('Home leads with the countdown', () => {
  it('happiness 0 with health 16: the lead names happiness and the weeks left, not health', () => {
    const r = renderWithProviders(
      <Seed
        mutate={(s) => ({
          ...s,
          stats: { ...s.stats, health: 16, happiness: 0, energy: 80, money: 5_000 },
          happinessZeroWeeks: 2,
        })}
      >
        <Home />
      </Seed>,
    );
    act(() => {});
    const json = JSON.stringify(r.renderer.toJSON());
    expect(json).toContain('Happiness is 0: 2 weeks to recover');
    expect(json).not.toContain('Health is low');
    r.unmount();
  });
});
