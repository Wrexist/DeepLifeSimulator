/**
 * MON-3 (2026-12 audit): `restoreSubscriptions` swallowed every error, so the
 * paywall's "Could not restore" branch could never run and an offline
 * subscriber read "No active subscription found to restore."
 */
import { iapService } from '@/services/IAPService';
import { subscriptionService } from '@/services/SubscriptionService';

afterAll(() => subscriptionService.dispose());

it('throws when the store could not be reached', async () => {
  jest.spyOn(iapService, 'restorePurchases').mockResolvedValueOnce({
    success: false, restoredCount: 0, status: 'error', subscriptionActive: false,
  });
  await expect(subscriptionService.restoreSubscriptions()).rejects.toThrow();
});

it('resolves with the status when the store answered', async () => {
  jest.spyOn(iapService, 'restorePurchases').mockResolvedValueOnce({
    success: false, restoredCount: 0, status: 'nothing', subscriptionActive: false,
  });
  await expect(subscriptionService.restoreSubscriptions()).resolves.toBe('nothing');
});
