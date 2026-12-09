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

// ---------------------------------------------------------------------------
// Home's contextual-tip ladder (moved here from components/ContextualTip so the
// rule is pure and readable from non-UI code without importing a component;
// review N5). The banner, its copy and the per-device dismissal record stay in
// the component.
// ---------------------------------------------------------------------------

export type ContextualTipType =
  | 'zero_health'
  | 'zero_happiness'
  | 'low_health'
  | 'low_happiness'
  | 'no_home'
  | 'low_energy'
  | 'low_money'
  | 'promotion_ready';

/**
 * A vital at 0 is a countdown to the end of the life (PLAY-1). Its tip cannot
 * be dismissed: closing it used to silence the only warning on Home for the
 * 12-week cooldown, three times longer than the character had left.
 */
export const LETHAL_TIPS: ReadonlySet<ContextualTipType> = new Set<ContextualTipType>(['zero_health', 'zero_happiness']);

/** The numbers a tip's copy needs beyond its type. */
export interface ContextualTipDetail {
  /** zero_*: weeks left before the zero-stat death. */
  weeksLeft?: number;
  /** no_home: weeks until the named stat reaches 0 at the current drift. */
  weeksToZero?: number;
  /** no_home: which stat the warning is about. */
  stat?: LethalVitalStat;
  /** zero_*: the character has nowhere to live, so the room is part of the fix. */
  homeless?: boolean;
}

/**
 * How long a dismissed tip stays dismissed, in game weeks.
 *
 * Dismissal used to be wiped on every week change, so a player sitting under $50
 * dismissed "Running low on cash?" and it returned on the very next Next Week -
 * forever. Tapping the X accomplished nothing, which is worse than having no X:
 * it teaches the player that the app ignores them. A tip whose condition is
 * still true is still worth re-raising eventually, so this is a cooldown rather
 * than a permanent mute.
 */
export const TIP_REDISPLAY_WEEKS = 12;

/** Pure cooldown rule, exported for tests. A stamp from the future (another life's counter) never suppresses. */
export function isTipSuppressed(dismissedAt: number | undefined, weeksLived: number): boolean {
  if (dismissedAt === undefined) return false;
  const delta = weeksLived - dismissedAt;
  return delta >= 0 && delta < TIP_REDISPLAY_WEEKS;
}

/** Everything the tip ladder reads, as plain values. */
export interface ContextualTipInput {
  health: number;
  happiness: number;
  energy: number;
  money: number;
  healthZeroWeeks?: number;
  happinessZeroWeeks?: number;
  homeless: boolean;
  promotionReady: boolean;
  /** Projected weekly drift; without it the early housing warning cannot fire. */
  outlook?: HousingOutlook | null;
}

export interface ContextualTipPick {
  type: ContextualTipType;
  detail?: ContextualTipDetail;
}

/**
 * The tip ladder, pure (PLAY-1). In order:
 *
 *  1. a vital at 0 - the zero-week countdown, never suppressed;
 *  2. a vital in the CRITICAL band (the shared line where the HUD turns red),
 *     the LOWER one first - it used to be health first regardless;
 *  3. no home while a vital is projected to reach 0 within a few weeks - the
 *     early warning that names the room;
 *  4. energy, cash, a promotion the Work tab will actually grant.
 */
export function pickContextualTip(
  input: ContextualTipInput,
  suppressed: (id: ContextualTipType) => boolean = () => false,
): ContextualTipPick | null {
  const readings = {
    health: input.health,
    happiness: input.happiness,
    healthZeroWeeks: input.healthZeroWeeks,
    happinessZeroWeeks: input.happinessZeroWeeks,
  };

  const urgent = mostUrgentVital(readings, 0);
  if (urgent?.lethal) {
    return {
      type: urgent.stat === 'health' ? 'zero_health' : 'zero_happiness',
      detail: { weeksLeft: urgent.weeksLeft, homeless: input.homeless },
    };
  }

  // Critical vitals, lower first; a dismissed one yields to the other.
  const critical = (['health', 'happiness'] as const)
    .map((stat) => ({ stat, value: stat === 'health' ? input.health : input.happiness }))
    .filter((v) => v.value <= CRITICAL_VITAL)
    .sort((a, b) => a.value - b.value || (a.stat === 'health' ? -1 : 1));
  for (const v of critical) {
    const id: ContextualTipType = v.stat === 'health' ? 'low_health' : 'low_happiness';
    if (!suppressed(id)) return { type: id };
  }

  const housing = input.homeless ? housingWarning(readings, input.outlook) : null;
  if (housing && !suppressed('no_home')) {
    return { type: 'no_home', detail: { stat: housing.stat, weeksToZero: housing.weeksToZero } };
  }

  if (input.energy <= CRITICAL_VITAL && !suppressed('low_energy')) return { type: 'low_energy' };
  if (input.money < 50 && !suppressed('low_money')) return { type: 'low_money' };
  if (input.promotionReady && !suppressed('promotion_ready')) return { type: 'promotion_ready' };
  return null;
}

/** Which vital a tip is about, if any. */
export function tipVital(type: ContextualTipType | null | undefined): TipVital | null {
  switch (type) {
    case 'zero_health':
    case 'low_health':
      return 'health';
    case 'zero_happiness':
    case 'low_happiness':
      return 'happiness';
    case 'low_energy':
      return 'energy';
    default:
      return null;
  }
}

export type TipVital = 'health' | 'happiness' | 'energy';

/**
 * The vital Home's contextual tip is warning about while Home is the focused
 * screen, else null. The tip host (`useContextualTip`) reports what it actually
 * renders; the weekly smart-notification toast reads it to stand down only
 * when the player can SEE the tip (VIS-25). Deriving that from state alone
 * also silenced the toast for a player on Work or in an app - the HUD advances
 * the week from every tab - who then got neither warning (review N5).
 *
 * The one piece of non-pure state in this file, kept here (a leaf with no UI
 * or singleton imports) so neither side has to import the other: the utility
 * does not pull a component module, and the component does not pull the
 * notification singleton.
 */
let homeTipVital: TipVital | null = null;

export function setHomeTipVitalOnScreen(vital: TipVital | null): void {
  homeTipVital = vital;
}

export function homeTipVitalOnScreen(): TipVital | null {
  return homeTipVital;
}
