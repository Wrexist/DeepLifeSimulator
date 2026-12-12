/**
 * The one purchase-moment rule (audit/S3.md §1.3, Stage 7B review S1): the
 * cash a buy CHARGES now, against cash before. Every app delegates here.
 */
import { purchaseGetsMoment, MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { vehicleBuyGetsSheet } from '@/components/computer/VehicleApp';
import { acquireGetsSheet } from '@/components/computer/RealEstateApp';
import { luxuryBuyGetsSheet } from '@/components/computer/LuxuryApp';
import { adoptGetsSheet } from '@/components/mobile/PetApp';
import { rigBuyGetsSheet } from '@/components/computer/BitcoinMiningApp';

describe('purchaseGetsMoment', () => {
  it('opens at 5% of cash before, not below', () => {
    expect(MONEY_OUT_LARGE_SHARE).toBe(0.05);
    expect(purchaseGetsMoment(5_000, 100_000)).toBe(true);
    expect(purchaseGetsMoment(4_999, 100_000)).toBe(false);
  });

  it('judges a financed buy by the down payment, not the sticker price', () => {
    // A $20k car with $1k down from $100k cash is a small charge: no sheet.
    const sticker = 20_000;
    const down = 1_000;
    expect(purchaseGetsMoment(down, 100_000)).toBe(false);
    expect(purchaseGetsMoment(sticker, 100_000)).toBe(true);
  });

  it('a zero or failed charge never opens it; with no cash any real charge does', () => {
    expect(purchaseGetsMoment(0, 100)).toBe(false);
    expect(purchaseGetsMoment(-50, 100)).toBe(false);
    expect(purchaseGetsMoment(Number.NaN, 100)).toBe(false);
    expect(purchaseGetsMoment(10, 0)).toBe(true);
  });

  it('every app uses the same rule', () => {
    for (const fn of [vehicleBuyGetsSheet, acquireGetsSheet, luxuryBuyGetsSheet, adoptGetsSheet, rigBuyGetsSheet]) {
      for (const [charged, before] of [[5_000, 100_000], [4_999, 100_000], [0, 10], [10, 0]] as const) {
        expect(fn(charged, before)).toBe(purchaseGetsMoment(charged, before));
      }
    }
  });
});
