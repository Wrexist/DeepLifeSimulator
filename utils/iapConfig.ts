import { Platform } from 'react-native';
import { GEM_UPGRADES } from '@/lib/config/gemUpgrades';
import { DEEP_LIFE_PLUS_DAILY_GEMS, DEEP_LIFE_PLUS_INCOME_BOOST_PCT } from '@/lib/subscription/deepLifePlusNumbers';

// IAP Product IDs - These must match exactly with your App Store/Google Play Console
export const IAP_PRODUCTS = {
  // Gem Packs
  GEMS_100: Platform.select({
    ios: 'deeplife_gems_100',
    android: 'deeplife_gems_100',
  }) || 'deeplife_gems_100',
  
  GEMS_500: Platform.select({
    ios: 'deeplife_gems_500',
    android: 'deeplife_gems_500',
  }) || 'deeplife_gems_500',
  
  GEMS_1000: Platform.select({
    ios: 'deeplife_gems_1000',
    android: 'deeplife_gems_1000',
  }) || 'deeplife_gems_1000',
  
  GEMS_5000: Platform.select({
    ios: 'deeplife_gems_5000',
    android: 'deeplife_gems_5000',
  }) || 'deeplife_gems_5000',
  
  GEMS_15000: Platform.select({
    ios: 'deeplife_gems_15000',
    android: 'deeplife_gems_15000',
  }) || 'deeplife_gems_15000',

  GEMS_50000: Platform.select({
    ios: 'deeplife_gems_50000',
    android: 'deeplife_gems_50000',
  }) || 'deeplife_gems_50000',

  GEMS_STARTER: Platform.select({
    ios: 'deeplife_gems_starter',
    android: 'deeplife_gems_starter',
  }) || 'deeplife_gems_starter',
  
  GEMS_PREMIUM: Platform.select({
    ios: 'deeplife_gems_premium',
    android: 'deeplife_gems_premium',
  }) || 'deeplife_gems_premium',
  
  GEMS_ULTIMATE: Platform.select({
    ios: 'deeplife_gems_ultimate',
    android: 'deeplife_gems_ultimate',
  }) || 'deeplife_gems_ultimate',
  
  GEMS_MEGA: Platform.select({
    ios: 'deeplife_gems_mega',
    android: 'deeplife_gems_mega',
  }) || 'deeplife_gems_mega',
  
  // Individual Items
  YOUTH_PILL_SINGLE: Platform.select({
    ios: 'deeplife_youth_pill_single',
    android: 'deeplife_youth_pill_single',
  }) || 'deeplife_youth_pill_single',
  
  YOUTH_PILL_PACK: Platform.select({
    ios: 'deeplife_youth_pill_pack',
    android: 'deeplife_youth_pill_pack',
  }) || 'deeplife_youth_pill_pack',
  
  MONEY_BOOST: Platform.select({
    ios: 'deeplife_money_boost',
    android: 'deeplife_money_boost',
  }) || 'deeplife_money_boost',
  
  SKILL_BOOST: Platform.select({
    ios: 'deeplife_skill_boost',
    android: 'deeplife_skill_boost',
  }) || 'deeplife_skill_boost',
  
  LIFETIME_PREMIUM: Platform.select({
    ios: 'deeplife_lifetime_premium',
    android: 'deeplife_lifetime_premium',
  }) || 'deeplife_lifetime_premium',
  
  // Perks IAP
  WORK_BOOST: Platform.select({
    ios: 'deeplife_work_boost',
    android: 'deeplife_work_boost',
  }) || 'deeplife_work_boost',

  // App Store Connect permanently reserves deleted product IDs, so iOS can't
  // reuse `deeplife_mindset` — it uses a fresh `deeplife_mindset_perk` (must be
  // created in App Store Connect as Non-Consumable). Google Play is a separate
  // catalog and is NOT affected by Apple's reservation, so Android keeps the
  // existing `deeplife_mindset` SKU. Only change android here if/when the Play
  // Console product is renamed too — otherwise Android purchase queries break.
  MINDSET: Platform.select({
    ios: 'deeplife_mindset_perk',
    android: 'deeplife_mindset',
  }) || 'deeplife_mindset_perk',

  FAST_LEARNER: Platform.select({
    ios: 'deeplife_fast_learner',
    android: 'deeplife_fast_learner',
  }) || 'deeplife_fast_learner',
  
  GOOD_CREDIT: Platform.select({
    ios: 'deeplife_good_credit',
    android: 'deeplife_good_credit',
  }) || 'deeplife_good_credit',
  
  UNLOCK_ALL_PERKS: Platform.select({
    ios: 'deeplife_unlock_all_perks',
    android: 'deeplife_unlock_all_perks',
  }) || 'deeplife_unlock_all_perks',
  
  // Remove ads
  REMOVE_ADS: Platform.select({
    ios: 'deeplife_remove_ads',
    android: 'deeplife_remove_ads',
  }) || 'deeplife_remove_ads',
  
  // Bank Services IAP (Computer Banking App Services)

  // Computer Banking App Services (to sync with mobile)
  PREMIUM_CREDIT_CARD: Platform.select({
    ios: 'deeplife_premium_credit_card',
    android: 'deeplife_premium_credit_card',
  }) || 'deeplife_premium_credit_card',

  FINANCIAL_PLANNING: Platform.select({
    ios: 'deeplife_financial_planning',
    android: 'deeplife_financial_planning',
  }) || 'deeplife_financial_planning',

  BUSINESS_BANKING: Platform.select({
    ios: 'deeplife_business_banking',
    android: 'deeplife_business_banking',
  }) || 'deeplife_business_banking',

  PRIVATE_BANKING: Platform.select({
    ios: 'deeplife_private_banking',
    android: 'deeplife_private_banking',
  }) || 'deeplife_private_banking',

  // Revival Pack (Non-Consumable)
  REVIVAL_PACK: Platform.select({
    ios: 'revival_pack',
    android: 'revival_pack',
  }) || 'revival_pack',

  /**
   * Revive Now (CONSUMABLE) - the repeatable cash revive.
   *
   * A separate SKU from REVIVAL_PACK on purpose, and it has to be: that one is
   * a Non-Consumable, so Apple permits exactly one purchase per Apple ID ever
   * and a second attempt resolves as a restore that takes no money and (by
   * design, see the restore path in IAPService) banks no charge. A product's
   * type can never be changed in App Store Connect, so "make it repeatable"
   * means a new product, not an edit.
   *
   * Both grant the same thing - one banked revive - so a player who owns the
   * old pack keeps it and spends it exactly as before.
   */
  REVIVE_NOW: Platform.select({
    ios: 'deeplife_revive_now',
    android: 'deeplife_revive_now',
  }) || 'deeplife_revive_now',

  // ── Restorable successors (NON-CONSUMABLE) ─────────────────────────────
  //
  // MON-1 / jury D1. Four CONSUMABLE SKUs carry a permanent unlock: the
  // Premium, Ultimate and Mega packs (gems + an unlock) and Work Pay Boost
  // (frozen as a Consumable in App Store Connect). A consumable is not
  // returned by Restore after a reinstall or on a new device, so the unlock
  // cannot come back. A product's type can never be changed, so each unlock
  // gets a NEW non-consumable that carries the permanent half and nothing
  // else - see `PERMANENT_UNLOCK_SUCCESSORS` below.
  //
  // INERT until the store returns them: the shop lists one only when that id
  // loaded from the store with a price (GemShopModal), and no other surface
  // offers them. Creating them in App Store Connect / Play Console and the
  // later switch (packs stop granting the unlock) are OWNER steps -
  // docs/IAP-PERMANENT-UNLOCKS.md.
  MONEY_MULTIPLIER_UNLOCK: Platform.select({
    ios: 'deeplife_money_multiplier_unlock',
    android: 'deeplife_money_multiplier_unlock',
  }) || 'deeplife_money_multiplier_unlock',

  ALL_GOLD_UPGRADES_UNLOCK: Platform.select({
    ios: 'deeplife_all_gold_upgrades_unlock',
    android: 'deeplife_all_gold_upgrades_unlock',
  }) || 'deeplife_all_gold_upgrades_unlock',

  EVERYTHING_UNLOCK: Platform.select({
    ios: 'deeplife_everything_unlock',
    android: 'deeplife_everything_unlock',
  }) || 'deeplife_everything_unlock',

  WORK_BOOST_PERK: Platform.select({
    ios: 'deeplife_work_boost_perk',
    android: 'deeplife_work_boost_perk',
  }) || 'deeplife_work_boost_perk',

};

