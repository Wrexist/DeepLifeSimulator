import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import VerifiedProUpsellModal from '@/components/mobile/Pulse/modals/VerifiedProUpsellModal';
import {
  isStoreGrantedVerifiedPro,
  reconcileSubscriptionBenefits,
} from '@/contexts/game/actions/SubscriptionActions';
import { SUBSCRIPTION_PRODUCTS } from '@/utils/iapConfig';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

/**
 * Review N2: while a DeepLife+ store subscription is active the reconciler
 * re-grants the store-SKU Verified Pro on every pass, so the in-game Cancel on
 * that plan never stuck (and never stopped the real billing). The modal must
 * not offer an in-game cancel for a store-granted plan; it points at the
 * store's subscription settings instead. The in-game cash plan keeps Cancel.
 */

const PERKS_ON = {
  blueCheckmark: true, postBoostMultiplier: 1.25, analyticsUnlocked: true, noAdsInFeed: true, longerPosts: true,
};

function withVerifiedPro(vp: NonNullable<NonNullable<GameState['socialMedia']>['verifiedPro']>): GameState {
  const base = createTestGameState({ weeksLived: 10 });
  return {
    ...base,
    socialMedia: {
      ...(base.socialMedia ?? { followers: 0, influenceLevel: 'novice', totalPosts: 0, viralPosts: 0, brandPartnerships: 0, engagementRate: 0 }),
      verifiedPro: vp,
    },
  };
}

const STORE_VP = { active: true, sku: SUBSCRIPTION_PRODUCTS.PREMIUM_MONTHLY, perksUnlocked: PERKS_ON };
const CASH_VP = { active: true, plan: 'weekly' as const, weeklyPrice: 20, perksUnlocked: PERKS_ON };

describe('isStoreGrantedVerifiedPro', () => {
  it('is true for a store-SKU plan with no cash price, false for the cash plan and for nothing', () => {
    expect(isStoreGrantedVerifiedPro(STORE_VP)).toBe(true);
    expect(isStoreGrantedVerifiedPro(CASH_VP)).toBe(false);
    expect(isStoreGrantedVerifiedPro(undefined)).toBe(false);
  });

  it('the premise: a store plan turned off in game comes back on the next reconcile', () => {
    const cancelled = withVerifiedPro({ ...STORE_VP, active: false });
    const next = reconcileSubscriptionBenefits(cancelled, true, false, true, false, true);
    expect(next.socialMedia?.verifiedPro?.active).toBe(true);
  });
});

describe('VerifiedProUpsellModal offers Cancel only where it can stick', () => {
  function mount(state: GameState) {
    function Harness() {
      const { setGameState } = useGame();
      const [ready, setReady] = React.useState(false);
      useEffect(() => {
        setGameState((prev) => ({ ...prev, socialMedia: state.socialMedia, weeksLived: state.weeksLived }));
        setReady(true);
      }, [setGameState]);
      return ready ? <VerifiedProUpsellModal visible onDismiss={() => {}} /> : null;
    }
    const r = renderWithProviders(<Harness />);
    act(() => {});
    return r;
  }
  const cancelButtons = (r: ReturnType<typeof mount>) =>
    r.renderer.root.findAll((n) => n.props.accessibilityLabel === 'Cancel Verified Pro subscription' && typeof n.props.onPress === 'function');
  const text = (r: ReturnType<typeof mount>) => JSON.stringify(r.renderer.toJSON());

  it('a store-granted plan has no in-game Cancel and names the store settings', () => {
    const r = mount(withVerifiedPro(STORE_VP));
    expect(cancelButtons(r)).toHaveLength(0);
    expect(text(r)).toMatch(/Included with DeepLife\+/);
    expect(text(r)).toMatch(/(App Store|Google Play) settings/);
    expect(text(r)).not.toMatch(/auto-renews from your cash/);
    r.unmount();
  });

  it('the in-game cash plan keeps its Cancel (the control)', () => {
    const r = mount(withVerifiedPro(CASH_VP));
    expect(cancelButtons(r).length).toBeGreaterThan(0);
    r.unmount();
  });
});
