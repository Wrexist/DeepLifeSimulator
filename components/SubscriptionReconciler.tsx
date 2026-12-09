/**
 * SubscriptionReconciler - keeps subscription-driven state in sync with the live
 * entitlement at the right moments (after subscription data loads + on every
 * foreground, since a subscription can lapse/restore while backgrounded).
 *
 * Two reconciliations, both keyed off the live subscription tier:
 *   1. DeepLife+ benefits - revert the ad-free DeepLife+ granted if it lapsed,
 *      without stripping ad-free owned via the permanent Remove Ads IAP.
 *   2. Legacy Pass season - roll the seasonal pass over (auto-collecting unclaimed
 *      rewards, no silent loss) and re-derive its premium flag from the subscription.
 *
 * Render-free; mount once inside the GameProvider tree.
 */
import { useCallback, useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useSetGameState, useGameSelector } from '@/contexts/game/useGameSelector';
import { subscriptionService } from '@/services/SubscriptionService';
import { iapService } from '@/services/IAPService';
import { revenueCatService } from '@/services/RevenueCatService';
import { reconcileSubscriptionBenefits } from '@/contexts/game/actions/SubscriptionActions';
import { reconcileLegacyPassSeason } from '@/contexts/game/actions/LegacyPassActions';
import { logger } from '@/utils/logger';

/**
 * Ask the mounted reconciler to run now. A Restore from Settings or the gem
 * shop goes through `iapService.restorePurchases()`, which skips subscriptions
 * on the RevenueCat path and relies on the customer-info listener - and the SDK
 * only fires that when the info CHANGES. A subscriber whose flags had been
 * stripped therefore tapped Restore, read "Restored 0 purchases" and kept their
 * ads. Restore surfaces call this so the entitlement is re-applied at once.
 */
const reconcileRequests = new Set<() => void>();
export function requestSubscriptionReconcile(): void {
  reconcileRequests.forEach((run) => run());
}

export function SubscriptionReconciler(): null {
  const setGameState = useSetGameState();
  const runningRef = useRef(false);
  // `weeksLived` is a stable post-load value - its first change signals the save
  // has hydrated (closing the mount-vs-load race), and later changes catch a
  // season rollover that happens mid-session.
  const weeksLived = useGameSelector((s) => s.weeksLived ?? 0);
  // Which LIFE is loaded. A new game started at 18 goes weeksLived 0 -> 0, so
  // `weeksLived` alone never re-ran the reconcile for a fresh save or a slot
  // switch at the same week, and that save kept whatever entitlement flags it
  // was born with (none) until the first week was played.
  const lifeKey = useGameSelector((s) => `${s.lineageId ?? ''}:${s.generationNumber ?? ''}:${s.lifeStartWeek ?? ''}`);

  const reconcile = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      await subscriptionService.waitForInitialization();
      // Refresh RevenueCat entitlements (when enabled) so the reads below see
      // the latest cached ads_removed / premium before applying to game state.
      if (revenueCatService.isEnabled()) {
        await revenueCatService.getEntitlements();
      }
      // Populate the purchase ledger BEFORE reading it. `initialize()` never
      // does, so on a cold start `isAdsRemoved()` was structurally false for
      // every player and this reconcile wrote that false over a paid Remove Ads
      // purchase. 2026-07-30 audit MON-1.
      // Only when the ledger is not already loaded - `reconcile` runs on mount,
      // on every foreground, on every weeksLived change and on every RC
      // entitlement callback, and each unconditional call was a fresh
      // `getPurchaseHistoryAsync()` round trip.
      const alreadyAuthoritative =
        typeof iapService.hasAuthoritativeEntitlementSource === 'function' &&
        iapService.hasAuthoritativeEntitlementSource();
      if (!alreadyAuthoritative && typeof iapService.loadPurchases === 'function') {
        try {
          await iapService.loadPurchases();
        } catch (loadErr) {
          logger.warn('[SubscriptionReconciler] loadPurchases failed; treating entitlements as unknown', { error: loadErr });
        }
      }

      const ownsRemoveAds =
        typeof iapService.isAdsRemoved === 'function' ? iapService.isAdsRemoved() : false;
      // Whether that answer means anything. FALSE = "could not ask", which must
      // never be treated as "owns nothing".
      //
      // When RevenueCat drives subscriptions, only a successful RC fetch
      // counts. `hasAuthoritativeEntitlementSource()` also returns true on the
      // strength of the NATIVE ledger alone - but with RC enabled,
      // `getSubscriptionTier()` reads ONLY the RC cache, so an offline launch
      // where StoreKit's local history loaded while RC never fetched would
      // claim authority from one source while consulting another, and revoke a
      // paying subscriber's benefits until they next came back online.
      const authoritative = revenueCatService.isEnabled()
        ? revenueCatService.entitlementsEverFetched()
        : typeof iapService.hasAuthoritativeEntitlementSource === 'function'
          ? iapService.hasAuthoritativeEntitlementSource()
          : false;

      // Premium access via subscription OR the one-time lifetime unlock - both
      // keep ad-free + the Legacy Pass premium track.
      //
      // R4-MON-4: read AFTER `loadPurchases()`. This was computed above the
      // load, and `hasPremiumAccess()` falls through to `hasLifetimePremium()`
      // → `iapService.hasPurchased(...)`, which reads the ledger the load
      // populates. So on a cold start it was structurally false for a
      // lifetime-premium owner - the same ordering hazard MON-1 fixed for
      // `isAdsRemoved()`, one line higher up.
      const plusActive = subscriptionService.hasPremiumAccess();
      // A store SUBSCRIPTION specifically (not the lifetime unlock): only that
      // purchase grants Pulse Verified Pro, so only it re-grants it after a
      // life boundary or a fresh save (MON-6).
      const storeSubscriptionActive = subscriptionService.getSubscriptionTier() !== 'free';

      const welcomeGrantedElsewhere = subscriptionService.hasGrantedWelcomeGems();
      setGameState((prev) => {
        const afterSub = reconcileSubscriptionBenefits(
          prev, plusActive, ownsRemoveAds, authoritative, welcomeGrantedElsewhere, storeSubscriptionActive,
        );
        // Same `authoritative` flag: "could not ask" must not strip the paid
        // premium track. See the note on `entitlementCheckAuthoritative`.
        return reconcileLegacyPassSeason(afterSub, plusActive, Date.now(), authoritative);
      });
      // Either paid just now or already paid in this save: one-time is spent.
      if (plusActive) subscriptionService.markWelcomeGemsGranted();
    } catch (err) {
      // Never let entitlement reconciliation break the app.
      logger.warn('[SubscriptionReconciler] reconcile failed (non-critical):', { error: err });
    } finally {
      runningRef.current = false;
    }
  }, [setGameState]);

  // Reconcile on mount, on foreground, and whenever the save hydrates / weeks advance.
  useEffect(() => {
    void reconcile();
    const onChange = (next: AppStateStatus) => {
      if (next === 'active') void reconcile();
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [reconcile, weeksLived, lifeKey]);

  useEffect(() => {
    const run = () => { void reconcile(); };
    reconcileRequests.add(run);
    return () => { reconcileRequests.delete(run); };
  }, [reconcile]);

  // Live RevenueCat entitlement changes (renewals, expiry, cross-device
  // restore) → reconcile immediately. No-op when RevenueCat is disabled.
  useEffect(() => {
    const unsub = revenueCatService.addEntitlementsListener(() => {
      void reconcile();
    });
    return unsub;
  }, [reconcile]);

  return null;
}
