/**
 * Immersive 2 Stage A (IM1-02 / IM1-08): the refusal path, the one-shot ring
 * flash, and the choice outcome cue.
 */
import { Animated } from 'react-native';
import {
  __resetRefuseForTests,
  armRefuseTarget,
  disarmRefuseTarget,
  isRefusalMessage,
  lackingVitalFrom,
  REFUSE_TARGET_WINDOW_MS,
  runRefuseShake,
  signalRefusal,
} from '@/utils/refuse';
import { __resetRingPreviewForTests, getRingFlash, RING_FLASH_MS, flashRing } from '@/utils/ringPreview';
import { cue } from '@/utils/cue';
import { BAD_VITAL_DROP, choiceOutcomeCue, outcomeSnapshot } from '@/utils/choiceOutcomeCue';
import { REFUSE_SHAKE } from '@/lib/config/motion';

jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn() };
});

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(cue).mockClear();
  __resetRefuseForTests();
  __resetRingPreviewForTests();
});
afterEach(() => jest.useRealTimers());

describe('isRefusalMessage', () => {
  it.each([
    'Not enough energy. Need 20, have 5',
    'Need $12 to grab a healthy meal.',
    'Too tired to work out right now.',
    "You can't afford this yet",
    'Insufficient funds',
    'Already fully rested.',
    "Not while you're inside.",
    'Out of swipes this week.',
    'Not enough money for this yet',
  ])('reads %p as a refusal', (msg) => {
    expect(isRefusalMessage(msg)).toBe(true);
  });

  it.each(['You got the job', 'Healthy meal - +7 health', 'Saved', '', undefined])('does not read %p as one', (msg) => {
    expect(isRefusalMessage(msg)).toBe(false);
  });
});

describe('lackingVitalFrom', () => {
  it('names the vital the gate wanted', () => {
    expect(lackingVitalFrom('Not enough energy for this activity')).toBe('energy');
    expect(lackingVitalFrom('Too tired to socialize right now.')).toBe('energy');
    expect(lackingVitalFrom('You need more health to do that')).toBe('health');
    expect(lackingVitalFrom('Too sick to work')).toBe('health');
    expect(lackingVitalFrom('Not enough happiness')).toBe('happiness');
  });
  it('a full vital or a money gate lacks no vital', () => {
    expect(lackingVitalFrom('Already fully rested.')).toBeNull();
    expect(lackingVitalFrom('Need $12 to grab a healthy meal.')).toBeNull();
  });
});

describe('signalRefusal', () => {
  it('fires the refuse cue and flashes the lacking ring once, then clears it', () => {
    signalRefusal({ message: 'Too tired to work out right now.', now: 1000 });
    expect(jest.mocked(cue)).toHaveBeenCalledWith('refuse', expect.objectContaining({ now: 1000 }));
    expect(getRingFlash()).toEqual(expect.objectContaining({ vital: 'energy', tone: 'critical' }));
    jest.advanceTimersByTime(RING_FLASH_MS);
    expect(getRingFlash()).toBeNull();
  });

  it('shakes the control pressed within the window, once', () => {
    const shake = jest.fn();
    armRefuseTarget({ shake }, 1000);
    expect(signalRefusal({ now: 1000 + REFUSE_TARGET_WINDOW_MS })).toBe(true);
    expect(shake).toHaveBeenCalledTimes(1);
    expect(signalRefusal({ now: 1000 + REFUSE_TARGET_WINDOW_MS })).toBe(false);
    expect(shake).toHaveBeenCalledTimes(1);
  });

  it('a stale or unmounted target does not shake', () => {
    const stale = jest.fn();
    armRefuseTarget({ shake: stale }, 0);
    expect(signalRefusal({ now: REFUSE_TARGET_WINDOW_MS + 1 })).toBe(false);
    const gone = { shake: jest.fn() };
    armRefuseTarget(gone, 5000);
    disarmRefuseTarget(gone);
    expect(signalRefusal({ now: 5000 })).toBe(false);
    expect(stale).not.toHaveBeenCalled();
    expect(gone.shake).not.toHaveBeenCalled();
  });

  it('a second flash restarts the clock and re-renders (new sequence number)', () => {
    flashRing('health');
    const first = getRingFlash()!.seq;
    jest.advanceTimersByTime(RING_FLASH_MS - 10);
    flashRing('health');
    expect(getRingFlash()!.seq).toBe(first + 1);
    jest.advanceTimersByTime(RING_FLASH_MS - 10);
    expect(getRingFlash()).not.toBeNull();
  });
});

describe('runRefuseShake', () => {
  it('runs REFUSE_SHAKE on the native driver and ends at rest', () => {
    const value = new Animated.Value(0);
    jest.mocked(Animated.timing).mockClear();
    runRefuseShake(value, false);
    const calls = jest.mocked(Animated.timing).mock.calls.filter(([v]) => v === value);
    expect(calls.map(([, c]) => c.toValue)).toEqual([6, -6, 6, -6, 0]);
    for (const [, c] of calls) expect(c.useNativeDriver).toBe(true);
    const total = calls.reduce((sum, [, c]) => sum + (c.duration ?? 0), 0);
    expect(Math.abs(total - REFUSE_SHAKE.totalMs)).toBeLessThanOrEqual(5);
  });

  it('Reduce Motion: nothing moves', () => {
    const value = new Animated.Value(0);
    jest.mocked(Animated.timing).mockClear();
    runRefuseShake(value, true);
    expect(jest.mocked(Animated.timing).mock.calls.filter(([v]) => v === value)).toHaveLength(0);
  });
});

describe('choiceOutcomeCue', () => {
  const base = outcomeSnapshot({ money: 1000, health: 60, happiness: 60, energy: 60 }, 10000);
  const after = (patch: Partial<typeof base>) => ({ ...base, ...patch });

  it('money in at the threshold -> moneyIn, with its base', () => {
    expect(choiceOutcomeCue(base, after({ money: 1500 }))).toEqual({
      event: 'moneyIn',
      opts: { amount: 500, netWorth: 10000, initiated: 'player' },
    });
  });
  it('a big loss -> moneyOut', () => {
    expect(choiceOutcomeCue(base, after({ money: 500 })).event).toBe('moneyOut');
  });
  it('a vital drop of BAD_VITAL_DROP -> failure; a small loss with a vital drop -> failure', () => {
    expect(choiceOutcomeCue(base, after({ health: 60 - BAD_VITAL_DROP })).event).toBe('failure');
    expect(choiceOutcomeCue(base, after({ money: 990, energy: 58 })).event).toBe('failure');
  });
  it('anything else -> confirm', () => {
    expect(choiceOutcomeCue(base, after({ happiness: 65 })).event).toBe('confirm');
    expect(choiceOutcomeCue(base, base).event).toBe('confirm');
    expect(choiceOutcomeCue(base, after({ money: 1005 })).event).toBe('confirm');
  });
});
