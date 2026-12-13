/**
 * `cue(event)` - the runner for the feedback cue map (SYSTEM §3.7,
 * `cues` in `lib/config/motion.ts`).
 *
 * One call fires the event's haptic and sound and returns the motion spec the
 * calling component applies with the native driver. Call sites ask for the
 * EVENT (`cue('purchase')`), never for a haptic or a sound by name, so the
 * table stays the one place those pairings live.
 *
 * Presentation only. Never call this inside a `setGameState` updater or from
 * the weekly tick: it reads the wall clock (the de-dupe window) and plays
 * audio, and the tick must stay pure and deterministic. Fire it from an event
 * handler or an effect that observes COMMITTED state.
 *
 * Lives in `utils/` rather than `lib/` because it drives two device modules
 * (`utils/haptics.ts`, `utils/soundManager.ts`). It reads no game state: the
 * player's settings reach it through those modules' own enabled flags (set on
 * save load and by the settings toggles), and a caller may also pass them
 * explicitly. `hooks/useCue.ts` binds the OS Reduce Motion setting.
 *
 * Rules, in the order `planCue` applies them:
 *   1. De-dupe: the same cue (event + optional `key`) cannot fire twice inside
 *      its own window (`cueWindowMs`), so a double render or a double tap plays
 *      it once. A de-duped call still returns the motion spec, fires nothing.
 *   2. Threshold: `moneyIn` below `MONEY_IN_SOUND_SHARE` of net worth and
 *      `moneyOut` below `MONEY_OUT_LARGE_SHARE` of cash fire nothing (the
 *      table's "delta chip only"). A threshold-skip does NOT arm the de-dupe
 *      window, so a small amount never swallows a large one that follows.
 *      Two refinements: `initiated: 'player'` keeps the haptic below the
 *      threshold (a tap always gets its tactile confirmation; only the sound
 *      is dropped), and `recurring: true` (payday) needs
 *      `RECURRING_MONEY_SOUND_SHARE` for the sound, haptic on the table rule.
 *   3. Settings: `hapticsEnabled: false` / `soundEnabled: false` drop that half.
 *   4. Reduce Motion: the motion collapses to instant (duration 0, no spring,
 *      no shake, no timeline). Haptic and sound still fire - they are not
 *      motion, and the settings above are the player's switch for them.
 */
import {
  cues,
  duration as durationTokens,
  nextWeek,
  spring as springTokens,
  MONEY_IN_SOUND_SHARE,
  MONEY_OUT_LARGE_SHARE,
  PRESS_SCALE,
  RECURRING_MONEY_SOUND_SHARE,
  REFUSE_SHAKE,
  type CueEvent,
  type CueHaptic,
  type CueSound,
  type EasingToken,
} from '@/lib/config/motion';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';
import { logger } from '@/utils/logger';

export type { CueEvent } from '@/lib/config/motion';

export interface CueOptions {
  /** OS Reduce Motion. `useCue()` fills this in; default false. */
  reduceMotion?: boolean;
  /** Player's haptics switch. Omitted = defer to `utils/haptics.ts`'s own flag. */
  hapticsEnabled?: boolean;
  /** Player's sound switch. Omitted = defer to `soundManager`'s own flag. */
  soundEnabled?: boolean;
  /**
   * The money moved, for `moneyIn` / `moneyOut`. Absolute value is used.
   * Without it (or without its base) the threshold is not applied and the cue
   * fires in full - the caller is asserting the event is worth the cue.
   */
  amount?: number;
  /** `moneyIn` base: net worth BEFORE the money arrived. */
  netWorth?: number;
  /** `moneyOut` base: cash BEFORE the money left. */
  cash?: number;
  /**
   * Scopes the de-dupe window. Two different sources of the same event (two
   * separate sales) pass different keys; the same source re-rendering passes
   * the same one. Default: the event alone.
   */
  key?: string;
  /**
   * Who started the event. `'player'` (a tap: orb claim, item sale, vehicle
   * sale) always gets its tactile confirmation: below the money threshold the
   * SOUND is dropped and the haptic still fires. Omitted / `'system'` (payday,
   * any passive money) keeps the full threshold, haptic included.
   */
  initiated?: 'player' | 'system';
  /**
   * Set for money that arrives on a schedule (payday, every week). Its SOUND
   * then needs `RECURRING_MONEY_SOUND_SHARE` of the base instead of the table
   * threshold, so a routine week does not stack a jingle on every land; the
   * haptic keeps the table threshold.
   */
  recurring?: boolean;
  /** Clock override, for tests. */
  now?: number;
}

