/**
 * RevenueCatService — a guarded wrapper around `react-native-purchases`.
 *
 * Purpose: replace the self-hosted receipt-verification server with RevenueCat,
 * which verifies receipts server-side for you (no endpoint to run) and handles
 * subscriptions, the free trial, restores, and cross-platform entitlements.
 * See docs/REVENUECAT-SETUP.md for the full dashboard/store setup.
 *
 * SAFETY / OPT-IN:
 *   - Does NOTHING unless the `revenueCat` feature flag is on
 *     (EXPO_PUBLIC_USE_REVENUECAT=true) AND the SDK is installed AND a public
 *     API key is present. Off by default → today's build is unaffected.
 *   - The SDK is LAZY-REQUIRED so the module being absent (web, Expo Go, or a
 *     build where it failed to link) can never crash the app — every method
 *     fails soft. `react-native-purchases` (+ `-ui`) ARE in package.json; the
 *     lazy require is purely a crash-safety guard, not an install gate.
 *
 * ENTITLEMENTS (create these in the RevenueCat dashboard — see the guide):
 *   - `premium`      → DeepLife+ / lifetime  → subscriptionService.hasPremiumAccess()
 *   - `ads_removed`  → Remove Ads / any premium → settings.adsRemoved
 */
import { Platform } from 'react-native';
import { isFeatureEnabled } from '@/lib/config/featureFlags';
import { logger } from '@/utils/logger';
import { appToStoreProductId, storeToAppProductId } from '@/lib/subscription/revenueCatProductMap';
import { isSubscriptionProduct, SUBSCRIPTION_PRODUCTS, IAP_PRODUCTS } from '@/utils/iapConfig';
import type { ReceiptSnapshot } from '@/utils/revenueCatRecovery';
import type { StoreProductLike } from '@/lib/subscription/planPricing';
import type {
  RcAdEventPayload,
  RcAdFailedPayload,
  RcAdRevenuePayload,
} from '@/lib/ads/adRevenueTracking';

const log = logger.scope('RevenueCat');

/** Entitlement identifiers — MUST match the RevenueCat dashboard exactly. */
export const RC_ENTITLEMENT_PREMIUM = 'premium';
export const RC_ENTITLEMENT_ADS_REMOVED = 'ads_removed';
// The subscription / premium-access entitlement used by presentPaywall's gate.
// Defaults to `premium` to match the actual dashboard entitlement (see above);
// override with EXPO_PUBLIC_RC_ENTITLEMENT_PRO only if the dashboard uses a
// different name.
export const RC_ENTITLEMENT_PRO = process.env.EXPO_PUBLIC_RC_ENTITLEMENT_PRO || 'premium';

/** The `Purchases.adTracker` methods this service forwards to. */
type RcAdTrackMethod = 'trackAdRevenue' | 'trackAdLoaded' | 'trackAdDisplayed' | 'trackAdFailedToLoad';
type RcAdTrackFn = (payload: unknown) => Promise<void> | void;

export interface RcEntitlements {
  /** Player owns Remove Ads / any premium tier → drive settings.adsRemoved. */
  adsRemoved: boolean;
  /** Player has DeepLife+ / lifetime premium → drive hasPremiumAccess(). */
  premium: boolean;
}

export interface RcPurchaseResult {
  success: boolean;
  /** Set on success — the fresh entitlements after the purchase. */
  entitlements?: RcEntitlements;
  /** Store transaction id (for exactly-once consumable grants). */
  transactionId?: string;
  /** True when the user cancelled the store sheet (not a real error). */
  cancelled?: boolean;
  /**
   * No charge happened (or can happen) for this attempt. Safe to discard a
   * local intent. Set when the charging API was never invoked, and when the
   * store refused the purchase outright (already owned, not allowed, invalid,
   * not available) - see `NO_CHARGE_ERROR_CODES`.
   */
  notCharged?: boolean;
  /** The store reports the payment as PENDING (Ask to Buy, Play cash payment). */
  paymentPending?: boolean;
  /** The store refused because the product is already owned (non-consumable). */
  alreadyOwned?: boolean;
  message?: string;
}