// Product configurations with descriptions and rewards
export const PRODUCT_CONFIGS = {
  // Individual Gem Packs
  [IAP_PRODUCTS.GEMS_100]: {
    name: '100 Gems',
    description: 'Small gem pack for quick purchases',
    gems: 100,
    price: '$0.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GEMS_500]: {
    name: '500 Gems',
    description: 'Medium gem pack for regular players',
    gems: 500,
    price: '$4.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GEMS_1000]: {
    name: '1,000 Gems',
    description: 'Large gem pack for active players',
    gems: 1000,
    price: '$9.99',
    popular: true,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GEMS_5000]: {
    name: '5,000 Gems',
    description: 'Huge gem pack for dedicated players',
    gems: 5000,
    price: '$19.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.GEMS_15000]: {
    name: '15,000 Gems',
    description: 'Massive gem pack for power players',
    gems: 15000,
    price: '$49.99',
    popular: false,
    bestValue: false,
  },

  // 6th ladder tier — the store's Best Value badge is COMPUTED from real
  // gems-per-price ratios (this flag is informational only, kept truthful).
  [IAP_PRODUCTS.GEMS_50000]: {
    name: '50,000 Gems',
    description: 'Colossal gem pack - the best gems per dollar',
    gems: 50000,
    price: '$99.99',
    popular: false,
    bestValue: true,
  },
  
  // Gem Shop Store Items
  [IAP_PRODUCTS.GEMS_STARTER]: {
    name: 'Starter Pack',
    description: '1,000 Gems + 1 Youth Pill',
    gems: 1000,
    youthPills: 1,
    price: '$9.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GEMS_PREMIUM]: {
    name: 'Premium Pack',
    description: '3,500 Gems + 3 Youth Pills + Money Multiplier',
    gems: 3500,
    youthPills: 3,
    moneyMultiplier: true,
    price: '$24.99',
    popular: true,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GEMS_ULTIMATE]: {
    name: 'Ultimate Pack',
    // No "Permanent": this is a CONSUMABLE SKU, so its unlocks can't come back
    // through Restore after a reinstall (MON-1, interim copy until the SKU is
    // restructured in App Store Connect).
    description: '12,000 Gems + 10 Youth Pills + All Gold Upgrades',
    gems: 12000,
    youthPills: 10,
    allUpgrades: true,
    price: '$49.99',
    popular: false,
    bestValue: true,
  },
  
  [IAP_PRODUCTS.GEMS_MEGA]: {
    name: 'Mega Pack',
    // "Everything Unlocked" includes `lifetimePremium` (the everythingUnlocked
    // branch of applyProductBenefitsToState sets it), i.e. DeepLife+ forever -
    // the single most valuable thing in the bundle, and it went unsaid (D14).
    // Not "lifetime": the pack is a CONSUMABLE SKU, so a reinstall or a new
    // device can't restore it (MON-1, interim copy until the SKU is restructured).
    description: '40,000 Gems + Unlimited Youth Pills + Everything Unlocked, including DeepLife+ premium',
    gems: 40000,
    unlimitedYouthPills: true,
    everythingUnlocked: true,
    price: '$99.99',
    popular: false,
    bestValue: false,
  },
  
  // Individual Items
  [IAP_PRODUCTS.YOUTH_PILL_SINGLE]: {
    name: 'Youth Pill (Single)',
    description: 'Reset age to 18 - One time use',
    youthPills: 1,
    price: '$4.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.YOUTH_PILL_PACK]: {
    name: 'Youth Pill Pack',
    // OSM-18: "Great value" had nothing behind it.
    description: '5 Youth Pills',
    youthPills: 5,
    price: '$19.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.MONEY_BOOST]: {
    name: 'Money Boost',
    description: 'Instant $1,000,000 cash injection',
    money: 1000000,
    price: '$7.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.SKILL_BOOST]: {
    name: 'Skill Boost',
    // Was "+50 levels" — copy from the deleted hobby system. Pursuits run
    // 0-10, so +50 is unfulfillable; +3 to all 18 pursuits (~150 practice
    // sessions' worth of XP) is what the system can actually deliver.
    description: 'All 18 pursuits +3 levels instantly',
    skillBoost: 3,
    price: '$12.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.LIFETIME_PREMIUM]: {
    name: 'Lifetime Premium',
    // Every line is something `lifetimePremium` actually unlocks: it is the
    // DeepLife+ entitlement (hasDeepLifePlusEntitlement) without the renewal.
    // It used to promise "all future updates" (free for everyone), "early
    // access" (no such mechanism exists) and "exclusive content", and named
    // none of the real benefits. (2026-10 audit MON-14)
    description: `Everything in DeepLife+, forever: no ads, ${DEEP_LIFE_PLUS_DAILY_GEMS} daily gems, +${DEEP_LIFE_PLUS_INCOME_BOOST_PCT}% career income`,
    lifetimePremium: true,
    price: '$79.99',
    popular: false,
    bestValue: false,
    features: [
      'No advertisements',
      '250-gem daily drop',
      '+25% career income',
      'Legacy Pass premium track',
      '20% off gem upgrades',
    ],
  },
  
  // Perks IAP
  [IAP_PRODUCTS.WORK_BOOST]: {
    name: 'Work Pay Boost',
    description: '+50% earnings on all jobs',
    workBoost: true,
    price: '$1.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.MINDSET]: {
    // OSM-9: display name only. "Mindset" is the life Mindset picked at
    // onboarding (CLAUDE.md §4.9), which this perk has nothing to do with.
    // The product id, SKU and the `mindset` grant flag are unchanged.
    name: 'Fast Promotions',
    description: '50% faster promotions',
    mindset: true,
    price: '$1.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.FAST_LEARNER]: {
    name: 'Fast Learner',
    description: '50% faster education',
    fastLearner: true,
    price: '$1.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.GOOD_CREDIT]: {
    name: 'Good Credit Score',
    // OSM-24: what the code does (`applySavingsInterest` multiplies by 1.5).
    description: 'Savings interest ×1.5',
    goodCredit: true,
    price: '$1.99',
    popular: false,
    bestValue: false,
  },
  
  [IAP_PRODUCTS.UNLOCK_ALL_PERKS]: {
    name: 'Unlock All Perks',
    // "All perks above" was ambiguous: the shop renders this bundle FIRST in a
    // section that also lists Remove Ads / Revival Pack / Lifetime Premium,
    // none of which it includes. Name the four it grants.
    description: 'Work Pay Boost, Fast Promotions, Fast Learner and Good Credit Score in one bundle',
    allPerks: true,
    price: '$6.99',
    popular: true,
    bestValue: true,
  },
  
  [IAP_PRODUCTS.REMOVE_ADS]: {
    name: 'Remove Ads',
    description: 'Enjoy ad-free gaming experience',
    removeAds: true,
    price: '$2.99',
    popular: false,
    bestValue: false,
    // Every line is something the code does (lib/ads/rewardedAd.ts grants an
    // ad reward directly when ads are removed). "Faster game loading" and
    // "Better performance" had nothing behind them - a guideline 2.3.1 risk.
    features: [
      'No more banner ads',
      'No more full-screen ads',
      'Ad rewards without watching an ad',
    ],
  },
  
  // Bank Services IAP.
  //
  // Every description and feature line below is checked against the CODE that
  // grants it - these four sat unbuyable for months and their copy drifted
  // into fiction (a "15% interest" that the economy rebalance cut to 5%, a
  // "3% APR" that the arbitrage fix raised to a 6% cap, plus flavor services
  // no line of code implements). If a constant changes, this copy changes in
  // the same commit:
  //   - cashback floor: contexts/game/actions/BankingActions.ts (0.1)
  //   - savings APR:    lib/economy/constants.ts (SAVINGS_APR_* 3% → 5%)
  //   - loan APR cap:   contexts/game/actions/LoanActions.ts (PRIVATE_BANKING_APR_CAP 6%)
  //   - upgrade discount: contexts/game/actions/CompanyActions.ts (0.15)
  [IAP_PRODUCTS.PREMIUM_CREDIT_CARD]: {
    name: 'Premium Credit Card',
    description: '10% cashback floor on card spending',
    premiumCreditCard: true,
    price: '$4.99',
    popular: true,
    bestValue: false,
    features: [
      // The grant is a cashback FLOOR credited when the card is paid off
      // (BankingActions accrues at settlement, an anti-exploit choice), not a
      // flat rebate at swipe - so the copy says "at least" and "when you pay".
      'At least 10% cashback, credited when you pay the card',
      'Applies to all your cards, forever',
    ],
  },

  [IAP_PRODUCTS.FINANCIAL_PLANNING]: {
    name: 'Financial Planning',
    description: 'High-yield savings: 5% APR instead of 3%',
    financialPlanning: true,
    price: '$2.99',
    popular: false,
    bestValue: false,
    features: [
      '5% APR on bank savings (base rate is 3%)',
      'Active immediately - no 740+ credit score needed',
      'Permanent, survives prestige',
    ],
  },

  [IAP_PRODUCTS.BUSINESS_BANKING]: {
    name: 'Business Banking',
    description: '15% off all company upgrades',
    businessBanking: true,
    price: '$3.99',
    popular: false,
    bestValue: false,
    features: [
      '15% off every company upgrade, forever',
      'Applies to all your businesses',
    ],
  },

  [IAP_PRODUCTS.PRIVATE_BANKING]: {
    name: 'Private Banking',
    description: 'Loan rates capped at 6% APR',
    privateBanking: true,
    price: '$9.99',
    popular: false,
    bestValue: false,
    features: [
      'Every loan APR capped at 6% (base rates run ~8%)',
      'Applies to new loans automatically',
      'Permanent, survives prestige',
    ],
  },

  // Revive Now (Consumable) - the repeatable cash revive. Same grant as the
  // Revival Pack below (one banked revive); buyable again every time it is
  // spent, which the non-consumable pack can never be.
  [IAP_PRODUCTS.REVIVE_NOW]: {
    name: 'Revive Now',
    description: 'Come back to life and keep this run going',
    revival: true,
    price: '$2.99',
  },

  // Revival Pack (Non-Consumable)
  [IAP_PRODUCTS.REVIVAL_PACK]: {
    name: 'Revival Pack',
    description: 'Instantly revive your character when they die',
    revival: true,
    price: '$2.99',
    popular: true,
    bestValue: false,
    features: [
      'Instant revival on death',
      'Restore health to 100',
      'Restore happiness to 100',
      'Restore energy to 100',
      'Continue your progress',
    ],
  },

  // Restorable successors (NON-CONSUMABLE). Each carries ONLY the permanent
  // half of the consumable it succeeds - no gems, money, youth pills or other
  // quantity - because a non-consumable is re-applied in full by Restore, and
  // a quantity in one would be re-minted on every restore. `price` is the
  // suggested store price; the shop always shows the store's own price.
  [IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK]: {
    name: 'Money Multiplier',
    description: '+50% earnings, permanent and restorable',
    moneyMultiplier: true,
    price: '$9.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK]: {
    name: 'All Gold Upgrades',
    description: `All ${GEM_UPGRADES.length} gold upgrades, permanent and restorable`,
    allUpgrades: true,
    price: '$29.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.EVERYTHING_UNLOCK]: {
    name: 'Everything Unlocked',
    description: 'Every unlock in the game, including DeepLife+ premium and unlimited Youth Pills, restorable',
    everythingUnlocked: true,
    unlimitedYouthPills: true,
    price: '$99.99',
    popular: false,
    bestValue: false,
  },

  [IAP_PRODUCTS.WORK_BOOST_PERK]: {
    name: 'Work Pay Boost',
    description: '+50% earnings on all jobs',
    workBoost: true,
    price: '$1.99',
    popular: false,
    bestValue: false,
  },

};

