/**
 * ConfettiBurst `duration` (immersive Stage 4, S4D): the moment motes run a
 * 900 ms burst (audit/S2.md M-kit), and every existing caller, which passes
 * no duration, keeps the promotion's original per-flake timing.
 */
import React from 'react';
import { Animated } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import ConfettiBurst, { flakeTiming } from '@/components/ui/ConfettiBurst';
import { MOTES } from '@/lib/config/motion';

const timingMock = Animated.timing as unknown as jest.Mock;

function flakeConfigs(ui: React.ReactElement) {
  timingMock.mockClear();
  let r: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  const configs = timingMock.mock.calls.map(([, cfg]) => cfg as { duration: number; delay: number; useNativeDriver: boolean });
  act(() => r?.unmount());
  return configs;
}

describe('ConfettiBurst duration', () => {
  it('without a duration: the original timing (2.6-3.9 s fall, 55 ms stagger steps)', () => {
    const configs = flakeConfigs(<ConfettiBurst play count={8} />);
    expect(configs).toHaveLength(8);
    configs.forEach((cfg, i) => {
      expect(cfg.duration).toBe(2600 + (i % 4) * 420);
      expect(cfg.delay).toBe((i % 7) * 55);
      expect(cfg.useNativeDriver).toBe(true);
    });
  });

  it('with MOTES.durationMs: every flake (stagger included) ends at 900 ms', () => {
    expect(MOTES.durationMs).toBe(900);
    const configs = flakeConfigs(<ConfettiBurst play count={MOTES.count} duration={MOTES.durationMs} />);
    expect(configs).toHaveLength(MOTES.count);
    configs.forEach((cfg) => {
      expect(cfg.delay + cfg.duration).toBe(MOTES.durationMs);
      expect(cfg.delay).toBeLessThan(MOTES.durationMs / 4);
      expect(cfg.useNativeDriver).toBe(true);
    });
    // Still staggered, not one lump.
    expect(new Set(configs.map((c) => c.delay)).size).toBeGreaterThan(1);
  });

  it('flakeTiming ignores a non-finite or non-positive duration', () => {
    expect(flakeTiming(3, Number.NaN)).toEqual(flakeTiming(3));
    expect(flakeTiming(3, 0)).toEqual(flakeTiming(3));
  });

  it('play={false} mounts nothing and starts nothing', () => {
    expect(flakeConfigs(<ConfettiBurst play={false} duration={MOTES.durationMs} />)).toHaveLength(0);
  });
});