/** What the component animates. Every field is native-driver safe. */
export interface CueMotion {
  event: CueEvent;
  /** Milliseconds. 0 under Reduce Motion. */
  duration: number;
  easing: EasingToken;
  /** Set when the cue settles on a spring instead of a timing. */
  spring: { damping: number; stiffness: number } | null;
  /** `press`: the scale target. `null` under Reduce Motion. */
  scale: number | null;
  /** `refuse`: the shake. `null` under Reduce Motion. */
  shake: typeof REFUSE_SHAKE | null;
  /** `weekAdvance`: the Next Week timeline. `null` under Reduce Motion. */
  timeline: typeof nextWeek | null;
  /** True under Reduce Motion: jump to the final state, no animation. */
  instant: boolean;
  /** Always true: cues animate opacity/transform only. */
  useNativeDriver: true;
  /** The table's words for the motion, for the primitive that owns it. */
  description: string;
}

export interface CuePlan {
  motion: CueMotion;
  /** The haptic to fire, or null. */
  haptic: CueHaptic | null;
  /** The sound to play, or null. */
  sound: CueSound | null;
  /** Why nothing fires, for tests and logs. */
  skipped: 'dedupe' | 'threshold' | null;
  /** Why only the haptic fires (the sound was below its share), or null. */
  soundSkipped: 'threshold' | null;
}

/**
 * Recurring money (payday) plays its SOUND only at or above this share of net
 * worth. Early lives earn the table's 1% almost every week; at 5% the jingle
 * marks a week that actually moved the needle. The haptic keeps the 1% rule.
 * The value lives in `lib/config/motion.ts` beside the cue table's other
 * thresholds; re-exported here for the callers that already import it.
 */
export { RECURRING_MONEY_SOUND_SHARE };

/** Floor for any de-dupe window: a cue with no timing of its own. */
const MIN_WINDOW_MS = durationTokens.press;

/** Timings for the rows whose `duration` is null (the motion owns them). */
const OWN_TIMING_MS: Partial<Record<CueEvent, number>> = {
  refuse: REFUSE_SHAKE.totalMs,
  weekAdvance: nextWeek.cash.duration,
  death: durationTokens.celebrate,
  prestige: durationTokens.celebrate,
};

const EASING: Record<CueEvent, EasingToken> = {
  press: 'standard',
  select: 'standard',
  confirm: 'standard',
  refuse: 'standard',
  weekAdvance: 'emphasized',
  moneyIn: 'emphasized',
  moneyOut: 'emphasized',
  purchase: 'emphasized',
  levelUp: 'emphasized',
  match: 'emphasized',
  warning: 'standard',
  failure: 'standard',
  death: 'emphasized',
  prestige: 'emphasized',
  tick: 'standard',
  commit: 'standard',
  success: 'standard',
  caution: 'standard',
  landmark: 'emphasized',
};

/** The cue's own duration in ms, ignoring Reduce Motion. */
export function cueDurationMs(event: CueEvent): number {
  const token = cues[event].duration;
  return token ? durationTokens[token] : OWN_TIMING_MS[event] ?? 0;
}

/** How long the same cue is refused after it fired: its own duration, floored. */
export function cueWindowMs(event: CueEvent): number {
  return Math.max(MIN_WINDOW_MS, cueDurationMs(event));
}

function motionFor(event: CueEvent, reduceMotion: boolean): CueMotion {
  const instant = reduceMotion;
  return {
    event,
    duration: instant ? durationTokens.instant : cueDurationMs(event),
    easing: EASING[event],
    spring: !instant && event === 'confirm' ? springTokens.snappy : null,
    scale: !instant && event === 'press' ? PRESS_SCALE : null,
    shake: !instant && event === 'refuse' ? REFUSE_SHAKE : null,
    timeline: !instant && event === 'weekAdvance' ? nextWeek : null,
    instant,
    useNativeDriver: true,
    description: cues[event].motion,
  };
}

/** True when `amount` is below `share` of `base` (the money is "small"). */
function belowShare(amount: number, base: number | undefined, share: number): boolean {
  if (!Number.isFinite(amount) || base === undefined || !Number.isFinite(base)) return false;
  if (amount <= 0) return true;
  // A base at or below zero (net worth underwater, empty wallet) makes any
  // positive amount "large": the money matters more, not less.
  if (base <= 0) return false;
  return amount / base < share;
}

function moneyBase(event: CueEvent, opts: CueOptions): number | undefined {
  return event === 'moneyIn' ? opts.netWorth : opts.cash;
}