/**
 * RevenueCat `PURCHASES_ERROR_CODE`s that are a definitive "the store did not
 * charge". Every other non-cancel error after the sheet opened (network, store
 * problem, unknown) is UNKNOWN and must keep the recovery intent. Literal
 * values from @revenuecat/purchases-typescript-internal's generated enum, so
 * this needs no native module to evaluate.
 */
const NO_CHARGE_ERROR_CODES = new Set([
  '3', // PURCHASE_NOT_ALLOWED_ERROR
  '4', // PURCHASE_INVALID_ERROR
  '5', // PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR
  '6', // PRODUCT_ALREADY_PURCHASED_ERROR
]);
const PRODUCT_ALREADY_PURCHASED_CODE = '6';
const PAYMENT_PENDING_CODE = '20';

// ── Lazy, crash-proof module load ───────────────────────────────────────────

let Purchases: any | null = null;
let loadAttempted = false;

function loadPurchases(): any | null {
  if (loadAttempted) return Purchases;
  loadAttempted = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases');
    Purchases = mod?.default ?? mod;
  } catch {
    // Not installed / web / Expo Go — stay null and fail soft.
    Purchases = null;
  }
  return Purchases;
}

function apiKey(): string | undefined {
  const platformKey = Platform.select({
    ios: process.env.EXPO_PUBLIC_RC_IOS_KEY,
    android: process.env.EXPO_PUBLIC_RC_ANDROID_KEY,
  });
  // Fall back to a single cross-platform key (e.g. a RevenueCat Test Store key,
  // which is one key for both platforms).
  return platformKey || process.env.EXPO_PUBLIC_RC_API_KEY;
}

// react-native-purchases-ui (prebuilt Paywall + Customer Center). Lazy-required
// like the core SDK so its absence can never crash the app.

let PurchasesUI: any | null = null;
let uiLoadAttempted = false;

function loadPurchasesUI(): any | null {
  if (uiLoadAttempted) return PurchasesUI;
  uiLoadAttempted = true;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-purchases-ui');
    PurchasesUI = mod?.default ?? mod;
  } catch {
    PurchasesUI = null;
  }
  return PurchasesUI;
}


/** Bare product id from an RC customerInfo id (Android: `productId:basePlanId`). */
function bareProductId(id: unknown): string | undefined {
  if (typeof id !== 'string' || !id) return undefined;
  const colon = id.indexOf(':');
  return storeToAppProductId(colon > 0 ? id.slice(0, colon) : id);
}

function idSet(list: unknown): Set<string> {
  const out = new Set<string>();
  if (!Array.isArray(list)) return out;
  for (const raw of list) {
    const id = bareProductId(raw);
    if (id) out.add(id);
  }
  return out;
}

/**
 * Entitlements from a customerInfo.
 *
 * The named entitlements are the primary signal, but they depend on each
 * product being ATTACHED to the entitlement in the RevenueCat dashboard. When
 * one is not, `entitlements.active` comes back empty for a player the store
 * just charged - and `SubscriptionReconciler` then reads that authoritative
 * "not premium" and writes `adsRemoved: false` straight over the benefit the
 * purchase had just applied. That is the "I bought monthly DeepLife+ but I am
 * still having ads" report (2026-09-27): the purchase succeeded, the next
 * reconcile (on the next week) revoked it.
 *
 * So the store-level facts RevenueCat reports regardless of dashboard wiring
 * also count: `activeSubscriptions` lists only UNEXPIRED subscriptions (safe
 * for the DeepLife+ plans), and `allPurchasedProductIdentifiers` is safe for
 * the NON-CONSUMABLE unlocks (lifetime premium, remove ads), which never
 * expire. It is never read for subscriptions - it includes lapsed ones.
 */
