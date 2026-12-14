import { Easing } from 'react-native';

/**
 * Motion tokens - durations, easings, springs, the feedback cue map and the
 * Next Week timeline.
 *
 * Spec: `tasks/immersive/audit/SYSTEM.md` §3.6-§3.8. Before this file the app
 * had 154 literal `duration:` values (43 distinct) and 10+ easing curves,
 * including three different "emphasized" beziers, with 11 references to the
 * old `animation.*` scale. Every new animation names a token from here.
 *
 * Engine constraint (SYSTEM §1.4): Reanimated is out since the iOS 26
 * TurboModule crash, so everything runs on RN `Animated` with the native
 * driver (opacity and transform only). The only JS-driven animations allowed
 * are `NumberHero` text and the HUD vitals (SYSTEM §5.4).
 *
 * Reduce Motion: every row has an `instant` path (`duration.instant`); loops
 * stop; count-ups jump; parallax is off.
 *
 * Imports nothing from `theme.ts` (theme re-exports this module).
 */

// ---------------------------------------------------------------------------
// §3.6 Durations, easings, springs
// ---------------------------------------------------------------------------

/** Milliseconds. */
export const duration = {
  /** The Reduce Motion target for every row. */
  instant: 0,
  /** Press feedback. Replaces the 100/140/150/160/180 press values. */
  press: 120,
  /** Small state changes, toast in. */
  fast: 180,
  /** Sheet, tab content, card reveal. */
  base: 260,
  /** The "watch it light up" tier: active-state glow, stage enter, number land. */
  reveal: 400,
  /** Count-ups, milestone entrances. */
  celebrate: 700,
  /** HALF-cycle of an idle drift/pulse loop (SceneCard's value). */
  ambientCycle: 3600,
} as const;

export type DurationToken = keyof typeof duration;

/**
 * The bezier control points behind each curve, kept as data so they can be
 * pinned by a test (an `Easing` function cannot be compared) and reused on
 * web/CSS if needed.
 */
export const easingCurves = {
  /** Ease-out for everything entering or changing. */
  standard: [0.2, 0, 0, 1] as const,
  /** Reveals and count-ups (the curve already used in three places). */
  emphasized: [0.16, 1, 0.3, 1] as const,
  /** Leaving. */
  exit: [0.4, 0, 1, 1] as const,
} as const;

export const easing = {
  standard: Easing.bezier(...easingCurves.standard),
  emphasized: Easing.bezier(...easingCurves.emphasized),
  exit: Easing.bezier(...easingCurves.exit),
  /** Idle loops. */
  ambient: Easing.inOut(Easing.sin),
} as const;

export type EasingToken = keyof typeof easing;

/**
 * Springs for `Animated.spring`. `bouncy` is retired (overshoot reads as a
 * toy); it survives only as the deprecated `animation.spring.bouncy` alias in
 * `theme.ts`.
 */
export const spring = {
  snappy: { damping: 20, stiffness: 300 },
  gentle: { damping: 15, stiffness: 150 },
} as const;

// ---------------------------------------------------------------------------
// §3.7 Feedback cue map
// ---------------------------------------------------------------------------

/** Intent names of `haptic` in `utils/haptics.ts`. */
export type CueHaptic = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'selection';

/** Cue ids in `utils/soundManager.ts`. */
export type CueSound = 'button_click' | 'success' | 'error' | 'notification' | 'money' | 'level_up' | 'week';

export type CueEvent =
  | 'press'
  | 'select'
  | 'confirm'
  | 'refuse'
  | 'weekAdvance'
  | 'moneyIn'
  | 'moneyOut'
  | 'purchase'
  | 'levelUp'
  | 'match'
  | 'warning'
  | 'failure'
  | 'death'
  | 'prestige'
  | 'tick'
  | 'commit'
  | 'success'
  | 'caution'
  | 'landmark';

export interface CueSpec {
  /** What moves, in words; the primitive that plays the cue owns the numbers. */
  motion: string;
  /** Duration token the motion runs on, or `null` when the motion owns its timing. */
  duration: DurationToken | null;
  haptic: CueHaptic | null;
  sound: CueSound | null;
  /** Threshold or once-per rule, where the event has one. */
  note?: string;
}

/**
 * ONE table decides motion + haptic + sound per event. Call sites ask for the
 * event (`cue('purchase')`), never for a haptic or sound by name. The `cue()`
 * runner over `haptics.ts` + `soundManager` is Stage 4; this is its data.
 */
