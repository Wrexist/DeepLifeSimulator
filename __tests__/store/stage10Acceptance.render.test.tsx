/**
 * Immersive Stage 10 acceptance gaps (tasks/immersive/acceptance-gaps.md):
 *
 *   P1-3  the daily reward has no purple fill or disc; Done is the shared
 *         primary; the disc is the studio-night gem object.
 *   P1-5  an unaffordable gem upgrade shows a muted "Need N more" and no
 *         disabled "Not enough gems" button.
 *   P1-7  the store's DeepLife+ banner is a flat e1 row with the crest, not
 *         the bokeh photo.
 *   P1-8  the daily gem claim is the shared primary Button, not a gold fill.
 *   §4    the store and the gem wallet read availability the same way.
 *
 * (P1-2, the Welcome Back "Continue", is in __tests__/render/WelcomeBackGoal.test.tsx.)
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect, useState } from 'react';
import { ImageBackground } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import DailyRewardPopup, { dailyStreakLine } from '@/components/DailyRewardPopup';
import DailyGemClaim from '@/components/DailyGemClaim';
import DeepLifePlusUpsell from '@/components/DeepLifePlusUpsell';
import GemShopModal from '@/components/GemShopModal';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import StoreRow from '@/components/store/StoreRow';
import { STORE_UPGRADE_ART } from '@/components/store/storeArt';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { accent, withAlpha } from '@/lib/config/theme';
import { GEM_UPGRADES } from '@/lib/config/gemUpgrades';
import { memberUpgradeCost } from '@/lib/subscription/deepLifePlus';
import { iapService } from '@/services/IAPService';
import { IAP_PRODUCTS } from '@/utils/iapConfig';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));
jest.mock('lucide-react-native', () => new Proxy(
  { __esModule: true } as Record<string, unknown>,
  { get: (target, prop) => (prop in target ? target[prop as string] : prop) },
));

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setGameState(mutate);
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return ready ? <>{children}</> : null;
}

function renderSeeded(ui: React.ReactElement, mutate: (s: GameState) => GameState) {
  const r = renderWithProviders(<Seed mutate={mutate}>{ui}</Seed>);
  act(() => {});
  return { ...r, json: () => JSON.stringify(r.renderer.toJSON()) };
}

/** The jest StyleSheet mock's `flatten` is the identity, so merge arrays here. */
function flat(style: unknown): Record<string, unknown> {
  const parts = ([style] as unknown[]).flat(Infinity).filter((p): p is Record<string, unknown> => !!p && typeof p === 'object');
  return Object.assign({}, ...parts);
}

const withGems = (gems: number) => (s: GameState): GameState => ({ ...s, stats: { ...s.stats, gems } });

function hostBackgrounds(root: ReactTestInstance): string[] {
  return root
    .findAll((n) => typeof n.type === 'string' && n.props.style !== undefined)
    .map((n) => {
      const style = typeof n.props.style === 'function' ? n.props.style({ pressed: false }) : n.props.style;
      return flat(style).backgroundColor;
    })
    .filter((c): c is string => typeof c === 'string');
}

function primaryButtons(root: ReactTestInstance): ReactTestInstance[] {
  return root.findAllByType(Button).filter((b) => (b.props.emphasis ?? 'primary') === 'primary');
}

describe('P1-3 daily reward popup', () => {
  const PURPLE = /#8B5CF6|139,\s*92,\s*246/i;

  it('has no purple anywhere, in the source or the rendered tree', () => {
    expect(read('components/DailyRewardPopup.tsx')).not.toMatch(PURPLE);
    const { json, unmount } = renderWithProviders(<DailyRewardPopup visible rewardAmount={25} onClose={() => {}} />);
    try {
      expect(json).not.toMatch(PURPLE);
    } finally { unmount(); }
  });

  it('closes with the ONE shared primary "Done", and shows the gem object as its disc', () => {
    const close = jest.fn();
    const { renderer, unmount } = renderWithProviders(<DailyRewardPopup visible rewardAmount={25} onClose={close} />);
    try {
      const primaries = primaryButtons(renderer.root);
      expect(primaries).toHaveLength(1);
      expect(primaries[0].props.label).toBe('Done');
      const gem = renderer.root.findAll((n) => n.props.testID === 'daily-reward-gem' && typeof n.type === 'string');
      expect(gem.length).toBeGreaterThan(0);
      expect(gem[0].props.source).toBe(studioNightArt.gem.base);
      act(() => { primaries[0].props.onPress(); });
    } finally { unmount(); }
  });

  it('says what the streak counts: consecutive login days, not life length', () => {
    expect(dailyStreakLine(1)).toBe('Login streak: day 1, started today');
    expect(dailyStreakLine(0)).toBe('Login streak: day 1, started today');
    expect(dailyStreakLine(5)).toBe('Login streak: 5 days in a row');
    expect(dailyStreakLine(Number.NaN)).toBe('Login streak: day 1, started today');
  });
});

