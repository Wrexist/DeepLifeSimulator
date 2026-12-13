/**
 * Swarm 3 / U4: onboarding, store and money UI (OSM-1, 2, 4-24, TXT-2).
 *
 * Each block fails on the code before the fix: the Legacy Pass upsell named
 * "3 Youth Pills" at tier 2, challenge cards showed one goal, the Cash tile
 * printed "$10,000", the $1.99 perk was titled "Mindset", rows said their
 * contents twice, "Most popular" rode on static flags, the Offer Center was
 * silent on success and alerted on a cancel, and so on.
 */
import React from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { createTestGameState } from '../helpers/createTestGameState';
import { premiumValueCopy } from '@/lib/legacyPass/premiumValueCopy';
import { XP_PER_TIER } from '@/lib/legacyPass/legacyPass';
import {
  youthPillCountLabel,
  youthPillTargetAge,
  youthPillWouldChangeAge,
} from '@/lib/progress/youthPill';
import {
  challengeGoalsLine,
  scenarioCashLabel,
  scenarioOneLiner,
  type ChallengeScenarioCard,
} from '@/components/onboarding/ScenarioOptionCard';
import LockedPerkGrid, { lockedPerkRows, LOCKED_PERK_COLUMNS } from '@/components/onboarding/LockedPerkGrid';
import { perks } from '@/src/features/onboarding/perksData';
import { saveSlotsCtaLabel } from '@/src/features/onboarding/saveSlotHelpers';
import { SCENARIOS as CHALLENGE_SCENARIOS } from '@/lib/scenarios/scenarioDefinitions';
import { GEM_UPGRADES } from '@/lib/config/gemUpgrades';
import { isPurchaseCancel, purchaseAddedMessage } from '@/lib/shop/purchaseCopy';
import { IAP_PRODUCTS, getProductConfig, getProductDisplayMeta } from '@/utils/iapConfig';
import { OFFER_ROTATION } from '@/lib/offers/catalogue';
import { iapService } from '@/services/IAPService';
import GemShopModal from '@/components/GemShopModal';
import OfferCenterModal from '@/components/OfferCenterModal';
import StoreRow from '@/components/store/StoreRow';
import FeaturedOfferCard from '@/components/store/FeaturedOfferCard';
import { gameAlert } from '@/utils/gameAlert';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));
jest.mock('@/utils/gameAlert', () => {
  const actual = jest.requireActual<typeof import('@/utils/gameAlert')>('@/utils/gameAlert');
  const fn = jest.fn();
  return { ...actual, __esModule: true, gameAlert: fn, default: fn };
});

const mockedAlert = gameAlert as jest.MockedFunction<typeof gameAlert>;

function storeReadyState(purchases: unknown[] = []) {
  const products = Object.values(IAP_PRODUCTS).map((productId) => ({ productId, displayPrice: '$1.00' }));
  return jest.spyOn(iapService, 'getState').mockReturnValue({
    ...iapService.getState(),
    isConnected: true,
    products,
    purchases,
  });
}

function insideHiddenModal(node: ReactTestInstance): boolean {
  for (let n: ReactTestInstance | null = node.parent; n; n = n.parent) {
    if ((n.type as unknown) === 'Modal' && n.props.visible === false) return true;
  }
  return false;
}

// ── OSM-1 ────────────────────────────────────────────────────────────────────
describe('OSM-1 Legacy Pass upsell names only what buying premium delivers', () => {
  const pass = (tier: number, claimed: number[] = []) => ({ xp: tier * XP_PER_TIER, claimedPremiumTiers: claimed });

  it('tier 2: two gem drops waiting, no Youth Pill named', () => {
    const copy = premiumValueCopy(pass(2));
    expect(copy).not.toMatch(/Youth Pill/);
    expect(copy).toContain('2 premium rewards waiting');
    expect(copy).toContain('115 gems');
  });

  it('tier 4: exactly 1 Youth Pill waiting', () => {
    const copy = premiumValueCopy(pass(4));
    expect(copy).toContain('1 Youth Pill');
    expect(copy).not.toContain('3 Youth Pills');
  });

  it('claimed tiers are not "waiting"', () => {
    expect(premiumValueCopy(pass(4, [3]))).not.toMatch(/Youth Pill/);
  });

  it('no progress: the whole track as you level up, pills summed from the table', () => {
    const copy = premiumValueCopy(pass(0));
    expect(copy).toBe('25 premium rewards as you level up, including 11 Youth Pills');
  });
});

