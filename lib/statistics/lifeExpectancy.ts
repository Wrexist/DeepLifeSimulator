import type { GameState } from '@/contexts/game/types';
import { ADULTHOOD_AGE, BASE_LIFE_EXPECTANCY } from '@/lib/config/gameConstants';
import { getDiseaseTemplate } from '@/lib/diseases/diseaseDefinitions';

/**
 * Calculate life expectancy based on health, happiness, and lifestyle
 */
export interface LifeExpectancyResult {
  baseAge: number;
  healthModifier: number;
  happinessModifier: number;
  lifestyleModifier: number;
  totalLifeExpectancy: number;
  yearsRemaining: number;
  recommendations: string[];
}

/**
 * Calculate life expectancy
 */
export function calculateLifeExpectancy(state: GameState): LifeExpectancyResult {
  const baseAge = BASE_LIFE_EXPECTANCY;
  // BUGFIX: `||` treats health/happiness 0 as falsy and falls back to 100,
  // making a dying player look perfectly healthy in the life-expectancy UI.
  const health = state.stats?.health ?? 100;
  const happiness = state.stats?.happiness ?? 100;
  const fitness = state.stats?.fitness ?? 0;
  const age = state.date?.age ?? ADULTHOOD_AGE;
  
  // Health modifier: ±0.5 years per health point above/below 50
  const healthModifier = (health - 50) * 0.5;
  
  // Happiness modifier: ±0.3 years per happiness point above/below 50
  const happinessModifier = (happiness - 50) * 0.3;
  
  // Lifestyle factors
  let lifestyleModifier = 0;
  
  // Fitness bonus
  if (fitness >= 80) {
    lifestyleModifier += 5; // Very fit
  } else if (fitness >= 60) {
    lifestyleModifier += 3; // Fit
  } else if (fitness < 30) {
    lifestyleModifier -= 3; // Unfit
  }
  
  // Check for negative lifestyle factors (would need to track these)
  // For now, use health/happiness as proxies
  
  const totalLifeExpectancy = baseAge + healthModifier + happinessModifier + lifestyleModifier;
  const yearsRemaining = Math.max(0, totalLifeExpectancy - age);
  
  // Generate recommendations
  const recommendations: string[] = [];
  if (health < 70) {
    recommendations.push('Improve your health to increase life expectancy');
  }
  if (happiness < 70) {
    recommendations.push('Increase happiness for a longer, healthier life');
  }
  if (fitness < 50) {
    recommendations.push('Regular exercise can add years to your life');
  }
  if (health >= 90 && happiness >= 90 && fitness >= 80) {
    recommendations.push('Excellent lifestyle! Keep it up for maximum longevity');
  }
  
  return {
    baseAge,
    healthModifier,
    happinessModifier,
    lifestyleModifier,
    totalLifeExpectancy: Math.round(totalLifeExpectancy),
    yearsRemaining: Math.round(yearsRemaining),
    recommendations,
  };
}

/** The earliest the old-age ramp can start — neglect shortens, never a cliff. */
export const LONGEVITY_PIVOT_MIN = 72;
/** The latest it can be pushed — a cared-for life buys real extra years. */
export const LONGEVITY_PIVOT_MAX = 92;

/**
 * The raw expectancy model's real range: 0/0/unfit is 80 - 25 - 15 - 3 = 37,
 * 100/100/very fit is 80 + 25 + 15 + 5 = 125.
 */

/** Pivot years taken off per active CHRONIC illness (diabetes, heart disease, ...). */
export const CHRONIC_DISEASE_PIVOT_YEARS = 2;
/** At most this many chronic illnesses count, so a sick life keeps a gradient. */
const CHRONIC_DISEASE_PIVOT_MAX_COUNTED = 3;

/** Active chronic illnesses on the state, by the disease catalogue's own flag. */
export function activeChronicDiseaseCount(state: Pick<GameState, 'diseases'> | null | undefined): number {
  const list = state?.diseases;
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const d of list) {
    if (d && typeof d.id === 'string' && getDiseaseTemplate(d.id)?.chronic === true) n += 1;
  }
  return n;
}

/**
 * Raw expectancy -> pivot: the historical clamp to [72, 92], unchanged.
 *
 * Compressing the saturated top (so fitness separates healthy lives) was
 * measured in swarm pass 2 and NOT shipped: any mapping that keeps the 92
 * ceiling moves every life with raw 86-125 earlier, by up to ~5 years at raw
 * ~92. That is a lifespan nerf for ordinary players and is left to the owner.
 */
export function pivotFromExpectancy(raw: number): number {
  return Math.max(LONGEVITY_PIVOT_MIN, Math.min(LONGEVITY_PIVOT_MAX, raw));
}

