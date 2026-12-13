/**
 * Immersive Stage 9: the store, the DeepLife+ paywall, the Offer Center and the
 * Youth Pill in the game's object language (S2 G1, G2, G4, G5).
 *
 * Pins the four promises of the brief:
 *   1. every product the store can render has studio-night object art (and
 *      nothing in the store still reaches for the cartoon `assets/images/iap`);
 *   2. the Featured tab has exactly ONE primary button, on its featured offer;
 *   3. an offline store shows ONE notice, on every real-money tab, and no row
 *      repeats "Unavailable";
 *   4. the paywall's numbers are read from the constants the game applies.
 * Plus the Youth Pill's "-N years" result, shown only once the spend landed.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import GemShopModal from '@/components/GemShopModal';
import SubscriptionModal from '@/components/SubscriptionModal';
import YouthPillModal, { youthPillYearsBack } from '@/components/YouthPillModal';
import Button from '@/components/ui/Button';
import StoreNotice from '@/components/store/StoreNotice';
import StoreRow, { GemCountTitle } from '@/components/store/StoreRow';
import { StyleSheet } from 'react-native';
import FeaturedOfferCard from '@/components/store/FeaturedOfferCard';
import { pileRows } from '@/components/store/StoreObjectThumb';
import {
  STORE_PRODUCT_ART,
  STORE_UPGRADE_ART,
  STORE_ART_MAX_COUNT,
  storeArtFor,
} from '@/components/store/storeArt';
import { plusBenefitNumbers } from '@/components/store/plusBenefits';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { iapService } from '@/services/IAPService';
import { IAP_PRODUCTS } from '@/utils/iapConfig';
import { GEM_UPGRADES } from '@/lib/config/gemUpgrades';
import { OFFER_ROTATION } from '@/lib/offers/catalogue';
import {
  DEEP_LIFE_PLUS_DAILY_GEMS,
  DEEP_LIFE_PLUS_INCOME_MULTIPLIER,
} from '@/lib/subscription/deepLifePlus';
import { youthPillTargetAge } from '@/lib/progress/youthPill';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));
jest.mock('lucide-react-native', () => new Proxy(
  { __esModule: true } as Record<string, unknown>,
  { get: (target, prop) => (prop in target ? target[prop as string] : prop) },
));
const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const OWNED_FILES = [
  'components/GemShopModal.tsx',
  'components/SubscriptionModal.tsx',
  'components/DeepLifePlusUpsell.tsx',
  'components/OfferCenterModal.tsx',
  'components/YouthPillModal.tsx',
  'components/store/storeArt.ts',
  'components/store/StoreObjectThumb.tsx',
  'components/store/StoreRow.tsx',
  'components/store/FeaturedOfferCard.tsx',
  'components/store/StoreNotice.tsx',
  'components/store/PlusBenefitStrip.tsx',
  'components/store/plusBenefits.ts',
];

/** Inside a Modal the jest mock still renders while hidden; skip those subtrees. */
function insideHiddenModal(node: ReactTestInstance): boolean {
  for (let n: ReactTestInstance | null = node.parent; n; n = n.parent) {
    if ((n.type as unknown) === 'Modal' && n.props.visible === false) return true;
  }
  return false;
}

function visiblePrimaryButtons(root: ReactTestInstance): ReactTestInstance[] {
  return root
    .findAllByType(Button)
    .filter((b) => (b.props.emphasis ?? 'primary') === 'primary' && !insideHiddenModal(b));
}

/** Every real-money product loaded, with a price. */
function storeReadyState() {
  const products = Object.values(IAP_PRODUCTS).map((productId) => ({ productId, displayPrice: '$1.00' }));
  return jest.spyOn(iapService, 'getState').mockReturnValue({
    ...iapService.getState(),
    isConnected: true,
    products,
  });
}

describe('gem count title', () => {
  it('never shrinks the count: it holds its width and the unit wraps instead', () => {
    const { renderer, unmount } = renderWithProviders(<GemCountTitle gems={50000} />);
    try {
      const texts = renderer.root.findAll((n) => typeof n.type === 'string' && n.props.children === '50,000');
      expect(texts.length).toBeGreaterThan(0);
      const flat = StyleSheet.flatten(texts[0].props.style);
      expect(flat.flexShrink).toBe(0);
      const row = texts[0].parent!;
      const rowStyle = StyleSheet.flatten(row.props.style ?? row.parent?.props.style);
      expect(rowStyle?.flexWrap ?? 'wrap').toBe('wrap');
    } finally {
      unmount();
    }
  });
});

