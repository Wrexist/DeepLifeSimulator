import { accent, colors, financeColors, glassOpaque, radius, scrim } from '@/lib/config/theme';
import { kicker as kickerStyle, textCaps, tier1Title, tier2, tier4 } from '@/lib/config/hierarchy';
import { duration, easing, PRESSED_OPACITY } from '@/lib/config/motion';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Modal, View, Text, StyleSheet, ScrollView, Animated, Platform, Pressable } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import { useMoneyActions } from '@/contexts/game/MoneyActionsContext';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { safeSettings } from '@/utils/safeGameState';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { X, Gem, Sparkles, Star, TrendingUp, RefreshCw, ChevronRight } from 'lucide-react-native';
import { scale, responsiveSpacing, verticalScale } from '@/utils/scaling';
import { iapService, restoreAlertCopy } from '@/services/IAPService';
import { requestSubscriptionReconcile } from '@/components/SubscriptionReconciler';
import LoadingSpinner from '@/components/LoadingSpinner';
import DeepLifePlusUpsell from '@/components/DeepLifePlusUpsell';
import DailyGemClaim from '@/components/DailyGemClaim';
import {
  memberUpgradeCost,
  DEEP_LIFE_PLUS_UPGRADE_DISCOUNT,
  hasDeepLifePlusEntitlement,
} from '@/lib/subscription/deepLifePlus';
import { activeGemPromo, formatPromoCountdown } from '@/lib/shop/gemPromo';
import OfferCenterModal from '@/components/OfferCenterModal';
import { currentOffer } from '@/lib/offers';
import { IAP_PRODUCTS, getProductConfig, getProductDisplayMeta, listedPermanentUnlockSuccessors } from '@/utils/iapConfig';
import { isPremiumCreditCardListed } from '@/lib/banking/cardPaymentRail';
import { logger } from '@/utils/logger';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import StoreRow, { GemCountTitle, type StoreRowAction } from '@/components/store/StoreRow';
import FeaturedOfferCard from '@/components/store/FeaturedOfferCard';
import StoreNotice from '@/components/store/StoreNotice';
import StoreObjectThumb from '@/components/store/StoreObjectThumb';
import { STORE_UPGRADE_ART, storeArtFor, type StoreArt } from '@/components/store/storeArt';
import { GEM_UPGRADES, type GemUpgradeId } from '@/lib/config/gemUpgrades';
import { gameAlert } from '@/utils/gameAlert';
import AlertHost from '@/components/ui/AlertHost';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { track } from '@/lib/analytics';
import { nothingToRestoreMessage } from '@/lib/shop/storeAccount';
import {
  isPurchaseCancel,
  offerDisplayName,
  purchaseReceiptBody,
  storeDescription,
  storeDisplayContents,
  storeDisplayName,
} from '@/components/store/storeCopy';

/**
 * Presentation-only companions to the gem-upgrade catalogue (M8). The object
 * art (`STORE_UPGRADE_ART`) and the value words are UI decisions, so they stay
 * out of it; every id/name/description/price comes from `GEM_UPGRADES`, which
 * the reducer reads too.
 */
// OSM-18: no "Most popular" - it came from a static flag, not from anything
// players did.
const UPGRADE_RIBBON: Partial<Record<GemUpgradeId, string>> = {
  immortality: 'Ultimate',
  tycoon: 'Prestige',
  chronomaster: 'Prestige',
};


// Entrance: a short slide-up + fade on the house tokens (`duration.base`,
// `easing.standard`); Reduce Motion lands it in `duration.fast` with no travel.
const ENTER_TRANSLATE = 22;

/** The gem wallet's balance object: one gem, the same one every pack is built from. */
const WALLET_GEM_ART: StoreArt = { key: 'gem', count: 1 };

type StoreTab = 'upgrades' | 'store' | 'perks' | 'gems';

interface GemShopModalProps {
  /** Focused HUD wallet; shares the store's purchase and fulfillment owners. */
  wallet?: boolean;
  visible: boolean;
  onClose: () => void;
  /** Tab to land on when the store opens (deep-linked entry points pass this). */
  initialTab?: StoreTab;
  /**
   * Product whose purchase confirm should open as soon as the catalog is
   * ready (the death screen's Revival Pack row). Goes through the SAME
   * `handlePurchase` every Buy button uses - availability gating, localized
   * pricing and the transaction flow are unchanged.
   */
  initialPurchaseId?: string;
}

