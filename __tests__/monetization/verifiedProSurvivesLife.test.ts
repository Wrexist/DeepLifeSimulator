/**
 * MON-6 (2026-12 audit): the Pulse Verified Pro bonus from a DeepLife+ store
 * subscription was granted only at purchase fulfilment. `socialMedia` is per
 * life, so prestige, an heir, a Time Machine rewind or a New Game in another
 * slot dropped it for good while the subscription was still paid, and the
 * reconciler only ever REVOKED it.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import { applyVerifiedProSubscriptionToState } from '@/services/IAPService';
import { reconcileSubscriptionBenefits } from '@/contexts/game/actions/SubscriptionActions';
import { carryAccountLevelEntitlements } from '@/lib/prestige/accountEntitlements';
import { SUBSCRIPTION_PRODUCTS } from '@/utils/iapConfig';
import type { GameState } from '@/contexts/game/types';

const storeSku = SUBSCRIPTION_PRODUCTS.PREMIUM_MONTHLY;

function subscribedViaStore(): GameState {
  const s = createTestGameState();
  expect(applyVerifiedProSubscriptionToState(s, storeSku)).toBe(true);
  return reconcileSubscriptionBenefits(s, true, false, true, false, true);
}

/** A new life: fresh per-life state with the account-level carry applied. */
function nextLife(old: GameState): GameState {
  const fresh = createTestGameState();
  return carryAccountLevelEntitlements(old, fresh);
}

describe('store-subscription Verified Pro across a life boundary (MON-6)', () => {
  it('the premise: a new life comes back without it', () => {
    const after = nextLife(subscribedViaStore());
    expect(after.socialMedia?.verifiedPro?.active).not.toBe(true);
  });

  it('is re-granted by the reconciler while the subscription is active, without re-crediting followers', () => {
    const after = nextLife(subscribedViaStore());
    const followersBefore = after.socialMedia?.followers ?? 0;

    const reconciled = reconcileSubscriptionBenefits(after, true, false, true, false, true);

    expect(reconciled.socialMedia?.verifiedPro?.active).toBe(true);
    expect(reconciled.socialMedia?.verifiedPro?.perksUnlocked.postBoostMultiplier).toBe(1.25);
    expect(reconciled.socialMedia?.verifiedPro?.sku).toBe(storeSku);
    expect(reconciled.userProfile.verified).toBe(true);
    expect(reconciled.socialMedia?.followers ?? 0).toBe(followersBefore);
    // Pure: the input state is not mutated.
    expect(after.socialMedia?.verifiedPro?.active).not.toBe(true);
  });

  it('is not granted for lifetime premium alone (plusActive without a subscription)', () => {
    const s = createTestGameState();
    const reconciled = reconcileSubscriptionBenefits(s, true, false, true, false, false);
    expect(reconciled.socialMedia?.verifiedPro?.active).not.toBe(true);
  });

  it('leaves an active in-game cash plan untouched', () => {
    const s = createTestGameState();
    s.socialMedia = {
      ...(s.socialMedia ?? { followers: 0, influenceLevel: 'novice', totalPosts: 0, viralPosts: 0, brandPartnerships: 0, engagementRate: 0 }),
      verifiedPro: {
        active: true,
        plan: 'weekly',
        weeklyPrice: 50,
        startedWeek: s.weeksLived,
        perksUnlocked: { blueCheckmark: true, postBoostMultiplier: 1.25, analyticsUnlocked: true, noAdsInFeed: true, longerPosts: true },
      },
    };
    const reconciled = reconcileSubscriptionBenefits(s, true, false, true, false, true);
    expect(reconciled.socialMedia?.verifiedPro).toBe(s.socialMedia.verifiedPro);
  });

  it('still lapses when the subscription ends after a re-grant', () => {
    const regranted = reconcileSubscriptionBenefits(nextLife(subscribedViaStore()), true, false, true, false, true);
    const lapsed = reconcileSubscriptionBenefits(regranted, false, false, true);
    expect(lapsed.socialMedia?.verifiedPro?.active).toBe(false);
  });
});
