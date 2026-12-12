/**
 * Stage 7 wave C (S3 §A4): Pulse, rendered.
 *
 *  - no initials disc anywhere in the feed: every author goes through
 *    ImageWithFallback with a face seed and no initials-disc URL;
 *  - the same author id gets the same face;
 *  - a post the media helper picks shows its studio-night picture,
 *    `resizeMethod="resize"`, and no glow;
 *  - a viral post's likes are a NumberHero that counts up only on the moment;
 *  - Profile's header: the player on the plinth, followers as a NumberHero
 *    UNDER the art and the name ABOVE it;
 *  - the stories rail's loop runs only while `useAmbientActive` is true;
 *  - PulseApp fires `moneyIn` for a viral post that paid, not for one that did not.
 */
import React, { useEffect } from 'react';
import { Animated, Image } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, PulseRecentPost, Relationship } from '@/contexts/game/types';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import NumberHero from '@/components/ui/NumberHero';
import Glow from '@/components/stage/Glow';
import { studioNightArt } from '@/components/stage/studioNightArt';
import {
  isGeneratedInitialsUri,
  pulsePostMedia,
} from '@/components/mobile/Pulse/utils/pulsePresentation';

let mockAmbient = true;
jest.mock('@/hooks/useAmbientActive', () => ({
  __esModule: true,
  useAmbientActive: () => mockAmbient,
  useScreenFocused: () => true,
  useAppForeground: () => true,
  default: () => mockAmbient,
}));

const mockFire = jest.fn(() => ({ event: 'moneyIn', duration: 0, easing: 'standard', spring: null, scale: null }));
jest.mock('@/hooks/useCue', () => ({
  __esModule: true,
  useCue: () => mockFire,
  default: () => mockFire,
}));

/* eslint-disable import/first */
import FeedScreen from '@/components/mobile/Pulse/screens/FeedScreen';
import PostCard from '@/components/mobile/Pulse/components/PostCard';
import ProfileScreen from '@/components/mobile/Pulse/screens/ProfileScreen';
import StoriesRail from '@/components/mobile/Pulse/components/StoriesRail';
import PulseApp from '@/components/mobile/Pulse/PulseApp';
/* eslint-enable import/first */

type Node = TestRenderer.ReactTestInstance;
const noop = () => {};