// Subscription products (if you want to add subscriptions later)
export const SUBSCRIPTION_PRODUCTS = {
  PREMIUM_MONTHLY: Platform.select({
    ios: 'deeplife_premium_monthly',
    android: 'deeplife_premium_monthly',
  }) || 'deeplife_premium_monthly',
  
  PREMIUM_YEARLY: Platform.select({
    ios: 'deeplife_premium_yearly',
    android: 'deeplife_premium_yearly',
  }) || 'deeplife_premium_yearly',
};

// Subscription product configurations
export const SUBSCRIPTION_CONFIGS: Record<string, { name: string; price: string; description?: string; type: 'subscription' }> = {
  [SUBSCRIPTION_PRODUCTS.PREMIUM_MONTHLY]: {
    name: 'Premium Monthly',
    price: '$4.99',
    description: 'Monthly premium subscription',
    type: 'subscription',
  },
  [SUBSCRIPTION_PRODUCTS.PREMIUM_YEARLY]: {
    name: 'Premium Yearly',
    price: '$49.99',
    // No savings claim here: any "save N%" must be COMPUTED from live store
    // prices in the player's own currency (lib/subscription/planPricing.ts
    // yearlySavingsPercent), never asserted from USD config. This string used
    // to read "(save 17%)" - a hardcoded USD-derived claim, exactly the class
    // the planPricing work exists to eliminate.
    description: 'Yearly premium subscription',
    type: 'subscription',
  },
};

