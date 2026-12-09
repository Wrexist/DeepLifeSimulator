/**
 * MON-3 / MON-5 (2026-12 audit): Restore Purchases outcomes.
 *
 * MON-3: every restore failure (offline, StoreKit / Play / RevenueCat error)
 * reached the player as "Nothing To Restore - no previous purchases were found
 * for this Apple ID", because `restoreProductIds` swallowed errors into `[]`
 * and `restorePurchases` caught everything into `{ success: false }`.
 *
 * MON-5: an active DeepLife+ subscriber who owns no non-consumables was told
 * "Restored 0 purchases.", which reads like a failure.
 */
import { IAPService, restoreAlertCopy, type RestoreResult } from '@/services/IAPService';
import { revenueCatService } from '@/services/RevenueCatService';
import { SUBSCRIPTION_PRODUCTS } from '@/utils/iapConfig';

const mockStorage = new Map<string, string>();
let mockRcEnabled = true;
let mockRcPremium = false;

jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {
  getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockStorage.delete(key); }),
} }));
jest.mock('@/services/RevenueCatService', () => ({ revenueCatService: {
  isEnabled: () => mockRcEnabled,
  cachedEntitlements: () => ({ adsRemoved: false, premium: mockRcPremium }),
  getRecoveryReceiptSnapshot: jest.fn(async () => null),
  purchaseProduct: jest.fn(),
  restoreProductIds: jest.fn(async () => []),
} }));
jest.mock('@/utils/safeStorage', () => ({
  safeGetItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
  safeSetItem: jest.fn(async (key: string, value: string) => { mockStorage.set(key, value); return true; }),
  safeRemoveItem: jest.fn(async (key: string) => { mockStorage.delete(key); return true; }),
}));
jest.mock('@/services/expoIapAdapter', () => ({
  IAPResponseCode: { OK: 0, USER_CANCELED: 1, ERROR: 2, DEFERRED: 3 },
  getPurchaseHistoryAsync: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const nativeAdapter = require('@/services/expoIapAdapter') as {
  getPurchaseHistoryAsync: jest.Mock;
};

const NOTHING = 'No previous purchases were found for this Apple ID.';

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
  mockRcEnabled = true;
  mockRcPremium = false;
});

describe('restore failures are reported as errors, not "nothing to restore" (MON-3)', () => {
  it('RevenueCat path: an unreachable store reports status "error"', async () => {
    jest.mocked(revenueCatService.restoreProductIds).mockResolvedValueOnce(null);
    const result = await new IAPService().restorePurchases();
    expect(result.status).toBe('error');
    expect(result.success).toBe(false);
    expect(restoreAlertCopy(result, NOTHING).title).toBe('Restore Failed');
  });

  it('RevenueCat path: a reachable store with nothing owned is still "nothing"', async () => {
    const result = await new IAPService().restorePurchases();
    expect(result.status).toBe('nothing');
    expect(restoreAlertCopy(result, NOTHING)).toEqual({ title: 'Nothing To Restore', message: NOTHING });
  });

  it('native path: a rejected purchase-history call reports status "error"', async () => {
    mockRcEnabled = false;
    nativeAdapter.getPurchaseHistoryAsync.mockRejectedValueOnce(new Error('network down'));
    const result = await new IAPService().restorePurchases();
    expect(result.status).toBe('error');
    expect(restoreAlertCopy(result, NOTHING).title).toBe('Restore Failed');
  });

  it('native path: a non-OK response code reports status "error"', async () => {
    mockRcEnabled = false;
    nativeAdapter.getPurchaseHistoryAsync.mockResolvedValueOnce({ responseCode: 2, results: [] });
    expect((await new IAPService().restorePurchases()).status).toBe('error');
  });

  it('native path: an empty history is "nothing"', async () => {
    mockRcEnabled = false;
    nativeAdapter.getPurchaseHistoryAsync.mockResolvedValueOnce({ responseCode: 0, results: [] });
    expect((await new IAPService().restorePurchases()).status).toBe('nothing');
  });
});

describe('an entitled subscriber is not told "Restored 0 purchases." (MON-5)', () => {
  it('reports the active subscription and drops the zero count', async () => {
    mockRcPremium = true;
    // Purchase history lists the subscription, which the loop skips.
    jest.mocked(revenueCatService.restoreProductIds).mockResolvedValueOnce([
      SUBSCRIPTION_PRODUCTS.PREMIUM_MONTHLY,
    ]);
    const result = await new IAPService().restorePurchases();
    expect(result).toMatchObject({ status: 'restored', restoredCount: 0, subscriptionActive: true });

    const copy = restoreAlertCopy(result, NOTHING);
    expect(copy.title).toBe('Purchases Restored');
    expect(copy.message).toContain('DeepLife+ membership is active');
    expect(copy.message).not.toMatch(/0 purchases/);
  });

  it('still states the count when items were restored', () => {
    const result: RestoreResult = { success: true, restoredCount: 2, status: 'restored', subscriptionActive: false };
    expect(restoreAlertCopy(result, NOTHING).message).toBe('Restored 2 purchases.');
  });
});
