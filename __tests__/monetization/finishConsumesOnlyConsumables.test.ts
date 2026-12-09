/**
 * MON-1 follow-up: the native (non-RevenueCat) purchase path used to finish
 * every one-time purchase with isConsumable=true. On Android that consumes a
 * NON-consumable, which makes it re-buyable and invisible to Restore. Only
 * consumables may be consumed.
 */
import * as fs from 'fs';
import * as path from 'path';
import { CONSUMABLE_PRODUCTS, NON_CONSUMABLE_PRODUCTS, IAP_PRODUCTS, isConsumableProduct, isSubscriptionProduct } from '@/utils/iapConfig';

const SRC = fs.readFileSync(path.join(__dirname, '../../services/IAPService.ts'), 'utf8');

describe('finishTransactionAsync consumes only consumables', () => {
  it('every finish call passes isConsumableProduct(productId)', () => {
    const calls = SRC.match(/finishTransactionAsync\(\s*purchase,\s*[^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const call of calls) expect(call).toMatch(/isConsumableProduct\(purchase\.productId\)/);
  });

  it('non-consumables are never treated as consumable', () => {
    for (const id of NON_CONSUMABLE_PRODUCTS) expect(isConsumableProduct(id)).toBe(false);
    for (const id of CONSUMABLE_PRODUCTS) expect(isConsumableProduct(id)).toBe(true);
  });

  it('every one-time product is classified exactly once (else Android can never re-sell a consumable)', () => {
    const ids = Object.values(IAP_PRODUCTS as Record<string, string>).filter((id) => !isSubscriptionProduct(id));
    for (const id of ids) {
      const inC = (CONSUMABLE_PRODUCTS as readonly string[]).includes(id);
      const inN = (NON_CONSUMABLE_PRODUCTS as readonly string[]).includes(id);
      expect([id, inC !== inN]).toEqual([id, true]);
    }
  });
});
