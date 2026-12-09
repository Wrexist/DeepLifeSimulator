/**
 * Which vital is actually killing the character, and how long they have (PLAY-1).
 *
 * The tick ends a life after `ZERO_STAT_DEATH_WEEKS` consecutive weeks at 0
 * health or 0 happiness. The only surface that said so was the Health
 * screen's issue card; Home - the screen the player taps Next week on - showed
 * a dismissible "Health is low" tip and a "Get your health back up" goal while
 * HAPPINESS sat at 0 and ran out the clock, because both rankings hard-coded
 * health ahead of happiness regardless of which one was at zero.
 *
 * One rule here, read by the Home tip ladder, the NOW goals and the Health
 * issue card:
 *
 *   1. a vital at 0 is lethal and outranks everything; between two at 0, the
 *      one with fewer weeks left leads (ties: health, the order the tick
 *      judges them in);
 *   2. among vitals above 0, the lower one leads (ties: health).
 *
 * It also answers the earlier question - "is this life sliding toward 0, and is
 * having nowhere to live part of why?" - so Home can name the room the player
 * otherwise only learns about from the obituary. Pure; no numbers are changed.
 */
import { ZERO_STAT_DEATH_WEEKS } from '@/lib/config/gameConstants';
import { CRITICAL_VITAL } from '@/lib/config/hierarchy';
import { HOMELESS_PENALTY, RENTAL_TIERS } from '@/lib/realEstate/rentals';

export type LethalVitalStat = 'health' | 'happiness';

const finite = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/**
 * Weeks the player still has to lift a vital off 0 before the tick ends the
 * life. Same arithmetic the Health issue card has always shown: with the
 * counter at 2, the next week ending at 0 makes it 3 and the one after makes
 * it 4 = death, so the player has 2 weeks. Never below 1 - a counter at the
 * limit means the death popup is already up.
 */
export function weeksToRecover(zeroWeeks: number | undefined | null): number {
  return Math.max(1, ZERO_STAT_DEATH_WEEKS - Math.max(0, Math.floor(finite(zeroWeeks, 0))));
}

export interface VitalReadings {
  health: number | undefined;
  happiness: number | undefined;
  healthZeroWeeks?: number;
  happinessZeroWeeks?: number;
}

export interface UrgentVital {
  stat: LethalVitalStat;
  value: number;
  /** At 0: the life is on a countdown. */
  lethal: boolean;
  /** Weeks left to recover; only meaningful when `lethal`. */
  weeksLeft: number;
}

/**
 * The most urgent of health and happiness at or below `threshold`, or null.
 * The ranking described in the file header.
 */
export function mostUrgentVital(v: VitalReadings, threshold: number = CRITICAL_VITAL): UrgentVital | null {
  const read = (stat: LethalVitalStat, raw: number | undefined, zeroWeeks: number | undefined): UrgentVital | null => {
    const value = finite(raw, 100);
    if (value > threshold) return null;
    const lethal = value <= 0;
    return { stat, value, lethal, weeksLeft: lethal ? weeksToRecover(zeroWeeks) : ZERO_STAT_DEATH_WEEKS };
  };
  const health = read('health', v.health, v.healthZeroWeeks);
  const happiness = read('happiness', v.happiness, v.happinessZeroWeeks);
  if (!health) return happiness;
  if (!happiness) return health;
  if (health.lethal !== happiness.lethal) return health.lethal ? health : happiness;
  if (health.lethal) return happiness.weeksLeft < health.weeksLeft ? happiness : health;
  return happiness.value < health.value ? happiness : health;
}

/**
 * NOW-goal priority for a vital goal. A vital at 0 is above every other NOW
 * goal (arrears are 200), climbing with each zero week; above 0, both vitals
 * share one curve so the lower one leads (the old happiness curve started 30
 * points under health's, so health 16 beat happiness 0).
 */
export function vitalGoalPriority(value: number | undefined, zeroWeeks: number | undefined): number {
  const v = finite(value, 100);
  if (v <= 0) return 300 + 10 * Math.max(0, Math.floor(finite(zeroWeeks, 0)));
  return 120 + Math.max(0, 60 - v);
}

/** Whole weeks until `value` reaches 0 at `weeklyDrift`, or null if it is not falling. */
export function weeksUntilZero(value: number | undefined, weeklyDrift: number | undefined): number | null {
  const v = finite(value, 100);
  const d = finite(weeklyDrift, 0);
  if (d >= 0) return null;
  if (v <= 0) return 0;
  return Math.ceil(v / -d);
}

/** Show the housing warning when a vital is this many weeks or fewer from 0. */
export const HOUSING_WARNING_WEEKS = 8;

/** The cheapest room - the fix the warning names. */
export const CHEAPEST_ROOM = RENTAL_TIERS[0];

export interface HousingOutlook {
  homeless: boolean;
  /** Projected net weekly change (lib/economy/vitalDrift). */
  healthDrift: number;
  happinessDrift: number;
}

export interface HousingWarning {
  stat: LethalVitalStat;
  weeksToZero: number;
  /** What having nowhere to live costs this stat each week (positive number). */
  homelessCost: number;
}

/**
 * The early warning: no home, and a vital the no-home penalty drains is
 * projected to hit 0 within `HOUSING_WARNING_WEEKS`. The sooner one is named.
 * Null when housed, when nothing is falling, or when the slide is still far off.
 */
export function housingWarning(
  v: Pick<VitalReadings, 'health' | 'happiness'>,
  outlook: HousingOutlook | null | undefined,
): HousingWarning | null {
  if (!outlook?.homeless) return null;
  const candidates: HousingWarning[] = [];
  const add = (stat: LethalVitalStat, value: number | undefined, drift: number, cost: number) => {
    if (cost <= 0) return;
    const w = weeksUntilZero(value, drift);
    if (w === null || w > HOUSING_WARNING_WEEKS) return;
    candidates.push({ stat, weeksToZero: Math.max(1, w), homelessCost: cost });
  };
  add('happiness', v.happiness, outlook.happinessDrift, -HOMELESS_PENALTY.happiness);
  add('health', v.health, outlook.healthDrift, -HOMELESS_PENALTY.health);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.weeksToZero - b.weeksToZero || (a.stat === 'health' ? -1 : 1));
  return candidates[0];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Happiness is 0: 2 weeks to recover or this life ends." */
export function lethalVitalHeadline(stat: LethalVitalStat, weeksLeft: number): string {
  const name = stat === 'health' ? 'Health' : 'Happiness';
  return `${name} is 0: ${plural(weeksLeft, 'week')} to recover or this life ends.`;
}

/** One line naming the room, for any surface that knows the player is homeless. */
export function cheapestRoomLine(stat: LethalVitalStat): string {
  const cost = stat === 'health' ? -HOMELESS_PENALTY.health : -HOMELESS_PENALTY.happiness;
  return `No home costs ${cost} ${stat} a week; a ${CHEAPEST_ROOM.name} is $${CHEAPEST_ROOM.weeklyRent}/wk in Life → Market.`;
}