export function readEntitlements(customerInfo: any): RcEntitlements {
  const active = customerInfo?.entitlements?.active ?? {};
  const activeSubs = idSet(customerInfo?.activeSubscriptions);
  const owned = idSet(customerInfo?.allPurchasedProductIdentifiers);
  const premium =
    !!active[RC_ENTITLEMENT_PREMIUM] ||
    !!active[RC_ENTITLEMENT_PRO] ||
    activeSubs.has(SUBSCRIPTION_PRODUCTS.PREMIUM_MONTHLY) ||
    activeSubs.has(SUBSCRIPTION_PRODUCTS.PREMIUM_YEARLY) ||
    owned.has(IAP_PRODUCTS.LIFETIME_PREMIUM) ||
    // The restorable successor of the Mega Pack grants `lifetimePremium` too
    // (everythingUnlocked), and is a non-consumable, so it is safe to read
    // from purchase history exactly like LIFETIME_PREMIUM (MON-1 / D1).
    owned.has(IAP_PRODUCTS.EVERYTHING_UNLOCK);
  // Any premium tier is also ad-free, so treat premium as implying ads_removed
  // even if only the `premium` entitlement is attached to a given product.
  const adsRemoved =
    !!active[RC_ENTITLEMENT_ADS_REMOVED] || premium || owned.has(IAP_PRODUCTS.REMOVE_ADS);
  return { adsRemoved, premium };
}

/**
 * A store product's id with any Play base-plan suffix removed.
 *
 * `PurchasesStoreProduct.identifier` is the store id - on Android a
 * subscription reads `productId:basePlanId` (e.g. `deeplife_plus_monthly:monthly`),
 * while the app's product map is keyed on the bare product id. Without the
 * strip, Android subscriptions neither matched a package nor mapped back to an
 * app id, so the paywall had no price to show for them.
 */
export function storeProductBaseId(sp: unknown): string | undefined {
  if (!sp || typeof sp !== 'object') return undefined;
  const rec = sp as { identifier?: unknown; productIdentifier?: unknown };
  const raw = typeof rec.identifier === 'string'
    ? rec.identifier
    : typeof rec.productIdentifier === 'string' ? rec.productIdentifier : undefined;
  if (!raw) return undefined;
  const colon = raw.indexOf(':');
  return colon > 0 ? raw.slice(0, colon) : raw;
}

class RevenueCatService {
  private configured = false;

  /** Read only an existing session identity; never configure or restore for support. */
  async getPrivacyRequestId(): Promise<string | null> {
    if (!this.configured || !Purchases) return null;
    try {
      return await Purchases.getAppUserID();
    } catch {
      return null;
    }
  }
  // Last-known entitlements, kept in memory so synchronous callers
  // (`iapService.isAdsRemoved()`, `subscriptionService.hasPremiumAccess()`) can
  // OR them in without an await. Refreshed by every RC read/purchase/restore
  // and by the customer-info listener.
  private cache: RcEntitlements = { adsRemoved: false, premium: false };

  /** True when RevenueCat should be used in this build/session. */
  isEnabled(): boolean {
    return isFeatureEnabled('revenueCat') && Platform.OS !== 'web' && !!apiKey() && !!loadPurchases();
  }

  /** Synchronous last-known entitlements (never awaits; safe default false). */
  private everFetched = false;

  cachedEntitlements(): RcEntitlements {
    return this.cache;
  }


  private cacheFrom(customerInfo: any): RcEntitlements {
    this.cache = readEntitlements(customerInfo);
    this.everFetched = true;
    return this.cache;
  }

  /**
   * True once entitlements have been read from the SDK at least once this
   * process. `getEntitlements()` returns all-false on ANY error (offline, SDK
   * not configured) WITHOUT touching the cache, so a false entitlement is
   * otherwise indistinguishable from "we could not ask" — and callers that
   * revoke on false would revoke a paid purchase for a player who happened to
   * launch offline. 2026-07-30 audit MON-1.
   */
  entitlementsEverFetched(): boolean {
    return this.everFetched;
  }

  /**
   * Configure the SDK once (idempotent). Safe to call before any purchase; it
   * self-configures on first use, so callers don't have to touch the boot path.
   * Returns true when RevenueCat is ready to use.
   */
  async configure(): Promise<boolean> {
    if (this.configured) return true;
    if (!this.isEnabled()) return false;
    try {
      const key = apiKey();
      const P = loadPurchases();
      if (__DEV__ && P.LOG_LEVEL?.DEBUG !== undefined) {
        try { P.setLogLevel(P.LOG_LEVEL.DEBUG); } catch { /* non-fatal */ }
      }
      P.configure({ apiKey: key });
      this.configured = true;
      log.info('configured');
      this.enableAppleAdsAttribution(P);
      return true;
    } catch (error) {
      log.warn('configure failed', { error });
      return false;
    }
  }

