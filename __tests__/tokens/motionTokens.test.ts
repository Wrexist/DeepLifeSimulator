/**
 * Pins `lib/config/motion.ts` against `tasks/immersive/audit/SYSTEM.md`
 * §3.6-§3.8, and proves the deprecated `animation.*` aliases in `theme.ts`
 * still resolve to their old values.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  animation,
  animationSuccessor,
  cues,
  duration,
  easing,
  easingCurves,
  motion,
  nextWeek,
  spring,
  MONEY_IN_SOUND_SHARE,
  MONEY_OUT_LARGE_SHARE,
  PRESS_SCALE,
  REFUSE_SHAKE,
} from '@/lib/config/theme';
import { MOTES, RECURRING_MONEY_SOUND_SHARE, type CueEvent } from '@/lib/config/motion';
import { RECURRING_MONEY_SOUND_SHARE as CUE_RECURRING_SHARE } from '@/utils/cue';

describe('durations, easings, springs (SYSTEM §3.6)', () => {
  it('pins the duration scale', () => {
    expect(duration).toEqual({
      instant: 0,
      press: 120,
      fast: 180,
      base: 260,
      reveal: 400,
      celebrate: 700,
      ambientCycle: 3600,
    });
  });

  it('pins the bezier curves', () => {
    expect(easingCurves.standard).toEqual([0.2, 0, 0, 1]);
    expect(easingCurves.emphasized).toEqual([0.16, 1, 0.3, 1]);
    expect(easingCurves.exit).toEqual([0.4, 0, 1, 1]);
    for (const key of ['standard', 'emphasized', 'exit', 'ambient'] as const) {
      expect(typeof easing[key]).toBe('function');
    }
  });

  it('springs: snappy and gentle only (bouncy retired)', () => {
    expect(spring).toEqual({
      snappy: { damping: 20, stiffness: 300 },
      gentle: { damping: 15, stiffness: 150 },
    });
  });

  it('the motion namespace carries the same objects', () => {
    expect(motion.duration).toBe(duration);
    expect(motion.cues).toBe(cues);
    expect(motion.nextWeek).toBe(nextWeek);
  });
});

describe('deprecated animation.* aliases', () => {
  it('keep their old values so nothing on screen moves', () => {
    expect(animation.micro).toBe(100);
    expect(animation.fast).toBe(150);
    expect(animation.normal).toBe(300);
    expect(animation.slow).toBe(500);
    expect(animation.spring.bouncy).toEqual({ damping: 10, stiffness: 200 });
  });

  it('springs are the new tokens, not copies', () => {
    expect(animation.spring.snappy).toBe(spring.snappy);
    expect(animation.spring.gentle).toBe(spring.gentle);
  });

  it('name a successor on the new scale', () => {
    expect(animationSuccessor).toEqual({
      micro: duration.press,
      fast: duration.fast,
      normal: duration.base,
      slow: duration.reveal,
    });
  });
});

describe('feedback cue map (SYSTEM §3.7)', () => {
  const expected: Record<CueEvent, [string | null, string | null]> = {
    press: [null, null],
    select: ['selection', null],
    confirm: ['light', 'button_click'],
    refuse: ['warning', 'error'],
    weekAdvance: ['light', 'week'],
    moneyIn: ['success', 'money'],
    moneyOut: ['medium', null],
    purchase: ['success', 'success'],
    levelUp: ['success', 'level_up'],
    match: ['success', 'success'],
    warning: ['warning', 'notification'],
    failure: ['error', 'error'],
    death: ['heavy', null],
    prestige: ['heavy', 'level_up'],
    tick: ['light', null],
    commit: ['medium', null],
    success: ['success', null],
    caution: ['warning', null],
    landmark: ['heavy', null],
  };

  it('pins haptic + sound for every event, and has no others', () => {
    expect(Object.keys(cues).sort()).toEqual(Object.keys(expected).sort());
    for (const [event, [haptic, sound]] of Object.entries(expected)) {
      expect({ event, haptic: cues[event as CueEvent].haptic, sound: cues[event as CueEvent].sound }).toEqual({
        event,
        haptic,
        sound,
      });
    }
  });

  it('every motion duration is a real token', () => {
    for (const spec of Object.values(cues)) {
      if (spec.duration !== null) expect(duration).toHaveProperty(spec.duration);
    }
    expect(cues.press.duration).toBe('press');
    expect(cues.select.duration).toBe('fast');
    expect(cues.failure.duration).toBe('base');
    expect(cues.moneyOut.duration).toBe('reveal');
  });

  it('pins the thresholds and the shake', () => {
    expect(MONEY_IN_SOUND_SHARE).toBe(0.01);
    expect(MONEY_OUT_LARGE_SHARE).toBe(0.05);
    expect(PRESS_SCALE).toBe(0.97);
    expect(REFUSE_SHAKE).toEqual({ distance: 6, repeats: 2, totalMs: 240 });
  });

  it('the recurring-money threshold lives here, beside the others; utils/cue re-exports the same value', () => {
    expect(RECURRING_MONEY_SOUND_SHARE).toBe(0.05);
    expect(CUE_RECURRING_SHARE).toBe(RECURRING_MONEY_SOUND_SHARE);
    expect(cues.moneyIn.note).toContain('RECURRING_MONEY_SOUND_SHARE');
  });

  it('pins the moment motes (S2 M-kit: 12 particles, 900 ms)', () => {
    expect(MOTES).toEqual({ count: 12, durationMs: 900 });
  });

  it('every haptic and sound named exists in utils/haptics.ts and utils/soundManager.ts', () => {
    const root = path.resolve(__dirname, '../..');
    const haptics = fs.readFileSync(path.join(root, 'utils/haptics.ts'), 'utf8');
    const sounds = fs.readFileSync(path.join(root, 'utils/soundManager.ts'), 'utf8');
    for (const spec of Object.values(cues)) {
      if (spec.haptic) expect(haptics).toMatch(new RegExp(`\\n\\s*${spec.haptic}: \\(\\) =>`));
      if (spec.sound) expect(sounds).toMatch(new RegExp(`\\n\\s*${spec.sound}: require\\('@/assets/audio/`));
    }
  });
});

describe('Next Week timeline (SYSTEM §3.8)', () => {
  it('pins the sequence', () => {
    expect(nextWeek).toEqual({
      press: { cue: 'press', sweepWidth: 2 },
      vitals: { duration: 400, easing: 'emphasized' },
      cash: { duration: 700, countUpShare: 0.01 },
      toast: { duration: 180, easing: 'standard' },
      stageBreath: { from: 0.12, peak: 0.22, duration: 400 },
      land: { haptic: 'light', sound: 'week' },
    });
  });

  it('lands with the weekAdvance cue, not on press', () => {
    expect(nextWeek.land.haptic).toBe(cues.weekAdvance.haptic);
    expect(nextWeek.land.sound).toBe(cues.weekAdvance.sound);
    expect(cues.press.haptic).toBeNull();
  });
});
