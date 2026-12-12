/**
 * The company HQ (S3 A8): which baked business interior a company stands in,
 * and whether its working lights are on.
 *
 * One rule, read by the dashboard pager, the company page and the founding
 * moment, so the three can never disagree about a company's HQ:
 *
 *   - art: the studio-night interior for the company's industry. All five
 *     industries have one now (the factory shipped in e415eaf).
 *   - lit: the company out-earned its payroll. Its contribution to the weekly
 *     paycheck (`companyWeeklyIncomeFor`, the tick's own per-company figure)
 *     against everything its people cost per week (`companyWeeklyPayroll`, the
 *     SAME figure the tick charges). Lit when profitable, dim when it lost
 *     money: the state is diegetic and the number under it confirms it.
 *
 * Presentation only: nothing here changes what a company earns or costs.
 */
import type { ImageSourcePropType } from 'react-native';
import type { Company, GameState, HustleIndustry } from '@/contexts/game/types';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent } from '@/lib/config/theme';
import { companyWeeklyIncomeFor, companyCountEfficiency } from '@/lib/economy/passiveIncome';
import { companyWeeklyPayroll } from '@/lib/business/hustleTick';

/** The baked business interior per industry (`business(type)` in the bake). */
export const HQ_ART = {
  ai: 'businessAi',
  bank: 'businessBank',
  realestate: 'businessRealestate',
  restaurant: 'businessRestaurant',
  factory: 'businessFactory',
} as const satisfies Record<HustleIndustry, keyof typeof studioNightArt>;

export type HqArtKey = (typeof HQ_ART)[keyof typeof HQ_ART];

/**
 * The parts that mean "the business is open", each in its own LIGHT colour
 * (a lit mask keeps its natural light; the identity hue is the pool's alone):
 * windows and lamps warm, screens and LEDs the screen's blue.
 */
export const HQ_LIGHT_HUE: Readonly<Record<string, string>> = {
  window: accent.warning,
  lamp: accent.warning,
  screen: accent.brand,
  led: accent.brand,
};

/** The HQ art key for an industry, or undefined for an unknown type. */
export function hqArtFor(type: string | undefined): HqArtKey | undefined {
  return type && type in HQ_ART ? HQ_ART[type as HustleIndustry] : undefined;
}

/** The base image of an industry's HQ. */
export function hqSource(artKey: HqArtKey): ImageSourcePropType {
  return studioNightArt[artKey].base;
}

/** Every working light the bake has (window, screen, lamp, LED), all on or all off. */
export function hqStageParts(artKey: HqArtKey, lit: boolean): GlowMaskPart[] {
  const masks = studioNightArt[artKey].masks as Record<string, ImageSourcePropType>;
  return Object.keys(HQ_LIGHT_HUE)
    .filter((part) => masks[part])
    .map((part) => ({ part, source: masks[part], active: lit, hue: HQ_LIGHT_HUE[part] }));
}

/** Lit iff the company out-earns its payroll. Pure. */
export function hqIsLit(weekly: number, payroll: number): boolean {
  return Number.isFinite(weekly) && Number.isFinite(payroll) && weekly > payroll;
}

export interface CompanyHq {
  artKey: HqArtKey | undefined;
  /** The company's contribution to the weekly paycheck. */
  weekly: number;
  /** General staff + named hires, per week. */
  payroll: number;
  lit: boolean;
}

/** A company's HQ state from the live game state. */
export function companyHq(state: GameState, company: Company): CompanyHq {
  const namedHires = state.hustleApp?.companies?.[company.id]?.hiringPipeline?.namedHires ?? [];
  // The paycheck applies the portfolio efficiency (0.9/0.8/0.7 from four
  // companies up), so the lit rule reads the same effective amount (Codex, #300).
  const efficiency = companyCountEfficiency(Array.isArray(state.companies) ? state.companies.length : 0);
  const weekly = companyWeeklyIncomeFor(state, company, efficiency);
  const payroll = companyWeeklyPayroll(company, namedHires).total;
  return { artKey: hqArtFor(company.type), weekly, payroll, lit: hqIsLit(weekly, payroll) };
}
