/**
 * Immersive 2 Stage D (IM2 W9): Spark's date has a place. While the venue
 * picker is open nothing is drawn (no venue chosen yet); the date just played stands as its place (coffee = the
 * cafe, dinner = the lounge) with the window lit only when it went well.
 * Screen-local: nothing is written to the save.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState, SparkMatch } from '@/contexts/game/types';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import DatePlaceStage from '@/components/social/DatePlaceStage';
import GlowMask from '@/components/stage/GlowMask';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';

const PROFILE = DATING_PROFILES[0];
const MATCH_ID = 'spm-test';
let mockGameState: GameState;

jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockGameState, setGameState: jest.fn(), saveGame: jest.fn() }),
}));
const mockPlay = jest.fn();
jest.mock('@/contexts/game/actions/SparkActions', () => ({
  markMatchRead: jest.fn(),
  promoteMatchToFriend: jest.fn(),
  playConversationOption: (...args: unknown[]) => mockPlay(...args),
  getSparkConversationView: () => ({
    rapport: 60,
    options: [
      {
        option: { id: 'ask_date', label: 'Ask on a date', icon: 'Heart', requiresVenue: true },
        visible: true,
        available: true,
        energyCost: 5,
        cashCost: 25,
      },
    ],
  }),
}));
jest.mock('@/components/mobile/Spark/utils/sparkHaptics', () => ({ sparkHaptics: { match: jest.fn(), tap: jest.fn(), error: jest.fn() } }));
jest.mock('@/components/moments/FamilyStepMoment', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ChatScreen = require('@/components/mobile/Spark/screens/ChatScreen').default;

const store: GameStore = {
  subscribe: () => () => {},
  getSnapshot: () => mockGameState,
  getSlotSnapshot: () => 1,
  setGameState: () => {},
};

beforeEach(() => {
  jest.clearAllMocks();
  const base = createTestGameState();
  const match = { id: MATCH_ID, profileId: PROFILE.id, promoted: false } as unknown as SparkMatch;
  mockGameState = {
    ...base,
    stats: { ...base.stats, money: 10000, energy: 100 },
    sparkApp: { ...(base.sparkApp ?? {}), matches: [match], messages: {} } as GameState['sparkApp'],
  };
});

function mount(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(
      <GameStoreContext.Provider value={store}>
        <ChatScreen matchId={MATCH_ID} onBack={() => {}} onOpenPartnerProfile={() => {}} />
      </GameStoreContext.Provider>,
    );
  });
  return r;
}
const chip = (r: ReactTestRenderer, label: string) =>
  r.root.find((n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith(label));
const place = (r: ReactTestRenderer) => r.root.findAllByType(DatePlaceStage);
const windowLit = (r: ReactTestRenderer) =>
  (r.root.findAllByType(GlowMask)[0].props.parts as { part: string; active: boolean }[]).find((p) => p.part === 'window')!.active;

it('no place before a date is planned', () => {
  const r = mount();
  expect(place(r)).toHaveLength(0);
  act(() => r.unmount());
});

it('the venue picker open shows no place: no venue has been chosen yet', () => {
  const r = mount();
  act(() => chip(r, 'Ask on a date').props.onPress());
  // The picker is open (its venues are on screen) and no room is guessed.
  expect(chip(r, 'Coffee')).toBeDefined();
  expect(place(r)).toHaveLength(0);
  act(() => r.unmount());
});

it('opening the picker again hides the last date until the next venue is chosen', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'success', message: 'ok' });
  const r = mount();
  act(() => chip(r, 'Ask on a date').props.onPress());
  act(() => chip(r, 'Coffee').props.onPress());
  expect(place(r)).toHaveLength(1);
  act(() => chip(r, 'Ask on a date').props.onPress());
  expect(place(r)).toHaveLength(0);
  act(() => chip(r, 'Dinner').props.onPress());
  expect(place(r)[0].props.place).toBe('destinationLounge');
  act(() => r.unmount());
});

it('a coffee date that went well stands in the cafe with its window lit', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'success', message: 'ok' });
  const r = mount();
  act(() => chip(r, 'Ask on a date').props.onPress());
  act(() => chip(r, 'Coffee').props.onPress());
  expect(mockPlay).toHaveBeenCalledWith(expect.anything(), expect.anything(), MATCH_ID, 'ask_date', 'coffee');
  const p = place(r);
  expect(p).toHaveLength(1);
  expect(p[0].props.place).toBe('destinationCafe');
  expect(p[0].props.lit).toBe(true);
  expect(windowLit(r)).toBe(true);
  expect(p[0].props.accessibilityLabel).toBe('The cafe. The date went well.');
  act(() => r.unmount());
});

it('a dinner that missed stands in the lounge, window dark', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'miss', message: 'ok' });
  const r = mount();
  act(() => chip(r, 'Ask on a date').props.onPress());
  act(() => chip(r, 'Dinner').props.onPress());
  const p = place(r);
  expect(p[0].props.place).toBe('destinationLounge');
  expect(windowLit(r)).toBe(false);
  expect(r.root.findAllByType(HeroStage)[0].props.source).toBe(studioNightArt.destinationLounge.base);
  act(() => r.unmount());
});

it('a reckless date has no room to stand in, so no place is drawn', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'success', message: 'ok' });
  const r = mount();
  act(() => chip(r, 'Ask on a date').props.onPress());
  act(() => chip(r, 'Something reckless').props.onPress());
  expect(place(r)).toHaveLength(0);
  act(() => r.unmount());
});
