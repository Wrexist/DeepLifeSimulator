/**
 * MON-1 / jury D1: the restorable successor SKUs are INERT until the store
 * returns them. The Perks tab must not show a product the store did not load
 * (no price to show), and must show it, with the store's price, once it does.
 */
import React from 'react';
import { renderWithProviders } from './helpers/renderWithProviders';
import GemShopModal from '@/components/GemShopModal';
import { iapService } from '@/services/IAPService';
import { IAP_PRODUCTS } from '@/utils/iapConfig';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));
jest.mock('lucide-react-native', () => new Proxy(
  { __esModule: true } as Record<string, unknown>,
  { get: (target, prop) => (prop in target ? target[prop as string] : prop) },
));

function renderPerksTab(products: Record<string, unknown>[]): string {
  const spy = jest.spyOn(iapService, 'getState').mockReturnValue({
    ...iapService.getState(),
    isConnected: true,
    products,
  });
  const { renderer, unmount } = renderWithProviders(
    <GemShopModal visible initialTab="perks" onClose={() => {}} />,
  );
  try {
    return JSON.stringify(renderer.toJSON());
  } finally {
    unmount();
    spy.mockRestore();
  }
}

describe('render - GemShopModal restorable successors', () => {
  it('lists no successor while the store has not returned one', () => {
    const text = renderPerksTab([
      { productId: IAP_PRODUCTS.WORK_BOOST, displayPrice: '$1.99' },
    ]);
    expect(text).not.toContain('Permanent unlocks');
    expect(text).not.toContain('All Gold Upgrades');
    expect(text).not.toContain('Everything Unlocked');
    // The frozen consumable row is still the one on sale.
    expect(text).toContain('Work Pay Boost');
  });

  it('lists a successor, at the store price, once the store returns it', () => {
    const text = renderPerksTab([
      { productId: IAP_PRODUCTS.ALL_GOLD_UPGRADES_UNLOCK, displayPrice: '279,00 kr' },
    ]);
    expect(text).toContain('Permanent unlocks');
    expect(text).toContain('All Gold Upgrades');
    expect(text).toContain('279,00 kr');
    // Only the returned one.
    expect(text).not.toContain('Everything Unlocked');
  });
});