  /**
   * Ask the SDK to collect Apple's AdServices attribution token (iOS only).
   *
   * This is what joins an Apple Ads (App Store Ads) install to the revenue that
   * install later produces: RevenueCat exchanges the token with Apple within 24h
   * and every customer then carries their campaign / ad group. Without it, Apple
   * Ads reports installs and RevenueCat reports revenue and nothing connects the
   * two — see marketing/apple-ads/05-measurement-and-roi.md.
   *
   * AdServices does NOT require ATT consent for standard (campaign-level)
   * attribution, so this runs regardless of the tracking permission. The
   * RevenueCat dashboard's Apple Search Ads integration must also be enabled or
   * the collected token goes nowhere.
   *
   * Fire-and-forget and fully guarded: an older SDK without the method, a
   * rejected promise, or a throw must never affect a purchase flow.
   */

  private enableAppleAdsAttribution(P: any): void {
    if (Platform.OS !== 'ios') return;
    try {
      const enable = P?.enableAdServicesAttributionTokenCollection;
      if (typeof enable !== 'function') {
        log.info('AdServices attribution unavailable in this SDK version');
        return;
      }
      Promise.resolve(enable.call(P))
        .then(() => log.info('AdServices attribution token collection enabled'))
        .catch((error: unknown) => log.warn('AdServices attribution failed', { error }));
    } catch (error) {
      log.warn('AdServices attribution threw', { error });
    }
  }

  /**
   * The raw customerInfo object, for readers that need MORE than the two
   * entitlement booleans - the subscription-health monitor reads willRenew /
   * expirationDate / periodType / billing flags off it. Null when disabled or
   * on any error; also refreshes the entitlement cache, since the info is in
   * hand anyway.
   */
  async getCustomerInfoSnapshot(): Promise<unknown | null> {
    if (!(await this.configure())) return null;
    try {
      const info = await loadPurchases().getCustomerInfo();
      this.cacheFrom(info);
      return info;
    } catch (error) {
      log.warn('getCustomerInfoSnapshot failed', { error });
      return null;
    }
  }

  /** Fresh verified non-subscription receipts, never the product ownership list. */
  async getRecoveryReceiptSnapshot(): Promise<ReceiptSnapshot | null> {
    if (!(await this.configure())) return null;
    try {
      const sdk = loadPurchases();
      await sdk.invalidateCustomerInfoCache();
      const info = await sdk.getCustomerInfo();
      if (typeof info?.originalAppUserId !== 'string' || !info.originalAppUserId ||
          !Array.isArray(info.nonSubscriptionTransactions)) return null;
      const requestDate = Date.parse(info.requestDate);
      // Invalidation can still yield cached information offline. Refuse a stale baseline.
      if (!Number.isFinite(requestDate) || Math.abs(Date.now() - requestDate) > 5 * 60 * 1000) return null;
      const transactions: ReceiptSnapshot['transactions'] = [];
      for (const receipt of info.nonSubscriptionTransactions) {
        if (typeof receipt?.transactionIdentifier !== 'string' || !receipt.transactionIdentifier ||
            typeof receipt?.productIdentifier !== 'string' || !receipt.productIdentifier ||
            !Number.isFinite(Date.parse(receipt.purchaseDate))) return null;
        transactions.push({ id: receipt.transactionIdentifier, productId: storeToAppProductId(receipt.productIdentifier), purchaseDate: Date.parse(receipt.purchaseDate) });
      }
      this.cacheFrom(info);
      return { customerId: info.originalAppUserId, requestDate, transactions };
    } catch (error) {
      log.warn('Purchase recovery receipts unavailable', { error });
      return null;
    }
  }

