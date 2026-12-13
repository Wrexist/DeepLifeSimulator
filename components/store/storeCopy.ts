/**
 * Store copy the player reads, layered over `utils/iapConfig.ts` (swarm 3).
 *
 * DISPLAY TEXT ONLY. Nothing here touches a SKU, a product id, a price, a
 * grant or the order of anything; every key below is an existing product id
 * and every value is the words shown for it.
 *
 * - OSM-9: the $1.99 perk was called "Mindset", the same word as the life
 *   Mindset picked at onboarding (CLAUDE.md §4.9), which it has nothing to do
 *   with. It is "Fast Promotions" on every store surface: its row, the Unlock
 *   All Perks contents, the Offer Center and the receipt.
 * - OSM-24: "Higher bank interest rates" for Good Credit Score; the code
 *   multiplies savings interest by 1.5 (`applySavingsInterest`).
 * - OSM-18: no "Great value" on the Youth Pill Pack.
 * - OSM-16: the receipt says what arrived, without "Purchase successful!".
 *
 * Handoff: when `utils/iapConfig.ts` and `lib/offers/catalogue.ts` adopt these
 * strings, the overrides can go.
 */
import { IAP_PRODUCTS, getProductConfig } from '@/utils/iapConfig';

export const FAST_PROMOTIONS_NAME = 'Fast Promotions';

const NAME_OVERRIDES: Readonly<Record<string, string>> = {
  [IAP_PRODUCTS.MINDSET]: FAST_PROMOTIONS_NAME,
};

/** Config names that appear inside other products' contents lists. */
const CONTENT_NAME_OVERRIDES: Readonly<Record<string, string>> = {
  Mindset: FAST_PROMOTIONS_NAME,
};

const DESCRIPTION_OVERRIDES: Readonly<Record<string, string>> = {
  // OSM-18: "Great value" had nothing behind it.
  [IAP_PRODUCTS.YOUTH_PILL_PACK]: '5 Youth Pills',
  [IAP_PRODUCTS.GOOD_CREDIT]: 'Savings interest ×1.5',
  [IAP_PRODUCTS.UNLOCK_ALL_PERKS]: `Work Pay Boost, ${FAST_PROMOTIONS_NAME}, Fast Learner and Good Credit Score in one bundle`,
};

/** The name a store surface shows for a product. */
export function storeDisplayName(productId: string, fallback?: string): string {
  return NAME_OVERRIDES[productId] ?? fallback ?? getProductConfig(productId)?.name ?? productId;
}

/** A product's one-line description as the store shows it. */
export function storeDescription(productId: string): string {
  return DESCRIPTION_OVERRIDES[productId] ?? getProductConfig(productId)?.description ?? '';
}

/** A contents list with any renamed product names replaced. */
export function storeDisplayContents(contents: readonly string[] | undefined): string[] | undefined {
  if (!contents) return undefined;
  return contents.map((line) => CONTENT_NAME_OVERRIDES[line] ?? line);
}

/** The body of the "Purchase complete" alert: what arrived (OSM-16). */
export function purchaseReceiptBody(productId: string): string {
  return `${storeDisplayName(productId)} added to your account.`;
}

/**
 * A purchase the player backed out of. Quiet, never an alert (OSM-8): the
 * `cancelled` flag, or the message for paths that predate it.
 */
export function isPurchaseCancel(result: { cancelled?: boolean; message?: string } | null | undefined): boolean {
  if (!result) return false;
  if (result.cancelled) return true;
  return typeof result.message === 'string' && result.message.toLowerCase().includes('cancelled');
}

const OFFER_BLURB_OVERRIDES: Readonly<Record<string, string>> = {
  // OSM-22: "the accounts the high street will not give you" was hype; the
  // product caps loan rates at 6% APR, which the benefit list below the blurb
  // already states with the number.
  [IAP_PRODUCTS.PRIVATE_BANKING]: 'Cheaper loans.',
};

/** The Offer Center's name for an offer (OSM-9 rename applies here too). */
export function offerDisplayName(offer: { productId: string; name: string }): string {
  return storeDisplayName(offer.productId, offer.name);
}

/** The Offer Center's one-line blurb for an offer. */
export function offerDisplayBlurb(offer: { productId: string; blurb: string }): string {
  return OFFER_BLURB_OVERRIDES[offer.productId] ?? offer.blurb;
}
