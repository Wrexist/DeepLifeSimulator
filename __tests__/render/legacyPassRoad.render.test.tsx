/**
 * Immersive Stage 9, Legacy Pass (audit S2 §5 G3): the pass as a road of
 * reward objects. Presentation only: these tests pin what the screen renders
 * and that the Claim button reaches the EXISTING claim path, never the reward
 * math (that lives in lib/legacyPass/__tests__).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import LegacyPassModal from '@/components/LegacyPassModal';
import LegacyPassRoad, { LOCKED_OPACITY, legacyRewardState, roadScrollX, ROAD_COLUMN_WIDTH, ROAD_COLUMN_GAP } from '@/components/legacyPass/LegacyPassRoad';
import { legacyRewardArt, legacyRewardArtKey } from '@/components/legacyPass/rewardArt';
import { studioNightArt } from '@/components/stage/studioNightArt';
import GlowMask from '@/components/stage/GlowMask';
import NumberHero from '@/components/ui/NumberHero';
import ProgressBar from '@/components/ui/ProgressBar';
import { accent } from '@/lib/config/theme';
import {
  FREE_REWARDS,
  PREMIUM_REWARDS,
  MAX_TIER,
  XP_PER_TIER,
  getCurrentSeasonId,
  getLegacyPassReward,
} from '@/lib/legacyPass/legacyPass';

let mockState: GameState;
const mockSetGameState = jest.fn((updater: (prev: GameState) => GameState) => {
  mockState = updater(mockState);
});
const mockSaveGame = jest.fn();

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (selector: (s: GameState) => unknown) => selector(mockState),
  useSetGameState: () => mockSetGameState,
  shallowEqual: jest.fn(),
}));
jest.mock('@/contexts/game/GameActionsContext', () => ({
  useGameActions: () => ({ saveGame: mockSaveGame }),
}));
jest.mock('@/services/SubscriptionService', () => ({
  subscriptionService: { hasPremiumAccess: () => false },
}));

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};

function stateWith(pass: Partial<GameState['legacyPass']> & { xp: number }): GameState {
  return createTestGameState({
    legacyPass: {
      seasonId: getCurrentSeasonId(),
      premiumOwned: false,
      claimedFreeTiers: [],
      claimedPremiumTiers: [],
      ownedCosmetics: [],
      ...pass,
    },
  });
}

const mounted: TestRenderer.ReactTestRenderer[] = [];

function renderModal(state: GameState, onSubscribe = jest.fn()) {
  mockState = state;
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(<LegacyPassModal visible onClose={() => {}} onSubscribe={onSubscribe} />);
  });
  mounted.push(tree);
  return tree;
}

// Unmount so the toast's auto-dismiss timer is cleared and jest can exit.
afterEach(() => {
  while (mounted.length) act(() => mounted.pop()!.unmount());
});

const byID = (root: ReactTestInstance, id: string) =>
  root.findAll((n) => n.props?.testID === id);

const textOf = (root: ReactTestInstance): string =>
  root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => n.children.filter((c) => typeof c === 'string').join(''))
    .join('|');

beforeEach(() => {
  mockSetGameState.mockClear();
  mockSaveGame.mockClear();
});

describe('G3 header: the tier is the hero number', () => {
  it('renders NumberHero "Tier N", "/ 25", a brand ProgressBar and one XP line', () => {
    const tree = renderModal(stateWith({ xp: 3 * XP_PER_TIER + 40 }));
    const hero = tree.root.findByType(NumberHero);
    expect(hero.props.size).toBe('large');
    expect(hero.props.value).toBe(3);
    expect(hero.props.format(3)).toBe('Tier 3');
    const text = textOf(tree.root);
    expect(text).toContain(`/ ${MAX_TIER}`);
    const bar = tree.root.findByType(ProgressBar);
    expect(bar.props.color).toBe(accent.brand);
    expect(bar.props.value).toBeCloseTo(0.4);
    expect(text).toContain('60 XP to next tier');
  });
});

describe('G3 road', () => {
  it('renders one column per tier (25)', () => {
    const tree = renderModal(stateWith({ xp: 0 }));
    const columns = tree.root.findAll(
      (n) => typeof n.type === 'string' && /^legacy-road-column-\d+$/.test(String(n.props?.testID ?? '')),
    );
    expect(columns).toHaveLength(MAX_TIER);
  });

  it('a claimable tier shows a Claim button wired to the existing claim path', () => {
    const tree = renderModal(stateWith({ xp: 2 * XP_PER_TIER }));
    const claim = byID(tree.root, 'legacy-road-free-2-claim').find((n) => typeof n.props.onPress === 'function');
    expect(claim).toBeDefined();
    const label = `free tier 2: ${getLegacyPassReward('free', 2)!.label}, claimable`;
    expect(claim!.props.accessibilityLabel).toBe(label);

    const gemsBefore = mockState.stats.gems ?? 0;
    act(() => claim!.props.onPress());
    // The real claimLegacyPassReward ran: the tier is recorded and saved.
    expect(mockSetGameState).toHaveBeenCalled();
    expect(mockState.legacyPass?.claimedFreeTiers).toContain(2);
    expect(mockSaveGame).toHaveBeenCalledWith(false);
    const reward = getLegacyPassReward('free', 2)!;
    if (reward.kind === 'gems') expect(mockState.stats.gems).toBe(gemsBefore + (reward.amount ?? 0));
  });

  it('a locked tier has no padlock and shows the object unlit and faded', () => {
    const tree = renderModal(stateWith({ xp: 0 }));
    const cell = byID(tree.root, 'legacy-road-free-5').find((n) => typeof n.type === 'string');
    expect(cell).toBeDefined();
    expect(cell!.props.accessibilityLabel).toMatch(/, locked$/);
    const locked = byID(cell!, 'legacy-road-free-5-locked').find((n) => typeof n.type === 'string');
    expect(locked).toBeDefined();
    const style = flat(locked!.props.style);
    expect(style.opacity).toBe(LOCKED_OPACITY);
    expect(LOCKED_OPACITY).toBeLessThan(0.5);
    // Unlit: the base art only, no glow part over it.
    expect(byID(cell!, 'legacy-road-free-5-art')).toHaveLength(0);
    expect(byID(cell!, 'legacy-road-free-5-claim')).toHaveLength(0);
    // No padlock anywhere in the modal or the road.
    expect(read('components/LegacyPassModal.tsx')).not.toMatch(/\bLock\b/);
    expect(read('components/legacyPass/LegacyPassRoad.tsx')).not.toMatch(/\bLock\b/);
  });

  it('a claimed reward is lit (GlowMask part on) and premium-locked rewards read locked', () => {
    const tree = renderModal(stateWith({ xp: 3 * XP_PER_TIER, claimedFreeTiers: [1] }));
    const claimedArt = byID(tree.root, 'legacy-road-free-1-art').find((n) => n.type === GlowMask);
    expect(claimedArt).toBeDefined();
    const parts = claimedArt!.props.parts as { active: boolean }[];
    if (parts.length) expect(parts.every((p) => p.active)).toBe(true);
    // Reached but no premium track: unlit and faded, no Claim.
    expect(byID(tree.root, 'legacy-road-premium-1-claim')).toHaveLength(0);
    expect(byID(tree.root, 'legacy-road-premium-1-locked').length).toBeGreaterThan(0);
  });

  it('every premium reward sits inside a gold hairline rim with no fill', () => {
    const tree = renderModal(stateWith({ xp: 0 }));
    const rim = byID(tree.root, 'legacy-road-premium-rim-7').find((n) => typeof n.type === 'string')!;
    const style = flat(rim.props.style);
    expect(String(style.borderColor)).toMatch(/250, ?204, ?21|FACC15/i);
    expect(style.backgroundColor).toBeUndefined();
  });

  it('display state mirrors the claim gates', () => {
    expect(legacyRewardState({ tier: 3, currentTier: 5, claimed: true, premiumLocked: false })).toBe('claimed');
    expect(legacyRewardState({ tier: 3, currentTier: 5, claimed: false, premiumLocked: false })).toBe('claimable');
    expect(legacyRewardState({ tier: 3, currentTier: 5, claimed: false, premiumLocked: true })).toBe('locked');
    expect(legacyRewardState({ tier: 6, currentTier: 5, claimed: false, premiumLocked: false })).toBe('locked');
  });

  it('scrolls to centre the current tier column on open, animated unless Reduce Motion', () => {
    const stride = ROAD_COLUMN_WIDTH + ROAD_COLUMN_GAP;
    expect(roadScrollX(1, 300)).toBe(0);
    expect(roadScrollX(10, 300)).toBeCloseTo(9 * stride - (300 - ROAD_COLUMN_WIDTH) / 2);

    const scrollTo = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <LegacyPassRoad maxTier={MAX_TIER} currentTier={10} claimedFree={new Set()} claimedPremium={new Set()} premiumOwned={false} onClaim={() => {}} />,
        { createNodeMock: () => ({ scrollTo }) },
      );
    });
    mounted.push(tree);
    const scroller = byID(tree.root, 'legacy-road').find((n) => typeof n.props.onLayout === 'function')!;
    act(() => scroller.props.onLayout({ nativeEvent: { layout: { width: 300, height: 400, x: 0, y: 0 } } }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0].x).toBeCloseTo(roadScrollX(10, 300));
    // Once per open: a later layout does not yank the road back.
    act(() => scroller.props.onLayout({ nativeEvent: { layout: { width: 320, height: 400, x: 0, y: 0 } } }));
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe('G3 art: every reward kind maps to a studio-night object', () => {
  const shipped = studioNightArt as unknown as Record<string, { base: unknown }>;

  it.each([...FREE_REWARDS, ...PREMIUM_REWARDS].map((r) => [r.label, r] as const))('%s', (_label, reward) => {
    const art = legacyRewardArt(reward);
    expect(shipped[art.key]).toBeDefined();
    expect(art.base).toBe(shipped[art.key].base);
  });

  it('gems -> gem or a pile by amount, pills -> pill, frames -> frame, themes -> room, unknown cosmetic -> gift box', () => {
    expect(legacyRewardArtKey({ kind: 'gems' })).toBe('gem');
    expect(legacyRewardArtKey({ kind: 'gems', amount: 27 })).toBe('gem');
    expect(legacyRewardArtKey({ kind: 'gems', amount: 80 })).toBe('gemPileSmall');
    expect(legacyRewardArtKey({ kind: 'gems', amount: 175 })).toBe('gemPileLarge');
    expect(legacyRewardArtKey({ kind: 'youthPills' })).toBe('pill');
    expect(legacyRewardArtKey({ kind: 'cosmetic', id: 'legacy_frame_s_5' })).toBe('frame');
    expect(legacyRewardArtKey({ kind: 'cosmetic', id: 'legacy_theme_s_8' })).toBe('room');
    expect(legacyRewardArtKey({ kind: 'cosmetic', id: 'something_else' })).toBe('giftBox');
    expect(legacyRewardArtKey({ kind: 'cosmetic' })).toBe('giftBox');
  });
});

describe('G3 upsell and removals', () => {
  it('premium upsell is one plain row calling the existing subscribe action', () => {
    const onSubscribe = jest.fn();
    const tree = renderModal(stateWith({ xp: 0 }), onSubscribe);
    expect(textOf(tree.root)).toContain('Unlock the premium track');
    const cta = tree.root.findAll(
      (n) => typeof n.type === 'string' && n.props?.accessibilityLabel === 'Upgrade to Premium' && typeof n.props.onPress === 'function',
    );
    expect(cta).toHaveLength(1);
    act(() => cta[0].props.onPress());
    expect(onSubscribe).toHaveBeenCalledTimes(1);
    expect(textOf(tree.root)).not.toMatch(/best value/i);
  });

  it('hides the upsell when the premium track is owned', () => {
    const tree = renderModal(stateWith({ xp: 0, premiumOwned: true }));
    expect(byID(tree.root, 'legacy-pass-upsell')).toHaveLength(0);
  });

  it('the source has no Animated.loop, no hero image, no sparkles or crown glyph', () => {
    for (const file of ['components/LegacyPassModal.tsx', 'components/legacyPass/LegacyPassRoad.tsx']) {
      const src = read(file);
      expect(src).not.toMatch(/Animated\.loop/);
      expect(src).not.toMatch(/Beach Villa|ImageBackground/);
      expect(src).not.toMatch(/\bSparkles\b|\bCrown\b/);
      expect(src).not.toMatch(/textTransform|letterSpacing/);
    }
  });
});