  /** Current entitlements (all false if disabled / on any error). */
  async getEntitlements(): Promise<RcEntitlements> {
    if (!(await this.configure())) return { adsRemoved: false, premium: false };
    try {
      const info = await loadPurchases().getCustomerInfo();
      return this.cacheFrom(info);
    } catch (error) {
      log.warn('getEntitlements failed', { error });
      return { adsRemoved: false, premium: false };
    }
  }

  /**
   * The current offering (packages for the paywall — annual/monthly/lifetime).
   * Returns null when disabled or on error; callers fall back to static prices.
   */

  async getCurrentOffering(): Promise<any | null> {
    if (!(await this.configure())) return null;
    try {
      const offerings = await loadPurchases().getOfferings();
      return offerings?.current ?? null;
    } catch (error) {
      log.warn('getOfferings failed', { error });
      return null;
    }
  }

  /**
   * The current offering's products, normalised to the structural shape
   * `lib/subscription/planPricing.ts` reads — keyed by APP product id.
   *
   * WHY A SECOND PRICE SOURCE. The paywall's primary catalog is
   * `iapService.getProducts()`, but that is populated by expo-iap and only when
   * the `iap` feature flag is on. A build where RevenueCat drives billing and
   * expo-iap is off would have an empty catalog, and the paywall now refuses to
   * print a price it did not get from a store — so it would show no prices at
   * all in exactly the configuration that CAN take a payment. RevenueCat's own
   * offering carries the same localized `storeProduct`, so it closes that gap.
   *
   * Returns an empty map when RC is disabled or the call fails; the caller then
   * falls back to the expo-iap catalog and, failing that, renders no price.
   */
  async getSubscriptionStoreProducts(): Promise<Record<string, StoreProductLike>> {
    const offering = await this.getCurrentOffering();
    const packages: any[] = offering?.availablePackages ?? [];
    const out: Record<string, StoreProductLike> = {};
    for (const pkg of packages) {
      const sp = pkg?.storeProduct;
      const storeId = storeProductBaseId(sp);
      if (!sp || !storeId) continue;
      // Map back to the app-internal id so callers key off the same ids the
      // rest of the app uses (see lib/subscription/revenueCatProductMap.ts).
      const appId = storeToAppProductId(storeId);
      out[appId] = {
        productId: appId,
        // `priceString` is RC's localized display string; `price` is the numeric
        // amount and `currencyCode` the ISO code. Kept separate on purpose — the
        // pricing module refuses to parse a formatted string into a number.
        displayPrice: typeof sp.priceString === 'string' ? sp.priceString : undefined,
        priceAmount: typeof sp.price === 'number' ? sp.price : undefined,
        currency: typeof sp.currencyCode === 'string' ? sp.currencyCode : undefined,
        // Offer details, where the SDK surfaces them, so the trial copy can be
        // driven by the store rather than by a hand-maintained constant.
        // `introPrice.price === 0` is what makes an intro offer a FREE TRIAL as
        // opposed to a discounted first period. Anything else is reported as a
        // paid intro, which the pricing module reads as "no trial to advertise".
        // A non-numeric price is left UNDECLARED (undefined) rather than guessed
        // — unknown must stay distinguishable from "no offer".
        subscriptionInfoIOS:
          sp.introPrice && typeof sp.introPrice.price === 'number'
            ? {
                introductoryOffer: {
                  paymentMode: sp.introPrice.price === 0 ? 'free-trial' : 'pay-up-front',
                  periodCount: sp.introPrice.cycles ?? 1,
                  period: {
                    unit:
                      typeof sp.introPrice.periodUnit === 'string'
                        ? sp.introPrice.periodUnit.toLowerCase()
                        : undefined,
                    value: sp.introPrice.periodNumberOfUnits,
                  },
                },
              }
            : undefined,
      };
    }
    return out;
  }

  /** Purchase a package from an offering (subscriptions / lifetime). */

  async purchasePackage(pkg: any): Promise<RcPurchaseResult> {
    if (!(await this.configure())) return { success: false, notCharged: true, message: 'Store unavailable.' };
    try {
      const { customerInfo, transaction } = await loadPurchases().purchasePackage(pkg);
      return {
        success: true,
        entitlements: this.cacheFrom(customerInfo),
        transactionId: transaction?.transactionIdentifier,
      };
    } catch (error) {
      return this.mapPurchaseError(error);
    }
  }

