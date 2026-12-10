/**
 * The record a property keeps after the player stops owning it.
 *
 * A sold property stays in `realEstate` with `owned: false`, and a re-buy at
 * list price merges that record back in (`resolveBuyProperty` spreads the
 * existing entry). So everything the player paid to add to the house, and
 * everything tied to how they ran it, has to be cleared here or it comes back
 * for free: rooms, decor, upgrade tier, the tenant, the rent mode, the
 * laundering front and the mortgage link (exploit sweep, 2026-10-19).
 *
 * EDGE-2: the divorce forced sale wrote its own partial reset and kept all of
 * it. Every path that ends ownership should build the record here.
 */

import type { RealEstate } from '@/contexts/game/types';

export function unownedPropertyRecord(p: RealEstate): RealEstate {
  return {
    ...p,
    owned: false,
    status: 'vacant',
    currentResidence: false,
    mortgageId: undefined,
    tenant: undefined,
    rentMode: undefined,
    launderingFront: false,
    interior: [],
    upgradeLevel: 0,
    rooms: undefined,
    totalHappinessBonus: undefined,
  };
}