// Get all product IDs as an array
export const getAllProductIds = () => Object.values(IAP_PRODUCTS);

// Get all subscription IDs as an array
export const getAllSubscriptionIds = () => Object.values(SUBSCRIPTION_PRODUCTS);

/**
 * The entitlements the $99.99 Mega Pack's `everythingUnlocked` flag implies but
 * did not carry.
 *
 * R4-MON-5. `GEMS_MEGA` is the most expensive product in the store and its
 * description reads "40,000 Gems + Unlimited Youth Pills + Everything
 * Unlocked". `applyProductBenefitsToState`'s `everythingUnlocked` branch set
 * `adsRemoved`, `lifetimePremium` and the nine gold upgrades — and nothing
 * else. It did NOT grant:
 *
 *   - the four perks + `unlockAllPerks`, sold as UNLOCK_ALL_PERKS ($6.99)
 *   - `premiumCreditCard` ($4.99), `financialPlanning` ($2.99),
 *     `businessBanking` ($3.99), `privateBanking` ($9.99)
 *
 * So "Everything Unlocked" omitted about $28 of separately-sold entitlements.
 *
 * Expanding it HERE rather than in the fulfilment branch is deliberate: every
 * consumer reads `getProductConfig`, including `persistPermanentPerks` (which
 * keys off `config.allPerks` and is what makes perks survive a slot change) and
 * the restore path. Patching only the state-apply branch would have granted the
 * perks in memory and lost them on the next slot swap.
 */