function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(mutate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function render(ui: React.ReactElement, mutate: (s: GameState) => GameState = (s) => s) {
  const r = renderWithProviders(<Seed mutate={mutate}>{ui}</Seed>);
  act(() => {});
  return r;
}

function friend(id: string, name: string, score = 70): Relationship {
  const base = createTestGameState().relationships?.[0];
  return {
    ...(base ?? {}),
    id,
    name,
    type: 'friend',
    relationshipScore: score,
    personality: 'friendly',
    gender: 'female',
    age: 28,
  } as Relationship;
}

function post(id: string, extra: Partial<PulseRecentPost> = {}): PulseRecentPost {
  return { id, content: `post ${id}`, likes: 1200, comments: 3, timestamp: 0, gameWeek: 10, contentType: 'text', ...extra };
}

/** A post id the media helper gives a picture (or not), found deterministically. */
function idWhere(wantMedia: boolean): string {
  for (let i = 0; i < 1000; i += 1) {
    const id = `pp-test-${i}`;
    if ((pulsePostMedia({ id }) !== null) === wantMedia) return id;
  }
  throw new Error('no id found');
}

beforeEach(() => {
  mockAmbient = true;
  mockFire.mockClear();
  (Animated.loop as jest.Mock).mockClear();
});

describe('feed: one people style', () => {
  it('has no initials disc anywhere in the feed', () => {
    const r = render(
      <FeedScreen onCompose={noop} onOpenPostDetail={noop} onGoLive={noop} onBoostPost={noop} onTapNpc={noop} />,
      (s) => ({ ...s, relationships: [friend('rel-a', 'Ava Stone'), friend('rel-b', 'Ben Cole')] }),
    );
    const root = r.renderer.root;
    const avatars = root.findAllByType(ImageWithFallback);
    // Composer + rail bubbles + one per rendered post.
    expect(avatars.length).toBeGreaterThan(5);
    for (const a of avatars) {
      // A post's own photo is content (no `fallback` name, no face); every PERSON has both.
      if (a.props.fallback === undefined) continue;
      expect(a.props.face?.seed).toBeTruthy();
      expect(isGeneratedInitialsUri(a.props.uri)).toBe(false);
    }
    // Nothing anywhere draws an initials-service image.
    const images = root.findAll((n) => n.type === Image || String(n.type) === 'Image');
    for (const img of images) {
      const uri = (img.props.source as { uri?: string } | undefined)?.uri;
      expect(isGeneratedInitialsUri(uri)).toBe(false);
    }
    r.unmount();
  });

  it('gives the same author id the same face', () => {
    const p = post('pp-face');
    const a = render(<PostCard post={p} authorHandle="@ava" authorSeed="rel-a" currentWeeksLived={10} />);
    const b = render(<PostCard post={p} authorHandle="@someone_else" authorSeed="rel-a" currentWeeksLived={10} />);
    const seedOf = (n: Node) => n.findByType(ImageWithFallback).props.face.seed;
    expect(seedOf(a.renderer.root)).toBe('rel-a');
    expect(seedOf(b.renderer.root)).toBe(seedOf(a.renderer.root));
    // The drawn face itself (the resolved avataaar config) is identical.
    const faceOf = (n: Node) => JSON.stringify(n.findAll((x) => x.props.config !== undefined && x.props.size !== undefined)[0]?.props.config);
    expect(faceOf(a.renderer.root)).not.toBe(undefined);
    expect(faceOf(a.renderer.root)).toBe(faceOf(b.renderer.root));
    a.unmount();
    b.unmount();
  });
});

describe('post media', () => {
  it('shows the picked studio-night picture full-bleed, resized, with no glow', () => {
    const id = idWhere(true);
    const key = pulsePostMedia({ id })!;
    const r = render(<PostCard post={post(id)} authorHandle="@x" currentWeeksLived={10} />);
    const card = r.renderer.root.find((n) => n.props.testID === `pulse-post-media-${key}`);
    const img = card.find((n) => n.type === Image || String(n.type) === 'Image');
    expect(img.props.source).toBe(studioNightArt[key].base);
    expect(img.props.resizeMethod).toBe('resize');
    expect(r.renderer.root.findAllByType(Glow)).toHaveLength(0);
    r.unmount();
  });

  it('a post the helper skips has no media card', () => {
    const r = render(<PostCard post={post(idWhere(false))} authorHandle="@x" currentWeeksLived={10} />);
    expect(r.renderer.root.findAll((n) => /^pulse-post-media-/.test(String(n.props.testID ?? '')))).toHaveLength(0);
    r.unmount();
  });
});

describe('viral post', () => {
  it('shows likes as a NumberHero that counts up only on the moment', () => {
    const p = post('pp-viral', { isViral: true, likes: 48000 });
    const still = render(<PostCard post={p} authorHandle="@x" currentWeeksLived={10} />);
    const quiet = still.renderer.root.find((n) => n.type === NumberHero && n.props.testID === 'pulse-post-viral-likes');
    expect(quiet.props.value).toBe(48000);
    expect(quiet.props.countUp).toBe(false);
    still.unmount();

    const moment = render(<PostCard post={p} authorHandle="@x" currentWeeksLived={10} celebrate />);
    const counting = moment.renderer.root.find((n) => n.type === NumberHero && n.props.testID === 'pulse-post-viral-likes');
    expect(counting.props.countUp).toBe(true);
    expect(counting.props.from).toBe(0);
    moment.unmount();
  });

  it('a post that is not viral has no likes hero', () => {
    const r = render(<PostCard post={post('pp-plain')} authorHandle="@x" currentWeeksLived={10} />);
    expect(r.renderer.root.findAll((n) => n.props.testID === 'pulse-post-viral-likes')).toHaveLength(0);
    r.unmount();
  });
});

describe('profile header', () => {
  it('stands the player on the plinth with followers as a NumberHero under the art', () => {
    const r = render(<ProfileScreen onUpgradePro={noop} />, (s) => ({
      ...s,
      userProfile: { ...s.userProfile, name: 'Ivy Lane', displayName: 'Ivy Lane', handle: 'ivy' },
      socialMedia: { ...s.socialMedia!, followers: 12345 },
    }));
    const root = r.renderer.root;
    const plinth = root.find((n) => n.props.testID === 'pulse-profile-plinth' && (n.type === Image || String(n.type) === 'Image'));
    expect(plinth.props.source).toBe(studioNightArt.plinth.base);
    expect(plinth.props.resizeMethod).toBe('resize');

    const hero = root.find((n) => n.type === NumberHero && n.props.testID === 'pulse-profile-followers');
    expect(hero.props.value).toBe(12345);
    expect(hero.props.label).toBe('Followers');

    // Nothing is written over the art: the stage holds the pool, plinth and face only.
    const stage = root.find((n) => n.props.testID === 'pulse-profile-stage' && typeof n.type === 'string');
    expect(stage.findAll((n) => String(n.type) === 'Text')).toHaveLength(0);

    // Order: name above the stage, followers below it.
    const json = r.json;
    const nameAt = json.indexOf('Ivy Lane');
    const stageAt = json.indexOf('pulse-profile-stage');
    const heroAt = json.indexOf('pulse-profile-followers');
    expect(nameAt).toBeGreaterThan(-1);
    expect(nameAt).toBeLessThan(stageAt);
    expect(stageAt).toBeLessThan(heroAt);
    r.unmount();
  });
});

describe('stories rail loop', () => {
  const live = (s: GameState): GameState => ({
    ...s,
    socialMedia: { ...s.socialMedia!, liveSession: { ...(s.socialMedia?.liveSession ?? {}), active: true } as never },
  });

  it('starts the live ring loop while ambient is active', () => {
    mockAmbient = true;
    const r = render(<StoriesRail onGoLive={noop} />, live);
    expect((Animated.loop as jest.Mock).mock.calls.length).toBeGreaterThan(0);
    r.unmount();
  });

  it('does not loop off-screen / in background / under Reduce Motion', () => {
    mockAmbient = false;
    const r = render(<StoriesRail onGoLive={noop} />, live);
    expect(Animated.loop).not.toHaveBeenCalled();
    r.unmount();
  });
});

describe('PulseApp viral moment cue', () => {
  let setter: ((u: (s: GameState) => GameState) => void) | null = null;
  function Grab() {
    const setGameState = useSetGameState();
    setter = setGameState as unknown as (u: (s: GameState) => GameState) => void;
    return null;
  }

  function run(paid: number) {
    const base = (s: GameState): GameState => ({
      ...s,
      socialMedia: { ...s.socialMedia!, recentPosts: [post('old', { isViral: true })], totalEarnings: 100 },
    });
    const r = renderWithProviders(
      <Seed mutate={base}>
        <Grab />
        <PulseApp onBack={noop} />
      </Seed>,
    );
    act(() => {});
    // Old viral posts arriving (a load, the first look) are quiet.
    expect(mockFire).not.toHaveBeenCalled();
    act(() => {
      setter!((s) => ({
        ...s,
        socialMedia: {
          ...s.socialMedia!,
          // A fresh compose: posted this week.
          recentPosts: [post('new', { isViral: true, gameWeek: s.weeksLived }), ...(s.socialMedia?.recentPosts ?? [])],
          totalEarnings: (s.socialMedia?.totalEarnings ?? 0) + paid,
        },
      }));
    });
    act(() => {});
    return r;
  }

  it('fires moneyIn when the viral post paid', () => {
    const r = run(250);
    expect(mockFire).toHaveBeenCalledWith('moneyIn', expect.objectContaining({ amount: 250 }));
    r.unmount();
  });

  it('stays silent when it paid nothing', () => {
    const r = run(0);
    expect(mockFire).not.toHaveBeenCalledWith('moneyIn', expect.anything());
    r.unmount();
  });
});
