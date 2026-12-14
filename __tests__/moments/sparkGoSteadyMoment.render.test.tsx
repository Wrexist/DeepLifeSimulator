/**
 * Immersive 2 Stage C (IM3-03): going steady on Spark is a moment. It used to
 * be one haptic and an instant jump to the profile; now the sheet shows, and
 * its Done opens the profile once the sheet has closed.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState, SparkMatch } from '@/contexts/game/types';
import { DATING_PROFILES } from '@/lib/dating/datingProfiles';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';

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
    rapport: 80,
    options: [
      {
        option: { id: 'go_steady', label: 'Ask to go steady', icon: 'Heart' },
        visible: true,
        available: true,
        energyCost: 5,
        cashCost: 0,
      },
    ],
  }),
}));
const mockHaptics = { match: jest.fn(), tap: jest.fn(), error: jest.fn() };
jest.mock('@/components/mobile/Spark/utils/sparkHaptics', () => ({ sparkHaptics: mockHaptics }));
const mockStepProps: { step: { kind: string; partnerId: string } | null; onDone: () => void }[] = [];
jest.mock('@/components/moments/FamilyStepMoment', () => ({
  __esModule: true,
  default: (props: { step: { kind: string; partnerId: string } | null; onDone: () => void }) => {
    mockStepProps.push(props);
    return null;
  },
}));
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ChatScreen = require('@/components/mobile/Spark/screens/ChatScreen').default;

const last = () => mockStepProps[mockStepProps.length - 1];
/** AppHeader and the theme read the store; give them the same state. */
const store: GameStore = {
  subscribe: () => () => {},
  getSnapshot: () => mockGameState,
  getSlotSnapshot: () => 1,
  setGameState: () => {},
};
const screen = (onOpen: (id: string) => void) => (
  <GameStoreContext.Provider value={store}>
    <ChatScreen matchId={MATCH_ID} onBack={() => {}} onOpenPartnerProfile={onOpen} />
  </GameStoreContext.Provider>
);

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStepProps.length = 0;
  const base = createTestGameState();
  const match = { id: MATCH_ID, profileId: PROFILE.id, promoted: false } as unknown as SparkMatch;
  mockGameState = {
    ...base,
    sparkApp: { ...(base.sparkApp ?? {}), matches: [match], messages: {} } as GameState['sparkApp'],
  };
});
afterEach(() => jest.useRealTimers());

it('go steady shows the moment, and Done opens the profile after the sheet closes', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'success', message: 'ok', relationshipId: MATCH_ID });
  const onOpen = jest.fn();
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(screen(onOpen));
  });
  const chip = r.root.find(
    (n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Ask to go steady'),
  );
  act(() => chip.props.onPress());
  expect(last().step).toEqual({ kind: 'goingSteady', partnerId: MATCH_ID, partnerName: PROFILE.name });
  // The sheet's land carries the beat; no extra match haptic, no instant jump.
  expect(mockHaptics.match).not.toHaveBeenCalled();
  expect(onOpen).not.toHaveBeenCalled();
  act(() => last().onDone());
  expect(last().step).toBeNull();
  expect(onOpen).not.toHaveBeenCalled();
  act(() => {
    jest.advanceTimersByTime(MODAL_HANDOFF_MS + 10);
  });
  expect(onOpen).toHaveBeenCalledWith(MATCH_ID);
  act(() => r.unmount());
});

it('an ordinary successful move keeps its haptic and shows no moment', () => {
  mockPlay.mockReturnValue({ success: true, outcome: 'success', message: 'ok' });
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(screen(jest.fn()));
  });
  const chip = r.root.find(
    (n) => typeof n.props.onPress === 'function' && typeof n.props.accessibilityLabel === 'string' && n.props.accessibilityLabel.startsWith('Ask to go steady'),
  );
  act(() => chip.props.onPress());
  expect(mockHaptics.match).toHaveBeenCalledTimes(1);
  expect(last().step).toBeNull();
  act(() => r.unmount());
});
