/**
 * HUD gems count (Immersive 2 IM3-07): a gain of 5 or more counts from the
 * old balance in the chip's own type; a spend or a small change snaps; a tap
 * lands the count and still opens the wallet; Reduce Motion never counts.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { HudGems } from '@/components/TopStatsBar';
import { duration } from '@/lib/config/motion';
import { GEM_COUNT_MIN, gemGainCounts, weekShareCounts } from '@/hooks/useLandingCount';

function render(value: number, reduced = false, onPress = jest.fn()) {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(<HudGems value={value} reducedMotion={reduced} onPress={onPress} />);
  });
  const update = (next: number) =>
    act(() => {
      r!.update(<HudGems value={next} reducedMotion={reduced} onPress={onPress} />);
    });
  return { r: r!, update, onPress };
}

const counting = (r: ReactTestRenderer) =>
  r.root.findAll((n) => n.props.testID === 'hud-gems-count' && typeof n.type === 'string').length > 0;
const hero = (r: ReactTestRenderer) =>
  r.root.findAll((n) => n.props.countUp === true && typeof n.props.from === 'number')[0];

afterEach(() => {
  jest.useRealTimers();
});

describe('HudGems', () => {
  it('a gain of 5 or more counts from the old balance over duration.celebrate', () => {
    const { r, update } = render(20);
    update(20 + GEM_COUNT_MIN);
    expect(counting(r)).toBe(true);
    expect(hero(r).props.from).toBe(20);
    expect(hero(r).props.value).toBe(25);
    expect(hero(r).props.countDuration).toBe(duration.celebrate);
  });

  it('a small gain or a spend snaps', () => {
    const { r, update } = render(20);
    update(24);
    expect(counting(r)).toBe(false);
    update(4);
    expect(counting(r)).toBe(false);
  });

  it('a tap lands the count and still opens the wallet', () => {
    const { r, update, onPress } = render(20);
    update(70);
    expect(counting(r)).toBe(true);
    const target = r.root.findAll((n) => n.props.testID === 'hud-gems' && typeof n.props.onPress === 'function')[0];
    act(() => target.props.onPress());
    expect(counting(r)).toBe(false);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('the count ends by itself', () => {
    jest.useFakeTimers();
    const { r, update } = render(20);
    update(70);
    act(() => {
      jest.advanceTimersByTime(duration.celebrate);
    });
    expect(counting(r)).toBe(false);
  });

  it('Reduce Motion: never counts', () => {
    const { r, update } = render(20, true);
    update(500);
    expect(counting(r)).toBe(false);
  });

  it('the label is always the final balance', () => {
    const { r, update } = render(20);
    update(70);
    const target = r.root.findAll((n) => n.props.testID === 'hud-gems' && typeof n.props.onPress === 'function')[0];
    expect(target.props.accessibilityLabel).toBe('Gems: 70');
  });
});

describe('count rules', () => {
  it('gems: gains of GEM_COUNT_MIN or more', () => {
    expect(gemGainCounts(0, GEM_COUNT_MIN)).toBe(true);
    expect(gemGainCounts(0, GEM_COUNT_MIN - 1)).toBe(false);
    expect(gemGainCounts(100, 50)).toBe(false);
  });

  it('net worth: a week landing that moved it by the share', () => {
    const rule = weekShareCounts(0.01);
    expect(rule(10_000, 10_100, true)).toBe(true);
    expect(rule(10_000, 10_050, true)).toBe(false);
    expect(rule(10_000, 20_000, false)).toBe(false);
    expect(rule(0, 5, true)).toBe(true);
    expect(rule(-1_000, -900, true)).toBe(true);
  });
});
