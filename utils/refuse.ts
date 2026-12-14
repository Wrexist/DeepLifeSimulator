/**
 * `refuse` - the world says no in its own body (Immersive 2, IM1-02 / IM3-11).
 *
 * When a gate refuses an action, three things answer at once:
 *   1. the `refuse` cue (warning haptic + error sound, `utils/cue.ts`);
 *   2. the control the player pressed shakes (`REFUSE_SHAKE`: 6 pt, twice,
 *      240 ms, translateX on the native driver; Reduce Motion: no shake, the
 *      haptic still fires);
 *   3. when the refusal is for want of a vital, that HUD ring flashes once on
 *      `glow.critical` (`flashRing`, the press-to-preview channel).
 * The toast stays: it is the accessible reason.
 *
 * The shared path. There are about 75 refusal toasts across the app, raised
 * several modules away from the button that caused them. Rather than thread a
 * shake handle into every one, the pressable primitives (`Button`,
 * `DepthCard`, `MotionPressable`, anything using `useRefuseShake`) ARM
 * themselves as the refuse target for the duration of their press handler
 * (`runArmed`): armed just before `onPress` runs, disarmed in a microtask
 * after its synchronous part. A press-in that ends as a scroll or a cancel
 * never reaches `onPress`, so it never arms. The toast channel calls
 * `signalRefusal` when a toast reads as a refusal (`isRefusalMessage`). The
 * armed control shakes; otherwise only the cue and the ring answer. A target
 * is consumed by the shake, so one press can never shake twice.
 *
 * One refusal, one answer. A call site that signals directly (a HUD quick
 * action, Spark's rewind) usually also raises the refusal toast, which would
 * signal again. Signals inside `REFUSAL_COALESCE_MS` of the last one are the
 * same refusal: no second cue, no second shake, no second ring flash (the
 * later call may still flash the ring when the first named no vital).
 *
 * The rule the audit set (IM1-02 risk): a shake never runs on a success path.
 * The decision is the action's RESULT (the refusal toast, a `success: false`),
 * never a pre-check, so the gate -> grant rule (§4.4) is untouched: the refuse
 * runs after the updater has already returned `prev`.
 *
 * Presentation only. Never call this inside a `setGameState` updater or the
 * weekly tick (it reads the wall clock and plays a cue).
 */
import { Animated } from 'react-native';
import { REFUSE_SHAKE } from '@/lib/config/motion';
import { cue } from '@/utils/cue';
import { flashRing, type PreviewVital } from '@/utils/ringPreview';

/** A control that can shake. */
export interface RefuseTarget {
  shake: () => void;
}

/** Upper bound on how long an arm may stand (a backstop; `runArmed` disarms sooner). */
export const REFUSE_TARGET_WINDOW_MS = 1000;

/** Two signals this close together are one refusal (a direct signal plus its toast). */
export const REFUSAL_COALESCE_MS = 300;

let armed: { target: RefuseTarget; at: number } | null = null;
let lastSignal: { at: number; ringed: boolean } | null = null;

/** Arm `target` as the control a refusal should shake. Prefer `runArmed`. */
export function armRefuseTarget(target: RefuseTarget, now: number = Date.now()): void {
  armed = { target, at: now };
}

/** Called on unmount (and after a press), so a gone control is never asked to shake. */
export function disarmRefuseTarget(target: RefuseTarget): void {
  if (armed?.target === target) armed = null;
}

/**
 * Run a press handler with `target` armed: a refusal raised by the handler's
 * synchronous part (or a microtask it queued first) shakes this control; once
 * the handler is done the arm is dropped, so a later, unrelated refusal can
 * never shake it. Never swallows the handler's own throw.
 */
export function runArmed<T>(target: RefuseTarget, fn: () => T, now: number = Date.now()): T {
  armRefuseTarget(target, now);
  try {
    return fn();
  } finally {
    void Promise.resolve().then(() => disarmRefuseTarget(target));
  }
}

/**
 * The words a refusal is written in. Conservative on purpose: a false match
 * shakes a button that worked, which is worse than a missed one (the toast
 * still explains). Matches "Not enough ...", "Need $12 ...", "Too tired ...",
 * "You can't afford ...", "Insufficient ...", "Already fully rested",
 * "Not while you're inside", "Out of swipes".
 */