// ── OSM-2 / OSM-11 ───────────────────────────────────────────────────────────
describe('OSM-2 / OSM-11 Youth Pill predicates', () => {
  it('a pill changes nothing at the target age, and does above it', () => {
    const base = createTestGameState();
    const target = youthPillTargetAge(base);
    expect(youthPillWouldChangeAge({ ...base, date: { ...base.date, age: target } })).toBe(false);
    expect(youthPillWouldChangeAge({ ...base, date: { ...base.date, age: target + 1 } })).toBe(true);
  });

  it('the unlimited Mega pills read "Unlimited"', () => {
    expect(youthPillCountLabel(999999, true)).toBe('Unlimited');
    expect(youthPillCountLabel(3, false)).toBe('3');
    expect(youthPillCountLabel(3, undefined)).toBe('3');
  });
});

// ── OSM-4 / TXT-2 ────────────────────────────────────────────────────────────
describe('OSM-4 challenge cards show every goal; TXT-2 compact cash', () => {
  it('Academic Excellence lists both goals', () => {
    const academic = CHALLENGE_SCENARIOS.find((c) => c.winConditions.some((w) => w.description === 'Complete PhD'));
    expect(academic).toBeDefined();
    const line = challengeGoalsLine(academic!.winConditions);
    expect(line).toBe('Complete PhD · Become a Research Scientist');
  });

  it('every challenge shows all of its described goals', () => {
    for (const c of CHALLENGE_SCENARIOS) {
      const line = challengeGoalsLine(c.winConditions);
      for (const w of c.winConditions) {
        if (w.description) expect(line).toContain(w.description);
      }
    }
  });

  it('the one-liner says "Goals" for more than one, "Goal" for one', () => {
    const card = (lifeGoal: string) => ({ isChallenge: true, lifeGoal } as unknown as ChallengeScenarioCard);
    expect(scenarioOneLiner(card('A · B'))).toBe('Goals: A · B');
    expect(scenarioOneLiner(card('A'))).toBe('Goal: A');
  });

  it('$10,000 reads "$10K" and fits the four-column strip', () => {
    expect(scenarioCashLabel(10_000)).toBe('$10K');
    expect(scenarioCashLabel(50_000)).toBe('$50K');
    expect(scenarioCashLabel(500)).toBe('$500');
    for (const c of CHALLENGE_SCENARIOS) {
      expect(scenarioCashLabel(c.startingConditions.money ?? 0).length).toBeLessThanOrEqual(7);
    }
  });
});

// ── OSM-5 / OSM-6 ────────────────────────────────────────────────────────────
describe('OSM-5 / OSM-6 copy agrees with the check', () => {
  it('a net-worth goal never claims a real-estate portfolio', () => {
    for (const c of CHALLENGE_SCENARIOS) {
      for (const w of c.winConditions) {
        if (w.type === 'netWorth') expect(w.description).not.toMatch(/real estate portfolio/i);
      }
    }
  });

  it('no gem upgrade states a fixed old-age threshold', () => {
    for (const u of GEM_UPGRADES) expect(u.description).not.toMatch(/age-?\d+/i);
  });
});

// ── OSM-7 ────────────────────────────────────────────────────────────────────
describe('OSM-7 the locked-perk detail sits under the tapped row', () => {
  it('splits into rows of four', () => {
    expect(lockedPerkRows([1, 2, 3, 4, 5, 6]).map((r) => r.length)).toEqual([LOCKED_PERK_COLUMNS, 2]);
  });

  it('the detail moves to the row of the tile that was tapped', () => {
    const locked = perks.slice(0, 9);
    const { renderer, unmount } = renderWithProviders(
      <LockedPerkGrid perks={locked} requirementFor={(p) => p.requirement} />,
    );
    try {
      const host = (id: string) => renderer.root.find((n) => n.props.testID === id && typeof n.type === 'string');
      const rowOf = (node: ReactTestInstance) => {
        let n: ReactTestInstance | null = node;
        // The detail and the row's grid share the row wrapper as parent.
        while (n && !(n.parent && n.parent.props.testID === 'locked-perk-grid')) n = n.parent;
        return n;
      };
      const detailRow = () => rowOf(host('locked-perk-detail'));
      expect(detailRow()).toBe(rowOf(host(`locked-perk-${locked[0].id}`)));
      act(() => host(`locked-perk-${locked[8].id}`).props.onPress());
      expect(detailRow()).toBe(rowOf(host(`locked-perk-${locked[8].id}`)));
      expect(detailRow()).not.toBe(rowOf(host(`locked-perk-${locked[0].id}`)));
    } finally {
      unmount();
    }
  });
});

