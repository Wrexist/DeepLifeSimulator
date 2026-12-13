/**
 * Stage 5 review S4: on Home the floating decisions pill hides (the feed's
 * "Decisions" row replaces it) and that row's request opens the same inbox
 * the pill opens. If this wiring broke, Home would have no way to decisions.
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';
import { eventPillPlacement } from '@/utils/scaling';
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

jest.mock('@/components/WeeklyEventModal', () => {
  const ReactLocal = jest.requireActual('react');
  return { __esModule: true, default: () => ReactLocal.createElement('Text', null, 'INBOX_OPEN') };
});
jest.mock('@/components/LifeMomentModal', () => ({ __esModule: true, default: () => null }));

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
// eslint-disable-next-line import/first
import { requestOpenEventInbox, setHomeStageVisible, __resetWeekPulseForTests } from '@/utils/weekPulse';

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

const pillOf = (tree: TestRenderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === '1 decision waiting' && typeof n.props.onPress === 'function');

const oneDecision = () => createTestGameState({
  pendingEvents: [{ id: 'e1', description: 'Something happens.', choices: [{ id: 'ok', text: 'OK', effects: {} }] }],
} as Partial<GameState>);

describe('tab layout and Home\'s Decisions row', () => {
  beforeEach(() => __resetWeekPulseForTests());

  it('the pill shows off Home and hides while the Home stage is on screen', async () => {
    const tree = render(oneDecision());
    await flush();
    expect(pillOf(tree).length).toBeGreaterThan(0);
    act(() => setHomeStageVisible(true));
    await flush();
    expect(pillOf(tree)).toHaveLength(0);
    act(() => setHomeStageVisible(false));
    await flush();
    expect(pillOf(tree).length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  // Acceptance P1-4 / S1 N4: docked on the tab bar's top edge, as wide as the
  // bar's content, labelled at every height - never a floating chip on content.
  it('the pill is docked to the tab bar and spelled out', async () => {
    const tree = render(oneDecision());
    await flush();
    const dock = tree.root.findAll((n) => n.props.testID === 'event-inbox-pill')[0];
    expect(dock).toBeTruthy();
    const style = StyleSheet.flatten(dock.props.style);
    expect(style.position).toBe('absolute');
    expect(style.bottom).toBe(eventPillPlacement(0).bottom);
    expect(typeof style.left).toBe('number');
    expect(style.left).toBe(style.right);
    expect(JSON.stringify(tree.toJSON())).toContain('1 decision waiting');
    act(() => tree.unmount());
  });

  it('a request from the Decisions row opens the inbox', async () => {
    const tree = render(oneDecision());
    await flush();
    expect(text(tree)).not.toContain('INBOX_OPEN');
    act(() => setHomeStageVisible(true));
    let handled = false;
    act(() => { handled = requestOpenEventInbox(); });
    await flush();
    expect(handled).toBe(true);
    expect(text(tree)).toContain('INBOX_OPEN');
    act(() => tree.unmount());
    // Unmounted layout: nobody is listening any more.
    expect(requestOpenEventInbox()).toBe(false);
  });
});