describe('store art: every product is a studio-night object', () => {
  it('maps every product id the store can sell to an object in the shared bake', () => {
    const missing = Object.values(IAP_PRODUCTS).filter((id) => !storeArtFor(id));
    expect(missing).toEqual([]);
    for (const art of Object.values(STORE_PRODUCT_ART)) {
      expect(studioNightArt[art.key]).toBeDefined();
      expect(art.count).toBeGreaterThanOrEqual(1);
      expect(art.count).toBeLessThanOrEqual(STORE_ART_MAX_COUNT);
    }
  });

  it('gives every gem upgrade an object', () => {
    for (const u of GEM_UPGRADES) {
      expect(STORE_UPGRADE_ART[u.id]).toBeDefined();
      expect(studioNightArt[STORE_UPGRADE_ART[u.id].key]).toBeDefined();
    }
  });

  it('closes the old Private Banking gap: every weekly offer has an object', () => {
    expect(OFFER_ROTATION.filter((o) => !storeArtFor(o.productId))).toEqual([]);
  });

  it('builds a bigger pack as a bigger pile of the one gem family, never a baked number', () => {
    const ladder = [
      IAP_PRODUCTS.GEMS_100, IAP_PRODUCTS.GEMS_500, IAP_PRODUCTS.GEMS_1000,
      IAP_PRODUCTS.GEMS_5000, IAP_PRODUCTS.GEMS_15000, IAP_PRODUCTS.GEMS_50000,
    ].map((id) => storeArtFor(id)!);
    const family = ['gem', 'gemPileSmall', 'gemPileLarge'];
    for (const a of ladder) expect(family).toContain(a.key);
    // Each step is at least as big as the last: a larger object, or more of the same one.
    const rank = ladder.map((a) => family.indexOf(a.key) * 10 + a.count);
    expect([...rank].sort((a, b) => a - b)).toEqual(rank);
    expect(new Set(rank).size).toBe(rank.length);
    expect(pileRows(6)).toEqual([3, 2, 1]);
    expect(pileRows(1)).toEqual([1]);
  });

  it('no store file requires the cartoon iap art, and the old map is gone', () => {
    for (const rel of OWNED_FILES) expect(read(rel)).not.toMatch(/assets\/images\/iap\//);
    expect(fs.existsSync(path.join(ROOT, 'utils/iapArt.ts'))).toBe(false);
  });

  it('no loop, shimmer or pulse is left in the store files', () => {
    for (const rel of OWNED_FILES) {
      const src = read(rel);
      expect(src).not.toMatch(/Animated\.loop/);
      expect(src).not.toMatch(/shimmer|ctaShine/i);
    }
  });
});

describe('store sheet: the Featured tab', () => {
  it('has exactly one primary button, on the featured offer card', () => {
    const spy = storeReadyState();
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="store" onClose={() => {}} />);
    try {
      const primaries = visiblePrimaryButtons(renderer.root);
      expect(primaries).toHaveLength(1);
      const card = renderer.root.findAllByType(FeaturedOfferCard);
      expect(card).toHaveLength(1);
      expect(card[0].findAllByType(Button)[0]).toBe(primaries[0]);
      // Every other product is a row with a secondary button.
      const rows = renderer.root.findAllByType(StoreRow).filter((r) => !insideHiddenModal(r));
      expect(rows.length).toBeGreaterThan(3);
      for (const row of rows) {
        for (const b of row.findAllByType(Button)) expect(b.props.emphasis).toBe('secondary');
      }
      // The value word is a kicker, never a coloured pill.
      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain('Best value');
      expect(json).not.toContain('BEST VALUE');
    } finally {
      unmount();
      spy.mockRestore();
    }
  });

  it('a row\'s Buy buys that row\'s product, and the featured primary buys the featured offer', async () => {
    const spy = storeReadyState();
    const buy = jest.spyOn(iapService, 'purchaseProduct').mockResolvedValue({ success: false } as never);
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="gems" onClose={() => {}} />);
    try {
      const action = (id: string) =>
        renderer.root.findAll((n) => n.props.testID === `store-row-${id}-action` && typeof n.type !== 'string')[0];
      await act(async () => { action(IAP_PRODUCTS.GEMS_500).props.onPress(); });
      expect(buy).toHaveBeenCalledTimes(1);
      expect(buy).toHaveBeenLastCalledWith(IAP_PRODUCTS.GEMS_500);
    } finally {
      unmount();
    }
    const featured = renderWithProviders(<GemShopModal visible initialTab="store" onClose={() => {}} />);
    try {
      const [primary] = visiblePrimaryButtons(featured.renderer.root);
      await act(async () => { primary.props.onPress(); });
      expect(buy).toHaveBeenCalledTimes(2);
      const boughtId = buy.mock.calls[1][0];
      expect(Object.values(IAP_PRODUCTS)).toContain(boughtId);
      expect(boughtId).not.toBe(IAP_PRODUCTS.GEMS_500);
    } finally {
      featured.unmount();
      buy.mockRestore();
      spy.mockRestore();
    }
  });

  it('prints the price once per row: the button no longer repeats it', () => {
    const spy = storeReadyState();
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible onClose={() => {}} />);
    try {
      const labels = renderer.root.findAllByType(Button).map((b) => String(b.props.label));
      expect(labels.some((l) => l.includes('Buy ·'))).toBe(false);
      expect(labels).toContain('Buy');
    } finally {
      unmount();
      spy.mockRestore();
    }
  });
});