// ── OSM-20 ───────────────────────────────────────────────────────────────────
describe('OSM-20 Save Slots CTA', () => {
  it('asks for a slot when none is picked, sentence case otherwise', () => {
    expect(saveSlotsCtaLabel(null, null)).toBe('Pick a slot');
    expect(saveSlotsCtaLabel(1, { hasData: false })).toBe('Start new game');
    expect(saveSlotsCtaLabel(1, { hasData: true })).toBe('Continue game');
    expect(saveSlotsCtaLabel(1, { hasData: true, isDead: true })).toBe('View ending');
    expect(saveSlotsCtaLabel(1, { hasData: false, error: 'x' })).toBe('Delete slot to continue');
  });
});

// ── OSM-9 / 16 / 18 / 22 / 24 store copy ─────────────────────────────────────
// U4-1: the copy lives in its sources (iapConfig, the offers catalogue); the
// display override layer is gone.
const FAST_PROMOTIONS_NAME = 'Fast Promotions';
describe('store copy at the source', () => {
  it('OSM-9: the $1.99 perk is "Fast Promotions" everywhere, never "Mindset"', () => {
    expect(getProductConfig(IAP_PRODUCTS.MINDSET)?.name).toBe(FAST_PROMOTIONS_NAME);
    const allPerks = getProductDisplayMeta(IAP_PRODUCTS.UNLOCK_ALL_PERKS).contents ?? [];
    expect(allPerks).toContain(FAST_PROMOTIONS_NAME);
    expect(allPerks).not.toContain('Mindset');
    expect(getProductConfig(IAP_PRODUCTS.UNLOCK_ALL_PERKS)?.description).not.toMatch(/Mindset/);
    for (const offer of OFFER_ROTATION) expect(offer.name).not.toBe('Mindset');
    const offer = OFFER_ROTATION.find((o) => o.productId === IAP_PRODUCTS.MINDSET);
    expect(offer?.name).toBe(FAST_PROMOTIONS_NAME);
    expect(offer?.id).toBe('offer_mindset');
  });

  it('OSM-16: the receipt is "{name} added." without an exclamation mark', () => {
    const body = purchaseAddedMessage(IAP_PRODUCTS.GEMS_500);
    expect(body).toBe(`${getProductConfig(IAP_PRODUCTS.GEMS_500)!.name} added.`);
    expect(body).toContain('500 Gems');
    expect(body).not.toContain('!');
    expect(purchaseAddedMessage(IAP_PRODUCTS.MINDSET)).toBe(`${FAST_PROMOTIONS_NAME} added.`);
  });

  it('OSM-18 / OSM-24 / OSM-22: no empty value words, a concrete Good Credit line, no hype blurb', () => {
    expect(getProductConfig(IAP_PRODUCTS.YOUTH_PILL_PACK)?.description).not.toMatch(/great value/i);
    expect(getProductConfig(IAP_PRODUCTS.GOOD_CREDIT)?.description).toBe('Savings interest ×1.5');
    const banking = OFFER_ROTATION.find((o) => o.productId === IAP_PRODUCTS.PRIVATE_BANKING)!;
    expect(banking.blurb).not.toMatch(/high street/);
  });

  it('a cancel is recognised by the flag or the legacy message', () => {
    expect(isPurchaseCancel({ cancelled: true })).toBe(true);
    expect(isPurchaseCancel({ message: 'Purchase was cancelled' })).toBe(true);
    expect(isPurchaseCancel({ message: 'Network error' })).toBe(false);
    expect(isPurchaseCancel(null)).toBe(false);
  });
});