const EVERYTHING_UNLOCKED_IMPLIES = {
  allPerks: true,
  premiumCreditCard: true,
  financialPlanning: true,
  businessBanking: true,
  privateBanking: true,
} as const;

// Helper function to get product config
export const getProductConfig = (productId: string) => {
  const config = PRODUCT_CONFIGS[productId as keyof typeof PRODUCT_CONFIGS];
  if (config && 'everythingUnlocked' in config && config.everythingUnlocked) {
    // Spread the implications UNDER the config so an explicit value always wins.
    return { ...EVERYTHING_UNLOCKED_IMPLIES, ...config };
  }
  return config;
};

// Helper function to get a subscription config
export const getSubscriptionConfig = (productId: string) => {
  return SUBSCRIPTION_CONFIGS[productId];
};

// True when the SKU is an auto-renewing subscription (App Store: Subscriptions
// group / Google Play: Subscriptions) rather than a one-time product. The store
// fetch + purchase transport differ by type ('subs' vs 'in-app'), so callers
// must branch on this — see services/IAPService.ts and expoIapAdapter.ts.
export const isSubscriptionProduct = (productId: string): boolean => {
  return getAllSubscriptionIds().includes(productId);
};

/**
 * True for a DeepLife+ subscription SKU, including the legacy dot-form ones.
 * Pulse Verified Pro granted by a STORE subscription carries one of these as
 * its `sku`; the in-game cash subscription does not (it carries `weeklyPrice`).
 */
