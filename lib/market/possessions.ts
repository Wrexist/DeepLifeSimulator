/**
 * Market's possessions shelf, food header and housing ladder: the pure half
 * (immersive Stage 6, S2 §2 L2 "a real shop + Zillow tier cards").
 *
 * Presentation only. Every input is an existing, read-only value (an item id,
 * `weeklyFoodPurchases`, `economy.priceIndex`, a tier's rent); nothing here
 * writes state, prices anything or adds a rule the game does not apply.
 *
 * `lib/` may not import component values, so the art is named by its
 * `studioNightArt` key (components/stage/studioNightArt.ts) and the fallback
 * glyph by a name; `__tests__/market/possessions.test.ts` pins every key and
 * part against the shipped art table, the `lib/home/homeScene.ts` pattern.
 */
import { accent } from '@/lib/config/theme';
import { FULL_STRENGTH_MEALS_PER_WEEK, foodEffectMultiplier, satietyHint } from '@/lib/economy/foodSatiety';

/** The `studioNightArt` keys a possession tile can show. */
export type PossessionArtId =
  | 'phone'
  | 'laptop'
  | 'bed'
  | 'card'
  | 'desk'
  | 'bicycle'
  | 'guitar'
  | 'suitHanger'
  | 'passport'
  | 'gymBag';

export interface PossessionArt {
  art: PossessionArtId;
  /** Mask part -> the hue it lights in when the item is owned (each part its own hue). */
  parts: Readonly<Record<string, string>>;
}

/**
 * Item id -> its studio-night object. A lit part means "yours" (S1's "lit when
 * earned" rule, applied to possessions): the phone and laptop screens in the
 * screen blue Home's desk uses, the bike's headlamp in the lamp amber, and
 * the small brass parts (the guitar's rosette and strings, the suit's buttons
 * and tie clip, the passport's seal, the gym bag's membership fob) in gold.
 * The bed has no light to switch; owning it says so in words. There is no
 * desk item in the catalogue today; `desk` is mapped for the day one ships.
 *
 * Immersive 2 Stage D (IM2 W4) baked the last four line-icon items (bike,
 * guitar, suit, passport) and gave the gym membership its own object, a gym
 * bag with a membership fob, in place of the blank bank-card slab.
 */
export const POSSESSION_ART: Readonly<Record<string, PossessionArt>> = {
  smartphone: { art: 'phone', parts: { screen: accent.brand } },
  computer: { art: 'laptop', parts: { screen: accent.brand } },
  basic_bed: { art: 'bed', parts: {} },
  gym_membership: { art: 'gymBag', parts: { chip: accent.gold } },
  desk: { art: 'desk', parts: { screen: accent.brand, lamp: accent.warning } },
  bike: { art: 'bicycle', parts: { lamp: accent.warning } },
  guitar: { art: 'guitar', parts: { inlay: accent.gold } },
  suit: { art: 'suitHanger', parts: { clasp: accent.gold } },
  passport: { art: 'passport', parts: { seal: accent.gold } },
};

/** The glyph an item without art shows in its well (names of lucide icons). */
export type PossessionIcon = 'bag';

/**
 * Items with no studio-night object. Every catalogue item has one since
 * Immersive 2 Stage D, so this is empty; anything unknown (a future item
 * shipped before its bake) falls back to a shopping bag.
 */
export const POSSESSION_ICON: Readonly<Record<string, PossessionIcon>> = {};

export type PossessionVisual =
  | { kind: 'art'; art: PossessionArtId; parts: Readonly<Record<string, string>> }
  | { kind: 'icon'; icon: PossessionIcon };

/** What a tile draws for an item: its object, or its glyph in a quiet well. */
export function possessionVisual(itemId: string): PossessionVisual {
  const art = POSSESSION_ART[itemId];
  if (art) return { kind: 'art', art: art.art, parts: art.parts };
  return { kind: 'icon', icon: POSSESSION_ICON[itemId] ?? 'bag' };
}

export interface SatietyView {
  /** Pips in the header, one per full-strength meal. */
  total: number;
  /** Full-strength meals still left this game week. */
  left: number;
  /** The header line. */
  line: string;
}

/**
 * The food header: "Full strength: 2 of 3 meals left this week". Once the
 * full-strength meals are spent the line is the curve's own hint (half / a
 * quarter), so the thresholds live in `lib/economy/foodSatiety.ts` only.
 */
export function satietyView(purchasesThisWeek: number | undefined): SatietyView {
  const total = FULL_STRENGTH_MEALS_PER_WEEK;
  const eaten = typeof purchasesThisWeek === 'number' && Number.isFinite(purchasesThisWeek)
    ? Math.max(0, Math.floor(purchasesThisWeek))
    : 0;
  const left = Math.max(0, total - eaten);
  const full = foodEffectMultiplier(purchasesThisWeek) >= 1;
  const line = full
    ? `Full strength: ${left} of ${total} meals left this week`
    : satietyHint(purchasesThisWeek) ?? '';
  return { total, left, line };
}

/** Inflation is news from 1% either way; below that it is noise. */
export const INFLATION_LINE_THRESHOLD = 0.01;

/**
 * "Prices +3% from inflation", or null under 1% either way. Rounded the way
 * the old chip rounded, so a 1.4% index still reads +1%.
 */
export function inflationLine(priceIndex: number | undefined): string | null {
  const index = typeof priceIndex === 'number' && Number.isFinite(priceIndex) ? priceIndex : 1;
  const drift = index - 1;
  if (Math.abs(drift) < INFLATION_LINE_THRESHOLD) return null;
  const pct = Math.round(drift * 100);
  return `Prices ${pct >= 0 ? '+' : ''}${pct}% from ${pct >= 0 ? 'inflation' : 'deflation'}`;
}

/**
 * Moving IN (no tenancy yet) or UP (a dearer tier) is the "new home" moment;
 * a step down is still a plain toast, because it is not a milestone.
 */
export function isHomeStepUp(currentRent: number | undefined, nextRent: number): boolean {
  if (typeof currentRent !== 'number' || !Number.isFinite(currentRent)) return true;
  return nextRent > currentRent;
}

/** "$480/wk" - rent written the way every other weekly price is (WLP-16). */
export function weeklyRentLabel(formatted: string): string {
  return `${formatted}/wk`;
}
