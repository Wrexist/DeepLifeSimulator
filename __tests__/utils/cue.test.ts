/**
 * `cue()` - the runner for the SYSTEM §3.7 cue map (`cues` in
 * `lib/config/motion.ts`). The decision is pure (`planCue`); `cue()` fires it
 * through the two device modules, mocked here.
 */
import {
  cues,
  duration,
  nextWeek,
  spring,
  MONEY_IN_SOUND_SHARE,
  MONEY_OUT_LARGE_SHARE,
  PRESS_SCALE,
  REFUSE_SHAKE,
  type CueEvent,
} from '@/lib/config/motion';
import { cue, cueWindowMs, planCue, resetCueHistory, RECURRING_MONEY_SOUND_SHARE } from '@/utils/cue';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';

jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

const mockHaptic = jest.mocked(haptic);
const mockPlaySound = jest.mocked(soundManager.playSound);

const EVENTS = Object.keys(cues) as CueEvent[];
const NONE = new Map<string, number>();

beforeEach(() => {
  resetCueHistory();
  jest.clearAllMocks();
});

describe('planCue: the table decides haptic and sound', () => {
  it.each(EVENTS)('%s fires exactly the haptic and sound its row names', (event) => {
    const plan = planCue(event, { now: 0 }, NONE);
    expect(plan.haptic).toBe(cues[event].haptic);
    expect(plan.sound).toBe(cues[event].sound);
    expect(plan.skipped).toBeNull();
  });

  it('the money cue is the one that plays the money sound', () => {
    expect(planCue('moneyIn', { now: 0 }, NONE).sound).toBe('money');
    const others = EVENTS.filter((e) => e !== 'moneyIn').map((e) => planCue(e, { now: 0 }, NONE).sound);
    expect(others).not.toContain('money');
  });

  it('returns a native-driver motion spec on the token scale', () => {
    expect(planCue('moneyIn', { now: 0 }, NONE).motion).toMatchObject({
      duration: duration.celebrate,
      easing: 'emphasized',
      instant: false,
      useNativeDriver: true,
    });
    expect(planCue('press', { now: 0 }, NONE).motion.scale).toBe(PRESS_SCALE);
    expect(planCue('refuse', { now: 0 }, NONE).motion.shake).toBe(REFUSE_SHAKE);
    expect(planCue('refuse', { now: 0 }, NONE).motion.duration).toBe(REFUSE_SHAKE.totalMs);
    expect(planCue('confirm', { now: 0 }, NONE).motion.spring).toBe(spring.snappy);
    expect(planCue('weekAdvance', { now: 0 }, NONE).motion.timeline).toBe(nextWeek);
  });
});

describe('settings', () => {
  it('hapticsEnabled: false drops the haptic and keeps the sound', () => {
    const plan = planCue('purchase', { hapticsEnabled: false, now: 0 }, NONE);
    expect(plan.haptic).toBeNull();
    expect(plan.sound).toBe('success');
  });

  it('soundEnabled: false drops the sound and keeps the haptic', () => {
    const plan = planCue('moneyIn', { soundEnabled: false, now: 0 }, NONE);
    expect(plan.sound).toBeNull();
    expect(plan.haptic).toBe('success');
  });

  it('cue() fires nothing for a half the player switched off', () => {
    cue('levelUp', { hapticsEnabled: false, soundEnabled: false, now: 0 });
    expect(Object.values(mockHaptic).every((fn) => fn.mock.calls.length === 0)).toBe(true);
    expect(mockPlaySound).not.toHaveBeenCalled();
  });
});

describe('Reduce Motion', () => {
  it.each(EVENTS)('%s collapses to instant, haptic and sound unchanged', (event) => {
    const plan = planCue(event, { reduceMotion: true, now: 0 }, NONE);
    expect(plan.motion).toMatchObject({
      duration: 0,
      instant: true,
      spring: null,
      scale: null,
      shake: null,
      timeline: null,
      useNativeDriver: true,
    });
    expect(plan.haptic).toBe(cues[event].haptic);
    expect(plan.sound).toBe(cues[event].sound);
  });
});