export function isVerifiedProSubscriptionSku(productId: unknown): productId is string {
  return typeof productId === 'string' &&
    (isSubscriptionProduct(productId) || /^deeplife\.premium\.(monthly|yearly)$/i.test(productId));
}

// Helper function to check if product is popular
export const isPopularProduct = (productId: string) => {
  const config = getProductConfig(productId);
  return config?.popular || false;
};

// Helper function to check if product is best value
export const isBestValueProduct = (productId: string) => {
  const config = getProductConfig(productId);
  return config?.bestValue || false;
};

// Consumable products - These should NOT be re-granted on restore
// (user would get unlimited currency if we restored these)
export const CONSUMABLE_PRODUCTS = [
  IAP_PRODUCTS.GEMS_100,
  IAP_PRODUCTS.GEMS_500,
  IAP_PRODUCTS.GEMS_1000,
  IAP_PRODUCTS.GEMS_5000,
  IAP_PRODUCTS.GEMS_15000,
  IAP_PRODUCTS.GEMS_50000,
  IAP_PRODUCTS.GEMS_STARTER,
  IAP_PRODUCTS.GEMS_PREMIUM,
  IAP_PRODUCTS.GEMS_ULTIMATE,
  IAP_PRODUCTS.GEMS_MEGA,
  IAP_PRODUCTS.YOUTH_PILL_SINGLE,
  IAP_PRODUCTS.YOUTH_PILL_PACK,
  IAP_PRODUCTS.MONEY_BOOST,
  IAP_PRODUCTS.SKILL_BOOST,
  // The repeatable revive. Listed here so RESTORE skips it: a consumable is
  // spent, and re-granting one on every Restore tap would mint free revives -
  // the failure the REVIVAL_PACK entitlements-only path exists to prevent.
  IAP_PRODUCTS.REVIVE_NOW,
  // Work Pay Boost is a Consumable in App Store Connect (a product's type can
  // never be changed there, so the classification is frozen) - but its grant
  // is a PERMANENT boolean perk, not a quantity. Two consequences, both
  // handled elsewhere and worth knowing about here:
  //   - the shop marks it Owned once `perks.workBoost` is set, so a second
  //     purchase (which would charge again and grant nothing) is blocked in UI;
  //   - `hasPermanentEntitlements` lists `workBoost`, so restore DOES bring it
  //     back via the mixed-product entitlements-only path where the store
  //     reports it. (An earlier comment here claimed it was "intentionally not
  //     restored" - that was stale, not a decision.)
  IAP_PRODUCTS.WORK_BOOST,
];

