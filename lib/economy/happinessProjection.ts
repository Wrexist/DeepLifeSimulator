/**
 * Next week's happiness, projected the way the weekly tick applies it.
 *
 * The tick (GameActionsContext, Program 14) takes natural decay first, at full
 * strength (`happinessAfterDecay = max(0, current + decay)`), then lets every
 * other writer move the stat and scales the NET movement from that baseline
 * through `scaledHappinessGain` when it is a gain. A net loss is never scaled.
 *
 * The Happiness breakdown used to add the raw rows to the current value, so
 * above 55 it promised more than the tick delivered: at 80 with +15 of gains
 * and -2 of losses it said 93 where the tick gives about 90 (HOME-3). The curve
 * itself is not restated here; it is `scaledHappinessGain`.
 */
import { scaledHappinessGain } from '@/lib/economy/happinessGain';

const clamp0to100 = (v: number) => Math.max(0, Math.min(100, v));

/**
 * @param current  happiness now
 * @param decay    the week's natural decay (zero or negative)
 * @param otherNet the sum of every other weekly row (gains minus losses)
 */
export function projectWeeklyHappiness(current: number, decay: number, otherNet: number): number {
  const now = Number.isFinite(current) ? current : 0;
  const afterDecay = Math.max(0, now + (Number.isFinite(decay) ? Math.min(0, decay) : 0));
  const net = Number.isFinite(otherNet) ? otherNet : 0;
  return clamp0to100(afterDecay + (net > 0 ? scaledHappinessGain(afterDecay, net) : net));
}
