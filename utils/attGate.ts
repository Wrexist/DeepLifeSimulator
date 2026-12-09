/**
 * ATT decision gate.
 *
 * The App Tracking Transparency alert is a system prompt the player answers at
 * their own pace. Anything that depends on the answer (the ad SDK's
 * personalization choice, the UMP consent form that must not stack over the
 * alert) waits here for the in-flight request instead of racing it with a
 * short startup timeout.
 *
 * Kept free of native imports so a test that mocks `trackingTransparency`
 * still gets a real, empty gate: with no request in flight every wait returns
 * at once.
 */

/**
 * How long a dependant waits for an ATT request that never settles. A real
 * player answers well inside this; it exists only for a native promise that
 * never resolves, so ads are not lost for the whole session.
 */
export const ATT_PROMPT_SAFETY_TIMEOUT_MS = 60_000;

export type AttWaitOutcome = 'none' | 'resolved' | 'timed-out';

let pending: { promise: Promise<boolean>; startedAt: number } | null = null;

/** Register an in-flight ATT request. Returns the same promise. */
export function trackAttRequest(promise: Promise<boolean>): Promise<boolean> {
  const entry = { promise, startedAt: Date.now() };
  pending = entry;
  const clear = () => {
    if (pending === entry) pending = null;
  };
  promise.then(clear, clear);
  return promise;
}

/** The ATT request still waiting for the player, if any. */
export function getPendingAttRequest(): Promise<boolean> | null {
  return pending?.promise ?? null;
}

/**
 * Wait until the in-flight ATT request settles, or until the safety timeout
 * (counted from when the request started) runs out. Never rejects.
 */
export function waitForAttDecision(
  timeoutMs: number = ATT_PROMPT_SAFETY_TIMEOUT_MS,
): Promise<AttWaitOutcome> {
  const entry = pending;
  if (!entry) return Promise.resolve('none');
  const remaining = Math.max(0, timeoutMs - (Date.now() - entry.startedAt));
  return new Promise<AttWaitOutcome>((resolve) => {
    const timer = setTimeout(() => resolve('timed-out'), remaining);
    const settle = () => {
      clearTimeout(timer);
      resolve('resolved');
    };
    entry.promise.then(settle, settle);
  });
}

/** Test-only: forget any in-flight request. */
export function __resetAttGateForTests(): void {
  pending = null;
}
