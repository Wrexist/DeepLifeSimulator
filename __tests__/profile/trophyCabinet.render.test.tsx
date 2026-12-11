/**
 * Stage 6 (S2 P2): the achievements browse is a trophy cabinet.
 *
 * Earned tiles show the art in full colour over a rarity glow; locked tiles
 * show the SAME image as a silhouette (Image `tintColor`, the e2 fill at 70%).
 * A secret nobody started reads "???". The tile's sheet claims through the
 * SAME handler the old list card called (`claimProgressAchievement`).
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/GameContext';
import type { GameState } from '@/contexts/game/types';
import { elevation } from '@/lib/config/theme';
import { SILHOUETTE_OPACITY } from '@/lib/profile/profileHall';
import AchievementsProgress from '@/components/AchievementsProgress';
import {
  TrophySheet,
  TrophyTile,
  type TrophyAchievement,
  isTrophyEarned as isTrophyEarnedFn,
  canClaimTrophy as canClaimTrophyFn,
} from '@/components/profile/AchievementTrophy';

type Node = TestRenderer.ReactTestInstance;

// Bundled art resolves to '' under jest (fileMock), so the fixture carries its
// own image source, the `icon` fallback every achievement row may have.
const base: TrophyAchievement = {
  id: 'test_trophy',
  icon: { uri: 'trophy.png' },
  title: 'Real Estate Mogul',
  description: 'Own properties',
  progress: 0.62,
  claimed: false,
  goldReward: 100,
  stackIndex: 0,
  stackSize: 1,
  rarity: 'rare',
  isSecret: false,
  categoryLabel: 'Wealth',
  progressSpec: { kind: 'counter', goal: 100 },
};

function create(el: React.ReactElement): TestRenderer.ReactTestRenderer {
  let r: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r!;
}
type FlatStyle = Record<string, unknown>;
function flatten(style: unknown): FlatStyle {
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, x) => ({ ...acc, ...flatten(x) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
}
const unmountR = (r: TestRenderer.ReactTestRenderer) => act(() => r.unmount());

const artOf = (root: Node, id: string) =>
  root.findAll((n: Node) => n.props.testID === `trophy-art-${id}` && n.props.source != null && n.props.style != null)[0];

describe('TrophyTile: earned vs locked', () => {
  it('a locked tile uses the same image as a tintColor silhouette', () => {
    const r = create(<TrophyTile a={base} onOpen={() => undefined} />);
    const style = flatten(artOf(r.root, base.id).props.style);
    expect(style.tintColor).toBe(elevation.e2.fill);
    expect(style.opacity).toBe(SILHOUETTE_OPACITY);
    unmountR(r);
  });

  it('an earned tile shows the art in full colour (no tint)', () => {
    const r = create(<TrophyTile a={{ ...base, claimed: true, progress: 1 }} onOpen={() => undefined} />);
    const style = flatten(artOf(r.root, base.id).props.style);
    expect(style.tintColor).toBeUndefined();
    expect(style.opacity).toBeUndefined();
    unmountR(r);
  });

  it('a secret nobody started is "???"; a known one shows its title', () => {
    const secret = create(<TrophyTile a={{ ...base, isSecret: true, progress: 0 }} onOpen={() => undefined} />);
    expect(JSON.stringify(secret.toJSON())).toContain('???');
    unmountR(secret);
    const known = create(<TrophyTile a={base} onOpen={() => undefined} />);
    expect(JSON.stringify(known.toJSON())).not.toContain('???');
    unmountR(known);
  });
});

describe('TrophySheet', () => {
  it('shows progress as "62 / 100"', () => {
    const r = create(<TrophySheet a={base} onClose={() => undefined} onClaim={() => undefined} />);
    expect(JSON.stringify(r.toJSON())).toContain('62 / 100');
    unmountR(r);
  });

  it('the claim button calls the claim handler with (id, gems)', () => {
    const onClaim = jest.fn();
    const done = { ...base, progress: 1 };
    const r = create(<TrophySheet a={done} onClose={() => undefined} onClaim={onClaim} />);
    const claim = r.root.findAll((n: Node) => n.props.testID === 'trophy-sheet-claim' && typeof n.props.onPress === 'function')[0];
    act(() => claim.props.onPress());
    expect(onClaim).toHaveBeenCalledWith('test_trophy', 100);
    unmountR(r);
  });

  it('no claim button for a claimed or unfinished one', () => {
    for (const a of [{ ...base, claimed: true, progress: 1 }, base]) {
      const r = create(<TrophySheet a={a} onClose={() => undefined} onClaim={() => undefined} />);
      expect(r.root.findAll((n: Node) => n.props.testID === 'trophy-sheet-claim')).toHaveLength(0);
      unmountR(r);
    }
  });
});

describe('AchievementsProgress: the cabinet wiring', () => {
  let actions: ReturnType<typeof useGameActions> | null = null;
  function Probe() {
    actions = useGameActions();
    return null;
  }
  function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
    const setGameState = useSetGameState();
    useEffect(() => {
      setGameState(mutate);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return <>{children}</>;
  }

  it('renders a 3-column grid of tiles, and tapping one opens the sheet wired to claimProgressAchievement', () => {
    const { renderer, unmount } = renderWithProviders(
      <Seed mutate={(s) => ({ ...s, claimedProgressAchievements: ['beginner_first_gig'] })}>
        <Probe />
        <AchievementsProgress />
      </Seed>,
    );
    act(() => {});
    const root = renderer.root;
    const list = root.findAll((n: Node) => n.props.numColumns === 3);
    expect(list.length).toBeGreaterThan(0);
    const tile = root.findAll((n: Node) => n.props.testID === 'trophy-tile-beginner_first_gig' && typeof n.props.onPress === 'function')[0];
    act(() => tile.props.onPress());
    const sheet = root.findAllByType(TrophySheet)[0];
    expect(sheet.props.a?.id).toBe('beginner_first_gig');
    expect(sheet.props.onClaim).toBe(actions!.claimProgressAchievement);
    unmount();
  });
});

describe('earned and claimable agree (review)', () => {
  it('a claimable tile is lit, never a silhouette', () => {
    for (const progress of [0.9999, 0.99995, 1]) {
      const a = { claimed: false, progress };
      expect(canClaimTrophyFn(a)).toBe(true);
      expect(isTrophyEarnedFn(a)).toBe(true);
    }
    expect(isTrophyEarnedFn({ claimed: false, progress: 0.5 })).toBe(false);
  });
});
