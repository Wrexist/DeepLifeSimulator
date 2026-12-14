/**
 * The cue a resolved choice earns (Immersive 2, IM1-08).
 *
 * An event or life-moment choice ticks (`select`) on press-in; when it
 * resolves, the COMMITTED result decides the second beat, never the choice's
 * text:
 *   - money in at or above the `moneyIn` threshold      -> `moneyIn`
 *   - money out at or above the `moneyOut` threshold    -> `moneyOut`
 *   - a bad outcome: the vitals fell by BAD_VITAL_DROP or
 *     more, or money left AND a vital fell              -> `failure`
 *   - anything else                                     -> `confirm`
 * Pure: snapshots in, an event and its options out. The caller fires it.
 */
import type { CueEvent, CueOptions } from '@/utils/cue';
import { belowMoneyThreshold } from '@/utils/cue';

export interface OutcomeSnapshot {
  money: number;
  health: number;
  happiness: number;
  energy: number;
  netWorth: number;
}

/** A choice that costs this many vital points in total reads as a bad outcome. */
export const BAD_VITAL_DROP = 10;

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function outcomeSnapshot(
  stats: { money?: number; health?: number; happiness?: number; energy?: number } | undefined,
  netWorth: number,
): OutcomeSnapshot {
  return {
    money: num(stats?.money),
    health: num(stats?.health),
    happiness: num(stats?.happiness),
    energy: num(stats?.energy),
    netWorth: num(netWorth),
  };
}

export function choiceOutcomeCue(
  before: OutcomeSnapshot,
  after: OutcomeSnapshot,
): { event: CueEvent; opts: CueOptions } {
  const money = after.money - before.money;
  const vitals = (after.health - before.health) + (after.happiness - before.happiness) + (after.energy - before.energy);
  if (money > 0) {
    const opts: CueOptions = { amount: money, netWorth: before.netWorth, initiated: 'player' };
    if (!belowMoneyThreshold('moneyIn', opts)) return { event: 'moneyIn', opts };
  }
  if (money < 0) {
    const opts: CueOptions = { amount: -money, cash: before.money, initiated: 'player' };
    if (!belowMoneyThreshold('moneyOut', opts)) return { event: 'moneyOut', opts };
  }
  if (vitals <= -BAD_VITAL_DROP || (money < 0 && vitals < 0)) return { event: 'failure', opts: {} };
  return { event: 'confirm', opts: {} };
}