const REFUSAL_PATTERNS: readonly RegExp[] = [
  /\bnot enough\b/i,
  /\b(can'?t|cannot) afford\b/i,
  /\binsufficient\b/i,
  /\btoo (tired|sick|ill|weak|exhausted)\b/i,
  /^\s*(you )?need(s)? (\$|\d|more|at least|to have)/i,
  /\bdon'?t have enough\b/i,
  /^\s*already fully\b/i,
  /^\s*not while\b/i,
  /^\s*out of (swipes|energy|gems|super)/i,
];

export function isRefusalMessage(message: string | null | undefined): boolean {
  if (!message) return false;
  return REFUSAL_PATTERNS.some((re) => re.test(message));
}

/**
 * The player as the subject, at the start of the message: nothing ("Too
 * tired ...", "Not enough energy"), "You", "You're" or "You are". A refusal
 * about someone else ("Rex is too tired", "Your review is too weak") must not
 * flash the player's ring.
 */
const PLAYER_SUBJECT = String.raw`^\s*(?:you(?:'re|\u2019re| are)?\s+)?`;
const PLAYER_TOO = (words: string) => new RegExp(`${PLAYER_SUBJECT}too (?:${words})\\b`, 'i');
const PLAYER_LACKS = (vital: string) =>
  new RegExp(`${PLAYER_SUBJECT}(?:need|have no|don'?t have enough|not enough|low on|out of)\\b[^.]*\\b${vital}\\b`, 'i');

/**
 * The vital a refusal is for, if the message names one and the player is the
 * one lacking it. "Already fully rested" names energy but lacks nothing.
 * "Weak" is not read as health: it describes reviews and arguments as often
 * as bodies.
 */
export function lackingVitalFrom(message: string | null | undefined): PreviewVital | null {
  if (!message) return null;
  if (/^\s*already fully\b/i.test(message)) return null;
  if (PLAYER_TOO('tired|exhausted').test(message) || PLAYER_LACKS('energy').test(message)) return 'energy';
  if (PLAYER_TOO('sick|ill').test(message) || PLAYER_LACKS('health').test(message)) return 'health';
  if (PLAYER_LACKS('happiness').test(message)) return 'happiness';
  return null;
}

/**
 * Play the shake on `value` (a translateX). Reduce Motion: nothing moves.
 * Native driver only; ends at rest.
 */
export function runRefuseShake(value: Animated.Value, reducedMotion: boolean): void {
  value.stopAnimation();
  value.setValue(0);
  if (reducedMotion) return;
  const { distance, repeats, totalMs } = REFUSE_SHAKE;
  const steps: number[] = [];
  for (let i = 0; i < repeats; i += 1) steps.push(distance, -distance);
  steps.push(0);
  const each = Math.round(totalMs / steps.length);
  Animated.sequence(
    steps.map((toValue) => Animated.timing(value, { toValue, duration: each, useNativeDriver: true })),
  ).start();
}

export interface RefusalSignal {
  /** The vital the gate wanted. Default: read from `message`. */
  lacking?: PreviewVital | null;
  /** The refusal's words, for the vital and the de-dupe key. */
  message?: string;
  /** Scopes the cue's de-dupe window. */
  key?: string;
  /** Clock override, for tests. */
  now?: number;
}

/**
 * Fire the refusal: the cue, the ring, and the pressed control's shake. Never
 * throws. Returns true when a control shook.
 */
export function signalRefusal(signal: RefusalSignal = {}): boolean {
  const now = signal.now ?? Date.now();
  let shook = false;
  try {
    const vital = signal.lacking !== undefined ? signal.lacking : lackingVitalFrom(signal.message);
    const prior = lastSignal;
    if (prior && now - prior.at >= 0 && now - prior.at < REFUSAL_COALESCE_MS) {
      // The same refusal reaching us a second time (its toast): no second
      // cue or shake. The ring only if the first signal named no vital.
      if (vital && !prior.ringed) {
        flashRing(vital);
        prior.ringed = true;
      }
      return false;
    }
    lastSignal = { at: now, ringed: !!vital };
    if (vital) flashRing(vital);
    cue('refuse', { key: signal.key, now });
    const target = armed;
    armed = null;
    if (target && now - target.at >= 0 && now - target.at <= REFUSE_TARGET_WINDOW_MS) {
      target.target.shake();
      shook = true;
    }
  } catch {
    // Feedback must never break the refusal it decorates.
  }
  return shook;
}

/** Test seam. */
export function __resetRefuseForTests(): void {
  armed = null;
  lastSignal = null;
}
