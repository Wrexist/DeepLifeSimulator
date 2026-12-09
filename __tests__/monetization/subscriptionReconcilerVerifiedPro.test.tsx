/**
 * MON-6 follow-up: `reconcileSubscriptionBenefits` learned a 6th argument
 * (`storeSubscriptionActive`) that re-grants Pulse Verified Pro to a store
 * subscriber after a life boundary, but `SubscriptionReconciler` never passed
 * it, so the default `false` made the re-grant dead code in production.
 * This drives the real component and checks the grant reaches state.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

let state: GameState = createTestGameState();
const setGameState = jest.fn((updater: GameState | ((prev: GameState) => GameState)) => {
  state = typeof updater === 'function' ? updater(state) : updater;
});

jest.mock('@/contexts/game/useGameSelector', () => ({
  useSetGameState: () => setGameState,
  useGameSelector: (sel: (s: GameState) => unknown) => sel(state),
}));

const tier = { value: 'premium' as string };
const premium = { value: true };
jest.mock('@/services/SubscriptionService', () => ({
  subscriptionService: {
    waitForInitialization: jest.fn(async () => undefined),
    hasPremiumAccess: () => premium.value,
    getSubscriptionTier: () => tier.value,
    hasGrantedWelcomeGems: () => true,
    markWelcomeGemsGranted: jest.fn(),
  },
}));
jest.mock('@/services/IAPService', () => ({
  // The real grant helper is what the action module calls; only the service
  // singleton is stubbed.
  ...jest.requireActual('@/services/IAPService'),
  iapService: {
    hasAuthoritativeEntitlementSource: () => true,
    loadPurchases: jest.fn(async () => undefined),
    isAdsRemoved: () => false,
  },
}));
jest.mock('@/services/RevenueCatService', () => ({
  revenueCatService: {
    isEnabled: () => false,
    getEntitlements: jest.fn(async () => undefined),
    entitlementsEverFetched: () => true,
    addEntitlementsListener: () => () => undefined,
  },
}));

// eslint-disable-next-line import/first
import { SubscriptionReconciler } from '@/components/SubscriptionReconciler';

async function runReconcile(): Promise<void> {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    r = TestRenderer.create(<SubscriptionReconciler />);
    await Promise.resolve();
  });
  // Let the async reconcile chain settle.
  for (let i = 0; i < 5; i++) {
    await act(async () => { await Promise.resolve(); });
  }
  act(() => r.unmount());
}

describe('SubscriptionReconciler re-grants a store subscriber\'s Verified Pro', () => {
  beforeEach(() => {
    state = createTestGameState();
    setGameState.mockClear();
  });

  it('grants Verified Pro on a fresh save when a store subscription is active', async () => {
    tier.value = 'premium';
    premium.value = true;
    expect(state.socialMedia?.verifiedPro?.active).toBe(false);
    await runReconcile();
    expect(setGameState).toHaveBeenCalled();
    expect(state.socialMedia?.verifiedPro?.active).toBe(true);
  });

  it('does not grant it for premium access without a store subscription (lifetime unlock)', async () => {
    tier.value = 'free';
    premium.value = true;
    await runReconcile();
    expect(setGameState).toHaveBeenCalled();
    expect(state.socialMedia?.verifiedPro?.active).toBe(false);
  });
});