// Parse a USD price string ("$4.99") into a number. This is the CONFIG-USD
// anchor: a stable reference used for (a) the Best-Value ranking fallback and
// (b) the value line ONLY when no live store price is available (dev / store
// not configured), in which case the price shown on the card is also the config
// USD price, so a "$" ratio is consistent. The live, currency-honest ratio comes
// from storePriceInfo() below when the SDK exposes a real numeric price.
function usdToNumber(price?: string): number {
  const n = parseFloat(String(price ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

// Compact symbols for the storefront currencies we can render inline; any other
// ISO 4217 code is shown verbatim (e.g. "per 1 SEK").
const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$', EUR: '€', GBP: '£', JPY: '¥', CAD: '$', AUD: '$',
  NZD: '$', CNY: '¥', INR: '₹', KRW: '₩', BRL: 'R$', RUB: '₽',
};

// Extract a NUMERIC price + ISO currency from a loaded store product, if the
// SDK actually exposed them. The legacy adapter (services/expoIapAdapter.ts)
// stringifies `price` for display, so a clean numeric is NOT guaranteed - return
// null unless we can read a finite, positive amount AND a currency code. When
// this returns a value the UI can label the ratio in the REAL storefront
// currency instead of a fabricated "$"; when it returns null the UI omits the
// per-currency ratio for a store-loaded product (a localized price may not be USD).
function storePriceInfo(product: any): { amount: number; currency: string } | null {
  if (!product) return null;
  const rawAmount =
    typeof product.priceAmount === 'number' ? product.priceAmount
    : typeof product.price === 'number' ? product.price
    : NaN;
  const currency =
    typeof product.currency === 'string' ? product.currency
    : typeof product.currencyCode === 'string' ? product.currencyCode
    : typeof product.priceCurrencyCode === 'string' ? product.priceCurrencyCode
    : '';
  if (!Number.isFinite(rawAmount) || rawAmount <= 0 || !currency) return null;
  return { amount: rawAmount, currency };
}

// "≈ 300 gems per €1" (known symbol) or "≈ 300 gems per 1 SEK" (ISO fallback).
function storeRatioLine(gems: number, amount: number, currency: string): string {
  const perUnit = Math.round(gems / amount).toLocaleString('en-US');
  const symbol = CURRENCY_SYMBOLS[currency];
  return symbol ? `≈ ${perUnit} gems per ${symbol}1` : `≈ ${perUnit} gems per 1 ${currency}`;
}

function GemShopModal({ visible, onClose, initialTab, initialPurchaseId, wallet = false }: GemShopModalProps) {
  const insets = useSafeAreaInsets();
  const { buyGoldUpgrade } = useMoneyActions();
  const { saveGame } = useGameActions();
  const settings = useGameSelector((s) => safeSettings(s), shallowEqual);
  // MON-5: whether a Revival Pack CHARGE is currently banked. Distinct from
  // `settings.hasRevivalPack`, which records the purchase and never clears.
  const revivalCharged = useGameSelector((s) => s.revivalPack === true);
  const goldUpgrades = useGameSelector((s) => s.goldUpgrades);
  const perks = useGameSelector((s) => s.perks);
  const gems = useGameSelector((s) => s.stats?.gems ?? 0);

  const [tab, setTab] = useState<StoreTab>(initialTab ?? 'gems');
  // Scoped so ONLY the pressed product shows "Processing…" (not every button),
  // and Restore has its own state. `iapBusy` still locks all controls while any
  // operation is in flight so two purchases can't overlap.
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const iapBusy = purchasingId !== null || restoring;
  const [iapState, setIapState] = useState(() => iapService.getState());

  const reducedMotion = useReducedMotion();

  // Deep-linked entry points (death popup, out-of-gems bridges) retarget the
  // tab each time the store opens; manual tab taps while open are untouched.
  useEffect(() => {
    if (visible && initialTab) setTab(initialTab);
  }, [visible, initialTab]);

  // Reflect the store's live connection/catalog so buy buttons can degrade to a
  // clear "Store unavailable" state instead of failing on tap. Presentation only
  // - no transaction logic here; the app initializes IAP at startup.
  useEffect(() => {
    setIapState(iapService.getState());
    const unsubscribe = iapService.addListener((s) => setIapState(s));
    return unsubscribe;
  }, []);

  // Slide-up + fade entrance (respecting Reduce Motion).
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) {
      progress.setValue(0);
      return;
    }
    progress.setValue(reducedMotion ? 1 : 0);
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: reducedMotion ? duration.fast : duration.base,
      easing: easing.standard,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [visible, reducedMotion, progress]);

  const sheetTranslate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [verticalScale(ENTER_TRANSLATE), 0],
  });

  // True only when the store connected AND a non-empty catalog loaded - mirrors
  // iapService.isStoreAvailable(), but read from local state so the UI re-renders
  // when the catalog finishes loading.
  const storeReady = iapState.isConnected && iapState.products.length > 0;

  const productsById = useMemo(() => {
    const map = new Map<string, any>();
    for (const p of iapState.products) {
      if (p && p.productId) map.set(p.productId, p);
    }
    return map;
  }, [iapState.products]);

  // ── Funnel events: the consumable-IAP funnel used to begin at
  // `purchase_started`, so shop view → buy tap (its largest drop) was
  // unmeasurable. One view per open with the tab it opened to; one dismissal
  // with dwell + the tab the player LEFT from.
  //
  // Fired on MOUNT / UNMOUNT, not on a `visible` transition. The sole mount
  // site (contexts/GemStoreContext) renders `<GemShopModal visible ... />`
  // only while `openTab !== null` and unmounts it on close - `visible` is a
  // literal `true` that never flips, so a visible-keyed dismissal would never
  // fire. Empty deps also mean a deep-link retarget of `initialTab` on the
  // live instance cannot double-fire the view. `tabRef` (updated in its own
  // effect, never in render) carries the exit tab into the unmount cleanup.
  const shopOpenedAt = useRef(0);
  const tabRef = useRef(tab);
  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);
  useEffect(() => {
    if (!visible) return;
    shopOpenedAt.current = Date.now();
    track('iap_shop_viewed', { tab: initialTab ?? 'gems', storeReady });
    return () => {
      if (shopOpenedAt.current === 0) return;
      track('iap_shop_dismissed', {
        tab: tabRef.current,
        dwellMs: Date.now() - shopOpenedAt.current,
      });
      shopOpenedAt.current = 0;
    };
    // Mount/unmount only: `initialTab` and `storeReady` are view-time
    // snapshots, deliberately not triggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Per-SKU availability: an IAP is buyable only if THIS product id actually
  // loaded from the store. `storeReady` (any product loaded) still drives the
  // global banner, but a mixed catalog - most SKUs loaded, one missing - must
  // not present a buyable button for the missing one on a config-price fallback.
  // Gem-SPEND upgrades (handleBuyUpgrade) are not IAPs and are never gated here.
  const isProductAvailable = (id: string): boolean => productsById.has(id);

  // Prefer the store SDK's localized price; fall back to the config USD price.
  const resolveDisplayPrice = (id: string): string => {
    const p = productsById.get(id);
    const localized = p?.displayPrice ?? p?.localizedPrice ?? p?.price;
    if (typeof localized === 'string' && localized.trim().length > 0) return localized;
    return getProductConfig(id)?.price ?? '';
  };

  // ONE availability rule for the price column, in BOTH hosts (the store and
  // the gem wallet), read from the same `isProductAvailable` the buy buttons
  // use. The store used to print the config fallback ($2.99, $79.99) under its
  // own "Store unavailable" notice while the wallet said "Price unavailable" for
  // the same products in the same session (Stage 10 acceptance §4).
  //   loaded                 -> the store's price
  //   whole store offline    -> no price: the one notice at the top says why
  //   this SKU missing only  -> "Price unavailable" (no notice is showing)
  // Presentation only: `moneyAction` still decides the button exactly as
  // before, and `handlePurchase` still receives `resolveDisplayPrice`.
  const priceLabelFor = (id: string, owned = false): string | undefined => {
    if (isProductAvailable(id)) return resolveDisplayPrice(id);
    if (!storeReady || owned) return undefined;
    return 'Price unavailable';
  };

  // Currency-honest value line for a gem pack:
  //  • live store price (numeric + currency) → ratio in the REAL storefront currency
  //  • no store product loaded → the price shown is the config USD price, so a USD
  //    ratio is consistent with the card (dev / store-not-configured fallback)
  //  • store product present but no numeric price (localized-only) → OMIT, since a
  //    "$" ratio next to a possibly-non-USD localized price would mislead.
  const gemValueLine = (id: string, gems: number, perDollarConfig: number): string | undefined => {
    const product = productsById.get(id);
    const info = storePriceInfo(product);
    if (info) return storeRatioLine(gems, info.amount, info.currency);
    if (!product) {
      return perDollarConfig > 0 ? `≈ ${Math.round(perDollarConfig).toLocaleString('en-US')} gems / $1` : undefined;
    }
    return undefined;
  };

  // Real-money CTA label. The price is printed ONCE, on the right of the row
  // above this button, so the button says only what it does (it used to read
  // "Buy · $4.99" beside a standalone "$4.99"). The spoken label (`ctaA11y`)
  // still names the price.
  const buyLabel = (id: string, available: boolean): string => {
    if (!available) return 'Unavailable';
    if (purchasingId === id) return 'Processing…';
    return 'Buy';
  };

  // The row's action, or none. Owned products show their status word instead
  // (see `status` below). While the WHOLE store is offline the buttons are
  // hidden rather than repeating "Unavailable" on every row: the one notice at
  // the top of the sheet says why. Either way the button could not be pressed
  // (`locked` is exactly what it was), so when a purchase is allowed is unchanged.
  const moneyAction = (
    id: string,
    name: string,
    displayPrice: string,
    available: boolean,
    owned: boolean,
    ownedLabel?: string,
  ): StoreRowAction | undefined => {
    if (owned || !storeReady) return undefined;
    return {
      label: buyLabel(id, available),
      onPress: () => handlePurchase(id, name, displayPrice),
      disabled: !available || iapBusy,
      accessibilityLabel: ctaA11y(id, name, displayPrice, owned, available, ownedLabel),
    };
  };

  const ctaA11y = (id: string, name: string, displayPrice: string, owned: boolean, available: boolean, ownedLabel?: string): string => {
    if (owned) return ownedLabel ? `${name}, ${ownedLabel.toLowerCase()}` : `${name}, already owned`;
    if (!available) return `${name}, unavailable`;
    if (purchasingId === id) return `Purchasing ${name}, please wait`;
    return `Buy ${name}${displayPrice ? ` for ${displayPrice}` : ''}`;
  };

  // The five-tier gem ladder with a per-pack gems-per-$ value (computed from the
  // REAL gemAmount / USD price). The truthfully-best gems-per-$ pack earns the
  // "Best Value" badge - not whatever the config's stale bestValue flag claims.
  const gemPacks = useMemo(() => {
    const base = [
      { id: IAP_PRODUCTS.GEMS_100, gems: 100 },
      { id: IAP_PRODUCTS.GEMS_500, gems: 500 },
      { id: IAP_PRODUCTS.GEMS_1000, gems: 1000 },
      { id: IAP_PRODUCTS.GEMS_5000, gems: 5000 },
      { id: IAP_PRODUCTS.GEMS_15000, gems: 15000 },
      { id: IAP_PRODUCTS.GEMS_50000, gems: 50000 },
    ];
    return base.map((p) => {
      const usd = usdToNumber(getProductConfig(p.id)?.price);
      return { ...p, perDollar: usd > 0 ? p.gems / usd : 0 };
    });
  }, []);

  // Best gems-per-money pack earns the badge. Relative ranking is CURRENCY-
  // INVARIANT: every SKU is sold in the same storefront currency, so whichever
  // pack gives the most gems per unit wins regardless of which currency that unit
  // is. We rank by the config USD ratio by default; when the store exposes a
  // numeric price for EVERY pack we rank by those live prices instead (still a
  // like-for-like comparison, same storefront currency).
  const bestGemId = useMemo(() => {
    const priced = gemPacks.map((p) => {
      const info = storePriceInfo(productsById.get(p.id));
      return { id: p.id, storeRatio: info ? p.gems / info.amount : null, configRatio: p.perDollar };
    });
    const allPriced = priced.length > 0 && priced.every((p) => p.storeRatio !== null);
    const ratioOf = (p: (typeof priced)[number]) =>
      allPriced && p.storeRatio !== null ? p.storeRatio : p.configRatio;
    return priced.reduce((best, p) => (ratioOf(p) > ratioOf(best) ? p : best), priced[0]).id;
  }, [gemPacks, productsById]);
  const bestGem = useMemo(
    () => gemPacks.find((p) => p.id === bestGemId) ?? gemPacks[gemPacks.length - 1],
    [gemPacks, bestGemId],
  );

  // Straight to payment - no in-app confirm step. The platform payment sheet
  // (StoreKit / Play Billing) is the confirmation; stacking our own "Confirm
  // Purchase" alert in front of it was a redundant tap with no protection the
  // platform doesn't already give for free (owner decision, 2026-08-30).
  // Transaction logic below is unchanged from the old onPress handler.
  const handlePurchase = async (id: string, name: string, displayPrice: string) => {
    if (iapBusy) {
      gameAlert('Please Wait', 'Another purchase is in progress. Please wait for it to complete.');
      return;
    }
    // Refuse before touching iapService when THIS SKU didn't load - its price on
    // the card is a config fallback, not a real store price, so it isn't buyable.
    if (!isProductAvailable(id)) {
      gameAlert(
        'Item Unavailable',
        'This item isn’t available right now. Please check your connection and try again in a moment.',
      );
      return;
    }

    setPurchasingId(id);
    try {
      logger.info(`Attempting to purchase: ${id} (${name})${displayPrice ? ` for ${displayPrice}` : ''}`);
      const result = await iapService.purchaseProduct(id);
      if (result.success) {
        // IAPService already applies benefits - do not re-apply here.
        //
        // A deep-linked buy (the death screen's Revival Pack row) came
        // here to get ONE thing. Leaving the player parked in the shop
        // afterwards makes them find their own way back to the screen
        // that sent them - and for a revive that screen is the one
        // with the button that spends it. So close the sheet, but only
        // once they have ACKNOWLEDGED the receipt: this sheet hosts
        // the alert (nested AlertHost), so unmounting it while the
        // message is still up would take the message with it.
        const returnAfter = id === initialPurchaseId;
        // OSM-16: say what arrived. The service's "Purchase successful!" only
        // repeated the title.
        gameAlert(
          'Purchase complete',
          purchaseReceiptBody(id),
          returnAfter ? [{ text: 'OK', style: 'default', onPress: onClose }] : undefined,
        );
      } else {
        const errorMessage = result.message || 'Unable to complete purchase. Please try again.';
        if (!isPurchaseCancel(result)) {
          gameAlert('Purchase Failed', errorMessage);
        }
      }
    } catch (error) {
      // The raw exception (a StoreKit/Play code, a JS TypeError) stays in the
      // log; the player gets a sentence they can act on.
      logger.error('Purchase error:', error);
      gameAlert('Purchase Failed', 'Something went wrong with the purchase. Please try again, or contact support if it keeps happening.');
    } finally {
      setPurchasingId(null);
    }
  };

  // Deep-linked purchase target (e.g. the death screen's Revival Pack row):
  // open the standard confirm for that SKU, exactly as if the player had
  // tapped its Buy button. Two gates before it fires. `storeReady`: a slow
  // catalog load must not turn a real product into a premature "Item
  // Unavailable" (and if the store never loads, the tab banner already
  // explains why nothing is buyable). `sheetShown` (the Modal's onShow, i.e.
  // presentation COMPLETE): the confirm is a Modal nested inside this sheet,
  // and iOS refuses a presentation from a view controller whose own
  // presentation is still animating - firing at mount would eat the dialog.
  // At most once per open; the modal unmounts on close, so a ref is the guard.
  const [sheetShown, setSheetShown] = useState(false);
  const autoPurchaseFiredRef = useRef(false);
  useEffect(() => {
    if (!visible || !initialPurchaseId || !storeReady || !sheetShown) return;
    if (autoPurchaseFiredRef.current) return;
    autoPurchaseFiredRef.current = true;
    const name = getProductConfig(initialPurchaseId)?.name ?? initialPurchaseId;
    void handlePurchase(initialPurchaseId, name, resolveDisplayPrice(initialPurchaseId));
    // handlePurchase/resolveDisplayPrice are stable-by-construction inline
    // helpers; the ref (not the dep list) is what makes this once-per-open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialPurchaseId, storeReady, sheetShown]);

  // Gem-spend upgrades (in-game currency, NOT an IAP).
  const handleBuyUpgrade = async (id: string, price: number) => {
    if (gems < price) {
      gameAlert('Insufficient Gems', 'You need more gems to purchase this upgrade.');
      return;
    }
    const isOwned = goldUpgrades?.[id as keyof typeof goldUpgrades];
    if (isOwned) {
      gameAlert('Already Owned', 'You already own this upgrade.');
      return;
    }
    // M8: only claim success when the reducer says it APPLIED. This used to
    // alert "Purchase Successful" unconditionally, because `buyGoldUpgrade`
    // returned void - so a refusal (already owned / too few gems, decided
    // against fresher state than the two gates above read) still told the
    // player their gems had bought something. `buyGoldUpgrade` surfaces the
    // specific reason itself via `showError`, so there is nothing to alert here
    // on refusal.
    if (!buyGoldUpgrade(id)) return;
    // The upgrade commits to game state synchronously here. Persisting can still
    // reject (disk/quota) - swallow it into a clear message rather than letting
    // it bubble as an unhandled rejection. Do NOT claim the purchase failed: the
    // state change stands, and the periodic autosave will retry the write.
    try {
      await saveGame();
      gameAlert('Purchase complete', 'Your upgrade is active.');
    } catch (error) {
      logger.error('Failed to save after gem upgrade purchase:', error);
      gameAlert(
        'Purchase Successful',
        'Your upgrade has been activated. We couldn’t save just now, but it will be saved automatically in a moment.',
      );
    }
  };

  const handleRestorePurchases = async () => {
    if (iapBusy) {
      gameAlert('Please Wait', 'A purchase operation is already in progress.');
      return;
    }
    setRestoring(true);
    try {
      logger.info('Starting purchase restoration...');
      const result = await iapService.restorePurchases();
      // Re-apply DeepLife+ / Remove Ads to this save now (see the helper).
      requestSubscriptionReconcile();
      if (result.status === 'restored') {
        await iapService.loadPurchases();
      }
      // Three outcomes, not two: a store error says so instead of "Nothing To
      // Restore" (MON-3), and an active DeepLife+ member is told so rather
      // than "Restored 0 purchases." (MON-5). Counts still shown (MON-11).
      const copy = restoreAlertCopy(result, nothingToRestoreMessage(Platform.OS));
      gameAlert(copy.title, copy.message, [{ text: 'OK', style: 'default' }]);
    } catch (error) {
      logger.error('Restore purchases error:', error);
      gameAlert('Restore Failed', 'Unable to restore purchases. Please try again or contact support.', [
        { text: 'OK', style: 'default' },
      ]);
    } finally {
      setRestoring(false);
    }
  };

  // ─── Row renderers ───
  //
  // One card fill for every product (StoreRow / FeaturedOfferCard): the tier
  // washes, the tinted rims and the coloured value pills are gone. A value word
  // is a sentence-case kicker. Every handler, label decision and lock below is
  // the one the old ShopItemCard renderers used.

  const kickerOf = (words: (string | undefined | false)[]): string | undefined => {
    const kept = words.filter((w): w is string => typeof w === 'string' && w.length > 0);
    return kept.length > 0 ? kept.join(' · ') : undefined;
  };

  const renderGemPackCard = (p: (typeof gemPacks)[number]) => {
    const config = getProductConfig(p.id);
    const displayPrice = resolveDisplayPrice(p.id);
    const available = isProductAvailable(p.id);
    const name = config?.name ?? `${p.gems.toLocaleString('en-US')} Gems`;
    const kicker = kickerOf([p.id === bestGemId && 'Best value']);
    // "Value climbs with the tier": honest +X% more gems-per-$ vs the smallest
    // pack, appended to the ratio line so bigger packs read as the better deal.
    const baseValueLine = gemValueLine(p.id, p.gems, p.perDollar);
    const smallestPerDollar = gemPacks[0]?.perDollar ?? 0;
    const bonusPct =
      smallestPerDollar > 0 && p.perDollar > smallestPerDollar
        ? Math.round((p.perDollar / smallestPerDollar - 1) * 100)
        : 0;
    const valueLine =
      baseValueLine && bonusPct >= 5 ? `${baseValueLine} · +${bonusPct}% more per $` : baseValueLine;
    // Same rule in both hosts: an unavailable pack shows no config price, no
    // config-derived ratio and no value word computed from them.
    const priceLabel = priceLabelFor(p.id);
    const art = storeArtFor(p.id);
    if (!art) return null;
    return (
      <StoreRow
        key={p.id}
        testID={`store-row-${p.id}`}
        art={art}
        kicker={available ? kicker : undefined}
        title={name}
        titleNode={<GemCountTitle gems={p.gems} />}
        description={wallet ? 'One-time top-up' : undefined}
        priceLabel={priceLabel}
        valueLine={available ? (wallet ? baseValueLine : valueLine) : undefined}
        accessibilityLabel={`${name}, ${priceLabel ?? 'unavailable'}`}
        action={moneyAction(p.id, name, displayPrice, available, false)}
      />
    );
  };

  const renderHero = (
    item: {
      id: string;
      title: string;
      description: string;
      features?: string[];
      valueLine?: string;
      kicker?: string;
      owned: boolean;
      /** Replaces the word "Owned". See the Revival Pack entry. */
      ownedLabel?: string;
    },
    emphasis: 'primary' | 'secondary',
  ) => {
    const displayPrice = resolveDisplayPrice(item.id);
    const available = isProductAvailable(item.id);
    const art = storeArtFor(item.id);
    if (!art) return null;
    return (
      <FeaturedOfferCard
        key={`hero-${item.id}`}
        testID={`store-featured-${item.id}`}
        art={art}
        // OSM-12: a value word needs a price behind it, the same rule as the
        // value line and the gem-pack rows.
        kicker={available ? item.kicker : undefined}
        title={item.title}
        description={item.description}
        features={storeDisplayContents(item.features)}
        valueLine={available ? item.valueLine : undefined}
        priceLabel={priceLabelFor(item.id, item.owned)}
        status={item.owned ? item.ownedLabel ?? 'Owned' : undefined}
        emphasis={emphasis}
        action={moneyAction(item.id, item.title, displayPrice, available, item.owned, item.ownedLabel)}
      />
    );
  };

  const renderMoneyCard = (item: {
    id: string;
    title: string;
    owned?: boolean;
    ownedLabel?: string;
    kicker?: string;
  }) => {
    const displayPrice = resolveDisplayPrice(item.id);
    const owned = item.owned === true;
    const available = isProductAvailable(item.id);
    const art = storeArtFor(item.id);
    if (!art) return null;
    const features = storeDisplayContents(getProductDisplayMeta(item.id).contents);
    return (
      <StoreRow
        key={item.id}
        testID={`store-row-${item.id}`}
        art={art}
        kicker={available ? item.kicker : undefined}
        title={item.title}
        // OSM-21: a row with a contents list says it once - the description
        // restated the same facts ("5% savings APR" twice).
        description={features && features.length > 0 ? undefined : storeDescription(item.id)}
        features={features}
        priceLabel={priceLabelFor(item.id, owned)}
        status={owned ? item.ownedLabel ?? 'Owned' : undefined}
        accessibilityLabel={ctaA11y(item.id, item.title, displayPrice, owned, available, item.ownedLabel)}
        action={moneyAction(item.id, item.title, displayPrice, available, owned, item.ownedLabel)}
      />
    );
  };

  const renderUpgradeCard = (item: {
    id: GemUpgradeId;
    name: string;
    description: string;
    price: number;
    owned: boolean;
    featured?: string;
  }) => {
    // DeepLife+ members pay 20% less - same helper the reducer charges with.
    const cost = memberUpgradeCost(item.price, settings);
    const discounted = cost < item.price;
    const afford = gems >= cost;
    // One value word: a featured tag (e.g. "Most popular") leads when present;
    // otherwise "Permanent" reassures it's a one-time buy.
    const kicker = item.featured ?? 'Permanent';
    // Show the member saving honestly: discounted price + "was X · DeepLife+ 20% off".
    const valueLine = discounted
      ? `DeepLife+ · ${Math.round(DEEP_LIFE_PLUS_UPGRADE_DISCOUNT * 100)}% off (was ${item.price.toLocaleString('en-US')})`
      : undefined;
    // Can't afford it yet: no wide disabled "Not enough gems" button (it crushed
    // the name and copy beside it). A muted "Need N more" from the same two
    // numbers instead. The button was disabled in exactly this case, so when an
    // upgrade can be bought is unchanged.
    const unaffordable = !afford && !item.owned;
    const shortfall = unaffordable ? `Need ${(cost - gems).toLocaleString('en-US')} more` : undefined;
    return (
      <StoreRow
        key={item.id}
        testID={`store-upgrade-${item.id}`}
        art={STORE_UPGRADE_ART[item.id]}
        kicker={kicker}
        title={item.name}
        description={item.description}
        priceLabel={cost.toLocaleString('en-US')}
        priceKind="gems"
        valueLine={valueLine}
        status={item.owned ? 'Owned' : undefined}
        accessibilityLabel={
          item.owned
            ? `${item.name}, already owned`
            : unaffordable
              ? `${item.name}, costs ${cost.toLocaleString('en-US')} gems. ${shortfall}`
              : `${item.name}, costs ${cost.toLocaleString('en-US')} gems`
        }
        shortfall={shortfall}
        action={unaffordable ? undefined : {
          label: 'Redeem',
          onPress: () => handleBuyUpgrade(item.id, cost),
          // `iapBusy` matches the IAP rows on this same screen: while a store
          // purchase or a Restore is in flight the whole shop is locked, so a gem
          // spend can't race an entitlement change mid-transaction.
          disabled: iapBusy,
          accessibilityLabel: `${item.name}, costs ${cost.toLocaleString('en-US')} gems`,
        }}
      />
    );
  };

  // ─── Data ───

  // Honest value line for the featured best-value gem hero (real currency when
  // the store exposes a numeric price; config-$ fallback only when unloaded).
  const bestGemValueLine = gemValueLine(bestGem.id, bestGem.gems, bestGem.perDollar);

  const featured = [
    {
      id: bestGem.id,
      title: getProductConfig(bestGem.id)?.name ?? `${bestGem.gems.toLocaleString('en-US')} Gems`,
      // OSM-12: "best value" is a claim about prices, so it is made only when
      // the store has given us one.
      description: isProductAvailable(bestGem.id)
        ? `${bestGem.gems.toLocaleString('en-US')} gems, the best gem value in the store.`
        : `${bestGem.gems.toLocaleString('en-US')} gems.`,
      valueLine: bestGemValueLine,
      kicker: 'Best value',
      owned: false,
    },
    {
      id: IAP_PRODUCTS.REMOVE_ADS,
      title: 'Remove Ads',
      description: getProductConfig(IAP_PRODUCTS.REMOVE_ADS)?.description ?? 'Ad-free gaming forever.',
      features: getProductDisplayMeta(IAP_PRODUCTS.REMOVE_ADS).contents,
      owned: settings?.adsRemoved === true,
    },
    {
      id: IAP_PRODUCTS.LIFETIME_PREMIUM,
      title: 'Lifetime Premium',
      description: getProductConfig(IAP_PRODUCTS.LIFETIME_PREMIUM)?.description ?? 'No ads, all future updates.',
      features: getProductDisplayMeta(IAP_PRODUCTS.LIFETIME_PREMIUM).contents,
      owned: settings?.lifetimePremium === true,
    },
  ];

  const bundles = [
    {
      id: IAP_PRODUCTS.GEMS_STARTER,
      title: 'Starter Pack',
    },
    {
      id: IAP_PRODUCTS.GEMS_PREMIUM,
      title: 'Premium Pack',
    },
    {
      id: IAP_PRODUCTS.GEMS_ULTIMATE,
      title: 'Ultimate Pack',
    },
    {
      id: IAP_PRODUCTS.GEMS_MEGA,
      title: 'Mega Pack',
    },
  ];

  const storeItems = [
    {
      id: IAP_PRODUCTS.YOUTH_PILL_SINGLE,
      title: 'Youth Pill',
    },
    {
      id: IAP_PRODUCTS.YOUTH_PILL_PACK,
      title: 'Youth Pill Pack (5×)',
    },
    {
      id: IAP_PRODUCTS.MONEY_BOOST,
      title: 'Money Boost',
    },
    {
      id: IAP_PRODUCTS.SKILL_BOOST,
      title: 'Skill Boost',
    },
  ];

  // All FOUR perks the bundle grants - `mindset` was missing, though the
  // Mindset row two entries below reads the very same field. A player who had
  // bought Work Pay Boost, Fast Learner and Good Credit individually saw the
  // $6.99 bundle labelled "Owned" with a greyed-out, untappable button, so the
  // store claimed they owned all perks when they did not, and the cheapest
  // route to Mindset could not be purchased. 2026-07-30 audit UX-2.
  const allPerksOwned = Boolean(
    perks?.workBoost && perks?.mindset && perks?.fastLearner && perks?.goodCredit,
  );
  // Restorable successors of the mixed consumable packs (MON-1 / D1). INERT
  // until the store returns them: a successor id the store did not load is
  // never listed, so the shop cannot show a product with no store price.
  const listedSuccessors = listedPermanentUnlockSuccessors(isProductAvailable);
  const workBoostShopId = listedSuccessors.includes(IAP_PRODUCTS.WORK_BOOST_PERK)
    ? IAP_PRODUCTS.WORK_BOOST_PERK
    : IAP_PRODUCTS.WORK_BOOST;
  const successorOwned: Record<string, boolean> = {
    [IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK]: goldUpgrades?.multiplier === true,
    [IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK]: GEM_UPGRADES.every((u) => Boolean(goldUpgrades?.[u.id])),
    [IAP_PRODUCTS.EVERYTHING_UNLOCK]: settings?.everythingUnlocked === true,
  };
  const permanentUnlockItems = listedSuccessors
    .filter((id) => id !== IAP_PRODUCTS.WORK_BOOST_PERK)
    .map((id) => ({
      id,
      title: getProductConfig(id)?.name ?? id,
      owned: successorOwned[id] === true,
    }));
  const perkItems = [
    {
      id: IAP_PRODUCTS.UNLOCK_ALL_PERKS,
      title: 'Unlock All Perks',
      owned: allPerksOwned,
      kicker: 'Best value',
    },
    {
      // The restorable non-consumable replaces the frozen-consumable SKU once
      // the store returns it (MON-1 / D1); same grant, same object.
      id: workBoostShopId,
      title: 'Work Pay Boost',
      owned: perks?.workBoost === true,
    },
    {
      id: IAP_PRODUCTS.MINDSET,
      // OSM-9: display name only; same SKU and grant. "Mindset" is the life
      // Mindset picked at onboarding, which this perk has nothing to do with.
      title: storeDisplayName(IAP_PRODUCTS.MINDSET),
      owned: perks?.mindset === true,
    },
    {
      id: IAP_PRODUCTS.FAST_LEARNER,
      title: 'Fast Learner',
      owned: perks?.fastLearner === true,
    },
    {
      id: IAP_PRODUCTS.GOOD_CREDIT,
      title: 'Good Credit Score',
      owned: perks?.goodCredit === true,
    },
    {
      id: IAP_PRODUCTS.REMOVE_ADS,
      title: 'Remove Ads',
      owned: settings?.adsRemoved === true,
    },
    {
      id: IAP_PRODUCTS.REVIVE_NOW,
      title: 'Revive Now',
      // A CONSUMABLE, so it is buyable again every time it is spent - unlike
      // the pack below, which Apple allows exactly once per account. Marked
      // "owned" only while a charge is actually banked: the charge is a
      // boolean, so a second purchase on top of an unspent one would take the
      // money and grant nothing. Once spent, this goes back to buyable.
      owned: revivalCharged,
      ownedLabel: 'Ready',
    },
    {
      id: IAP_PRODUCTS.REVIVAL_PACK,
      title: 'Revival Pack',
      // `revivalCharged` matters here too, not just on the card above. Both
      // products bank the SAME boolean charge, so someone who bought Revive Now
      // has a charge but no `hasRevivalPack` - and this card would still be
      // enabled, taking $2.99 for a charge they already hold. Guarding on the
      // charge as well as the purchase record is what stops that. Codex review
      // of #174.
      owned: settings?.hasRevivalPack === true || revivalCharged,
      // The pack is a NON-CONSUMABLE, so once bought it can never be bought
      // again - "Owned" is accurate but says nothing about whether a charge is
      // left. After the revive is spent that reads as though the player still
      // has one. "Ready" / "Used" tells the truth without pretending the
      // product can be repurchased.
      ownedLabel: revivalCharged ? 'Ready' : 'Used',
    },
    {
      id: IAP_PRODUCTS.LIFETIME_PREMIUM,
      title: 'Lifetime Premium',
      owned: settings?.lifetimePremium === true,
    },
  ];

  // The four banking services. They have always had full fulfilment, restore
  // and prestige survival (lib/prestige/accountEntitlements.ts) - and, until
  // 2026-08-26, no purchase UI anywhere: ~$21 of shipped App Store catalog
  // that could not be bought. (Private Banking alone was reachable one
  // rotation week in twelve through the Offer Center.) Owned flags read the
  // same settings keys applyProductBenefitsToState writes; the Mega Pack's
  // "everything unlocked" also grants all four, so its owners see Owned here.
  // Each has its own object in `components/store/storeArt.ts` (card, coin,
  // shop shutter, safe).
  //
  // ECO-5: the Premium Credit Card is listed only as an already-owned row
  // until purchases can be paid by card (`lib/banking/cardPaymentRail.ts`) -
  // before that its cashback floor buys nothing, so it is not on sale here.
  const ownsPremiumCard = settings?.premiumCreditCard === true;
  const bankingItems = [
    ...(isPremiumCreditCardListed(ownsPremiumCard)
      ? [{
        id: IAP_PRODUCTS.PREMIUM_CREDIT_CARD,
        title: 'Premium Credit Card',
        owned: ownsPremiumCard,
      }]
      : []),
    {
      id: IAP_PRODUCTS.FINANCIAL_PLANNING,
      title: 'Financial Planning',
      owned: settings?.financialPlanning === true,
    },
    {
      id: IAP_PRODUCTS.BUSINESS_BANKING,
      title: 'Business Banking',
      owned: settings?.businessBanking === true,
    },
    {
      id: IAP_PRODUCTS.PRIVATE_BANKING,
      title: 'Private Banking',
      owned: settings?.privateBanking === true,
    },
  ];

  // M8: names, descriptions and prices come from the ONE catalogue in
  // `lib/config/gemUpgrades.ts`, which `MoneyActionsContext.buyGoldUpgrade`
  // also reads - so the price shown here and the price charged cannot drift.
  // Only genuinely presentational data (art, value words) is mapped in here.
  const upgrades = GEM_UPGRADES.map((u) => ({
    id: u.id,
    name: u.name,
    description: u.description,
    price: u.cost,
    owned: Boolean(goldUpgrades?.[u.id]),
    featured: UPGRADE_RIBBON[u.id],
  }));

  // "Short on gems?" bridge: if the player can't afford the cheapest upgrade they
  // don't already own (member price), offer a one-tap jump to the Gems tab.
  const cheapestUnownedUpgrade = upgrades
    .filter((u) => !u.owned)
    .reduce((min, u) => Math.min(min, memberUpgradeCost(u.price, settings)), Infinity);
  const shortOnGemsForUpgrades = Number.isFinite(cheapestUnownedUpgrade) && gems < cheapestUnownedUpgrade;

  // An honest limited-time promo (ships disabled - nothing renders until a real
  // store offer is configured; see lib/shop/gemPromo.ts).
  const gemPromo = activeGemPromo(new Date());
  const gemPromoCountdown = gemPromo ? formatPromoCountdown(new Date(), gemPromo.endsAtIso) : '';

  // The RECURRING weekly rotation, distinct from `gemPromo` above (which is the
  // manual, ships-disabled one-off - see the note in `lib/offers/types.ts`).
  // Only the offer's NAME is read here; every price lives inside the Offer
  // Center, where `resolveOfferPrice` can refuse to claim a discount it cannot
  // prove. A name is safe to render without a loaded store product; a price is
  // not.
  const [showOfferCenter, setShowOfferCenter] = useState(false);
  const weeklyOffer = currentOffer(new Date()).offer;

  // Starter offer: highlight the one-time Starter Pack to players who haven't
  // converted yet (no ads-removed / lifetime / DeepLife+). Reuses the existing
  // GEMS_STARTER SKU + its real store price - no new product needed.
  // OSM-18: and not once the store ledger holds any real-money purchase - a
  // "first buy" offer to somebody who has bought is noise.
  const showStarterOffer =
    !hasDeepLifePlusEntitlement(settings) &&
    settings?.adsRemoved !== true &&
    settings?.lifetimePremium !== true &&
    (iapState.purchases ?? []).length === 0;
  const starterOffer = {
    id: IAP_PRODUCTS.GEMS_STARTER,
    title: getProductConfig(IAP_PRODUCTS.GEMS_STARTER)?.name ?? 'Starter Pack',
    description:
      getProductConfig(IAP_PRODUCTS.GEMS_STARTER)?.description ??
      'A big gem head start - your best first buy.',
    features: getProductDisplayMeta(IAP_PRODUCTS.GEMS_STARTER).contents,
    owned: false,
  };

  // One underline colour for every tab: the brand accent (VIS2-24). Each tab
  // used to bring its own (indigo, violet, amber, green).
  const tabs: { id: StoreTab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = wallet ? [
    { id: 'gems', label: 'Top up', icon: Gem },
    { id: 'upgrades', label: 'Spend gems', icon: TrendingUp },
  ] : [
    { id: 'gems', label: 'Gems', icon: Gem },
    { id: 'store', label: 'Featured', icon: Sparkles },
    { id: 'perks', label: 'Perks', icon: Star },
    { id: 'upgrades', label: 'Upgrades', icon: TrendingUp },
  ];

  // ONE inline notice at the top of the sheet while the store is offline,
  // instead of a banner repeated on every tab. Real-money tabs only: the gem
  // upgrades are bought with gems and never depend on the store.
  const showStoreNotice = !storeReady && tab !== 'upgrades';

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      onShow={() => setSheetShown(true)}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" accessibilityElementsHidden>
          <View style={[StyleSheet.absoluteFill, styles.scrim]} />
        </Pressable>

        <Animated.View style={[styles.sheet, { opacity: progress, transform: [{ translateY: sheetTranslate }] }]}>
          {/* Pull handle */}
          <View style={styles.handle} />

          {/* Header - title + balance + close */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleCol}>
              <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
                {wallet ? 'Gem wallet' : 'Store'}
              </Text>
              <Text style={styles.subtitle} maxFontSizeMultiplier={textCaps.body}>
                {wallet ? 'Top up or unlock permanent upgrades.' : 'Gems, unlocks and bundles'}
              </Text>
            </View>
            {/* A neutral chip with the gem glyph in its currency colour. */}
            {!wallet && <View style={styles.balancePill}>
              <Gem size={scale(14)} color={financeColors.premium} />
              <Text style={styles.balanceValue} maxFontSizeMultiplier={textCaps.number}>{gems.toLocaleString('en-US')}</Text>
              <Text style={styles.balanceLabel} maxFontSizeMultiplier={textCaps.body}>Gems</Text>
            </View>}
            <Pressable onPress={onClose} style={({ pressed }) => [styles.closeBtn, pressed && { opacity: PRESSED_OPACITY }]} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel="Close store">
              <X size={scale(18)} color={colors.dark.textSecondary} />
            </Pressable>
          </View>

          {/* Wallet: the gem object and the balance as the hero number. */}
          {wallet && <DepthCard level="e1" padding="compact" style={styles.walletBalance}>
            <View style={styles.walletRow}>
              <StoreObjectThumb art={WALLET_GEM_ART} size={scale(64)} />
              <View style={styles.walletCopy}>
                <NumberHero
                  size="large"
                  label="Available gems"
                  value={gems}
                  format={(n) => Math.round(n).toLocaleString('en-US')}
                />
                <Text style={styles.subtitle} maxFontSizeMultiplier={textCaps.body}>This save's balance. Kept through prestige.</Text>
              </View>
            </View>
          </DepthCard>}

          {/* Tabs */}
          <View style={styles.tabRow}>
            {tabs.map((tabItem) => {
              const Icon = tabItem.icon;
              const isSelected = tab === tabItem.id;
              return (
                <Pressable
                  key={tabItem.id}
                  onPress={() => setTab(tabItem.id)}

                  style={({ pressed }) => [styles.tabBtn, pressed && { opacity: 0.8 }]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${tabItem.label} tab`}
                >
                  <View style={styles.tabContent}>
                    <Icon size={scale(13)} color={isSelected ? colors.dark.text : colors.dark.textMuted} />
                    <Text
                      style={[styles.tabLabel, isSelected && styles.tabLabelActive]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      maxFontSizeMultiplier={textCaps.chrome}
                    >
                      {tabItem.label}
                    </Text>
                  </View>
                  {isSelected ? <View style={styles.tabUnderline} /> : null}
                </Pressable>
              );
            })}
          </View>

          {/* Content */}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* The one store notice, first on the sheet. */}
            {showStoreNotice ? <StoreNotice /> : null}
            {/* DeepLife+ subscription upsell - pinned above every tab. Self-hides
                for members and opens the RevenueCat paywall (or the in-app one). */}
            {!wallet && <DeepLifePlusUpsell variant="banner" surface="gem_shop" />}
            {/* Weekly rotation - an entry point, not an interruption. It states
                which offer is featured and nothing else; the player opens it if
                they want to.

                Shown on BOTH real-money tabs. It lived on `gems` alone at first,
                which put it one tab away from the shop's own front door: the HUD
                button calls `openStore('store')`, so the tab a player actually
                lands on is Featured. A weekly rotation nobody can find is not a
                rotation. Deliberately NOT on `perks`/`upgrades` - those spend
                gems the player already owns, and a real-money pack there is an
                interruption rather than an option. */}
            {!wallet && (tab === 'gems' || tab === 'store') ? (
              <DepthCard
                level="e1"
                padding="compact"
                style={styles.offerCenterRow}
                onPress={() => setShowOfferCenter(true)}
                accessibilityLabel={`Open the offer center. This week: ${offerDisplayName(weeklyOffer)}`}
              >
                <View style={styles.offerCenterInner}>
                  {storeArtFor(weeklyOffer.productId) ? (
                    <StoreObjectThumb art={storeArtFor(weeklyOffer.productId) as StoreArt} size={scale(40)} />
                  ) : null}
                  <View style={styles.offerCenterCopy}>
                    <Text style={styles.offerCenterKicker} maxFontSizeMultiplier={textCaps.kicker}>This week</Text>
                    <Text style={styles.offerCenterTitle} numberOfLines={1} maxFontSizeMultiplier={textCaps.body}>{offerDisplayName(weeklyOffer)}</Text>
                  </View>
                  <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
                </View>
              </DepthCard>
            ) : null}
            {tab === 'gems' ? (
              <>
                {/* Honest limited-time promo (only when a real store offer is live). */}
                {gemPromo ? (
                  <DepthCard level="e1" padding="compact" style={styles.promoCard}>
                    <Text style={styles.sectionKicker} maxFontSizeMultiplier={textCaps.kicker}>{gemPromo.headline}</Text>
                    {gemPromo.subtext ? <Text style={styles.promoSub}>{gemPromo.subtext}</Text> : null}
                    {gemPromoCountdown ? <Text style={styles.promoCountdown}>{gemPromoCountdown}</Text> : null}
                  </DepthCard>
                ) : null}

                {/* One-time Starter Pack highlight for players who haven't
                    converted. A tier-1 card, with a SECONDARY button: the one
                    primary on the sheet belongs to the Featured tab's offer. */}
                {!wallet && showStarterOffer ? (
                  <>
                    <Text style={styles.sectionLabel}>Starter offer</Text>
                    {renderHero(starterOffer, 'secondary')}
                  </>
                ) : null}

                {/* Free daily reward - shares its claim state with the identity
                    card, so a player can only claim once per day from either. */}
                {!wallet && <Text style={[styles.sectionLabel, showStarterOffer && styles.sectionLabelSpaced]}>Free daily reward</Text>}
                {/* The shop sheet is always dark, so keep the claim's dark
                    styling even when the app is in light mode. */}
                {!wallet && <DailyGemClaim onDarkSurface />}
                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>Gem packs</Text>
                {gemPacks.map(renderGemPackCard)}
                {wallet && <><Text style={styles.sectionLabel}>Earn gems too</Text><DailyGemClaim onDarkSurface /><Text style={styles.footnote}>Achievements and challenges also award gems. Buying is optional.</Text></>}
                <Text style={styles.footnote}>
                  Prices are your App Store region’s price, shown and charged at purchase.
                </Text>
              </>
            ) : null}

            {tab === 'store' ? (
              <>
                <Text style={styles.sectionLabel}>Featured</Text>
                {/* The tab's lead: the first featured offer is the tier-1 card
                    with the ONLY primary button on the sheet. The rest of the
                    featured list follows in the same order, as rows. */}
                {featured.slice(0, 1).map((item) => renderHero(item, 'primary'))}
                {featured.slice(1).map((item) => renderMoneyCard(item))}
                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>Bundles</Text>
                {bundles.map(renderMoneyCard)}
                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>Individual items</Text>
                {storeItems.map(renderMoneyCard)}
              </>
            ) : null}

            {tab === 'perks' ? (
              <>
                {perkItems.map(renderMoneyCard)}
                {permanentUnlockItems.length > 0 ? (
                  <>
                    <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>Permanent unlocks</Text>
                    {permanentUnlockItems.map(renderMoneyCard)}
                  </>
                ) : null}
                <Text style={[styles.sectionLabel, styles.sectionLabelSpaced]}>Banking services</Text>
                {bankingItems.map(renderMoneyCard)}
              </>
            ) : null}

            {tab === 'upgrades' ? (
              <>
                <Text style={styles.footnote}>Permanent upgrades - bought with in-game gems.</Text>
                {shortOnGemsForUpgrades ? (
                  <DepthCard
                    level="e1"
                    padding="compact"
                    style={styles.gemBridge}
                    onPress={() => setTab('gems')}
                    accessibilityLabel="Get more gems to unlock upgrades"
                  >
                    <View style={styles.offerCenterInner}>
                      <Gem size={scale(15)} color={financeColors.premium} />
                      <Text style={styles.gemBridgeText} maxFontSizeMultiplier={textCaps.body}>Short on gems? Top up to unlock these upgrades</Text>
                      <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
                    </View>
                  </DepthCard>
                ) : null}
                {upgrades.map(renderUpgradeCard)}
              </>
            ) : null}
          </ScrollView>

          {/* Footer - Restore Purchases. VIS2-21: kept thin. The 44pt button
              is its own breathing room; the old 12pt padding on both sides ate
              enough of an SE viewport to cut the lead card's value line. */}
          <View testID="gem-shop-footer" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, responsiveSpacing.xs) }]}>
            <Pressable
              onPress={handleRestorePurchases}
              disabled={iapBusy}

              style={({ pressed }) => [styles.restoreBtn, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="button"
              accessibilityLabel={restoring ? 'Restoring purchases' : 'Restore purchases'}
              accessibilityState={{ busy: restoring, disabled: iapBusy }}
            >
              {restoring ? (
                <LoadingSpinner visible size="small" color={colors.dark.textSecondary} variant="compact" />
              ) : (
                <RefreshCw size={scale(13)} color={colors.dark.textSecondary} />
              )}
              <Text style={styles.restoreText}>{restoring ? 'Restoring…' : 'Restore purchases'}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>

      {/* NESTED inside this presented Modal (the same iOS-safe nesting
          WhatsNewModal uses in SettingsModal) so it never stacks a sibling
          root Modal. */}
      <OfferCenterModal visible={showOfferCenter} onClose={() => setShowOfferCenter(false)} />
      {/* Same nesting for the in-game alerts: purchase confirms and results
          are raised via gameAlert while this sheet is presented, and the root
          AlertHost's sibling Modal cannot present over it on iOS. This nested
          host registers on top of the gameAlert stack while the shop is up. */}
      <AlertHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  walletBalance: { marginHorizontal: responsiveSpacing.md, marginBottom: responsiveSpacing.md },
  walletRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  walletCopy: { flex: 1, gap: responsiveSpacing.xs },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: { backgroundColor: scrim.modal },
  sheet: {
    height: '88%',
    // Opaque (VIS-9): the dimming belongs to the backdrop. The sheet fill and
    // its four-sided e3 border are the Sheet primitive's tokens.
    backgroundColor: glassOpaque.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.dark.border,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: scale(40),
    height: scale(4),
    borderRadius: radius.pill,
    backgroundColor: colors.dark.borderStrong,
    marginTop: verticalScale(8),
    marginBottom: verticalScale(8),
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.md,
    paddingBottom: verticalScale(12),
    gap: responsiveSpacing.compact,
  },
  headerTitleCol: {
    flex: 1,
  },
  title: { ...tier1Title, color: colors.dark.text },
  subtitle: { ...tier4, color: colors.dark.textSecondary, marginTop: verticalScale(2) },
  balancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    paddingHorizontal: responsiveSpacing.compact,
    minHeight: scale(32),
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.dark.border,
    backgroundColor: colors.dark.surfaceElevated,
  },
  balanceValue: { ...tier2, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  balanceLabel: { ...tier4, color: colors.dark.textSecondary },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dark.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.dark.border,
  },
  // Cells sized to their labels (flexBasis auto), not four equal quarters: in
  // equal cells the longest label ('Upgrades') was wider than its quarter and,
  // centred, ran to the right edge at 390pt - and clipped on web, where
  // adjustsFontSizeToFit does nothing (VIS-22).
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: responsiveSpacing.sm,
    // Structural row divider (Hard Rule #7 exception), not a decorative stripe.
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.dark.border,
  },
  tabBtn: {
    minHeight: 44,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    paddingVertical: verticalScale(10),
    alignItems: 'center',
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    // Four tabs share the row; let the label give rather than overflow.
    maxWidth: '100%',
  },
  tabLabel: { ...tier2, fontWeight: '500', color: colors.dark.textMuted, flexShrink: 1 },
  tabLabelActive: { color: colors.dark.text, fontWeight: '600' },
  // The active-tab underline (Hard Rule #7 exception), in the one accent.
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: '18%',
    right: '18%',
    height: 2,
    borderRadius: radius.pill,
    backgroundColor: accent.brand,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: responsiveSpacing.md,
    paddingBottom: verticalScale(24),
  },
  sectionLabel: {
    ...kickerStyle,
    color: colors.dark.textSecondary,
    marginTop: verticalScale(6),
    marginBottom: verticalScale(10),
  },
  sectionLabelSpaced: {
    marginTop: verticalScale(16),
  },
  sectionKicker: { ...tier2, color: colors.dark.text },
  offerCenterRow: { marginBottom: responsiveSpacing.md },
  offerCenterInner: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.compact },
  offerCenterCopy: { flex: 1, minWidth: 0 },
  offerCenterKicker: { ...kickerStyle, color: colors.dark.textSecondary },
  offerCenterTitle: { ...tier2, color: colors.dark.text },
  promoCard: { marginBottom: responsiveSpacing.md, gap: responsiveSpacing.xs },
  promoSub: { ...tier4, color: colors.dark.textSecondary },
  promoCountdown: { ...tier4, color: colors.dark.textSecondary, fontVariant: ['tabular-nums'] },
  gemBridge: { marginBottom: responsiveSpacing.md },
  gemBridgeText: { ...tier4, flex: 1, color: colors.dark.text },
  footnote: {
    ...tier4,
    // Was a low-alpha gray at ~2.4-3.9:1; the token passes AA on dark cards.
    color: colors.dark.textMuted,
    marginTop: verticalScale(4),
    marginBottom: verticalScale(10),
  },
  footer: {
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: verticalScale(2),
    // Structural divider above the footer (Hard Rule #7 exception).
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
    alignItems: 'center',
  },
  restoreBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    paddingVertical: verticalScale(6),
    paddingHorizontal: responsiveSpacing.compact,
  },
  restoreText: { ...tier4, color: colors.dark.textSecondary },
});

export default React.memo(GemShopModal);