// Non-consumable products - These SHOULD be restored
// (permanent perks, ad removal, lifetime features)
export const NON_CONSUMABLE_PRODUCTS = [
  IAP_PRODUCTS.MINDSET,
  IAP_PRODUCTS.FAST_LEARNER,
  IAP_PRODUCTS.GOOD_CREDIT,
  IAP_PRODUCTS.UNLOCK_ALL_PERKS,
  IAP_PRODUCTS.REMOVE_ADS,
  IAP_PRODUCTS.LIFETIME_PREMIUM,
  IAP_PRODUCTS.PREMIUM_CREDIT_CARD,
  IAP_PRODUCTS.FINANCIAL_PLANNING,
  IAP_PRODUCTS.BUSINESS_BANKING,
  IAP_PRODUCTS.PRIVATE_BANKING,
  IAP_PRODUCTS.REVIVAL_PACK, // Revival pack (non-consumable - permanent feature)
  // Restorable successors of the mixed consumables (MON-1 / D1).
  IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK,
  IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK,
  IAP_PRODUCTS.EVERYTHING_UNLOCK,
  IAP_PRODUCTS.WORK_BOOST_PERK,
];

/**
 * Consumable → the NON-CONSUMABLE that sells the same permanent unlock in a
 * restorable form (MON-1 / jury D1).
 *
 * Every consumable for which `hasPermanentEntitlements` is true must appear
 * here (pinned by `__tests__/monetization/permanentUnlockSuccessors.test.ts`).
 * The successor grants a superset of the consumable's permanent flags and no
 * quantities.
 *
 * Old SKUs and their grants are deliberately untouched: what a player already
 * bought keeps working, and the shop only offers a successor once the store
 * returns it. The step where the packs STOP granting the unlock (and their
 * App Store copy changes to say so) is an owner step, documented in
 * docs/IAP-PERMANENT-UNLOCKS.md, not something this map switches on.
 */
export const PERMANENT_UNLOCK_SUCCESSORS: Readonly<Record<string, string>> = {
  [IAP_PRODUCTS.GEMS_PREMIUM]: IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK,
  [IAP_PRODUCTS.GEMS_ULTIMATE]: IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK,
  [IAP_PRODUCTS.GEMS_MEGA]: IAP_PRODUCTS.EVERYTHING_UNLOCK,
  [IAP_PRODUCTS.WORK_BOOST]: IAP_PRODUCTS.WORK_BOOST_PERK,
};

/**
 * The successor SKUs a shop may list: only those the store actually returned
 * (`isAvailable` = "this id loaded from the store with a price"). Until the
 * owner creates them in App Store Connect / Play Console they are inert.
 */
export const listedPermanentUnlockSuccessors = (isAvailable: (productId: string) => boolean): string[] =>
  Object.values(PERMANENT_UNLOCK_SUCCESSORS).filter((id) => isAvailable(id));

/** The restorable non-consumable successor of a consumable, if it has one. */
export const restorableSuccessorFor = (productId: string): string | undefined =>
  PERMANENT_UNLOCK_SUCCESSORS[productId];

// Helper function to check if product is consumable
export const isConsumableProduct = (productId: string): boolean => {
  return CONSUMABLE_PRODUCTS.includes(productId);
};

/**
 * Permanent-entitlement flags a product config can carry. Every one of these
 * unlocks something forever, so a restore MUST re-apply them.
 */
const PERMANENT_ENTITLEMENT_FLAGS = [
  'allPerks', 'workBoost', 'mindset', 'fastLearner', 'goodCredit',
  'premiumCreditCard', 'financialPlanning', 'businessBanking', 'privateBanking',
  'everythingUnlocked', 'lifetimePremium', 'removeAds', 'moneyMultiplier',
  'allUpgrades', 'unlimitedYouthPills',
] as const;

/**
 * Does this product unlock anything permanent, on top of any quantities?
 *
 * A CONSUMABLE product can still carry permanent entitlements — the $99.99
 * Mega Pack is a consumable because of its 40,000 gems, and also grants the
 * four perks and the four banking unlocks. Restore skips consumables wholesale
 * to avoid re-granting currency, which silently made those unlocks
 * unrestorable while the same entitlements bought separately restored fine.
 *
 * Restore uses this to tell "nothing to restore here" from "restore the
 * permanent half and skip the quantities". 2026-08-01, R4-MON-5 follow-up.
 */
export const hasPermanentEntitlements = (productId: string): boolean => {
  const config = getProductConfig(productId) as Record<string, unknown> | undefined;
  if (!config) return false;
  return PERMANENT_ENTITLEMENT_FLAGS.some((flag) => config[flag] === true);
};

// Helper function to check if product is non-consumable
export const isNonConsumableProduct = (productId: string): boolean => {
  return NON_CONSUMABLE_PRODUCTS.includes(productId);
};

