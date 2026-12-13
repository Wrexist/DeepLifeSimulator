/**
 * Spark, Stage 7 wave C (audit/S3.md §A1): the Tinder / Hinge card.
 *
 *   - the card is a portrait plate: the face at scale(260), one rose glow, a
 *     bottom scrim carrying name + age + one meta line; bio and chips sit
 *     behind a tap-to-expand prompt;
 *   - the next profile peeks behind at scale 0.95, 8 pt lower;
 *   - Like is the only filled primary; Rewind and Boost are `plain` Buttons;
 *   - the match banner's flame pulses once - nothing loops;
 *   - the swipe handlers are unchanged: Pass = 'left', Like = 'right',
 *     Super-like = 'super', through the same `swipeOnProfile`.
 */
import React from 'react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { Animated } from 'react-native';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';
import { scale } from '@/utils/scaling';
import Button from '@/components/ui/Button';
import Gradient from '@/components/ui/Gradient';
import Glow from '@/components/stage/Glow';
import ImageScrim from '@/components/ui/ImageScrim';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import ProfileCard from '@/components/mobile/Spark/components/ProfileCard';
import MatchBanner, { FLAME_PULSE_PEAK } from '@/components/mobile/Spark/components/MatchBanner';
import SwipeScreen from '@/components/mobile/Spark/screens/SwipeScreen';
import { SPARK_DECK } from '@/components/mobile/Spark/styles/sparkTheme';
import { swipeOnProfile } from '@/contexts/game/actions/SparkActions';

Object.assign(jest.requireMock('react-native'), {
  PanResponder: { create: (handlers: object) => ({ panHandlers: handlers }) },
});

let mockReduced = true;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduced,
  default: () => mockReduced,
}));
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => ({
    theme: jest.requireActual('@/lib/config/theme').getThemeColors(true),
    isDark: true,
    darkMode: true,
  }),
}));
jest.mock('@/contexts/ToastContext', () => ({ useToast: () => ({ showInfo: jest.fn() }) }));
jest.mock('@/contexts/game/actions/SparkActions', () => ({
  swipeOnProfile: jest.fn(() => ({ success: true, matched: false })),
  rewindLastSwipe: jest.fn(() => ({ success: true })),
  dismissCatfishSuspicion: jest.fn(),
  REWIND_GEM_COST: 20,
}));
let mockState: GameState;
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState, setGameState: jest.fn(), saveGame: jest.fn() }),
}));

const PROFILE = DATING_PROFILES[0];
const textOf = (n: ReactTestInstance): string =>
  n.findAll((c) => (c.type as unknown) === 'Text').map((t) => [].concat(t.props.children).join('')).join(' | ');
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);

function render(el: React.ReactElement) {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => { r = TestRenderer.create(el); });
  return r;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockReduced = true;
  mockState = createTestGameState({ weeksLived: 3 });
});

describe('ProfileCard - the portrait plate', () => {
  it('renders the face at scale(260) on a plain plate (no glow) with a bottom scrim', () => {
    const r = render(<ProfileCard profile={PROFILE} />);
    const plate = byTestID(r.root, 'spark-card-plate')[0];
    expect(plate).toBeTruthy();
    // CharacterAvatar is memoised, so match it by its props.
    const avatars = plate.findAll((n) => n.type === CharacterAvatar || (n.props.seed === PROFILE.id && n.props.size !== undefined && typeof n.type !== 'string'));
    expect(avatars.length).toBeGreaterThanOrEqual(1);
    expect(avatars[0].props.size).toBe(scale(260));
    expect(plate.findAllByType(Glow)).toHaveLength(0);
    expect(plate.findAllByType(ImageScrim)).toHaveLength(1);
    // The plate fills the top ~62% of the card.
    expect(plate.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ flex: 62 })]));
  });

  it('on a short plate the face shrinks so it ends above the name, never under it', () => {
    const r = render(<ProfileCard profile={PROFILE} />);
    const plate = byTestID(r.root, 'spark-card-plate').find((n) => typeof n.props.onLayout === 'function')!;
    act(() => plate.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 300 } } }));
    const face = r.root.findAll((n) => n.props.seed === PROFILE.id && n.props.size !== undefined && typeof n.type !== 'string')[0];
    // 300 plate - 12 top - 70 name block (scaled) leaves the face its room.
    expect(face.props.size).toBeLessThan(scale(260));
    expect(face.props.size + scale(12) + scale(70)).toBeLessThanOrEqual(300 + 0.5);
  });

  it('puts name, age and one meta line on the scrim, name 28/600 and age weight 400', () => {
    const r = render(<ProfileCard profile={PROFILE} />);
    const identity = byTestID(r.root, 'spark-card-identity')[0];
    const texts = identity.findAll((n) => (n.type as unknown) === 'Text');
    expect(texts).toHaveLength(3);
    const [name, age, meta] = texts;
    expect(name.props.children).toBe(PROFILE.name);
    expect(name.props.style).toEqual(expect.objectContaining({ fontWeight: '600' }));
    expect(age.props.children).toBe(PROFILE.age);
    expect(age.props.style).toEqual(expect.objectContaining({ fontWeight: '400' }));
    expect(meta.props.children).toContain(`${PROFILE.distance} mi`);
    expect(meta.props.children).toContain(PROFILE.job);
  });

  it('keeps bio and chips below the plate, chips behind a tap', () => {
    const r = render(<ProfileCard profile={PROFILE} />);
    const plate = byTestID(r.root, 'spark-card-plate')[0];
    expect(textOf(plate)).not.toContain(PROFILE.bio);
    const prompt = byTestID(r.root, 'spark-card-prompt')[0];
    expect(textOf(prompt)).toContain(PROFILE.bio);
    expect(byTestID(r.root, 'spark-card-chips')).toHaveLength(0);
    act(() => { prompt.props.onPress(); });
    const chips = byTestID(r.root, 'spark-card-chips');
    expect(chips).toHaveLength(1);
    expect(textOf(chips[0])).toContain(PROFILE.interests[0]);
  });
});