describe('store sheet rendering', () => {
  afterEach(() => mockedAlert.mockClear());

  function rows(root: ReactTestInstance) {
    return root.findAllByType(StoreRow).filter((r) => !insideHiddenModal(r));
  }

  it('OSM-9 / OSM-21: no row is titled "Mindset", and a row with contents does not restate them', () => {
    const spy = storeReadyState();
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="perks" onClose={() => {}} />);
    try {
      const all = rows(renderer.root);
      expect(all.map((r) => r.props.title)).not.toContain('Mindset');
      expect(all.map((r) => r.props.title)).toContain(FAST_PROMOTIONS_NAME);
      for (const r of all) {
        if (Array.isArray(r.props.features) && r.props.features.length > 0) {
          expect(r.props.description).toBeFalsy();
        }
      }
    } finally {
      unmount();
      spy.mockRestore();
    }
  });

  it('OSM-18: no "Most popular" from a static flag on any tab', () => {
    const spy = storeReadyState();
    try {
      for (const initialTab of ['gems', 'store', 'perks', 'upgrades'] as const) {
        const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab={initialTab} onClose={() => {}} />);
        expect(JSON.stringify(renderer.toJSON())).not.toContain('Most popular');
        unmount();
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('OSM-12: an offline store makes no "best value" claim on the hero', () => {
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="store" onClose={() => {}} />);
    try {
      const heroes = renderer.root.findAllByType(FeaturedOfferCard).filter((c) => !insideHiddenModal(c));
      expect(heroes.length).toBeGreaterThan(0);
      for (const h of heroes) {
        expect(h.props.kicker).toBeUndefined();
        expect(String(h.props.description)).not.toMatch(/best gem value/i);
      }
    } finally {
      unmount();
    }
  });

  it('OSM-18: the starter offer is hidden once the store ledger holds a purchase', () => {
    const findStarter = (root: ReactTestInstance) =>
      root.findAll((n) => n.props.testID === `store-featured-${IAP_PRODUCTS.GEMS_STARTER}` && typeof n.type !== 'string');
    const before = storeReadyState([]);
    const fresh = renderWithProviders(<GemShopModal visible initialTab="gems" onClose={() => {}} />);
    try {
      expect(findStarter(fresh.renderer.root).length).toBeGreaterThan(0);
    } finally {
      fresh.unmount();
      before.mockRestore();
    }
    const after = storeReadyState([{ productId: IAP_PRODUCTS.GEMS_500, transactionId: 't1' }]);
    const bought = renderWithProviders(<GemShopModal visible initialTab="gems" onClose={() => {}} />);
    try {
      expect(findStarter(bought.renderer.root)).toHaveLength(0);
    } finally {
      bought.unmount();
      after.mockRestore();
    }
  });

  it('OSM-16: a gem shop receipt names the product', async () => {
    const spy = storeReadyState();
    const buy = jest.spyOn(iapService, 'purchaseProduct').mockResolvedValue({ success: true, message: 'Gems added.' } as never);
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="gems" onClose={() => {}} />);
    try {
      const action = renderer.root.findAll(
        (n) => n.props.testID === `store-row-${IAP_PRODUCTS.GEMS_500}-action` && typeof n.type !== 'string',
      )[0];
      await act(async () => { action.props.onPress(); });
      expect(mockedAlert).toHaveBeenCalledWith('Purchase complete', purchaseAddedMessage(IAP_PRODUCTS.GEMS_500), undefined);
    } finally {
      unmount();
      buy.mockRestore();
      spy.mockRestore();
    }
  });
});

// ── OSM-8 ────────────────────────────────────────────────────────────────────
describe('OSM-8 Offer Center purchase feedback', () => {
  afterEach(() => mockedAlert.mockClear());

  async function tapBuy(result: object) {
    const spy = storeReadyState();
    const buy = jest.spyOn(iapService, 'purchaseProduct').mockResolvedValue(result as never);
    const { renderer, unmount } = renderWithProviders(<OfferCenterModal visible onClose={() => {}} />);
    try {
      const btn = renderer.root.findAll((n) => n.props.testID === 'offer-featured-buy' && typeof n.type !== 'string')[0];
      expect(btn.props.disabled).toBeFalsy();
      await act(async () => { btn.props.onPress(); });
      expect(buy).toHaveBeenCalledTimes(1);
    } finally {
      unmount();
      buy.mockRestore();
      spy.mockRestore();
    }
  }

  it('a success says "Purchase complete" with what arrived', async () => {
    await tapBuy({ success: true, message: 'Gems added.' });
    expect(mockedAlert).toHaveBeenCalledTimes(1);
    expect(mockedAlert.mock.calls[0][0]).toBe('Purchase complete');
    expect(String(mockedAlert.mock.calls[0][1])).not.toContain('!');
  });

  it('a cancel is quiet', async () => {
    await tapBuy({ success: false, cancelled: true, message: 'Purchase was cancelled' });
    expect(mockedAlert).not.toHaveBeenCalled();
  });

  it('a real failure still alerts', async () => {
    await tapBuy({ success: false, message: 'Network error' });
    expect(mockedAlert).toHaveBeenCalledWith('Purchase failed', 'Network error');
  });
});
