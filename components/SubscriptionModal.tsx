/**
 * SubscriptionModal - the DeepLife+ premium paywall.
 *
 * Redesigned (2026-08-24) around one conversion rule: the player must see the
 * value proposition, the price, the plan and the CTA on ONE screen, with ONE
 * dominant action. The previous revision buried the plan selector below a
 * seven-row benefit list and a trial banner, so the single most important
 * conversion element - the price - often sat below the fold. Now:
 *
 *   • Small crest + "Make every life better." headline (2-second value prop).
 *   • FIVE primary benefits; welcome gems + VIP support fold into one quiet
 *     "Plus..." line so the list reads in a glance.
 *   • The plan selector (annual pre-selected, BEST VALUE badge) and the CTA are
 *     PINNED below the scroll area - the price is on screen in every state.
 *   • Gold lives only in the owner's crest and the "+" of the wordmark.
 *
 * LOOK (immersive Stage 9, S2 G2): the crest on a still stage beside the
 * wordmark; the three numeric benefits as numbers ("+25%", the daily gems,
 * "0" ads) read from the constants the game applies (`plusBenefits.ts`); the
 * other benefits as plain lines; the plans as two DepthCards, the chosen one
 * `selected`, "Best value" as a kicker; ONE primary Button in the accent fill
 * (the gold CTA fill is retired, an owner call). Legal links and disclosure
 * text are unchanged.
 *
 * Marketing choices (all App Store compliant - NO countdown timers, fake
 * scarcity, or strike-through "was" prices, per the app's review notes):
 *   • Annual plan pre-selected (higher LTV; users anchor to the default).
 *   • Free trial is the primary hook, but only where it is TRUE (see below).
 *   • Yearly framed per-week - the strongest value cue.
 *   • Every listed benefit is one the game actually grants (kept truthful).
 *
 * ── TWO THINGS THIS SCREEN IS NOT ALLOWED TO GUESS ──────────────────────────
 *
 * THE PRICE. Every figure here used to come from the static `SUBSCRIPTION_CONFIGS`
 * map ('$4.99' / '$49.99'), so a player on a non-US storefront read a US-dollar
 * price they would never be charged, and the derived "SAVE n%" and per-week
 * lines were computed from those same USD constants. Prices now come from the
 * store for THIS player (`useSubscriptionPrices`), and when the store has not
 * given us one the screen shows a placeholder and refuses to present a purchase
 * CTA rather than printing a number it cannot stand behind.
 *
 * THE TRIAL. The trial claim was shown whenever eligibility was not a definite
 * 'ineligible' - which is every Android user, every build without RevenueCat
 * keys, and every failed lookup. So a returning subscriber who had already spent
 * their trial was shown a "free" CTA and charged in full on tap.
 * `resolveTrialClaim` now separates a hard promise (store confirms the offer AND
 * this player's eligibility) from conditional copy that is true either way.
 */
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Platform,
  Linking,
  type ImageSourcePropType,
} from 'react-native';
import { X, Check, ShieldCheck } from 'lucide-react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { scale, responsiveSpacing } from '@/utils/scaling';
import { colors, financeColors, glassOpaque, radius, scrim } from '@/lib/config/theme';
import { kicker as kickerStyle, numberStyles, textCaps, tier1Title, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import HeroStage from '@/components/stage/HeroStage';
import PlusBenefitStrip from '@/components/store/PlusBenefitStrip';
import { PLUS_NUMBER_BENEFIT_IDS } from '@/components/store/plusBenefits';
import { subscriptionService } from '@/services/SubscriptionService';
import { revenueCatService } from '@/services/RevenueCatService';
import { track } from '@/lib/analytics';
import { logger } from '@/utils/logger';
import { applyDeepLifePlusBenefits } from '@/contexts/game/actions/SubscriptionActions';
import { PRIVACY_POLICY_URL, TERMS_OF_USE_URL } from '@/lib/config/appConfig';
import {
  DEEP_LIFE_PLUS_PLANS,
  DEEP_LIFE_PLUS_BENEFITS,
  DEEP_LIFE_PLUS_LIFETIME,
  DEEP_LIFE_PLUS_FREE_TRIAL_DAYS,
  DEEP_LIFE_PLUS_WELCOME_GEMS,
  isDeepLifePlusActive,
  permanentPremiumSource,
  type DeepLifePlusPlan,
} from '@/lib/subscription/deepLifePlus';
import {
  perWeekPrice,
  yearlySavingsPercent,
  storeFreeTrialDays,
  resolveTrialClaim,
  type PlanPrice,
} from '@/lib/subscription/planPricing';
import { useSubscriptionPrices, useOnceLatch } from '@/hooks/useSubscriptionPrices';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface Props {
  visible: boolean;
  onClose: () => void;
}

// The five benefits that sell the membership in a glance. Three are numbers
// and render as the number strip (`PLUS_NUMBER_BENEFIT_IDS`); the other two are
// plain lines. Welcome gems and VIP support are real perks but weak headliners
// - they collapse into the single "Plus..." line below the list. All seven
// still appear on the post-purchase welcome panel, where completeness matters.
const PRIMARY_BENEFIT_IDS = ['no_ads', 'daily_gems', 'income_boost', 'legacy_premium', 'cosmetics'];
const LINE_BENEFIT_IDS = PRIMARY_BENEFIT_IDS.filter(
  (id) => !(PLUS_NUMBER_BENEFIT_IDS as readonly string[]).includes(id),
);

// The DeepLife+ crest - the owner's illustrated gold crown on its dark
// gold-framed plate. The same file backs the avatar badge in
// `DeepLifePlusUpsell`, so the mark a player taps on the player card is the
// mark that greets them here.
const CREST_ART: ImageSourcePropType = require('@/assets/images/deeplife-plus-crest.webp');

export default function SubscriptionModal({ visible, onClose }: Props) {
  const reducedMotion = useReducedMotion();
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();

  const yearlyPlan = useMemo(
    () => DEEP_LIFE_PLUS_PLANS.find((p) => p.period === 'yearly') ?? DEEP_LIFE_PLUS_PLANS[0],
    [],
  );
  const monthlyPlan = useMemo(
    () => DEEP_LIFE_PLUS_PLANS.find((p) => p.period === 'monthly'),
    [],
  );
  // Annual pre-selected - the higher-LTV default that users anchor to.
  const [selected, setSelected] = useState<DeepLifePlusPlan>(yearlyPlan);
  const [lifetime, setLifetime] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Set once the purchase completes, so the sheet can hand the player a welcome
  // instead of dropping them back on the sales pitch they just accepted.
  const [purchased, setPurchased] = useState<null | { lifetime: boolean }>(null);
  // Premium owned FOREVER through a purchase recorded in the save (D14). The
  // Mega Pack grants lifetime premium under its own product id, so the store
  // ledger behind `isDeepLifePlusActive` never sees it; without this the sheet
  // sold "Subscribe" to a player who already owns everything it lists.
  const included = useGameSelector((s) => permanentPremiumSource(s?.settings));
  // `active` gates every selling surface below (plans, trial, pay-once card).
  const active = isDeepLifePlusActive() || included !== null;

  // Store-confirmed intro-offer eligibility for the selected plan (checked below).
  const [introStatus, setIntroStatus] = useState<'eligible' | 'ineligible' | 'unknown'>('unknown');

  // ── Live, localized prices ────────────────────────────────────────────────
  const pricedIds = useMemo(
    () =>
      [yearlyPlan?.productId, monthlyPlan?.productId, DEEP_LIFE_PLUS_LIFETIME.productId].filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    [yearlyPlan, monthlyPlan],
  );
  const prices = useSubscriptionPrices(pricedIds, visible && !active);
  const yearlyPrice = prices.priceFor(yearlyPlan?.productId ?? '');
  const monthlyPrice = prices.priceFor(monthlyPlan?.productId ?? '');
  const lifetimePrice = prices.priceFor(DEEP_LIFE_PLUS_LIFETIME.productId);
  const selectedPrice = lifetime ? lifetimePrice : prices.priceFor(selected.productId);

  /**
   * What to print for a plan.
   *
   * `store-disabled` is the ONLY state that falls back to the config price: no
   * store exists in that build, so nothing can be charged and no wrong number
   * can lead to a wrong payment - it keeps the layout reviewable in Expo Go and
   * the web preview, with the CTA disabled (the same way GemShopModal degrades).
   * Every other state shows a placeholder, because there a purchase COULD still
   * be attempted and a stale USD figure would be a false price.
   */
  const priceLabel = useCallback(
    (resolved: PlanPrice, configPrice: string): string => {
      if (resolved.fromStore) return resolved.displayPrice;
      return prices.state === 'store-disabled' ? configPrice : '-';
    },
    [prices.state],
  );

  // Derived value framing - silent unless it can be computed from real,
  // same-currency store prices (see lib/subscription/planPricing.ts).
  const perWeek = useMemo(() => perWeekPrice(yearlyPrice), [yearlyPrice]);
  const savingsPct = useMemo(
    () => yearlySavingsPercent(monthlyPrice, yearlyPrice),
    [monthlyPrice, yearlyPrice],
  );

  // ── What we may claim about the free trial ────────────────────────────────
  // Two independent questions: does the PRODUCT carry a free-trial offer (the
  // store's product data), and may THIS player still use it (the per-user
  // eligibility check below). Only a yes to both earns the free-trial CTA;
  // a partial answer gets copy that holds either way.
  const trial = useMemo(() => {
    if (active || lifetime) return { claim: 'none' as const, days: 0 };
    const product = prices.productFor(selected.productId);
    return resolveTrialClaim({
      eligibility: introStatus,
      storeTrialDays: storeFreeTrialDays(product),
      configuredTrialDays: DEEP_LIFE_PLUS_FREE_TRIAL_DAYS,
    });
  }, [active, lifetime, prices, selected.productId, introStatus]);
  const trialDays = trial.days;
  const trialPromised = trial.claim === 'promise';
  const trialMentioned = trial.claim !== 'none';

  // Can the player actually buy right now? Gated on having a real price to show
  // them - presenting a purchase button beside a price we could not load is the
  // failure this whole screen was rebuilt to prevent.
  const canPurchase = selectedPrice.fromStore;

  // No ambient motion: the gold pulse behind the crest and the light sweep
  // across the CTA were removed in the plain pass (owner, 2026-12-12: "less
  // AI look"). The screen is still; the price and the button do the work.

  // ── Funnel instrumentation ────────────────────────────────────────────────
  // `once` keeps the per-open events (viewed, intro offer shown) to one each per
  // presentation, so a re-render caused by a price landing cannot inflate them.
  const once = useOnceLatch();
  const openedAt = useRef<number>(0);
  const planTouched = useRef(false);

  useEffect(() => {
    if (!visible) {
      once.reset();
      planTouched.current = false;
      openedAt.current = 0;
      // Reset the post-purchase view, or reopening the paywall later would greet
      // the player with the same welcome panel instead of their member state.
      // Safe to do here: `handleClose` has already read `purchased` from its own
      // closure by this point, so the dismissal event stays correctly suppressed
      // for a session that ended in a purchase.
      setPurchased(null);
      setMessage(null);
      return;
    }
    // Stamp open time and fire the view exactly ONCE per open, together, inside
    // the latch. Re-running this effect on a plan selection (the reason
    // `selected.productId` is a dep - it is captured as `defaultProductId`
    // below) must not re-stamp `openedAt`, or `paywall_dismissed.dwellMs` would
    // measure time since the last plan tap instead of since open.
    if (once.fire('viewed')) {
      openedAt.current = Date.now();
      // `defaultProductId` = the pre-selected plan. `paywall_plan_selected`
      // fires only on a TAP, so without this the default's share of purchases
      // was invisible - most buyers never touch the selector.
      track('paywall_viewed', {
        surface: 'deeplife_plus',
        alreadyActive: active,
        defaultProductId: selected.productId,
      });
    }
  }, [visible, active, once, selected.productId]);

  // Record that a trial was actually PRESENTED, and in which form. Without this
  // the trial cannot be evaluated: a conditional mention and a hard promise
  // convert very differently, and the split between them is decided by store
  // data we do not otherwise log.
  useEffect(() => {
    if (!visible || trial.claim === 'none') return;
    if (!once.fire(`intro:${trial.claim}:${trialDays}`)) return;
    track('paywall_intro_offer_shown', {
      surface: 'deeplife_plus',
      claim: trial.claim,
      days: trialDays,
      productId: selected.productId,
    });
  }, [visible, trial.claim, trialDays, selected.productId, once]);

  /**
   * Report a dismissal with enough context to tell the two kinds apart: a player
   * who never touched a plan was not interested, while one who selected a plan
   * and then left was lost at the price or the terms. `dwellMs` separates both
   * from an accidental open.
   */
  const handleClose = useCallback(() => {
    if (openedAt.current > 0 && !purchased) {
      track('paywall_dismissed', {
        surface: 'deeplife_plus',
        dwellMs: Date.now() - openedAt.current,
        planTouched: planTouched.current,
        selectedProductId: lifetime ? DEEP_LIFE_PLUS_LIFETIME.productId : selected.productId,
        priceState: prices.state,
        trialClaim: trial.claim,
      });
    }
    onClose();
  }, [onClose, purchased, lifetime, selected.productId, prices.state, trial.claim]);

  // Re-check StoreKit/RevenueCat intro-offer eligibility for the selected plan
  // whenever the sheet opens or the plan changes. Best-effort: any failure
  // leaves 'unknown', which `resolveTrialClaim` downgrades to conditional copy
  // rather than a promise.
  useEffect(() => {
    if (!visible || active || lifetime) return;
    let cancelled = false;
    setIntroStatus('unknown'); // reset while re-checking the newly selected plan
    void revenueCatService.getIntroEligibility(selected.productId).then((status) => {
      if (!cancelled) setIntroStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, [visible, active, lifetime, selected.productId]);

  // A REF, not the `busy` state, is what actually closes the double-tap window.
  // `setBusy(true)` does not update `busy` until React re-renders, so two taps
  // landing in one batch would both read `busy === false` and both open a store
  // sheet - the same gate-then-act shape that has produced double-grant bugs in
  // this repo (CLAUDE.md §4.4). The ref flips synchronously, so the second tap
  // is refused before it can reach the store. `busy` is kept for the UI.
  const purchaseInFlight = useRef(false);

  const handleSubscribe = useCallback(async () => {
    if (purchaseInFlight.current || busy || !canPurchase) return;
    purchaseInFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const productId = lifetime ? DEEP_LIFE_PLUS_LIFETIME.productId : selected.productId;
      track('paywall_cta_tapped', {
        surface: 'deeplife_plus',
        productId,
        trialClaim: trial.claim,
        // The price the player was actually looking at when they committed -
        // the only way to reconcile the funnel against a storefront's real tiers.
        displayPrice: selectedPrice.displayPrice,
        currency: selectedPrice.currency,
      });
      // purchase_started / _succeeded / _cancelled / _failed are emitted centrally
      // by IAPService.purchaseProduct, so they are not repeated here.
      const res = await subscriptionService.purchasePremium(productId);
      if (res.success) {
        const welcomeGrantedElsewhere = subscriptionService.hasGrantedWelcomeGems();
        setGameState((prev) => applyDeepLifePlusBenefits(prev, { welcomeGrantedElsewhere }));
        subscriptionService.markWelcomeGemsGranted();
        void saveGame?.(false);
        // Distinct from purchase_succeeded: that says the store took the money,
        // this says the entitlement reached the save. A gap between the two is a
        // fulfilment bug that would otherwise only ever surface as a support email.
        track('premium_activated', {
          surface: 'deeplife_plus',
          productId,
          kind: lifetime ? 'lifetime' : selected.period,
        });
        setPurchased({ lifetime });
        setMessage(null);
      } else {
        setMessage(res.message || 'Purchase could not be completed.');
      }
    } catch (error) {
      logger.error('[SubscriptionModal] purchase failed', { productId: selected.productId, error });
      setMessage('Something went wrong. Please try again.');
    } finally {
      purchaseInFlight.current = false;
      setBusy(false);
    }
  }, [busy, canPurchase, lifetime, selected, trial.claim, selectedPrice, setGameState, saveGame]);

  const handleRestore = useCallback(async () => {
    if (purchaseInFlight.current || busy) return;
    purchaseInFlight.current = true; // shared latch: never restore mid-purchase
    setBusy(true);
    setMessage(null);
    track('restore_started', { surface: 'deeplife_plus' });
    try {
      await subscriptionService.restoreSubscriptions();
      if (isDeepLifePlusActive()) {
        const welcomeGrantedElsewhere = subscriptionService.hasGrantedWelcomeGems();
        setGameState((prev) => applyDeepLifePlusBenefits(prev, { welcomeGrantedElsewhere }));
        subscriptionService.markWelcomeGemsGranted();
        void saveGame?.(false);
        track('restore_succeeded', { surface: 'deeplife_plus' });
        setMessage('Subscription restored.');
      } else {
        // Not an error: a player with nothing to restore is the common case.
        // Tracked apart from a failure so a spike in genuine restore FAILURES -
        // the ones that cost a paying player their entitlement - stays visible.
        track('restore_failed', { surface: 'deeplife_plus', reason: 'nothing_to_restore' });
        setMessage('No active subscription found to restore.');
      }
    } catch (error) {
      logger.error('[SubscriptionModal] restore failed', { error });
      track('restore_failed', { surface: 'deeplife_plus', reason: 'error' });
      setMessage('Could not restore purchases. Please try again.');
    } finally {
      purchaseInFlight.current = false;
      setBusy(false);
    }
  }, [busy, setGameState, saveGame]);

  const handleManage = useCallback(() => {
    // Prefer RevenueCat's Customer Center (manage/cancel/restore/refund) when
    // available; otherwise open the platform's subscription-management page.
    if (revenueCatService.hasPaywallUI()) {
      void revenueCatService.presentCustomerCenter();
      return;
    }
    void subscriptionService.cancelSubscription(selected.productId);
  }, [selected]);

  const openLink = useCallback((url: string, what: string) => {
    Linking.openURL(url).catch((error) => {
      logger.error('[SubscriptionModal] failed to open link', { what, error });
      setMessage("Couldn't open this link. Please try again.");
    });
  }, []);
  const openTerms = useCallback(() => openLink(TERMS_OF_USE_URL, 'terms'), [openLink]);
  const openPrivacy = useCallback(() => openLink(PRIVACY_POLICY_URL, 'privacy'), [openLink]);

  // Plan selection is a funnel step in its own right: a player who switches to
  // monthly, or to the pay-once option, is telling us the default did not fit.
  const trackPlan = useCallback((productId: string, planKind: string) => {
    planTouched.current = true;
    track('paywall_plan_selected', { surface: 'deeplife_plus', productId, plan: planKind });
  }, []);
  const selectYearly = useCallback(() => {
    setLifetime(false);
    setSelected(yearlyPlan);
    trackPlan(yearlyPlan.productId, 'yearly');
  }, [yearlyPlan, trackPlan]);
  const selectPlan = useCallback((plan: DeepLifePlusPlan) => {
    setLifetime(false);
    setSelected(plan);
    trackPlan(plan.productId, plan.period);
  }, [trackPlan]);
  const selectLifetime = useCallback(() => {
    setLifetime(true);
    trackPlan(DEEP_LIFE_PLUS_LIFETIME.productId, 'lifetime');
  }, [trackPlan]);

  const lineBenefits = DEEP_LIFE_PLUS_BENEFITS.filter((b) => LINE_BENEFIT_IDS.includes(b.id));

  // ── Primary CTA ───────────────────────────────────────────────────────────
  // A four-state machine, because "we could not load the price" and "the store
  // is not present in this build" are different situations with different right
  // answers, and neither may end in a purchase button next to a made-up figure.
  //
  //   active          → Manage. No selling to an existing member.
  //   loading         → Disabled placeholder; the price is still arriving.
  //   store-disabled  → Disabled. Nothing here can charge anyone (Expo Go, web).
  //   unavailable     → RETRY, not a dead end: a store IS present, it just has
  //                     not answered, and the player must not be stuck.
  //   ready           → The real CTA, trial-led only where the trial is real.
  const selectedLabel = lifetime
    ? priceLabel(lifetimePrice, DEEP_LIFE_PLUS_LIFETIME.price)
    : priceLabel(selectedPrice, selected.price);
  //   included        → Close. Owned forever through a one-time purchase, so
  //                     there is nothing to manage (the footer keeps Manage
  //                     for anyone who also holds a subscription).
  const ctaMode: 'included' | 'manage' | 'loading' | 'disabled' | 'retry' | 'buy' = included
    ? 'included'
    : active
    ? 'manage'
    : canPurchase
      ? 'buy'
      : prices.state === 'loading'
        ? 'loading'
        : prices.state === 'store-disabled'
          ? 'disabled'
          : 'retry';

  const ctaTitle =
    ctaMode === 'included'
      ? included === 'mega_pack'
        ? 'Included with your Mega Pack'
        : 'Included with Lifetime Premium'
      : ctaMode === 'manage'
      ? 'Manage subscription'
      : ctaMode === 'loading'
        ? 'Loading plans…'
        : ctaMode === 'disabled'
          ? 'Store unavailable'
          : ctaMode === 'retry'
            ? 'Retry'
            : lifetime
              ? `Unlock Forever · ${selectedLabel}`
              // A free-trial headline is a hard promise about THIS player's next
              // charge, so it is reserved for a store-confirmed eligible trial.
              // Everyone else is shown the price they will actually be charged.
              : trialPromised
                ? `Start ${trialDays}-Day Free Trial`
                : `Continue · ${selectedLabel} ${selected.unit}`;

  const ctaSub =
    ctaMode === 'included'
      ? 'Lifetime premium - nothing to buy, never expires'
      : ctaMode === 'manage'
      ? undefined
      : ctaMode === 'loading'
        ? 'Fetching prices from the store'
        : ctaMode === 'disabled'
          ? 'Purchases are not available in this build'
          : ctaMode === 'retry'
            ? "We couldn't reach the store - tap to try again"
            : lifetime
              ? 'One-time payment · yours forever, never renews'
              : trialPromised
                ? `${trialDays} days free, then ${selectedLabel} ${selected.unit} · cancel anytime`
                : trialMentioned
                  // True whether or not this particular player still qualifies:
                  // it describes the OFFER, and the store decides who gets it.
                  ? `${selectedLabel} ${selected.unit} · includes a ${trialDays}-day free trial for new subscribers`
                  : 'Cancel anytime';

  const ctaDisabled = busy || ctaMode === 'loading' || ctaMode === 'disabled';
  const onCtaPress = ctaMode === 'included'
    ? handleClose
    : ctaMode === 'manage'
    ? handleManage
    : ctaMode === 'retry'
      ? prices.reload
      : handleSubscribe;

  const yearlySelected = !lifetime && selected.period === 'yearly';
  const monthlySelected = !lifetime && selected.period === 'monthly';

  return (
    <Modal visible={visible} transparent animationType={reducedMotion ? 'fade' : 'slide'} onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Close */}
          <Pressable
            onPress={handleClose}
            style={({ pressed }) => [styles.closeBtn, pressed && { opacity: PRESSED_OPACITY }]}
            accessibilityRole="button"
            accessibilityLabel="Close DeepLife Plus"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <X size={scale(20)} color={colors.dark.textSecondary} />
          </Pressable>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Hero - the crest on a still stage, the wordmark and the
                2-second value proposition beside it. Left-aligned. */}
            <View style={styles.hero}>
              <View style={styles.crestStage}>
                <HeroStage
                  source={CREST_ART}
                  size="thumb"
                  glow="none"
                  idle="none"
                  scrimEdges={false}
                  testID="plus-crest-stage"
                />
              </View>
              <View style={styles.heroCopy}>
                <Text style={styles.brand} accessibilityRole="header" maxFontSizeMultiplier={textCaps.chrome}>
                  DeepLife<Text style={styles.brandPlus}>+</Text>
                </Text>
                <Text style={styles.tagline} maxFontSizeMultiplier={textCaps.body}>
                  {purchased
                    ? "You're in. Here's everything you just unlocked."
                    : active
                      ? 'Your premium benefits are ready to use.'
                      : 'Make every life better.'}
                </Text>
              </View>
            </View>

            {active || purchased ? (
              <Text style={styles.plusLine}>
                {included === 'mega_pack' && !purchased
                  ? 'Included with your Mega Pack.'
                  : 'Included during an active trial or subscription. Lifetime premium does not expire.'}
              </Text>
            ) : null}

            {/* The three numeric benefits as numbers, then the other two as
                plain lines. */}
            <DepthCard level="e1" padding="compact" style={styles.benefits}>
              <PlusBenefitStrip />
              {lineBenefits.map((b) => (
                <View key={b.id} style={styles.benefitLine}>
                  <Text style={styles.benefitTitle} maxFontSizeMultiplier={textCaps.body}>{b.title}</Text>
                  <Text style={styles.benefitDesc} maxFontSizeMultiplier={textCaps.body}>{b.description}</Text>
                </View>
              ))}
            </DepthCard>

            {/* The rest of the value, in one quiet line - real perks, weak
                headliners. Kept truthful: both are granted on join. */}
            {!active && !purchased ? (
              <Text style={styles.plusLine}>
                Plus {DEEP_LIFE_PLUS_WELCOME_GEMS} welcome gems and VIP support when you join.
              </Text>
            ) : null}

            {/* Pay-once alternative - a secondary path, styled quiet. */}
            {!active && !purchased ? (
              <DepthCard
                level="e1"
                padding="compact"
                selected={lifetime}
                onPress={selectLifetime}
                accessibilityLabel={`Unlock forever, one-time ${priceLabel(lifetimePrice, DEEP_LIFE_PLUS_LIFETIME.price)}`}
                testID="plus-plan-lifetime"
              >
                <View style={styles.lifetimeRow}>
                  <View style={styles.lifetimeLeft}>
                    <Text style={styles.lifetimeTitle}>Prefer to pay once?</Text>
                    <Text style={styles.lifetimeSub}>Unlock forever · no subscription, never renews</Text>
                  </View>
                  <Text style={styles.lifetimePrice} maxFontSizeMultiplier={textCaps.number}>
                    {priceLabel(lifetimePrice, DEEP_LIFE_PLUS_LIFETIME.price)}
                  </Text>
                </View>
              </DepthCard>
            ) : null}

            {/* ── The activation moment ──────────────────────────────────
                A purchase used to end with a one-line string under the plan
                selector the player had just accepted - no acknowledgement, no
                statement of what they now have, and nothing to do next. That is
                the moment a subscriber decides whether the charge was a good
                idea, and the first premium perk they actually USE is the best
                predictor of whether they renew.

                So: name what they unlocked, and point them at the fastest one to
                feel - the welcome gems are already in their balance, granted by
                `applyDeepLifePlusBenefits` in the same handler. */}
            {purchased ? (
              <DepthCard level="e1" padding="md" style={styles.welcome}>
                <Text style={styles.welcomeTitle}>
                  {purchased.lifetime ? 'Premium unlocked - forever' : 'Welcome to DeepLife+'}
                </Text>
                <Text style={styles.welcomeSub}>
                  Every perk below is live right now. Your welcome gems are already in your
                  balance.
                </Text>
                {DEEP_LIFE_PLUS_BENEFITS.map((b) => (
                  <View key={b.id} style={styles.welcomeRow}>
                    <Check size={scale(14)} color={colors.dark.textSecondary} />
                    <Text style={styles.welcomeRowText}>{b.title}</Text>
                  </View>
                ))}
              </DepthCard>
            ) : null}

            {message ? <Text style={styles.message}>{message}</Text> : null}
          </ScrollView>

          {/* Plan selector - PINNED below the scroll so price + plan + CTA are
              on screen together in every state. Annual pre-selected. */}
          {!active && !purchased ? (
            <View style={styles.plansRow}>
              {/* Annual */}
              <DepthCard
                level="e1"
                padding="compact"
                selected={yearlySelected}
                onPress={selectYearly}
                style={styles.planCard}
                accessibilityLabel={`Annual plan, best value, ${priceLabel(yearlyPrice, yearlyPlan.price)} per year${savingsPct ? `, save ${savingsPct} percent` : ''}`}
                testID="plus-plan-yearly"
              >
                {/* "save n%" only when provable from two real, same-currency
                    store prices - never from config USD. "Best value" is the
                    plan's own standing word. */}
                <Text style={styles.planKicker} maxFontSizeMultiplier={textCaps.kicker}>
                  {savingsPct ? `Best value · save ${savingsPct}%` : 'Best value'}
                </Text>
                <Text style={styles.planPeriod}>Annual</Text>
                <Text style={styles.planPrice} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={textCaps.number}>
                  {priceLabel(yearlyPrice, yearlyPlan.price)}
                </Text>
                <Text style={styles.planUnit}>per year</Text>
                {perWeek ? <Text style={styles.planPerWeek}>{perWeek} a week</Text> : null}
              </DepthCard>

              {/* Monthly */}
              {DEEP_LIFE_PLUS_PLANS.filter((p) => p.period === 'monthly').map((plan) => (
                <DepthCard
                  key={plan.period}
                  level="e1"
                  padding="compact"
                  selected={monthlySelected}
                  onPress={() => selectPlan(plan)}
                  style={styles.planCard}
                  accessibilityLabel={`Monthly plan, ${priceLabel(monthlyPrice, plan.price)} per month`}
                  testID="plus-plan-monthly"
                >
                  {/* Keeps the two cards' rows aligned under the annual kicker. */}
                  <Text style={styles.planKicker} maxFontSizeMultiplier={textCaps.kicker}> </Text>
                  <Text style={styles.planPeriod}>Monthly</Text>
                  <Text style={styles.planPrice} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={textCaps.number}>
                    {priceLabel(monthlyPrice, plan.price)}
                  </Text>
                  <Text style={styles.planUnit}>per month</Text>
                  <Text style={styles.planPerWeek}>billed monthly</Text>
                </DepthCard>
              ))}
            </View>
          ) : null}

          {/* Primary CTA - the one primary on the sheet. After a purchase it
              becomes the way OUT of the sheet, so a new subscriber is never
              left tapping a buy button for something they already own. */}
          <Button
            label={purchased ? 'Start playing' : ctaTitle}
            onPress={purchased ? handleClose : onCtaPress}
            disabled={!purchased && ctaDisabled}
            loading={busy}
            size="lg"
            fullWidth
            style={styles.cta}
            accessibilityLabel={purchased ? 'Start playing with DeepLife Plus' : ctaTitle}
            testID="plus-cta"
          />
          {purchased ? (
            <Text style={styles.ctaSub}>Your perks are active from this week on</Text>
          ) : ctaSub ? (
            <Text style={styles.ctaSub}>{ctaSub}</Text>
          ) : null}

          {/* Compact reassurance line */}
          {!active && !purchased ? (
            <View style={styles.trustRow}>
              <ShieldCheck size={scale(13)} color={colors.dark.textMuted} />
              <Text style={styles.trustText}>
                Cancel anytime ·{' '}
                {Platform.select({ ios: 'Secure via App Store', android: 'Secure via Google Play', default: 'Secure payment' })}
              </Text>
            </View>
          ) : null}

          {/* Footer links */}
          <View style={styles.footerRow}>
            <Pressable onPress={handleRestore} disabled={busy} accessibilityRole="button" accessibilityLabel="Restore purchases" style={({ pressed }) => [styles.footerHit, pressed && { opacity: PRESSED_OPACITY }]}>
              <Text style={styles.footerLink}>Restore</Text>
            </Pressable>
            <Text style={styles.footerDivider}>·</Text>
            <Pressable onPress={handleManage} accessibilityRole="button" accessibilityLabel="Manage subscription" style={({ pressed }) => [styles.footerHit, pressed && { opacity: PRESSED_OPACITY }]}>
              <Text style={styles.footerLink}>Manage</Text>
            </Pressable>
            <Text style={styles.footerDivider}>·</Text>
            <Pressable onPress={openTerms} accessibilityRole="link" accessibilityLabel="Terms of Use" style={({ pressed }) => [styles.footerHit, pressed && { opacity: PRESSED_OPACITY }]}>
              <Text style={styles.footerLink}>Terms of Use</Text>
            </Pressable>
            <Text style={styles.footerDivider}>·</Text>
            <Pressable onPress={openPrivacy} accessibilityRole="link" accessibilityLabel="Privacy Policy" style={({ pressed }) => [styles.footerHit, pressed && { opacity: PRESSED_OPACITY }]}>
              <Text style={styles.footerLink}>Privacy</Text>
            </Pressable>
          </View>

          {/* ── Compliant legal disclosure ───────────────────────────────────
              Apple requires the recurring nature, the price and the billing
              period to be clear before purchase. The price quoted here is the
              SAME resolved store price shown on the plan card and the CTA -
              they read from one value, so the disclosure and the button can
              never quote different figures. When no price could be loaded the
              disclosure says so plainly instead of inventing one; the CTA is a
              retry in that state, so nothing can be bought on an unstated price. */}
          <Text style={styles.legal}>
            {purchased
              ? purchased.lifetime
                ? 'One-time purchase - no subscription, nothing renews.'
                : 'Your subscription renews automatically until cancelled. Manage or cancel anytime in your store account.'
              : included
                ? 'Owned through a one-time purchase - no subscription, nothing renews.'
              : active
                ? 'Manage or cancel anytime in your store account.'
                : lifetime
                  ? 'One-time purchase. Yours forever - no subscription, never renews.'
                  : prices.state === 'store-disabled'
                    // Prices ARE on screen in this state (the config fallback,
                    // shown only where nothing can be purchased), so claiming
                    // none loaded would contradict the cards right above.
                    ? 'Purchases are unavailable in this build. Prices shown are indicative - the store always shows your exact price and renewal terms before any charge.'
                    : !canPurchase
                      ? 'Prices could not be loaded from the store. Your exact price and renewal terms are always shown by the store before any charge.'
                      : trialPromised
                        ? `${trialDays}-day free trial, then ${selectedLabel} ${selected.unit}. Auto-renews until cancelled; cancel at least 24 hours before it renews to avoid charges. Manage in your store account.`
                        : trialMentioned
                          ? `${selectedLabel} ${selected.unit}, auto-renewing until cancelled. New subscribers may be eligible for a ${trialDays}-day free trial - the store confirms your exact terms before you are charged. Cancel at least 24 hours before renewal to avoid charges.`
                          : `${selectedLabel} ${selected.unit}. Auto-renews until cancelled. Manage or cancel anytime in your store account.`}
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: scrim.modal },
  sheet: {
    maxHeight: '94%',
    backgroundColor: glassOpaque.sheet,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    borderWidth: 1,
    borderColor: colors.dark.border,
    paddingHorizontal: responsiveSpacing.md,
    paddingTop: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.md,
  },
  closeBtn: {
    position: 'absolute',
    top: scale(14),
    right: scale(14),
    zIndex: 5,
    width: scale(34),
    height: scale(34),
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.dark.surfaceInset,
  },
  // flexShrink lets the scroll area shrink within the maxHeight-clamped sheet so
  // the PINNED region below it (plan selector, CTA, trust, footer, legal) stays
  // visible while the content (hero, benefits, pay-once row) scrolls internally.
  // That pinning is the redesign's core conversion move: the price is on screen
  // in every state, on every device height.
  scroll: { flexShrink: 1 },
  scrollContent: { paddingBottom: scale(4), gap: responsiveSpacing.sm },

  // Hero: crest stage left, wordmark and tagline right. Left-aligned.
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
    paddingTop: scale(6),
    paddingRight: scale(40),
    paddingBottom: responsiveSpacing.xs,
  },
  crestStage: { width: scale(64), height: scale(56) },
  heroCopy: { flex: 1, gap: scale(2) },
  brand: { ...tier1Title, color: colors.dark.text },
  brandPlus: { color: financeColors.premium },
  tagline: { ...tier3, color: colors.dark.textSecondary },

  benefits: { gap: responsiveSpacing.sm },
  benefitLine: { gap: scale(2), paddingHorizontal: responsiveSpacing.sm },
  benefitTitle: { ...tier2, color: colors.dark.text },
  benefitDesc: { ...tier4, color: colors.dark.textSecondary },
  plusLine: { ...tier4, color: colors.dark.textSecondary },

  // Pay-once row - present but quiet; the subscription is the primary path.
  lifetimeRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.compact },
  lifetimeLeft: { flex: 1 },
  lifetimeTitle: { ...tier2, color: colors.dark.text },
  lifetimeSub: { ...tier4, color: colors.dark.textSecondary, marginTop: scale(1) },
  lifetimePrice: { ...tier2, color: colors.dark.text, fontVariant: ['tabular-nums'] },

  message: { ...tier2, color: colors.dark.text, marginTop: responsiveSpacing.sm },

  // Activation moment: one e1 card, full four-sided border (Hard Rule #7).
  welcome: { gap: scale(2) },
  welcomeTitle: { ...tier2, color: colors.dark.text },
  welcomeSub: { ...tier4, color: colors.dark.textSecondary, marginTop: scale(2), marginBottom: responsiveSpacing.sm },
  welcomeRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm, paddingVertical: scale(3) },
  welcomeRowText: { ...tier3, color: colors.dark.text, flexShrink: 1 },

  // Plans - pinned. The price is the largest number on the sheet.
  // A structural hairline (a section divider, allowed by Hard Rule #7): the
  // plans are pinned under the scroll, and without it the last scrolled card
  // read as clipped by the plans instead of continuing under a footer.
  plansRow: {
    flexDirection: 'row',
    gap: responsiveSpacing.compact,
    marginTop: responsiveSpacing.compact,
    paddingTop: responsiveSpacing.compact,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
  },
  planCard: { flex: 1, gap: scale(2) },
  planKicker: { ...kickerStyle, color: colors.dark.textSecondary },
  planPeriod: { ...tier4, color: colors.dark.textSecondary },
  planPrice: { ...numberStyles.large, color: colors.dark.text },
  planUnit: { ...tier4, color: colors.dark.textMuted },
  planPerWeek: { ...tier4, color: colors.dark.textSecondary, marginTop: scale(2) },

  cta: { marginTop: responsiveSpacing.compact },
  ctaSub: { ...tier4, color: colors.dark.textSecondary, textAlign: 'left', marginTop: responsiveSpacing.xs },

  // Trust + footer - one quiet reassurance line, then the required links.
  trustRow: { flexDirection: 'row', alignItems: 'center', gap: scale(5), marginTop: responsiveSpacing.sm },
  trustText: { ...tier4, color: colors.dark.textMuted },
  // flexWrap: on narrow phones the four links ("Restore · Manage · Terms of
  // Use · Privacy") overflow a single 390pt row - wrapping keeps every link
  // reachable (Apple reviewers tap these).
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.xs,
  },
  footerHit: { minHeight: MIN_TARGET, justifyContent: 'center' },
  footerLink: { ...tier4, color: colors.dark.textSecondary },
  footerDivider: { ...tier4, color: colors.dark.textMuted },
  legal: { ...tier4, color: colors.dark.textMuted, textAlign: 'left', marginTop: responsiveSpacing.xs },
});