describe('SwipeScreen - deck, actions and handlers', () => {
  const mount = () =>
    render(<SwipeScreen onMatch={jest.fn()} onOpenBoost={jest.fn()} onOpenPremium={jest.fn()} />);

  it('peeks the next profile behind the top card at scale 0.95, offset 8 pt', () => {
    expect(SPARK_DECK).toMatchObject({ peekScale: 0.95, peekOffset: 8, maxRotateDeg: 8 });
    const r = mount();
    const peek = byTestID(r.root, 'spark-deck-peek');
    expect(peek).toHaveLength(1);
    expect(byTestID(r.root, 'spark-deck-top')).toHaveLength(1);
    // The peek card is a ProfileCard with no stamps (no extra data).
    const peekCard = peek[0].findByType(ProfileCard);
    expect(peekCard.props.likeOpacity).toBeUndefined();
    // Its rest pose comes from interpolations of the promote value.
    const ranges = (Animated.Value as unknown as jest.Mock).mock.results
      .flatMap((res) => (res.value?.interpolate as jest.Mock | undefined)?.mock.calls ?? [])
      .map((call) => call[0].outputRange);
    expect(ranges).toContainEqual([0.95, 1]);
    expect(ranges).toContainEqual([scale(8), 0]);
    expect(ranges).toContainEqual(['-8deg', '0deg', '8deg']);
  });

  it('rotates the top card on drag, except under Reduce Motion', () => {
    mockReduced = false;
    const top = byTestID(mount().root, 'spark-deck-top')[0];
    expect(JSON.stringify(top.props.style)).toContain('rotate');
    mockReduced = true;
    const reducedTop = byTestID(mount().root, 'spark-deck-top')[0];
    expect(JSON.stringify(reducedTop.props.style)).not.toContain('rotate');
  });

  it('Like is the only primary; Rewind and Boost are plain Buttons under the action row', () => {
    const r = mount();
    // Flat, no gradient anywhere: the brand rose is one solid fill on Like.
    expect(r.root.findAllByType(Gradient)).toHaveLength(0);
    expect(byTestID(r.root, 'spark-like-primary')).toHaveLength(1);
    const buttons = r.root.findAllByType(Button);
    expect(buttons.map((b) => b.props.testID).sort()).toEqual(['spark-boost', 'spark-rewind']);
    for (const b of buttons) expect(b.props.emphasis).toBe('plain');
  });

  it('routes Pass / Like / Super-like to the same swipeOnProfile directions', () => {
    const r = mount();
    const press = (label: string) =>
      act(() => {
        r.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0].props.onPress();
      });
    press('Pass');
    press('Like');
    press('Super-like');
    const calls = (swipeOnProfile as jest.Mock).mock.calls;
    expect(calls.map((c) => c[3])).toEqual(['left', 'right', 'super']);
    expect(calls[0][2]).toBe(calls[1][2]);
  });

  it('pluralises the swipe count: "1 swipe left", "2 swipes left" (SOC-7)', () => {
    mockState.sparkApp!.swipesUsedThisWeek = 29; // free tier: 30 a week
    expect(textOf(mount().root)).toContain('1 swipe left');
    mockState.sparkApp!.swipesUsedThisWeek = 28;
    expect(textOf(mount().root)).toContain('2 swipes left');
  });
});

describe('MatchBanner - one pulse, no loop', () => {
  const banner = (
    <MatchBanner
      visible
      partnerName={PROFILE.name}
      partnerFace={{ id: PROFILE.id, gender: PROFILE.gender, age: PROFILE.age }}
      onMessage={jest.fn()}
      onDismiss={jest.fn()}
    />
  );

  it('never calls Animated.loop and pulses the flame exactly once', () => {
    mockReduced = false;
    const r = render(banner);
    expect(Animated.loop).not.toHaveBeenCalled();
    const peaks = (Animated.timing as jest.Mock).mock.calls.filter((c) => c[1]?.toValue === FLAME_PULSE_PEAK);
    expect(peaks).toHaveLength(1);
    for (const c of (Animated.timing as jest.Mock).mock.calls) expect(c[1].useNativeDriver).toBe(true);
    expect(byTestID(r.root, 'spark-match-face-player')).toHaveLength(1);
    expect(byTestID(r.root, 'spark-match-face-partner')).toHaveLength(1);
    act(() => r.unmount());
  });

  it('has no Animated.loop in its source', () => {
    const src = readFileSync(resolve(__dirname, '../../components/mobile/Spark/components/MatchBanner.tsx'), 'utf8');
    expect(src).not.toMatch(/Animated\.loop/);
  });

  it('Reduce Motion: no animation is started', () => {
    mockReduced = true;
    render(banner);
    expect(Animated.timing).not.toHaveBeenCalled();
  });
});