/** True when a money cue is below its table threshold (the "delta chip only" case). */
export function belowMoneyThreshold(event: CueEvent, opts: CueOptions): boolean {
  if (event !== 'moneyIn' && event !== 'moneyOut') return false;
  const share = event === 'moneyIn' ? MONEY_IN_SOUND_SHARE : MONEY_OUT_LARGE_SHARE;
  return belowShare(Math.abs(opts.amount ?? NaN), moneyBase(event, opts), share);
}

/**
 * True when a money cue's SOUND should be dropped: below the table threshold,
 * or, for `recurring` money, below `RECURRING_MONEY_SOUND_SHARE`.
 */
export function belowMoneySoundThreshold(event: CueEvent, opts: CueOptions): boolean {
  if (belowMoneyThreshold(event, opts)) return true;
  if (event !== 'moneyIn' && event !== 'moneyOut') return false;
  if (!opts.recurring) return false;
  return belowShare(Math.abs(opts.amount ?? NaN), moneyBase(event, opts), RECURRING_MONEY_SOUND_SHARE);
}

const lastFired = new Map<string, number>();
/** Keyed cues (one key per week, per sale) would otherwise accumulate. */
const MAX_HISTORY = 64;
const LONGEST_WINDOW_MS = Math.max(...(Object.keys(cues) as CueEvent[]).map(cueWindowMs));

function pruneHistory(now: number): void {
  for (const [key, at] of lastFired) {
    // A stamp in the future (device clock rewound) is stale too, or it would
    // silence that cue until real time caught up with the old clock.
    const elapsed = now - at;
    if (elapsed < 0 || elapsed >= LONGEST_WINDOW_MS) lastFired.delete(key);
  }
}

/**
 * Pure decision: what `cue()` would fire, given the de-dupe record `fired`.
 * Does not touch `fired`; `cue()` records the stamp after a real fire.
 */
export function planCue(
  event: CueEvent,
  opts: CueOptions = {},
  fired: ReadonlyMap<string, number> = lastFired,
): CuePlan {
  const motion = motionFor(event, opts.reduceMotion === true);
  const spec = cues[event];
  const now = opts.now ?? Date.now();
  const previous = fired.get(dedupeKey(event, opts));
  // elapsed < 0 means the device clock moved backwards: treat the old stamp as
  // expired. Players rewind clocks on purpose (Stage 4 review), and a negative
  // gap would otherwise refuse the cue, haptic and sound, until real time
  // passed the old stamp.
  const elapsed = previous === undefined ? Infinity : now - previous;
  if (elapsed >= 0 && elapsed < cueWindowMs(event)) {
    return { motion, haptic: null, sound: null, skipped: 'dedupe', soundSkipped: null };
  }
  // A tap the player made always gets its haptic; only passive money goes
  // fully silent below the table threshold.
  if (belowMoneyThreshold(event, opts) && opts.initiated !== 'player') {
    return { motion, haptic: null, sound: null, skipped: 'threshold', soundSkipped: null };
  }
  const soundSkipped = belowMoneySoundThreshold(event, opts) ? 'threshold' : null;
  return {
    motion,
    haptic: opts.hapticsEnabled === false ? null : spec.haptic,
    sound: opts.soundEnabled === false || soundSkipped ? null : spec.sound,
    skipped: null,
    soundSkipped,
  };
}

function dedupeKey(event: CueEvent, opts: CueOptions): string {
  return opts.key ? `${event}:${opts.key}` : event;
}

/**
 * Fire `event`'s haptic and sound and return its motion spec. See the module
 * doc for the rules. Never throws: feedback failing must not break the action
 * it decorates.
 */
export function cue(event: CueEvent, opts: CueOptions = {}): CueMotion {
  const plan = planCue(event, opts);
  if (plan.skipped) return plan.motion;
  const now = opts.now ?? Date.now();
  if (lastFired.size >= MAX_HISTORY) pruneHistory(now);
  lastFired.set(dedupeKey(event, opts), now);
  try {
    if (plan.haptic) haptic[plan.haptic]();
    if (plan.sound) {
      soundManager.playSound(plan.sound).catch((error: unknown) => {
        logger.debug('cue sound unavailable', { event, error });
      });
    }
  } catch (error) {
    logger.debug('cue feedback unavailable', { event, error });
  }
  return plan.motion;
}

/** Test seam: forget every de-dupe stamp. */
export function resetCueHistory(): void {
  lastFired.clear();
}