  /** Purchase a product by id — subscriptions, consumables, or non-consumables. */
  async purchaseProduct(productId: string): Promise<RcPurchaseResult> {
    if (!(await this.configure())) return { success: false, notCharged: true, message: 'Store unavailable.' };
    let storeInvoked = false;
    try {
      // Translate the internal app id to the store product id at the RC boundary.
      const storeId = appToStoreProductId(productId);
      const P = loadPurchases();

      // ── Subscription products ────────────────────────────────────────────
      // Play Billing V5+ requires subscriptions to be purchased via
      // purchasePackage (offering/package context), NOT via the direct
      // purchaseStoreProduct call. Attempting the direct call on Android returns
      // a billing-unavailable error. Route all subscription SKUs through the
      // current offering; fall back to a direct subscription product fetch only
      // when the offering doesn't contain this SKU (e.g. a new product not yet
      // in the default offering).
      if (isSubscriptionProduct(productId)) {
        const offering = await this.getCurrentOffering();
        // Match on the SDK's `storeProduct.identifier`. This compared
        // `productIdentifier`, which `PurchasesStoreProduct` does not have, so
        // the package lookup could never match on the product and EVERY
        // subscription purchase fell through to the direct
        // `purchaseStoreProduct` path the comment above says fails on Android.
        const pkg = offering?.availablePackages?.find(
          (p: any) => storeProductBaseId(p?.storeProduct) === storeId || p?.identifier === storeId,
        );
        if (pkg) {
          // purchasePackage already handles the configure guard internally.
          storeInvoked = true;
          return await this.purchasePackage(pkg);
        }
        // Fallback: product isn't in the current offering — fetch directly.
        const subCategory = P?.PRODUCT_CATEGORY?.SUBSCRIPTION;
        const subProducts = subCategory
          ? await P.getProducts([storeId], subCategory)
          : await P.getProducts([storeId]);
        if (!subProducts?.length) return { success: false, notCharged: true, message: 'Product not found.' };
        storeInvoked = true;
        const { customerInfo, transaction } = await P.purchaseStoreProduct(subProducts[0]);
        return {
          success: true,
          entitlements: this.cacheFrom(customerInfo),
          transactionId: transaction?.transactionIdentifier,
        };
      }

      // ── Non-subscription products (consumables / non-consumables) ─────────
      // On Android, getProducts defaults to the SUBSCRIPTION category and
      // returns an empty list for in-app products — query NON_SUBSCRIPTION
      // explicitly so the store returns these products.
      const nonSub = P?.PRODUCT_CATEGORY?.NON_SUBSCRIPTION;
      const products = nonSub
        ? await P.getProducts([storeId], nonSub)
        : await P.getProducts([storeId]);
      if (!products?.length) return { success: false, notCharged: true, message: 'Product not found.' };
      storeInvoked = true;
      const { customerInfo, transaction } = await P.purchaseStoreProduct(products[0]);
      return {
        success: true,
        entitlements: this.cacheFrom(customerInfo),
        transactionId: transaction?.transactionIdentifier,
      };
    } catch (error) {
      const mapped = this.mapPurchaseError(error);
      return { ...mapped, notCharged: !storeInvoked || mapped.notCharged === true };
    }
  }

  /**
   * Trial / introductory-offer eligibility for a subscription product.
   *
   * iOS/StoreKit returns a definitive per-user verdict; Android and every
   * disabled/error path return 'unknown' (Google doesn't expose per-user intro
   * eligibility, and Play enforces the real terms at checkout). Never throws —
   * the paywall uses this only to avoid promising a free trial the store won't
   * honor, so 'unknown' safely leaves the trial copy as-is.
   */
  async getIntroEligibility(appProductId: string): Promise<'eligible' | 'ineligible' | 'unknown'> {
    // Only iOS/StoreKit gives a per-user answer; skip the round-trip elsewhere.
    if (Platform.OS !== 'ios') return 'unknown';
    if (!(await this.configure())) return 'unknown';
    try {
      const storeId = appToStoreProductId(appProductId);
      const P = loadPurchases();
      const map = await P.checkTrialOrIntroductoryPriceEligibility([storeId]);
      // INTRO_ELIGIBILITY_STATUS: 0 unknown, 1 ineligible, 2 eligible,
      // 3 no-intro-offer-exists. Treat "no offer" as ineligible — there is no
      // trial to advertise — so the CTA doesn't claim a free trial that can't apply.
      const status = map?.[storeId]?.status;
      if (status === 2) return 'eligible';
      if (status === 1 || status === 3) return 'ineligible';
      return 'unknown';
    } catch (error) {
      log.warn('checkTrialOrIntroductoryPriceEligibility failed', { error });
      return 'unknown';
    }
  }

