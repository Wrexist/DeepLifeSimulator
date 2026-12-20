/**
 * Stage 6 (S2 P1): the Profile hall.
 *
 * The stage (the avatar as a free-standing bust, name, "Generation · Age · Job"), the ONE
 * tier-1 card (prestige when available, opening what it always opened;
 * otherwise the next chapter goal), no red prestige badge, the trophy shelf
 * in earned order, the stat strip, the grouped tools list with Life Goals
 * reachable, and Settings / Help as header icons.
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import DepthCard from '@/components/ui/DepthCard';
import { ClaimableBadge } from '@/components/ClaimableBadge';
import LifeGoalsPanel from '@/components/settings/LifeGoalsPanel';
import { HALL_AVATAR_SIZE } from '@/components/profile/ProfileHall';

const mockOpened: string[] = [];
jest.mock('@/components/PrestigeModal', () => ({
  __esModule: true,
  default: () => {
    mockOpened.push('prestige');
    return null;
  },
}));
jest.mock('@/components/SettingsModal', () => ({
  __esModule: true,
  default: () => {
    mockOpened.push('settings');
    return null;
  },
}));
jest.mock('@/components/HelpModal', () => ({
  __esModule: true,
  default: () => {
    mockOpened.push('help');
    return null;
  },
}));

// eslint-disable-next-line import/first
import Progression from '@/app/(tabs)/progression';

type Node = TestRenderer.ReactTestInstance;

function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(mutate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function renderProfile(mutate: (s: GameState) => GameState = (s) => s) {
  const r = renderWithProviders(<Seed mutate={mutate}><Progression /></Seed>);
  act(() => {});
  return r;
}

const byTestId = (root: Node, id: string) => root.findAll((n: Node) => n.props.testID === id);
const texts = (root: Node) =>
  root.findAll((n: Node) => (n.type as unknown) === 'Text').map((n: Node) => [n.props.children].flat().join(''));

const named = (s: GameState): GameState => ({
  ...s,
  generationNumber: 2,
  date: { ...s.date, age: 45 },
  userProfile: { ...s.userProfile, firstName: 'Ada', lastName: 'Byron' },
});

beforeEach(() => {
  mockOpened.length = 0;
});

describe('Profile hall: the stage', () => {
  it('shows the avatar bust at HALL_AVATAR_SIZE, the name and the identity line in the header slot', () => {
    const { renderer, unmount } = renderProfile(named);
    const root = renderer.root;
    expect(byTestId(root, 'profile-hall').length).toBeGreaterThan(0);
    const avatar = byTestId(root, 'profile-hall-avatar')[0];
    const faces = avatar.findAll((n: Node) => n.props.size === HALL_AVATAR_SIZE && n.props.alive === true);
    expect(faces.length).toBeGreaterThan(0);
    const caption = byTestId(root, 'profile-hall-caption')[0];
    const shown = texts(caption);
    expect(shown).toContain('Ada Byron');
    expect(shown.some((t) => /^Generation 2 · Age 45 · /.test(t))).toBe(true);
    unmount();
  });

  it('the avatar stands as a bust figure, no plinth, when the set has the closest bust', () => {
    const { encodeAvatar } = jest.requireActual('@/lib/avatar/encode') as typeof import('@/lib/avatar/encode');
    const { HAIR_STYLES } = jest.requireActual('@/lib/avatar/style') as typeof import('@/lib/avatar/style');
    const avatar = encodeAvatar({
      skinTone: 0, hairStyle: HAIR_STYLES.findIndex((h) => h.value === 'straight01'), hairColor: 0, facialHair: 0,
      eyeShape: 0, browShape: 0, mouthShape: 0, clothing: 0, clothingColor: 0, accessory: 0, headwear: 0,
    });
    const { renderer, unmount } = renderProfile((s) => ({
      ...named(s),
      date: { ...s.date, age: 25 },
      userProfile: { ...named(s).userProfile, sex: 'female', avatar },
    }));
    const stage = byTestId(renderer.root, 'profile-hall-avatar')[0];
    const figure = stage.findAll((n: Node) => n.props.testID === 'bust-avatar-figure' && typeof n.type === 'string');
    expect(figure).toHaveLength(1);
    expect(figure[0].props.style).toMatchObject({ width: HALL_AVATAR_SIZE, height: HALL_AVATAR_SIZE });
    unmount();
  });

  it('Settings and Help are header icons; the bottom chip pair is gone', () => {
    const { renderer, unmount } = renderProfile();
    const root = renderer.root;
    expect(byTestId(root, 'profile-header-settings').length).toBeGreaterThan(0);
    expect(byTestId(root, 'profile-header-help').length).toBeGreaterThan(0);
    act(() => byTestId(root, 'profile-header-settings')[0].props.onPress());
    expect(mockOpened).toContain('settings');
    // No "Help & support" chip label or "Life Stats" / "Browse achievements" headers.
    const shown = texts(root);
    expect(shown).not.toContain('Help & support');
    expect(shown.join('|')).not.toMatch(/Life Stats|Browse Achievements|Tools & More/i);
    unmount();
  });
});

describe('Profile hall: the tier-1 card', () => {
  it('without a prestige waiting: the chapter card leads, no prestige card', () => {
    const { renderer, unmount } = renderProfile();
    const root = renderer.root;
    expect(byTestId(root, 'prestige-preview-card')).toHaveLength(0);
    const e2 = root.findAllByType(DepthCard).filter((n) => n.props.level === 'e2');
    expect(e2.length).toBeLessThanOrEqual(1);
    if (e2.length === 1) expect(e2[0].props.testID).toBe('profile-chapter-card');
    unmount();
  });

  it('with a prestige available (the same gate Home uses): the prestige card, and it opens PrestigeModal', () => {
    const { renderer, unmount } = renderProfile((s) => ({ ...s, prestigeAvailable: true }));
    const root = renderer.root;
    const e2 = root.findAllByType(DepthCard).filter((n) => n.props.level === 'e2');
    expect(e2).toHaveLength(1);
    expect(e2[0].props.testID).toBe('prestige-preview-card');
    expect(byTestId(root, 'profile-chapter-card')).toHaveLength(0);
    const action = byTestId(root, 'prestige-preview-action')[0];
    expect(action.props.label).toBe('Review prestige');
    expect(mockOpened).not.toContain('prestige');
    act(() => action.props.onPress());
    expect(mockOpened).toContain('prestige');
    unmount();
  });

  it('no red badge on prestige: the card and the row carry none; the a11y label says "ready"', () => {
    const { renderer, unmount } = renderProfile((s) => ({ ...s, prestigeAvailable: true }));
    const root = renderer.root;
    const card = byTestId(root, 'prestige-preview-card')[0];
    expect(card.findAllByType(ClaimableBadge)).toHaveLength(0);
    const row = byTestId(root, 'profile-row-prestige')[0];
    expect(row.findAllByType(ClaimableBadge)).toHaveLength(0);
    expect(row.props.accessibilityLabel).toMatch(/Ready to prestige/);
    expect(byTestId(root, 'prestige-preview-action')[0].props.accessibilityLabel).toMatch(/ready/i);
    unmount();
  });
});

describe('Profile hall: trophies, numbers and the list', () => {
  it('the shelf shows the latest earned, newest first, and the count opens the cabinet', () => {
    const { renderer, unmount } = renderProfile((s) => ({
      ...s,
      claimedProgressAchievements: ['beginner_first_gig', 'beginner_triple_digits', 'beginner_hustler'],
      achievementUnlocks: {
        beginner_first_gig: { unlockedAt: 300, age: 20, weeksLived: 3, money: 0, year: 2025 },
        beginner_triple_digits: { unlockedAt: 100, age: 20, weeksLived: 1, money: 0, year: 2025 },
        beginner_hustler: { unlockedAt: 200, age: 20, weeksLived: 2, money: 0, year: 2025 },
      },
    }));
    const root = renderer.root;
    const order = root
      .findAll((n: Node) => typeof n.props.testID === 'string' && n.props.testID.startsWith('trophy-shelf-item-') && typeof n.type === 'string')
      .map((n: Node) => (n.props.testID as string).replace('trophy-shelf-item-', ''));
    expect(order).toEqual(['beginner_first_gig', 'beginner_hustler', 'beginner_triple_digits']);
    const count = byTestId(root, 'trophy-shelf-count').find((n: Node) => typeof n.type === 'string')!;
    expect([count.props.children].flat().join('')).toMatch(/^3 \/ \d+$/);
    unmount();
  });

  it('the stat strip shows weeks lived, relationships and peak net worth', () => {
    const { renderer, unmount } = renderProfile();
    const strip = byTestId(renderer.root, 'profile-stat-strip')[0];
    expect(texts(strip)).toEqual(expect.arrayContaining(['Weeks lived', 'Relationships', 'Peak net worth']));
    unmount();
  });

  it('one grouped list holds the tools, with the same destinations, and Life Goals is reachable', () => {
    const { renderer, unmount } = renderProfile();
    const root = renderer.root;
    const group = byTestId(root, 'profile-tools-group')[0];
    const rows = group
      .findAll((n: Node) => typeof n.props.testID === 'string' && n.props.testID.startsWith('profile-row-') && !!n.props.onPress)
      .map((n: Node) => n.props.testID as string);
    expect([...new Set(rows)]).toEqual([
      'profile-row-skills',
      'profile-row-hobbies',
      'profile-row-story',
      'profile-row-commit',
      'profile-row-notif',
      'profile-row-goals',
    ]);
    expect(root.findAllByType(LifeGoalsPanel)).toHaveLength(0);
    const goals = byTestId(root, 'profile-row-goals').find((n: Node) => !!n.props.onPress)!;
    act(() => goals.props.onPress());
    expect(root.findAllByType(LifeGoalsPanel).length).toBeGreaterThan(0);
    unmount();
  });
});