export const cues: Record<CueEvent, CueSpec> = {
  press: {
    motion: 'scale 0.97',
    duration: 'press',
    haptic: null,
    sound: null,
    note: 'routine taps are silent (the MotionPressable rule)',
  },
  select: {
    motion: 'indicator slide',
    duration: 'fast',
    haptic: 'selection',
    sound: null,
    note: 'segment, chip, toggle',
  },
  confirm: {
    motion: 'button settle',
    duration: 'press',
    haptic: 'light',
    sound: 'button_click',
    note: 'primary action accepted',
  },
  refuse: {
    motion: 'shake 6 pt x2, 240 ms',
    duration: null,
    haptic: 'warning',
    sound: 'error',
    note: 'a gate said no (the TopStatsBar pattern)',
  },
  weekAdvance: {
    motion: 'the Next Week timeline (nextWeek)',
    duration: null,
    haptic: 'light',
    sound: 'week',
    note: 'haptic and sound fire once, when the numbers land',
  },
  moneyIn: {
    motion: 'NumberHero count-up',
    duration: 'celebrate',
    haptic: 'success',
    sound: 'money',
    note:
      'only at >= MONEY_IN_SOUND_SHARE of net worth; below it, no sound, delta chip only. ' +
      'Recurring income: sound only at >= RECURRING_MONEY_SOUND_SHARE',
  },
  moneyOut: {
    motion: 'count-down',
    duration: 'reveal',
    haptic: 'medium',
    sound: null,
    note: 'only for a purchase >= MONEY_OUT_LARGE_SHARE of cash',
  },
  purchase: {
    motion: 'asset HeroStage enter + glow.active',
    duration: 'reveal',
    haptic: 'success',
    sound: 'success',
    note: 'item acquired; replaces a plain gameAlert',
  },
  levelUp: {
    motion: 'MilestoneSheet',
    duration: 'celebrate',
    haptic: 'success',
    sound: 'level_up',
    note: 'promotion, skill, chapter',
  },
  match: {
    motion: 'faces slide in, one flame pulse (MatchBanner; no sheet)',
    duration: 'reveal',
    haptic: 'success',
    sound: 'success',
    note: 'Spark match: levelUp without the sheet (audit/S3.md A1)',
  },
  warning: {
    motion: 'glow.critical single pulse, no loop',
    duration: 'reveal',
    haptic: 'warning',
    sound: 'notification',
    note: 'vital low; once per crossing, not per week',
  },
  failure: {
    motion: 'sheet with no glow',
    duration: 'base',
    haptic: 'error',
    sound: 'error',
    note: 'fired, arrested, scam',
  },
  death: {
    motion: 'full-screen moment',
    duration: null,
    haptic: 'heavy',
    sound: null,
  },
  prestige: {
    motion: 'full-screen moment',
    duration: null,
    haptic: 'heavy',
    sound: 'level_up',
  },
  // Immersive 2 (IM1-03): the rows that used to be direct `haptic.*` calls.
  // Each keeps the haptic it had and adds no sound, so routing a call site
  // through the map changes nothing the player feels except the de-dupe and
  // the settings switches. None of them is for a routine tap: that is `press`.
  tick: {
    motion: 'none (the control already moved)',
    duration: 'fast',
    haptic: 'light',
    sound: null,
    note: 'a small thing the player did took effect: a like, a follow, a swipe committed, a drag crossing a line',
  },
  commit: {
    motion: 'none (the control already moved)',
    duration: 'fast',
    haptic: 'medium',
    sound: null,
    note: 'a weighty action sent: hire, launch, repost, go live',
  },
  success: {
    motion: 'none (the sheet or toast says what)',
    duration: 'fast',
    haptic: 'success',
    sound: null,
    note: 'an action worked; quieter than purchase or levelUp, no sound',
  },
  caution: {
    motion: 'none (the banner says what)',
    duration: 'fast',
    haptic: 'warning',
    sound: null,
    note: 'something needs attention that is not a vital: a scandal banner, a jealousy flag',
  },
  landmark: {
    motion: 'the moment sheet that carries it',
    duration: 'reveal',
    haptic: 'heavy',
    sound: null,
    note: 'a once-a-life step: a life begins, a wedding',
  },
};

/** `moneyIn` plays the `money` sound at or above this share of net worth. */
export const MONEY_IN_SOUND_SHARE = 0.01;
/**
 * RECURRING `moneyIn` (payday, dividends: `cue('moneyIn', { recurring: true })`)
 * plays its SOUND only at or above this share of net worth. The haptic keeps
 * the `MONEY_IN_SOUND_SHARE` rule, so a routine payday is felt, not heard
 * (owner decision, Stage 4; confirm after a playtest).
 */
