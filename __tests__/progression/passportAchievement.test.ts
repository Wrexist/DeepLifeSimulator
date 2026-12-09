/**
 * LIFE-1: a passport bought in the Market sets only the `passport` item; one
 * bought in the Travel app sets only `travel.passportOwned`. The achievement
 * and the `travel` discovery mark read the flag alone, so a market buyer could
 * never earn "Passport Holder" (and Travel then refused to sell another).
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { achievements } from '@/src/features/onboarding/achievementsData';
import { reconcileDiscoveredSystems } from '@/lib/depth/discoverySystem';

const met = (gs: GameState): boolean => {
  const spec = achievements.find((a) => a.id === 'travel_passport')!.progressSpec;
  if (spec.kind !== 'boolean') throw new Error('travel_passport should be boolean');
  return spec.met(gs);
};

function withPassport(item: boolean, flag: boolean): GameState {
  const base = createTestGameState();
  expect(base.items?.some((i) => i.id === 'passport')).toBe(true);
  return {
    ...base,
    items: (base.items ?? []).map((i) => (i.id === 'passport' ? { ...i, owned: item } : i)),
    travel: { ...base.travel, passportOwned: flag } as GameState['travel'],
  };
}

const travelDiscovered = (gs: GameState): boolean =>
  !!reconcileDiscoveredSystems(gs).discoveredSystems?.some((d) => d.systemId === 'travel');

describe('Passport Holder counts a passport from either shop', () => {
  it('a market passport (item only) earns it', () => {
    expect(met(withPassport(true, false))).toBe(true);
  });
  it('a Travel passport (flag only) earns it', () => {
    expect(met(withPassport(false, true))).toBe(true);
  });
  it('no passport does not', () => {
    expect(met(withPassport(false, false))).toBe(false);
  });
  it('a market passport also discovers the travel system', () => {
    expect(travelDiscovered(withPassport(true, false))).toBe(true);
  });
});