  /** Restore prior purchases; returns the restored entitlements. */
  async restore(): Promise<RcEntitlements> {
    if (!(await this.configure())) return { adsRemoved: false, premium: false };
    try {
      const info = await loadPurchases().restorePurchases();
      return this.cacheFrom(info);
    } catch (error) {
      log.warn('restore failed', { error });
      return { adsRemoved: false, premium: false };
    }
  }

  /**
   * Restore prior purchases and return every owned product as an APP product id
   * (store→app mapped). Lets IAPService re-apply the benefit for each restored
   * non-consumable (perks, remove-ads, lifetime unlocks) through its normal
   * grant path — not just the ads_removed / premium entitlements. Consumables
   * are included in the raw list but IAPService filters them out (it never
   * restores gems/money). Also refreshes the entitlement cache + listeners.
   *
   * Returns `null` when the restore could not run (SDK not configured, network
   * or store error). It used to return `[]`, which IAPService could not tell
   * apart from "this account owns nothing", so every failure reached the player
   * as "Nothing To Restore" (MON-3).
   */
  async restoreProductIds(): Promise<string[] | null> {
    if (!(await this.configure())) return null;
    try {
      const info = await loadPurchases().restorePurchases();
      this.cacheFrom(info);
      const storeIds: string[] = info?.allPurchasedProductIdentifiers ?? [];
      // De-dupe after mapping (an app id could map from more than one store id).
      return Array.from(new Set(storeIds.map((id) => storeToAppProductId(id))));
    } catch (error) {
      log.warn('restoreProductIds failed', { error });
      return null;
    }
  }

  /** True when the prebuilt RevenueCat Paywall UI is available in this build. */
  hasPaywallUI(): boolean {
    return this.isEnabled() && !!loadPurchasesUI()?.presentPaywallIfNeeded;
  }

  /**
   * Present RevenueCat's prebuilt Paywall (designed in the RC dashboard) — only
   * when the player lacks `requiredEntitlement`. Resolves true if they end up
   * entitled (purchased/restored). Refreshes the entitlement cache afterward.
   * No-op (returns false) when the UI package or a dashboard paywall is absent.
   */
  async presentPaywall(requiredEntitlement: string = RC_ENTITLEMENT_PRO): Promise<boolean> {
    if (!(await this.configure())) return false;
    const UI = loadPurchasesUI();
    if (!UI?.presentPaywallIfNeeded) return false;
    try {
      const result = await UI.presentPaywallIfNeeded({ requiredEntitlementIdentifier: requiredEntitlement });
      await this.getEntitlements();
      // PAYWALL_RESULT.PURCHASED / RESTORED → the user is now entitled.
      return result === 'PURCHASED' || result === 'RESTORED';
    } catch (error) {
      log.warn('presentPaywall failed', { error });
      return false;
    }
  }

  /** Present RevenueCat's Customer Center (manage / cancel / restore / refund). */
  async presentCustomerCenter(): Promise<void> {
    if (!(await this.configure())) return;
    const UI = loadPurchasesUI();
    if (!UI?.presentCustomerCenter) return;
    try {
      await UI.presentCustomerCenter();
      await this.getEntitlements();
    } catch (error) {
      log.warn('presentCustomerCenter failed', { error });
    }
  }