export const RECURRING_MONEY_SOUND_SHARE = 0.05;
/** `moneyOut` is "large" (count-down + haptic) at or above this share of cash. */
export const MONEY_OUT_LARGE_SHARE = 0.05;

/**
 * The one rule for the purchase moment (audit/S3.md §1.3): a buy opens the
 * `AcquireSheet` when the CASH IT CHARGES now (the down payment on a financed
 * buy, not the sticker price) is at least `MONEY_OUT_LARGE_SHARE` of cash
 * before the buy. Same yardstick as the `moneyOut` cue. A zero or negative
 * charge never does; with no positive cash before, any real charge does.
 * Every app calls this, so "big" means one thing everywhere (Stage 7B review).
 */
export function purchaseGetsMoment(cashCharged: number, cashBefore: number): boolean {
  if (!Number.isFinite(cashCharged) || cashCharged <= 0) return false;
  if (!Number.isFinite(cashBefore) || cashBefore <= 0) return true;
  return cashCharged >= cashBefore * MONEY_OUT_LARGE_SHARE;
}
/**
 * How long to wait after closing one RN Modal before opening the next (the
 * purchase moment after a buy sheet or confirm). Swapping two modals in one
 * commit strands the closing layer on iOS and freezes the screen
 * (tasks/lessons.md 2026-09-25); jest's instant mocks never show it.
 */
export const MODAL_HANDOFF_MS = 450;
/** The `refuse` shake: distance in pt, repetitions, total ms. */
export const REFUSE_SHAKE = { distance: 6, repeats: 2, totalMs: 240 } as const;
/** The `press` scale target. */
export const PRESS_SCALE = 0.97;

/**
 * The opacity a plain Pressable dims to while held (Stage 10). The literal
 * sweep turned ~470 TouchableOpacity into Pressable; a button with no
 * activeOpacity used to dim to TouchableOpacity's default 0.2, which reads as
 * a near-blackout on a dark canvas once the fade is gone. One value, mild, the
 * way an iOS row highlights. Explicit per-button values stay where a button
 * chose its own.
 */
export const PRESSED_OPACITY = 0.7;

/**
 * The moment "motes" (audit/S2.md M-kit): the one-shot particle burst on a
 * once-a-life celebration. The whole burst, stagger included, is over by
 * `durationMs`; no loop. Passed to `ConfettiBurst` as its `duration`.
 */
export const MOTES = { count: 12, durationMs: 900 } as const;

// ---------------------------------------------------------------------------
// §3.8 Next Week, specified
// ---------------------------------------------------------------------------

/**
 * The Next Week sequence. The world reacts to time passing; the chrome does
 * not move. Input is never blocked, and a second tap skips the animation.
 *
 *   1. press     `press` cue; a 2 px progress sweep along the button's own
 *                border (not a spinner).
 *   2. vitals    HUD vitals ease to their new values over `reveal` on
 *                `emphasized`.
 *   3. cash      counts over `celebrate` when the change is >= 1% of cash,
 *                else the current pop. Reduce Motion: jump.
 *   4. toast     `WeekChangeToast` stays (it is the accessible summary), rides
 *                `glass.toast`, enters over `fast` on `standard`.
 *   5. stage     a visible `HeroStage` glow breathes ONCE over `reveal`
 *                (0.12 -> 0.22 -> 0.12).
 *   6. land      haptic `light` + sound `week`, once, when the numbers land -
 *                not on press.
 */
export const nextWeek = {
  press: {
    cue: 'press' as CueEvent,
    sweepWidth: 2,
  },
  vitals: {
    duration: duration.reveal,
    easing: 'emphasized' as EasingToken,
  },
  cash: {
    duration: duration.celebrate,
    /** Count up only when |change| >= this share of cash; else the pop. */
    countUpShare: 0.01,
  },
  toast: {
    duration: duration.fast,
    easing: 'standard' as EasingToken,
  },
  stageBreath: {
    from: 0.12,
    peak: 0.22,
    duration: duration.reveal,
  },
  land: {
    haptic: 'light' as CueHaptic,
    sound: 'week' as CueSound,
  },
} as const;

/** Everything above as one namespace, for `import { motion } from '@/lib/config/theme'`. */
export const motion = {
  duration,
  easing,
  easingCurves,
  spring,
  cues,
  nextWeek,
} as const;
