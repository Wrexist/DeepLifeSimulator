/**
 * The DeepLife+ paywall's number heroes (immersive Stage 9, S2 G2).
 *
 * Three benefits are numbers, so the paywall shows them as numbers: the
 * career-income boost, the daily gem drop and the ad count. Every figure is
 * read from the constant the game itself applies (never restated here), and
 * every label is the benefit's own title from `DEEP_LIFE_PLUS_BENEFITS`, so
 * the screen cannot promise a number the game does not grant.
 */
import {
  DEEP_LIFE_PLUS_BENEFITS,
  DEEP_LIFE_PLUS_DAILY_GEMS,
  DEEP_LIFE_PLUS_INCOME_MULTIPLIER,
} from '@/lib/subscription/deepLifePlus';

export interface PlusBenefitNumber {
  /** The benefit id in `DEEP_LIFE_PLUS_BENEFITS`. */
  id: 'income_boost' | 'daily_gems' | 'no_ads';
  /** The number, formatted ("+25%", "250", "0"). */
  value: string;
  /** The benefit's own title. */
  label: string;
}

/** Ids shown as number heroes; the rest of the benefits stay plain lines. */
export const PLUS_NUMBER_BENEFIT_IDS = ['income_boost', 'daily_gems', 'no_ads'] as const;

function titleOf(id: string): string {
  return DEEP_LIFE_PLUS_BENEFITS.find((b) => b.id === id)?.title ?? id;
}

export function plusBenefitNumbers(): PlusBenefitNumber[] {
  const incomePct = Math.round((DEEP_LIFE_PLUS_INCOME_MULTIPLIER - 1) * 100);
  return [
    { id: 'income_boost', value: `+${incomePct}%`, label: titleOf('income_boost') },
    { id: 'daily_gems', value: DEEP_LIFE_PLUS_DAILY_GEMS.toLocaleString('en-US'), label: titleOf('daily_gems') },
    // The number of ads a member sees. Labelled "Ads shown": "0" over the
    // benefit title "Ad-Free Play" read as "no ad-free play" (OSM-15).
    { id: 'no_ads', value: '0', label: 'Ads shown' },
  ];
}
