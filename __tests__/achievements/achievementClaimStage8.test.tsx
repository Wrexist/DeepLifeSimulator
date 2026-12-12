/**
 * Immersive Stage 8 (S2 M8): the moment after the player claims an achievement.
 *
 * - A legendary claim opens a `MilestoneSheet` (celebrate, never an
 *   interruption, the achievement's own art as a silhouette that lights, the
 *   legendary glow). "+N" only when the claim actually minted gems.
 * - Everything else shows the art toast, behind the `reward > 0` gate.
 * - The moment follows a claim that LANDED in game state, once: a double tap
 *   shows one moment. Presentation only; the claim action is untouched.
 */
import React, { useEffect } from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/GameContext';
import type { GameState } from '@/contexts/game/types';
import AchievementsProgress from '@/components/AchievementsProgress';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import AchievementMilestone, {
  gemsForClaim,
  isFreshClaim,
  routeClaimMoment,
  type AchievementClaimMoment,
} from '@/components/moments/AchievementMilestone';
import { RARITY_GLOW } from '@/lib/profile/profileHall';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';

// Bundled art resolves to '' under jest; give every id a real source.
jest.mock('@/lib/config/achievementArtwork', () => ({
  achievementArtwork: new Proxy(
    {},
    { get: (_t, k) => (typeof k === 'string' && /^[a-z]/.test(k) && k !== 'then' ? { uri: `${k}.webp` } : undefined) },
  ),
}));

type Node = ReactTestInstance;

describe('the pure rules', () => {
  it('a fresh claim is the same id flipping unclaimed -> claimed, once', () => {
    const before = { id: 'a', claimed: false, mintedEver: false };
    const after = { id: 'a', claimed: true, mintedEver: true };
    expect(isFreshClaim(before, after)).toBe(true);
    expect(isFreshClaim(after, after)).toBe(false);
    expect(isFreshClaim(null, after)).toBe(false);
    expect(isFreshClaim({ ...before, id: 'b' }, after)).toBe(false);
  });

  it("gems follow the action's rule: none once minted in any life", () => {
    expect(gemsForClaim(false, 500)).toBe(500);
    expect(gemsForClaim(true, 500)).toBe(0);
    expect(gemsForClaim(false, 0)).toBe(0);
  });

  it('legendary with art -> sheet; otherwise toast behind reward > 0', () => {
    expect(routeClaimMoment({ rarity: 'legendary', gems: 500, hasArt: true })).toBe('sheet');
    expect(routeClaimMoment({ rarity: 'legendary', gems: 0, hasArt: true })).toBe('sheet');
    expect(routeClaimMoment({ rarity: 'legendary', gems: 500, hasArt: false })).toBe('toast');
    for (const rarity of ['common', 'rare', 'epic'] as const) {
      expect(routeClaimMoment({ rarity, gems: 10, hasArt: true })).toBe('toast');
      expect(routeClaimMoment({ rarity, gems: 0, hasArt: true })).toBeNull();
    }
  });
});

describe('AchievementMilestone', () => {
  const mounted: ReactTestRenderer[] = [];
  function render(ui: React.ReactElement) {
    let r: ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(ui);
    });
    mounted.push(r!);
    return r!;
  }
  afterEach(() => {
    while (mounted.length) {
      const r = mounted.pop()!;
      act(() => r.unmount());
    }
  });
  const legendary: AchievementClaimMoment = {
    id: 'wealth_10b',
    title: 'Deca-Billionaire',
    description: 'Accumulate $10,000,000,000 in cash.',
    rarity: 'legendary',
    gems: 500,
    art: { uri: 'wealth_10b.webp' },
    stats: [{ label: 'Age', value: '44' }],
  };

  it('a legendary claim opens the MilestoneSheet with its own art lighting up', () => {
    const r = render(<AchievementMilestone moment={legendary} onDone={jest.fn()} />);
    const sheet = r.root.findByType(MilestoneSheet);
    expect(sheet.props).toMatchObject({
      visible: true,
      interrupt: false,
      tone: 'celebrate',
      silhouette: true,
      hue: RARITY_GLOW.legendary,
      kicker: 'LEGENDARY ACHIEVEMENT',
      title: 'Deca-Billionaire',
      asset: { uri: 'wealth_10b.webp' },
      cue: 'levelUp',
      motes: false,
    });
    expect(sheet.props.number.value).toBe(500);
    expect(sheet.props.number.format(500)).toBe('+500');
    expect(sheet.props.stats).toEqual([{ label: 'Age', value: '44' }]);
    expect(r.root.findAll((n) => n.props.testID === 'achievement-claim-toast')).toHaveLength(0);
  });

  it('closing keeps the sheet mounted, hidden, so its Modal can animate out', () => {
    const r = render(<AchievementMilestone moment={legendary} onDone={jest.fn()} />);
    act(() => r.update(<AchievementMilestone moment={null} onDone={jest.fn()} />));
    const sheet = r.root.findByType(MilestoneSheet);
    expect(sheet.props.visible).toBe(false);
    expect(sheet.props.title).toBe('Deca-Billionaire');
  });

  it('no "+N" when the claim minted nothing', () => {
    const r = render(<AchievementMilestone moment={{ ...legendary, gems: 0 }} onDone={jest.fn()} />);
    expect(r.root.findByType(MilestoneSheet).props.number).toBeUndefined();
  });

  it('common / rare / epic go to the toast, not the sheet', () => {
    for (const rarity of ['common', 'rare', 'epic'] as const) {
      const r = render(<AchievementMilestone moment={{ ...legendary, rarity, gems: 25 }} onDone={jest.fn()} />);
      expect(r.root.findAllByType(MilestoneSheet)).toHaveLength(0);
      expect(r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'achievement-claim-toast')).toHaveLength(1);
    }
  });

  it('a toast-tier claim that minted nothing shows nothing and clears', () => {
    const onDone = jest.fn();
    const r = render(<AchievementMilestone moment={{ ...legendary, rarity: 'rare', gems: 0 }} onDone={onDone} />);
    expect(r.toJSON()).toBeNull();
    expect(onDone).toHaveBeenCalled();
  });
});