describe('store sheet: an offline store', () => {
  it.each(['gems', 'store', 'perks'] as const)('%s tab: ONE notice, no row repeats "Unavailable"', (initialTab) => {
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab={initialTab} onClose={() => {}} />);
    try {
      expect(renderer.root.findAllByType(StoreNotice)).toHaveLength(1);
      const labels = renderer.root
        .findAllByType(Button)
        .filter((b) => !insideHiddenModal(b))
        .map((b) => b.props.label);
      expect(labels).not.toContain('Unavailable');
    } finally {
      unmount();
    }
  });

  it('upgrades tab (gem spend): no store notice at all', () => {
    const { renderer, unmount } = renderWithProviders(<GemShopModal visible initialTab="upgrades" onClose={() => {}} />);
    try {
      expect(renderer.root.findAllByType(StoreNotice)).toHaveLength(0);
    } finally {
      unmount();
    }
  });
});

describe('DeepLife+ paywall numbers', () => {
  it('derive from the constants the game applies', () => {
    const items = plusBenefitNumbers();
    expect(items.map((i) => i.value)).toEqual([
      `+${Math.round((DEEP_LIFE_PLUS_INCOME_MULTIPLIER - 1) * 100)}%`,
      DEEP_LIFE_PLUS_DAILY_GEMS.toLocaleString('en-US'),
      '0',
    ]);
  });

  it('move when the constants move (nothing is restated in the UI)', () => {
    jest.isolateModules(() => {
      jest.doMock('@/lib/subscription/deepLifePlus', () => ({
        ...jest.requireActual('@/lib/subscription/deepLifePlus'),
        DEEP_LIFE_PLUS_DAILY_GEMS: 1234,
        DEEP_LIFE_PLUS_INCOME_MULTIPLIER: 1.4,
      }));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('@/components/store/plusBenefits') as typeof import('@/components/store/plusBenefits');
      expect(mod.plusBenefitNumbers().map((i) => i.value)).toEqual(['+40%', '1,234', '0']);
    });
  });

  it('render on the paywall, with one primary button and the plans as cards', () => {
    const { renderer, json, unmount } = renderWithProviders(<SubscriptionModal visible onClose={() => {}} />);
    try {
      for (const item of plusBenefitNumbers()) {
        expect(json).toContain(item.value);
        expect(json).toContain(item.label);
      }
      expect(visiblePrimaryButtons(renderer.root)).toHaveLength(1);
      const yearly = renderer.root.findAll((n) => n.props.testID === 'plus-plan-yearly' && typeof n.type !== 'string');
      expect(yearly[0].props.selected).toBe(true);
      expect(json).toContain('Best value');
      expect(json).not.toContain('BEST VALUE');
    } finally {
      unmount();
    }
  });
});

