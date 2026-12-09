/**
 * MON-1 / jury D1: every permanent unlock sold inside a CONSUMABLE has a
 * restorable NON-CONSUMABLE successor.
 *
 * The stores never return a consumable to Restore Purchases, so the Premium
 * Pack's Money Multiplier, the Ultimate Pack's gold upgrades, the Mega Pack's
 * Everything Unlocked and Work Pay Boost (frozen as a Consumable) could not
 * come back after a reinstall or on a new device. A product's type cannot
 * change, so each gets a new non-consumable that carries the permanent half.
 *
 * Old SKUs and their grants are untouched; the switch where the packs stop
 * granting the unlock is an owner step (docs/IAP-PERMANENT-UNLOCKS.md).
 */
import {
  CONSUMABLE_PRODUCTS,
  IAP_PRODUCTS,
  NON_CONSUMABLE_PRODUCTS,
  PERMANENT_UNLOCK_SUCCESSORS,
  getAllProductIds,
  getProductConfig,
  hasPermanentEntitlements,
  isConsumableProduct,
  isNonConsumableProduct,
  listedPermanentUnlockSuccessors,
  restorableSuccessorFor,
} from '@/utils/iapConfig';
import { IAPService, applyProductBenefitsToState } from '@/services/IAPService';
import { revenueCatService } from '@/services/RevenueCatService';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const mockStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
} }));
jest.mock('@/services/RevenueCatService', () => ({
  ...jest.requireActual('@/services/RevenueCatService'),
  revenueCatService: {
    isEnabled: jest.fn(() => true),
    cachedEntitlements: () => ({ adsRemoved: false, premium: false }),
    getRecoveryReceiptSnapshot: jest.fn(async () => null),
    purchaseProduct: jest.fn(),
    restoreProductIds: jest.fn(async () => []),
  },
}));
jest.mock('@/utils/safeStorage', () => ({
  safeGetItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  safeSetItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); return true; }),
  safeRemoveItem: jest.fn(async (key: string) => { mockStorage.delete(key); return true; }),
}));
jest.mock('@/services/expoIapAdapter', () => ({
  IAPResponseCode: { OK: 0, USER_CANCELED: 1, ERROR: 2, DEFERRED: 3 },
  getPurchaseHistoryAsync: jest.fn(),
}));

const { readEntitlements } = jest.requireActual('@/services/RevenueCatService') as typeof import('@/services/RevenueCatService');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nativeAdapter = require('@/services/expoIapAdapter') as { getPurchaseHistoryAsync: jest.Mock };

/** Fields that are a QUANTITY: re-applied on every Restore, they would mint. */
const QUANTITY_FIELDS = ['gems', 'money', 'youthPills', 'skillBoost', 'revival'] as const;

const mixedConsumables = CONSUMABLE_PRODUCTS.filter((id) => hasPermanentEntitlements(id));

/** True boolean leaves of the entitlement maps after applying a product. */
function permanentFlags(productId: string, entitlementsOnly: boolean): Set<string> {
  const state: GameState = createTestGameState();
  const config = getProductConfig(productId);
  if (!config) throw new Error(`no config for ${productId}`);
  applyProductBenefitsToState(state, config, productId, { entitlementsOnly });
  const out = new Set<string>();
  const maps: Record<string, unknown> = { settings: state.settings, goldUpgrades: state.goldUpgrades, perks: state.perks };
  for (const [name, map] of Object.entries(maps)) {
    for (const [key, value] of Object.entries((map ?? {}) as Record<string, unknown>)) {
      if (value === true) out.add(`${name}.${key}`);
    }
  }
  return out;
}

