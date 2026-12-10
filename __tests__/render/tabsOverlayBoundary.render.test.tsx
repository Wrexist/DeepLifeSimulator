/**
 * STAB-3: the `(tabs)` overlay layer renders BESIDE <Tabs>, outside every tab
 * screen's ErrorBoundary. A render throw in the weekly event or life moment
 * modal unwound to the root route boundary and replaced the whole game, and
 * because the event / moment is persisted, it came back on every Continue.
 *
 * Now: the tabs stay up, and the item that cannot render is removed from state
 * (and only that item).
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

jest.mock('expo-router', () => {
  const ReactLocal = jest.requireActual('react');
  const Tabs = () => ReactLocal.createElement('Text', null, 'TABS_MOUNTED');
  Tabs.Screen = () => null;
  return {
    Tabs,
    router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    useSegments: () => ['(tabs)', 'home'],
    useLocalSearchParams: () => ({}),
    usePathname: () => '/home',
    useFocusEffect: jest.fn(),
    useNavigation: () => ({ addListener: jest.fn(() => jest.fn()), setOptions: jest.fn() }),
    useNavigationContainerRef: () => ({ isReady: () => true, addListener: () => () => undefined }),
  };
});

// The two guarded modals, made to fail.
jest.mock('@/components/WeeklyEventModal', () => ({
  __esModule: true,
  default: () => {
    throw new Error('event template cannot render');
  },
}));
jest.mock('@/components/LifeMomentModal', () => ({
  __esModule: true,
  default: () => {
    throw new Error('life moment cannot render');
  },
}));

let mockPromoThrows = false;
jest.mock('@/components/PremiumPassPromo', () => () => {
  if (mockPromoThrows) throw new Error('promo broke');
  return null;
});
// Irrelevant ambient overlays that pull large graphs.
jest.mock('@/components/feedback/WeekChangeToast', () => () => null);
jest.mock('@/components/SmartNotificationTicker', () => () => null);
jest.mock('@/components/AdRewardOrb', () => () => null);
jest.mock('@/components/YearEndBreak', () => () => null);
jest.mock('@/components/RemoveAdsOrb', () => () => null);
jest.mock('@/components/InAppReviewPrompt', () => () => null);

// eslint-disable-next-line import/first
import { AppProviders } from '@/contexts/AppProviders';
// eslint-disable-next-line import/first
import { useSetGameState, useGameStateGetter } from '@/contexts/game/useGameSelector';
// eslint-disable-next-line import/first
import TabLayout from '@/app/(tabs)/_layout';

let readState: () => GameState = () => {
  throw new Error('state probe not mounted');
};

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  const getState = useGameStateGetter();
  readState = getState;
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

async function flush(): Promise<void> {
  // Lazy modal chunks resolve on the microtask queue.
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

function render(state: GameState): TestRenderer.ReactTestRenderer {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      <AppProviders>
        <Seed state={state} />
        <TabLayout />
        <Text>probe</Text>
      </AppProviders>
    );
  });
  return tree;
}

function text(tree: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

describe('tabs overlay layer error boundaries (STAB-3)', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockPromoThrows = false;
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  it('a weekly event that cannot render is dropped and the tabs stay mounted', async () => {
    expect.hasAssertions();
    const state = createTestGameState({
      pendingEvents: [
        {
          id: 'broken_event',
          description: 'This one throws.',
          choices: [{ id: 'ok', text: 'OK', effects: {} }],
        },
        {
          id: 'mailed_letter',
          description: 'A letter in the mail app.',
          channel: 'mail',
          choices: [{ id: 'read', text: 'Read', effects: {} }],
        },
      ],
    });
    const tree = render(state);
    await flush();
    expect(readState().pendingEvents.map((e) => e.id)).toEqual(['broken_event', 'mailed_letter']);

    // Open the inbox from the pill, which mounts the (failing) modal.
    const pill = tree.root.findAll(
      (n) => n.props.accessibilityLabel === '1 decision waiting' && typeof n.props.onPress === 'function'
    );
    expect(pill.length).toBeGreaterThan(0);
    act(() => {
      pill[0].props.onPress();
    });
    await flush();

    // Only the broken modal event is gone; the mail-routed letter is untouched.
    expect(readState().pendingEvents.map((e) => e.id)).toEqual(['mailed_letter']);
    const json = text(tree);
    expect(json).toContain('TABS_MOUNTED');
    expect(json).not.toContain('Something went wrong');
    act(() => tree.unmount());
  });

  it('a life moment that cannot render is dismissed and the tabs stay mounted', async () => {
    expect.hasAssertions();
    const state = createTestGameState({
      lifeMoments: {
        lastMomentWeek: 0,
        momentsThisWeek: 0,
        totalMoments: 0,
        pendingMoment: {
          id: 'broken_moment',
          situation: 'This one throws.',
          category: 'random',
          createdAt: 0,
          choices: [{ id: 'a', text: 'A', quickEffect: [] }],
        },
      },
    });
    const tree = render(state);
    await flush();

    expect(readState().lifeMoments?.pendingMoment).toBeUndefined();
    const json = text(tree);
    expect(json).toContain('TABS_MOUNTED');
    expect(json).not.toContain('Something went wrong');
    act(() => tree.unmount());
  });

  it('an ambient overlay that throws is hidden without taking the tabs down', async () => {
    expect.hasAssertions();
    mockPromoThrows = true;
    const tree = render(createTestGameState());
    await flush();
    const json = text(tree);
    expect(json).toContain('TABS_MOUNTED');
    expect(json).not.toContain('Something went wrong');
    act(() => tree.unmount());
  });
});