describe('Youth Pill: "-N years" after the spend lands', () => {
  function Seed({ patch }: { patch: (prev: GameState) => GameState }) {
    const setGameState = useSetGameState();
    React.useEffect(() => {
      setGameState(patch);
    }, [setGameState, patch]);
    return null;
  }

  function Probe({ onState }: { onState: (pills: number) => void }) {
    const pills = useGameSelector((s) => s.youthPills || 0);
    onState(pills);
    return null;
  }

  it('computes the years from the age the handler resets to', () => {
    expect(youthPillYearsBack(47, 18)).toBe(29);
    expect(youthPillYearsBack(18, 18)).toBe(0);
    expect(youthPillYearsBack(Number.NaN, 18)).toBe(0);
  });

  it('shows the result only after the pill count dropped, then Done closes', () => {
    const patch = (prev: GameState): GameState => ({
      ...prev,
      youthPills: 2,
      weeksLived: 29 * 52,
      date: { ...prev.date, age: 47 },
    });
    let pills = -1;
    const onClose = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <>
        <Seed patch={patch} />
        <Probe onState={(p) => { pills = p; }} />
        <YouthPillModal visible onClose={onClose} />
      </>,
    );
    try {
      act(() => {});
      const byId = (id: string) => renderer.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');
      const hostById = (id: string) => renderer.root.findAll((n) => n.props.testID === id && typeof n.type === 'string');
      expect(pills).toBe(2);
      expect(hostById('youth-pill-result')).toHaveLength(0);
      const years = youthPillYearsBack(47, youthPillTargetAge(createTestGameState()));
      expect(years).toBeGreaterThan(0);

      act(() => byId('youth-pill-use')[0].props.onPress());
      act(() => {});
      expect(pills).toBe(1);
      expect(hostById('youth-pill-result')).toHaveLength(1);
      expect(JSON.stringify(renderer.toJSON())).toContain(`-${years} years`);
      expect(onClose).not.toHaveBeenCalled();

      act(() => byId('youth-pill-done')[0].props.onPress());
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      unmount();
    }
  });

  // OSM-2: the reducer always spends a pill, so at the target age a tap cost a
  // paid consumable for nothing. Use is disabled there, with the reason said.
  it('at the target age Use is disabled, says why, and spends nothing', () => {
    const target = youthPillTargetAge(createTestGameState());
    const patch = (prev: GameState): GameState => ({
      ...prev,
      youthPills: 1,
      date: { ...prev.date, age: target },
    });
    let pills = -1;
    const { renderer, unmount } = renderWithProviders(
      <>
        <Seed patch={patch} />
        <Probe onState={(p) => { pills = p; }} />
        <YouthPillModal visible onClose={() => {}} />
      </>,
    );
    try {
      act(() => {});
      const byId = (id: string) => renderer.root.findAll((n) => n.props.testID === id && typeof n.type !== 'string');
      const use = byId('youth-pill-use')[0];
      expect(use.props.disabled).toBe(true);
      act(() => use.props.onPress());
      act(() => {});
      expect(pills).toBe(1);
      const json = JSON.stringify(renderer.toJSON());
      expect(json).not.toContain('-0 years');
      const note = renderer.root.find((n) => n.props.testID === 'youth-pill-no-effect' && typeof n.type === 'string');
      expect([note.props.children].flat().join('')).toBe(`You are already ${target}. Keep the pill for later.`);
    } finally {
      unmount();
    }
  });

  it('above the target age Use is enabled', () => {
    const patch = (prev: GameState): GameState => ({ ...prev, youthPills: 1, weeksLived: 22 * 52, date: { ...prev.date, age: 40 } });
    const { renderer, unmount } = renderWithProviders(
      <>
        <Seed patch={patch} />
        <YouthPillModal visible onClose={() => {}} />
      </>,
    );
    try {
      act(() => {});
      const use = renderer.root.findAll((n) => n.props.testID === 'youth-pill-use' && typeof n.type !== 'string')[0];
      expect(use.props.disabled).toBe(false);
      expect(JSON.stringify(renderer.toJSON())).not.toContain('Keep the pill for later');
    } finally {
      unmount();
    }
  });

  // OSM-11: the Mega bundle stores "unlimited" as 999999.
  it('unlimited pills read "Unlimited", never 999999', () => {
    const patch = (prev: GameState): GameState => ({
      ...prev,
      youthPills: 999999,
      settings: { ...prev.settings, unlimitedYouthPills: true },
      date: { ...prev.date, age: 40 },
    });
    const { renderer, unmount } = renderWithProviders(
      <>
        <Seed patch={patch} />
        <YouthPillModal visible onClose={() => {}} />
      </>,
    );
    try {
      act(() => {});
      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain('Unlimited');
      expect(json).not.toContain('999999');
    } finally {
      unmount();
    }
  });
});