describe('de-dupe window', () => {
  it('the same cue cannot fire twice inside its own duration', () => {
    cue('purchase', { now: 1000 });
    cue('purchase', { now: 1000 + cueWindowMs('purchase') - 1 });
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    expect(mockPlaySound).toHaveBeenCalledTimes(1);
  });

  it('fires again once the window has passed', () => {
    cue('purchase', { now: 1000 });
    cue('purchase', { now: 1000 + cueWindowMs('purchase') });
    expect(mockHaptic.success).toHaveBeenCalledTimes(2);
  });

  it('a rewound device clock does not silence a cue (Stage 4 review)', () => {
    // Fired at t=1,000,000; the player sets the clock back an hour. The gap is
    // negative, which is not a repeat: the next fire must go through.
    cue('purchase', { now: 1_000_000 });
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    cue('purchase', { now: 1_000_000 - 3_600_000 });
    expect(mockHaptic.success).toHaveBeenCalledTimes(2);
  });

  it('a de-duped call still returns the motion spec', () => {
    cue('levelUp', { now: 0 });
    const plan = planCue('levelUp', { now: 1 });
    expect(plan.skipped).toBe('dedupe');
    expect(plan.motion.duration).toBe(duration.celebrate);
  });

  it('different keys are different sources', () => {
    cue('moneyIn', { key: 'sell:a', now: 0 });
    cue('moneyIn', { key: 'sell:b', now: 0 });
    cue('moneyIn', { key: 'sell:a', now: 1 });
    expect(mockPlaySound).toHaveBeenCalledTimes(2);
  });

  it('a cue with no timing of its own still gets a floor window', () => {
    expect(cueWindowMs('press')).toBe(duration.press);
    expect(cueWindowMs('death')).toBeGreaterThanOrEqual(duration.press);
    for (const e of EVENTS) expect(cueWindowMs(e)).toBeGreaterThan(0);
  });

  it('the window is the table duration, not the Reduce Motion one', () => {
    cue('moneyIn', { reduceMotion: true, now: 0 });
    expect(planCue('moneyIn', { reduceMotion: true, now: 10 }).skipped).toBe('dedupe');
  });
});