describe('P1-5 unaffordable gem upgrades', () => {
  it('show "Need N more" (cost minus balance) and no disabled button', () => {
    const gems = 1175;
    const { renderer, json, unmount } = renderSeeded(
      <GemShopModal visible wallet initialTab="upgrades" onClose={() => {}} />,
      withGems(gems),
    );
    try {
      const text = json();
      expect(text).not.toContain('Not enough gems');
      const rows = renderer.root.findAllByType(StoreRow);
      expect(rows.length).toBe(GEM_UPGRADES.length);
      for (const u of GEM_UPGRADES) {
        const cost = memberUpgradeCost(u.cost, undefined);
        const row = rows.find((r) => r.props.testID === `store-upgrade-${u.id}`)!;
        expect(row).toBeDefined();
        if (cost > gems) {
          expect(row.props.action).toBeUndefined();
          expect(row.props.shortfall).toBe(`Need ${(cost - gems).toLocaleString('en-US')} more`);
          expect(row.findAllByType(Button)).toHaveLength(0);
          expect(text).toContain(`Need ${(cost - gems).toLocaleString('en-US')} more`);
        }
      }
    } finally { unmount(); }
  });

  it('keep the Redeem button for an upgrade the player can afford', () => {
    const { renderer, unmount } = renderSeeded(
      <GemShopModal visible wallet initialTab="upgrades" onClose={() => {}} />,
      withGems(10_000_000),
    );
    try {
      const rows = renderer.root.findAllByType(StoreRow);
      for (const row of rows) {
        expect(row.props.shortfall).toBeUndefined();
        expect(row.props.action?.label).toBe('Redeem');
      }
    } finally { unmount(); }
  });

  it('keeps the text column flexible so the copy wraps instead of breaking mid-word', () => {
    const { renderer, unmount } = renderWithProviders(
      <StoreRow art={STORE_UPGRADE_ART[GEM_UPGRADES[0].id]} title="Money Multiplier" description="All earnings increase" shortfall="Need 3,825 more" testID="probe-row" />,
    );
    try {
      const middle = renderer.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'text' && n.props.accessible)[0];
      const middleStyle = flat(middle.props.style);
      expect(middleStyle.flex).toBe(1);
      expect(middleStyle.minWidth).toBe(0);
      const title = renderer.root.findAll((n) => typeof n.type === 'string' && n.props.children === 'Money Multiplier')[0];
      expect(title.props.numberOfLines).toBe(2);
      expect(renderer.root.findAllByType(Button)).toHaveLength(0);
    } finally { unmount(); }
  });
});

describe('P1-7 the store DeepLife+ banner', () => {
  it('is a flat e1 row with the crest, and no bokeh banner image', () => {
    const src = read('components/DeepLifePlusUpsell.tsx');
    expect(src).not.toMatch(/require\(['"]@\/assets\/images\/deeplife-plus-banner\.webp['"]\)/);
    expect(src).not.toContain('ImageBackground');
    // The asset itself stays in the repo (an owner decision whether to delete it).
    expect(fs.existsSync(path.join(ROOT, 'assets/images/deeplife-plus-banner.webp'))).toBe(true);

    const { renderer, unmount } = renderWithProviders(<DeepLifePlusUpsell variant="banner" surface="gem_shop" />);
    try {
      expect(renderer.root.findAllByType(ImageBackground)).toHaveLength(0);
      const card = renderer.root.findAllByType(DepthCard).find((c) => c.props.testID === 'deeplife-plus-banner');
      expect(card).toBeDefined();
      expect(card!.props.level).toBe('e1');
      expect(typeof card!.props.onPress).toBe('function');
      expect(String(card!.props.accessibilityLabel)).toMatch(/^DeepLife Plus/);
    } finally { unmount(); }
  });
});

describe('P1-8 the daily gem claim', () => {
  const GOLD_FILLS = new Set(
    [accent.gold, ...[0.06, 0.1, 0.12, 0.14, 0.16, 0.2].map((a) => withAlpha(accent.gold, a))].map((c) => c.toLowerCase()),
  );

  it('claims with the shared primary Button and paints no gold fill or wash', () => {
    const { renderer, unmount } = renderWithProviders(<DailyGemClaim onDarkSurface />);
    try {
      const claim = renderer.root.findAllByType(Button).find((b) => String(b.props.label).startsWith('Claim your'));
      expect(claim).toBeDefined();
      expect(claim!.props.emphasis ?? 'primary').toBe('primary');
      const backgrounds = hostBackgrounds(renderer.root);
      // The accent fill of the claim Button proves the sweep reads real fills.
      expect(backgrounds).toContain(accent.fill);
      for (const bg of backgrounds) {
        expect(GOLD_FILLS.has(bg.toLowerCase())).toBe(false);
      }
    } finally { unmount(); }
  });

  it('keeps no gold fill constant in the source', () => {
    const src = read('components/DailyGemClaim.tsx');
    expect(src).not.toMatch(/backgroundColor:\s*GOLD\b/);
    expect(src).not.toMatch(/backgroundColor:\s*withAlpha\(GOLD/);
    expect(src).not.toContain('GOLD_SOFT');
  });
});

describe('§4 one availability rule for the store and the wallet', () => {
  it('an offline store prints no config price under its notice, in either host', () => {
    for (const wallet of [false, true]) {
      const { json, unmount } = renderWithProviders(<GemShopModal visible wallet={wallet} onClose={() => {}} />);
      try {
        expect(json).toContain('Store unavailable');
        expect(json).not.toContain('$0.99');
        expect(json).not.toContain('Price unavailable');
      } finally { unmount(); }
    }
  });

  it('a single missing SKU reads "Price unavailable" in BOTH hosts', () => {
    const spy = jest.spyOn(iapService, 'getState').mockReturnValue({
      ...iapService.getState(),
      isConnected: true,
      products: [{ productId: IAP_PRODUCTS.GEMS_100, displayPrice: '$0.99' }],
    });
    try {
      for (const wallet of [false, true]) {
        const { json, unmount } = renderWithProviders(<GemShopModal visible wallet={wallet} initialTab="gems" onClose={() => {}} />);
        try {
          expect(json).toContain('$0.99');
          expect(json).toContain('Price unavailable');
          expect(json).not.toContain('Store unavailable');
          // The 500-gem pack did not load: no config fallback price for it.
          expect(json).not.toContain('$4.99');
        } finally { unmount(); }
      }
    } finally { spy.mockRestore(); }
  });
});