describe('every consumable with a permanent unlock maps to a restorable successor', () => {
  it('the catalogue still has mixed consumables, so this proves something', () => {
    expect(mixedConsumables.length).toBeGreaterThan(0);
  });

  it('each one has a successor', () => {
    for (const id of mixedConsumables) {
      expect(`${id} -> ${restorableSuccessorFor(id) ?? 'NONE'}`).not.toMatch(/NONE$/);
    }
  });

  it('every successor is a registered NON-consumable product with a config', () => {
    for (const successor of Object.values(PERMANENT_UNLOCK_SUCCESSORS)) {
      expect(getAllProductIds()).toContain(successor);
      expect(NON_CONSUMABLE_PRODUCTS).toContain(successor);
      expect(isNonConsumableProduct(successor)).toBe(true);
      expect(isConsumableProduct(successor)).toBe(false);
      expect(getProductConfig(successor)).toBeDefined();
    }
  });

  it('a successor carries no quantity, so Restore can re-apply it in full', () => {
    for (const successor of Object.values(PERMANENT_UNLOCK_SUCCESSORS)) {
      const config = getProductConfig(successor) as Record<string, unknown>;
      for (const field of QUANTITY_FIELDS) {
        expect(`${successor}.${field}: ${String(config[field])}`).toBe(`${successor}.${field}: undefined`);
      }
    }
  });

  it('a successor grants everything permanent its consumable grants', () => {
    for (const id of mixedConsumables) {
      const successor = restorableSuccessorFor(id)!;
      const fromPack = permanentFlags(id, /* entitlementsOnly */ true);
      const fromSuccessor = permanentFlags(successor, false);
      expect(fromPack.size).toBeGreaterThan(0);
      const missing = [...fromPack].filter((flag) => !fromSuccessor.has(flag));
      expect(`${successor} missing: ${missing.join(', ')}`).toBe(`${successor} missing: `);
    }
  });

  it('old SKUs are untouched: still consumables, still granting their unlock', () => {
    expect(isConsumableProduct(IAP_PRODUCTS.GEMS_MEGA)).toBe(true);
    expect(isConsumableProduct(IAP_PRODUCTS.WORK_BOOST)).toBe(true);
    expect(permanentFlags(IAP_PRODUCTS.GEMS_PREMIUM, false).has('goldUpgrades.multiplier')).toBe(true);
    expect(permanentFlags(IAP_PRODUCTS.GEMS_MEGA, false).has('settings.lifetimePremium')).toBe(true);
  });
});

describe('successors are inert until the store returns them', () => {
  it('nothing is listed when the store returned none of them', () => {
    expect(listedPermanentUnlockSuccessors(() => false)).toEqual([]);
  });

  it('only the ids the store returned are listed', () => {
    const loaded = new Set([IAP_PRODUCTS.EVERYTHING_UNLOCK]);
    expect(listedPermanentUnlockSuccessors((id) => loaded.has(id))).toEqual([IAP_PRODUCTS.EVERYTHING_UNLOCK]);
  });
});

describe('Restore brings a successor back', () => {
  let applyBenefit: jest.SpyInstance;

  beforeEach(() => {
    mockStorage.clear();
    jest.clearAllMocks();
    applyBenefit = jest
       
      .spyOn(IAPService.prototype as any, 'applyBenefit')
      .mockResolvedValue(true);
  });

  afterEach(() => applyBenefit.mockRestore());

  it('RevenueCat path: re-applies the successor in full (not entitlements-only)', async () => {
    jest.mocked(revenueCatService.restoreProductIds).mockResolvedValueOnce([IAP_PRODUCTS.EVERYTHING_UNLOCK]);
    const result = await new IAPService().restorePurchases();
    expect(applyBenefit).toHaveBeenCalledWith(
      IAP_PRODUCTS.EVERYTHING_UNLOCK,
      `rc_restore:${IAP_PRODUCTS.EVERYTHING_UNLOCK}`,
      false,
    );
    expect(result).toMatchObject({ status: 'restored', restoredCount: 1 });
  });

  it('native path: a successor in purchase history is restored under its real id', async () => {
    jest.mocked(revenueCatService.isEnabled).mockReturnValue(false);
     
    const proto = IAPService.prototype as any;
    const validate = jest.spyOn(proto, 'validateReceipt').mockResolvedValue(true);
    const verify = jest.spyOn(proto, 'verifyReceiptWithServer').mockResolvedValue(true);
    nativeAdapter.getPurchaseHistoryAsync.mockResolvedValueOnce({
      responseCode: 0,
      results: [{ productId: IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK, transactionId: '2000000099', transactionReceipt: 'r' }],
    });
    try {
      const result = await new IAPService().restorePurchases();
      expect(applyBenefit).toHaveBeenCalledWith(IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK, '2000000099', false);
      expect(result.status).toBe('restored');
    } finally {
      validate.mockRestore();
      verify.mockRestore();
      jest.mocked(revenueCatService.isEnabled).mockReturnValue(true);
    }
  });

  it('RevenueCat entitlements count the Everything Unlocked successor as premium', () => {
    // It grants `lifetimePremium`, and it is a non-consumable, so purchase
    // history is a safe signal - the same rule as LIFETIME_PREMIUM.
    const e = readEntitlements({ allPurchasedProductIdentifiers: [IAP_PRODUCTS.EVERYTHING_UNLOCK] });
    expect(e).toEqual({ adsRemoved: true, premium: true });
    expect(readEntitlements({ allPurchasedProductIdentifiers: [IAP_PRODUCTS.MONEY_MULTIPLIER_UNLOCK] }))
      .toEqual({ adsRemoved: false, premium: false });
  });
});