describe('money thresholds', () => {
  it('moneyIn below 1% of net worth fires nothing (delta chip only)', () => {
    const amount = 100;
    const plan = planCue('moneyIn', { amount, netWorth: amount / (MONEY_IN_SOUND_SHARE * 0.5), now: 0 }, NONE);
    expect(plan).toMatchObject({ haptic: null, sound: null, skipped: 'threshold' });
  });

  it('moneyIn at exactly 1% of net worth plays the money sound', () => {
    const plan = planCue('moneyIn', { amount: 100, netWorth: 100 / MONEY_IN_SOUND_SHARE, now: 0 }, NONE);
    expect(plan.sound).toBe('money');
  });

  it('moneyOut below 5% of cash fires nothing; at 5% it is large', () => {
    expect(planCue('moneyOut', { amount: 4, cash: 100, now: 0 }, NONE).skipped).toBe('threshold');
    expect(planCue('moneyOut', { amount: 100 * MONEY_OUT_LARGE_SHARE, cash: 100, now: 0 }, NONE).haptic).toBe('medium');
  });

  it('a zero or underwater base makes any positive amount count', () => {
    expect(planCue('moneyIn', { amount: 5, netWorth: 0, now: 0 }, NONE).sound).toBe('money');
    expect(planCue('moneyIn', { amount: 5, netWorth: -1000, now: 0 }, NONE).sound).toBe('money');
  });

  it('no base: the caller asserts the event and the cue fires in full', () => {
    expect(planCue('moneyIn', { amount: 5, now: 0 }, NONE).sound).toBe('money');
  });

  it("initiated: 'player' keeps the haptic below the threshold and drops only the sound", () => {
    const plan = planCue('moneyIn', { amount: 1, netWorth: 1_000_000, initiated: 'player', now: 0 }, NONE);
    expect(plan).toMatchObject({ haptic: 'success', sound: null, skipped: null, soundSkipped: 'threshold' });
    // The same small amount without the flag (passive money) stays fully silent.
    expect(planCue('moneyIn', { amount: 1, netWorth: 1_000_000, now: 0 }, NONE)).toMatchObject({
      haptic: null,
      sound: null,
      skipped: 'threshold',
    });
  });

  it("initiated: 'player' at or above the threshold plays both halves", () => {
    const plan = planCue('moneyIn', { amount: 100, netWorth: 100 / MONEY_IN_SOUND_SHARE, initiated: 'player', now: 0 }, NONE);
    expect(plan).toMatchObject({ haptic: 'success', sound: 'money', soundSkipped: null });
  });

  it("initiated: 'player' still respects the player's haptics switch", () => {
    const plan = planCue('moneyIn', { amount: 1, netWorth: 1_000_000, initiated: 'player', hapticsEnabled: false, now: 0 }, NONE);
    expect(plan.haptic).toBeNull();
  });

  it("initiated: 'player' moneyOut below 5% of cash still gets its haptic", () => {
    const plan = planCue('moneyOut', { amount: 1, cash: 100, initiated: 'player', now: 0 }, NONE);
    expect(plan).toMatchObject({ haptic: 'medium', skipped: null });
  });

  it('a player-initiated small amount fires the haptic and arms the window', () => {
    cue('moneyIn', { amount: 1, netWorth: 1_000_000, initiated: 'player', key: 'sale', now: 0 });
    cue('moneyIn', { amount: 1, netWorth: 1_000_000, initiated: 'player', key: 'sale', now: 1 });
    expect(mockHaptic.success).toHaveBeenCalledTimes(1);
    expect(mockPlaySound).not.toHaveBeenCalled();
  });

  it('recurring money needs RECURRING_MONEY_SOUND_SHARE for the sound; the haptic keeps 1%', () => {
    const netWorth = 10_000;
    expect(RECURRING_MONEY_SOUND_SHARE).toBeGreaterThan(MONEY_IN_SOUND_SHARE);
    // 2%: haptic yes, sound no.
    expect(planCue('moneyIn', { amount: netWorth * 0.02, netWorth, recurring: true, now: 0 }, NONE)).toMatchObject({
      haptic: 'success',
      sound: null,
      soundSkipped: 'threshold',
    });
    // At the recurring share: both.
    expect(
      planCue('moneyIn', { amount: netWorth * RECURRING_MONEY_SOUND_SHARE, netWorth, recurring: true, now: 0 }, NONE),
    ).toMatchObject({ haptic: 'success', sound: 'money', soundSkipped: null });
    // Under 1%: nothing (passive money, the table rule).
    expect(planCue('moneyIn', { amount: netWorth * 0.005, netWorth, recurring: true, now: 0 }, NONE)).toMatchObject({
      haptic: null,
      sound: null,
      skipped: 'threshold',
    });
    // Without the flag the same 2% plays the sound (the table's 1% rule).
    expect(planCue('moneyIn', { amount: netWorth * 0.02, netWorth, now: 0 }, NONE).sound).toBe('money');
  });

  it('recurring with an underwater base still counts any positive amount', () => {
    expect(planCue('moneyIn', { amount: 5, netWorth: 0, recurring: true, now: 0 }, NONE).sound).toBe('money');
  });

  it('a threshold skip does not arm the window for the large amount after it', () => {
    cue('moneyIn', { amount: 1, netWorth: 1_000_000, now: 0 });
    cue('moneyIn', { amount: 50_000, netWorth: 1_000_000, now: 1 });
    expect(mockPlaySound).toHaveBeenCalledTimes(1);
    expect(mockPlaySound).toHaveBeenCalledWith('money');
  });
});

describe('cue() never throws', () => {
  it('a device module failing does not break the action it decorates', () => {
    mockHaptic.success.mockImplementationOnce(() => {
      throw new Error('no taptic engine');
    });
    mockPlaySound.mockImplementationOnce(() => Promise.reject(new Error('no audio')));
    expect(() => cue('purchase', { now: 0 })).not.toThrow();
  });
});