describe('AchievementsProgress: the claim moment', () => {
  jest.setTimeout(30_000);
  let actions: ReturnType<typeof useGameActions> | null = null;
  function Probe() {
    actions = useGameActions();
    return null;
  }
  function Seed({ state, children }: { state: GameState; children: React.ReactNode }) {
    const setGameState = useSetGameState();
    useEffect(() => {
      setGameState(() => state);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <>{children}</>;
  }
  const wait = (ms: number) => act(async () => {
    await new Promise((res) => setTimeout(res, ms));
  });
  const toasts = (root: Node) =>
    root.findAll((n) => typeof n.type === 'string' && n.props.testID === 'achievement-claim-toast');
  const press = (root: Node, match: (n: Node) => boolean) => {
    const node = root.findAll((n) => typeof n.props.onPress === 'function' && match(n))[0];
    act(() => node.props.onPress());
  };
  /** The mock FlatList renders the first 12 rows: narrow the list so the tile is among them. */
  function openTile(root: Node, id: string, category: string, sort: 'progress' | 'rarity') {
    press(root, (n) => n.props.accessibilityState?.expanded !== undefined);
    press(root, (n) => n.props.testID === `achievement-filter-${category}`);
    press(root, (n) => n.props.accessibilityLabel === `Sort by ${sort}`);
    const tile = root.findAll((n) => n.props.testID === `trophy-tile-${id}` && typeof n.props.onPress === 'function')[0];
    act(() => tile.props.onPress());
  }
  function mount(state: GameState) {
    const out = renderWithProviders(
      <Seed state={state}>
        <Probe />
        <AchievementsProgress />
      </Seed>,
    );
    act(() => {});
    return out;
  }

  it('a double tap claims once and shows ONE toast, after the claim landed', async () => {
    const { renderer, unmount } = mount(createTestGameState({ stats: { gems: 0 }, streetJobsCompleted: 1 }));
    openTile(renderer.root, 'beginner_first_gig', 'career', 'progress');
    // Nothing before a claim.
    expect(toasts(renderer.root)).toHaveLength(0);
    await act(async () => {
      await Promise.all([
        actions!.claimProgressAchievement('beginner_first_gig', 10),
        actions!.claimProgressAchievement('beginner_first_gig', 10),
      ]);
    });
    await act(async () => {
      await actions!.claimProgressAchievement('beginner_first_gig', 10);
    });
    await wait(MODAL_HANDOFF_MS + 100);
    const shown = toasts(renderer.root);
    expect(shown).toHaveLength(1);
    const words = shown[0]
      .findAll((n) => (n.type as unknown) === 'Text')
      .map((n) => ([] as unknown[]).concat(n.props.children).join(''))
      .join(' | ');
    expect(words).toContain('+10 gems');
    expect(words).toContain('First Gig');
    unmount();
  });

  it('a re-claim that minted nothing in an earlier life shows no toast (the gate)', async () => {
    const base = createTestGameState({ stats: { gems: 0 }, streetJobsCompleted: 1 });
    const state: GameState = {
      ...base,
      prestige: base.prestige
        ? { ...base.prestige, claimedAchievementIds: ['beginner_first_gig'] }
        : base.prestige,
    };
    const { renderer, unmount } = mount(state);
    if (!state.prestige) {
      unmount();
      return; // no prestige record in this build: nothing to re-claim
    }
    openTile(renderer.root, 'beginner_first_gig', 'career', 'progress');
    await act(async () => {
      await actions!.claimProgressAchievement('beginner_first_gig', 10);
    });
    await wait(MODAL_HANDOFF_MS + 100);
    expect(toasts(renderer.root)).toHaveLength(0);
    unmount();
  });

  it('a legendary claim closes the trophy sheet and opens the MilestoneSheet', async () => {
    const { renderer, unmount } = mount(createTestGameState({ stats: { gems: 0 } }));
    openTile(renderer.root, 'wealth_10b', 'wealth', 'rarity');
    await act(async () => {
      await actions!.claimProgressAchievement('wealth_10b', 500);
    });
    await wait(MODAL_HANDOFF_MS + 100);
    const sheets = renderer.root.findAllByType(MilestoneSheet);
    expect(sheets).toHaveLength(1);
    expect(sheets[0].props).toMatchObject({ interrupt: false, silhouette: true, kicker: 'LEGENDARY ACHIEVEMENT' });
    expect(sheets[0].props.number.value).toBe(500);
    expect(toasts(renderer.root)).toHaveLength(0);
    unmount();
  });
});