  /**
   * Subscribe to live entitlement changes (renewals, expiry, cross-device
   * restores). Returns an unsubscribe function. No-op when disabled.
   */
  addEntitlementsListener(cb: (e: RcEntitlements) => void): () => void {
    if (!this.isEnabled()) return () => {};
    try {

      const handler = (info: any) => cb(this.cacheFrom(info));
      loadPurchases().addCustomerInfoUpdateListener(handler);
      return () => {
        try {
          loadPurchases().removeCustomerInfoUpdateListener(handler);
        } catch {
          /* ignore */
        }
      };
    } catch (error) {
      log.warn('addEntitlementsListener failed', { error });
      return () => {};
    }
  }

  // ── Ad revenue tracking (RevenueCat "Ads") ─────────────────────────────────
  // Feeds the Ads dashboard. The tracker lives on the core SDK — there is no
  // separate adapter package for React Native — and every one of its methods
  // calls `throwIfNotConfigured()` internally, so a track call on an
  // unconfigured SDK REJECTS. That matters here because these are invoked from
  // AdMob event listeners, a path that (unlike purchases) may never have
  // touched RevenueCat before: `configure()` below is what stops an ad
  // impression from throwing inside the ad SDK's callback.

  /** The SDK's ad tracker, or null when unavailable (old SDK / web / not linked). */
  private adTracker(): Partial<Record<RcAdTrackMethod, RcAdTrackFn>> | null {
    try {
      return loadPurchases()?.adTracker ?? null;
    } catch {
      // `adTracker` is a static getter; a throwing accessor must not reach the caller.
      return null;
    }
  }

  /** True when this build can report ad events to RevenueCat. */
  supportsAdTracking(): boolean {
    return this.isEnabled() && typeof this.adTracker()?.trackAdRevenue === 'function';
  }

  /**
   * Run one tracker call, swallowing everything. Ad callbacks fire on the ad
   * SDK's own thread during playback; an unhandled rejection there is a lost
   * reward or a frozen ad, and no analytics event is worth that.
   */
  private async track(method: RcAdTrackMethod, payload: unknown): Promise<boolean> {
    if (!(await this.configure())) return false;
    try {
      const tracker = this.adTracker();
      const fn = tracker?.[method];
      if (typeof fn !== 'function') return false;
      await fn.call(tracker, payload);
      return true;
    } catch (error) {
      log.warn(`${method} failed`, { error });
      return false;
    }
  }

  /** Report impression-level ad revenue. Resolves false if it could not be sent. */
  trackAdRevenue(payload: RcAdRevenuePayload): Promise<boolean> {
    return this.track('trackAdRevenue', payload);
  }

  /** Report that an ad finished loading (fill). */
  trackAdLoaded(payload: RcAdEventPayload): Promise<boolean> {
    return this.track('trackAdLoaded', payload);
  }

  /** Report that an ad was shown to the player. */
  trackAdDisplayed(payload: RcAdEventPayload): Promise<boolean> {
    return this.track('trackAdDisplayed', payload);
  }

  /** Report a failed ad load (no-fill / error) - carries no impression id. */
  trackAdFailedToLoad(payload: RcAdFailedPayload): Promise<boolean> {
    return this.track('trackAdFailedToLoad', payload);
  }


  private mapPurchaseError(error: any): RcPurchaseResult {
    if (error?.userCancelled) return { success: false, cancelled: true, message: 'Purchase cancelled.' };
    log.warn('purchase failed', { error });
    const code = error?.code === undefined || error?.code === null ? '' : String(error.code);
    if (code === PRODUCT_ALREADY_PURCHASED_CODE) {
      return {
        success: false,
        notCharged: true,
        alreadyOwned: true,
        message: 'You already own this. Tap Restore Purchases to apply it to this save.',
      };
    }
    if (NO_CHARGE_ERROR_CODES.has(code)) {
      return { success: false, notCharged: true, message: error?.message || 'The store did not complete this purchase. You were not charged.' };
    }
    if (code === PAYMENT_PENDING_CODE) {
      return {
        success: false,
        paymentPending: true,
        message: 'Your payment is pending approval. It will be added once the store confirms it.',
      };
    }
    return { success: false, message: error?.message || 'Purchase could not be completed.' };
  }
}

export const revenueCatService = new RevenueCatService();
