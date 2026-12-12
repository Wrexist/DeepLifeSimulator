/**
 * Store art: every product the store can show, as a studio-night object
 * (immersive Stage 9, S2 G1).
 *
 * This replaces `utils/iapArt.ts`'s cartoon family (chests with baked
 * "100"/"500" numerals, a potion, a phoenix, a "LIFETIME" crown). A product is
 * now an OBJECT from the one shared bake (`studioNightArt`) plus a COUNT: a
 * bigger pack shows more of the same object, never a baked number. The count
 * of gems a pack holds is UI type beside the art, so the art can never claim a
 * figure the product does not grant.
 *
 * The gem ladder climbs one object family: one gem, three gems, the small
 * pile, then one to three large piles (stacked by `StoreObjectThumb`).
 *
 * Presentation only. Nothing here decides what a product costs, grants or
 * whether it can be bought.
 */
import { studioNightArt } from '@/components/stage/studioNightArt';
import { IAP_PRODUCTS } from '@/utils/iapConfig';
import type { GemUpgradeId } from '@/lib/config/gemUpgrades';

export type StoreArtKey = keyof typeof studioNightArt;

export interface StoreArt {
  /** One object from the shared bake. */
  key: StoreArtKey;
  /** How many copies of it to stack (1-6). A bigger pack shows more of the same object. */
  count: number;
}

/** The most copies a thumb stacks: a 3 / 2 / 1 pyramid. */
export const STORE_ART_MAX_COUNT = 6;

const art = (key: StoreArtKey, count = 1): StoreArt => ({ key, count });

/** Every real-money product id, by the object that stands for it. */
export const STORE_PRODUCT_ART: Record<string, StoreArt> = {
  // Gem ladder: the same gem, a bigger pile for a bigger pack.
  [IAP_PRODUCTS.GEMS_100]: art('gem', 1),
  [IAP_PRODUCTS.GEMS_500]: art('gem', 3),
  [IAP_PRODUCTS.GEMS_1000]: art('gemPileSmall', 1),
  [IAP_PRODUCTS.GEMS_5000]: art('gemPileLarge', 1),
  [IAP_PRODUCTS.GEMS_15000]: art('gemPileLarge', 2),
  [IAP_PRODUCTS.GEMS_50000]: art('gemPileLarge', 3),
  // Bundles: gift boxes, more boxes for a bigger bundle.
  [IAP_PRODUCTS.GEMS_STARTER]: art('giftBox', 1),
  [IAP_PRODUCTS.GEMS_PREMIUM]: art('giftBox', 2),
  [IAP_PRODUCTS.GEMS_ULTIMATE]: art('giftBox', 3),
  [IAP_PRODUCTS.GEMS_MEGA]: art('giftBox', 4),
  // Single items.
  [IAP_PRODUCTS.YOUTH_PILL_SINGLE]: art('pill', 1),
  [IAP_PRODUCTS.YOUTH_PILL_PACK]: art('pill', 3),
  [IAP_PRODUCTS.MONEY_BOOST]: art('coinStack', 1),
  [IAP_PRODUCTS.SKILL_BOOST]: art('gradCap', 1),
  [IAP_PRODUCTS.LIFETIME_PREMIUM]: art('crown', 1),
  // Perks and unlocks.
  [IAP_PRODUCTS.WORK_BOOST]: art('briefcase', 1),
  [IAP_PRODUCTS.WORK_BOOST_PERK]: art('briefcase', 1),
  [IAP_PRODUCTS.MINDSET]: art('idBadge', 1),
  [IAP_PRODUCTS.FAST_LEARNER]: art('bookStack', 1),
  [IAP_PRODUCTS.GOOD_CREDIT]: art('card', 1),
  [IAP_PRODUCTS.UNLOCK_ALL_PERKS]: art('keys', 1),
  [IAP_PRODUCTS.REMOVE_ADS]: art('phone', 1),
  [IAP_PRODUCTS.REVIVE_NOW]: art('pillBottle', 1),
  [IAP_PRODUCTS.REVIVAL_PACK]: art('pillBottle', 2),
  // Restorable successors (MON-1 / D1).
  [IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK]: art('coinStack', 2),
  [IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK]: art('keys', 2),
  [IAP_PRODUCTS.EVERYTHING_UNLOCK]: art('crown', 2),
  // Banking services.
  [IAP_PRODUCTS.PREMIUM_CREDIT_CARD]: art('wallet', 1),
  [IAP_PRODUCTS.FINANCIAL_PLANNING]: art('coin', 1),
  [IAP_PRODUCTS.BUSINESS_BANKING]: art('shopShutter', 1),
  [IAP_PRODUCTS.PRIVATE_BANKING]: art('safe', 1),
};

/** The gem-spend upgrades (in-game currency, not IAPs). */
export const STORE_UPGRADE_ART: Record<GemUpgradeId, StoreArt> = {
  multiplier: art('coinStack', 1),
  energy_boost: art('bed', 1),
  happiness_boost: art('headphones', 1),
  fitness_boost: art('kettlebell', 1),
  skill_mastery: art('gradCap', 1),
  time_machine: art('hourglass', 1),
  immortality: art('stethoscope', 1),
  tycoon: art('coinStack', 3),
  chronomaster: art('hourglass', 2),
};

/** The object for a product, or undefined for an id the store has never sold. */
export function storeArtFor(productId: string): StoreArt | undefined {
  return STORE_PRODUCT_ART[productId];
}