/**
 * The age at which the old-age death ramp begins for THIS life.
 *
 * ## Why this exists (2026-08-24 owner-approved balance pass)
 *
 * For its whole life this module was DISPLAY-ONLY: `calculateLifeExpectancy`
 * fed one readout in StatisticsApp while actual old-age death was a pure
 * function of `age - 80` — a player at 1 health lived exactly as long as one
 * at 100, so the wellbeing stats had no long-horizon consequence at all.
 *
 * The death roll now ramps from this pivot instead of the fixed 80. The raw
 * expectancy spans 37..125 (health ±25y, happiness ±15y, fitness +5/-3), far
 * too wide to plug in raw, so it is squeezed into [72, 92]:
 *   - the floor keeps neglect a GRADIENT, not a punishment cliff (at most
 *     eight years earlier than the old fixed ramp — §27 of the design brief),
 *   - the ceiling keeps a perfect life mortal (the immortality unlocks remain
 *     the only way out of the roll).
 *
 * ## Mapped, not clamped (LATE-13, swarm pass 2, 2026-12-09)
 *
 * It used to CLAMP the raw value. Ordinary play sits at health ~95-100 and
 * happiness ~90-98, a raw expectancy of 110-125, so the clamp bound for
 * almost every life: measured on the real tick, the pivot read 92 at every
 * sample of a 60->74 run with fitness 0-2 and 13 years of diabetes and high
 * blood pressure. Unfit (-3) and very fit (+5) both clamped to 92, so fitness
 * bought nothing and chronic illness cost nothing. The clamp is kept (see
 * `pivotFromExpectancy`), and every active chronic illness now takes
 * `CHRONIC_DISEASE_PIVOT_YEARS` off AFTER it (up to three), so a sick life
 * loses years while no healthy life changes. Fitness at the ceiling still buys
 * nothing; that is an owner decision.
 * The ramp's quadratic slope is unchanged, so at pivot+N the odds are exactly
 * what they used to be at 80+N. Guarded: a throwing expectancy model returns
 * the historical 80, never a crash inside the week loop.
 */
export function longevityPivot(state: GameState): number {
  try {
    const expectancy = calculateLifeExpectancy(state).totalLifeExpectancy;
    if (!Number.isFinite(expectancy)) return 80;
    const chronic = Math.min(CHRONIC_DISEASE_PIVOT_MAX_COUNTED, activeChronicDiseaseCount(state));
    const pivot = pivotFromExpectancy(expectancy) - chronic * CHRONIC_DISEASE_PIVOT_YEARS;
    return Math.max(LONGEVITY_PIVOT_MIN, Math.min(LONGEVITY_PIVOT_MAX, pivot));
  } catch {
    return 80;
  }
}

export type LongevityDriver = 'helps' | 'hurts' | 'neutral';

export interface OldAgeOutlook {
  /** The age the old-age death roll starts at: exactly `longevityPivot`. */
  startsAt: number;
  /** Whole years from the current age until then (0 once reached). */
  yearsUntil: number;
  /** Years the active chronic illnesses take off (counted up to three). */
  chronicYears: number;
  health: LongevityDriver;
  mood: LongevityDriver;
  fitness: LongevityDriver;
}

const driverOf = (modifier: number): LongevityDriver =>
  !Number.isFinite(modifier) || modifier === 0 ? 'neutral' : modifier > 0 ? 'helps' : 'hurts';

/**
 * What the Statistics app shows for longevity. It reads the SAME pivot the
 * death roll uses, never the raw expectancy: the raw model spans 37-125, so a
 * healthy life read "125y" while the roll started at 92 at the latest. The
 * raw per-stat modifiers are on that unused scale, so the screen gets their
 * direction only, and the one exact cost (chronic illness, in pivot years).
 */
export function oldAgeOutlook(state: GameState): OldAgeOutlook {
  const startsAt = Math.round(longevityPivot(state));
  const age = typeof state.date?.age === 'number' && Number.isFinite(state.date.age) ? state.date.age : ADULTHOOD_AGE;
  let raw: LifeExpectancyResult | null = null;
  try {
    raw = calculateLifeExpectancy(state);
  } catch {
    raw = null;
  }
  return {
    startsAt,
    yearsUntil: Math.max(0, Math.floor(startsAt - age)),
    chronicYears: Math.min(CHRONIC_DISEASE_PIVOT_MAX_COUNTED, activeChronicDiseaseCount(state)) * CHRONIC_DISEASE_PIVOT_YEARS,
    health: driverOf(raw?.healthModifier ?? 0),
    mood: driverOf(raw?.happinessModifier ?? 0),
    fitness: driverOf(raw?.lifestyleModifier ?? 0),
  };
}