/**
 * Truthful, itemized display metadata for the store UI (GemShopModal).
 *
 * Kept SEPARATE from PRODUCT_CONFIGS (which drives entitlement grants) so the
 * heterogeneous grant config isn't widened for presentation, and so "what is
 * shown" is a plain, auditable list. Every bullet mirrors what
 * applyProductBenefitsToState actually grants for that SKU — what's shown is
 * what's granted.
 *
 * By design there is NO `originalPrice` / `savings` here: Apple 2.3.1 forbids
 * promoting a reference / strike-through price the SKU never actually sold at.
 * Value is instead communicated with real contents lists and (for pure gem
 * packs) a gems-per-dollar line the UI computes from real gemAmount / price.
 */
export interface ProductDisplayMeta {
  /** Itemized contents — one bullet per thing the purchase grants. */
  contents?: string[];
}

export const PRODUCT_DISPLAY_META: Record<string, ProductDisplayMeta> = {
  // Multi-item bundles — contents match the grants in applyProductBenefitsToState.
  [IAP_PRODUCTS.GEMS_STARTER]: { contents: ['1,000 Gems', '1 Youth Pill'] },
  [IAP_PRODUCTS.GEMS_PREMIUM]: {
    contents: ['3,500 Gems', '3 Youth Pills', 'Money Multiplier (+50% earnings)'],
  },
  [IAP_PRODUCTS.GEMS_ULTIMATE]: {
    contents: ['12,000 Gems', '10 Youth Pills', `All ${GEM_UPGRADES.length} gold upgrades`],
  },
  [IAP_PRODUCTS.GEMS_MEGA]: {
    contents: ['40,000 Gems', 'Unlimited Youth Pills', 'DeepLife+ premium', 'Everything unlocked'],
  },
  [IAP_PRODUCTS.YOUTH_PILL_PACK]: { contents: ['5 Youth Pills'] },
  // Feature unlocks featured in the store's hero area.
  [IAP_PRODUCTS.REMOVE_ADS]: {
    contents: ['Removes banner + interstitial ads', 'Permanent, one-time purchase'],
  },
  [IAP_PRODUCTS.LIFETIME_PREMIUM]: {
    contents: ['No ads, forever', '250-gem daily drop', '+25% career income', 'Legacy Pass premium'],
  },
  // Perk bundle — the four perks it unlocks (cheaper than buying each at $1.99).
  [IAP_PRODUCTS.UNLOCK_ALL_PERKS]: {
    contents: ['Work Pay Boost', 'Fast Learner', 'Good Credit Score', 'Fast Promotions'],
  },
  // Banking services - each bullet mirrors the code that grants it: the
  // cashback floor in BankingActions (0.1), SAVINGS_APR_* in
  // lib/economy/constants (3% → 5%), the CompanyActions upgrade discount
  // (0.15), and PRIVATE_BANKING_APR_CAP in LoanActions (6%). Change a
  // constant, change the bullet in the same commit.
  [IAP_PRODUCTS.PREMIUM_CREDIT_CARD]: {
    contents: ['At least 10% cashback, credited at payment', 'Permanent, survives prestige'],
  },
  [IAP_PRODUCTS.FINANCIAL_PLANNING]: {
    contents: ['5% savings APR (base rate 3%)', 'No 740+ credit score needed', 'Permanent, survives prestige'],
  },
  [IAP_PRODUCTS.BUSINESS_BANKING]: {
    contents: ['15% off every company upgrade', 'Permanent, survives prestige'],
  },
  [IAP_PRODUCTS.PRIVATE_BANKING]: {
    contents: ['Loan rates capped at 6% APR (base ~8%)', 'Permanent, survives prestige'],
  },
  // Restorable successors (MON-1 / D1). Non-consumables, so "Restore Purchases"
  // really does bring them back on a reinstall or a new device.
  [IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK]: {
    contents: ['Money Multiplier (+50% earnings)', 'One-time purchase, comes back with Restore Purchases'],
  },
  [IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK]: {
    contents: [`All ${GEM_UPGRADES.length} gold upgrades`, 'One-time purchase, comes back with Restore Purchases'],
  },
  [IAP_PRODUCTS.EVERYTHING_UNLOCK]: {
    contents: [
      'DeepLife+ premium',
      `All ${GEM_UPGRADES.length} gold upgrades`,
      'All perks and banking services',
      'Unlimited Youth Pills',
      'One-time purchase, comes back with Restore Purchases',
    ],
  },
  [IAP_PRODUCTS.WORK_BOOST_PERK]: {
    contents: ['+50% earnings on all jobs', 'One-time purchase, comes back with Restore Purchases'],
  },
};

// Helper: truthful display metadata for a product (empty object when none).
export const getProductDisplayMeta = (productId: string): ProductDisplayMeta =>
  PRODUCT_DISPLAY_META[productId] ?? {};