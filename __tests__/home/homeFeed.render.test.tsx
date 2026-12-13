/**
 * Home's feed after immersive Stage 5 (S1 §2 Home target, H1-H4): the stage
 * on top, ONE e2 lead card, the ranked "Now" rows, one "More" disclosure.
 *
 * Pins what was removed (the identity strip, the Profile link card, the
 * "Show details" toggle, the two section bands, PrestigePreviewCard), that
 * "More" holds the moved cards, that the stage's avatar and number open the
 * Details and Net Worth sheets, and that Home tells utils/weekPulse when its
 * stage is on screen.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { useFocusEffect } from 'expo-router';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import DepthCard from '@/components/ui/DepthCard';
import SectionGroup from '@/components/ui/SectionGroup';
import PrestigePreviewCard from '@/components/PrestigePreviewCard';
import LifeChapterCard from '@/components/LifeChapterCard';
import AchievementsSummaryCard from '@/components/AchievementsSummaryCard';
import WeeklyChallengeCard from '@/components/WeeklyChallengeCard';
import LiveEventsCard from '@/components/LiveEventsCard';
import NextGoalsCard from '@/components/NextGoalsCard';
import WeekAheadCard from '@/components/WeekAheadCard';
import { isHomeStageVisible, subscribeEventInboxRequests, __resetWeekPulseForTests } from '@/utils/weekPulse';

// IdentityCard is mounted in its `sheets` mode; record what Home asks of it.
const mockIdentityProps: Record<string, unknown>[] = [];
jest.mock('@/components/IdentityCard', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) => {
    mockIdentityProps.push(props);
    return null;
  },
}));

// Run focus effects like a focused screen: on mount, cleaned up on unmount.
beforeEach(() => {
  mockIdentityProps.length = 0;
  __resetWeekPulseForTests();
  (useFocusEffect as jest.Mock).mockImplementation((cb: () => void | (() => void)) => {
    useEffect(() => cb(), [cb]);
  });
});

// eslint-disable-next-line import/first
import Home from '@/app/(tabs)/home';

function Seed({ mutate, children }: { mutate: (s: GameState) => GameState; children: React.ReactNode }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(mutate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children}</>;
}

function renderHome(mutate: (s: GameState) => GameState = (s) => s) {
  const r = renderWithProviders(<Seed mutate={mutate}>{<Home />}</Seed>);
  act(() => {});
  return { ...r, json: () => JSON.stringify(r.renderer.toJSON()) };
}

/** The test renderer reports a `React.memo` component by its inner function. */
const componentOf = (c: unknown): React.ComponentType =>
  ((c as { type?: unknown }).type ?? c) as React.ComponentType;

const lastIdentity = () => mockIdentityProps[mockIdentityProps.length - 1];

const established = (s: GameState): GameState => ({
  ...s,
  // Past week 20 with $50k: the old feed showed PrestigePreviewCard here.
  weeksLived: (s.lifeStartWeek ?? 0) + 30,
  stats: { ...s.stats, health: 90, happiness: 90, energy: 90, money: 50_000 },
});

describe('Home feed - zones', () => {
  it('the stage leads, and the lead card is the only e2 on the screen', () => {
    const { renderer, unmount } = renderHome(established);
    expect(renderer.root.findAllByProps({ testID: 'home-stage' }).length).toBeGreaterThan(0);
    const e2 = renderer.root.findAllByType(DepthCard).filter((n) => n.props.level === 'e2');
    expect(e2).toHaveLength(1);
    expect(e2[0].props.testID).toBe('home-lead-card');
    unmount();
  });

  it('removed: the identity strip, Profile link, "Show details", the section bands, PrestigePreviewCard', () => {
    const { renderer, json, unmount } = renderHome(established);
    const j = json();
    expect(j).not.toContain('Prestige, Legacy Pass, life story');
    expect(j).not.toContain('Show details');
    expect(j).not.toContain('Show more');
    expect(j).not.toContain('This week');
    expect(j).not.toContain("What you're working toward");
    expect(renderer.root.findAllByType(componentOf(SectionGroup))).toHaveLength(0);
    expect(renderer.root.findAllByType(componentOf(PrestigePreviewCard))).toHaveLength(0);
    // The strip is gone: IdentityCard is only asked for its sheets, and only
    // mounts once a sheet is opened (HOME-16).
    expect(lastIdentity()).toBeUndefined();
    act(() => renderer.root.find((n) => n.props.testID === 'home-stage-avatar' && typeof n.props.onPress === 'function').props.onPress());
    expect(lastIdentity()?.variant).toBe('sheets');
    unmount();
  });

  it('"More" is closed by default and discloses the moved cards', () => {
    const { renderer, unmount } = renderHome(established);
    expect(renderer.root.findAllByProps({ testID: 'home-more' })).toHaveLength(0);
    for (const card of [LifeChapterCard, AchievementsSummaryCard, WeeklyChallengeCard, LiveEventsCard, NextGoalsCard, WeekAheadCard]) {
      expect(renderer.root.findAllByType(componentOf(card))).toHaveLength(0);
    }
    const toggle = renderer.root.find((n) => n.props.testID === 'home-more-toggle' && typeof n.props.onPress === 'function');
    expect(toggle.props.accessibilityState).toEqual({ expanded: false });
    act(() => toggle.props.onPress());
    expect(renderer.root.findAllByProps({ testID: 'home-more' }).length).toBeGreaterThan(0);
    const moved = { LifeChapterCard, AchievementsSummaryCard, WeeklyChallengeCard, LiveEventsCard, NextGoalsCard, WeekAheadCard };
    const counts = Object.entries(moved).map(([name, card]) => `${name}:${renderer.root.findAllByType(componentOf(card)).length}`);
    expect(counts).toEqual(Object.keys(moved).map((name) => `${name}:1`));
    unmount();
  });
});

describe('Home feed - the stage opens the sheets', () => {
  it('avatar -> Details, net worth -> the Net Worth breakdown, and both close', () => {
    const { renderer, unmount } = renderHome(established);
    // Not mounted until a sheet is first opened (HOME-16).
    expect(lastIdentity()).toBeUndefined();

    const press = (testID: string) =>
      renderer.root.find((n) => n.props.testID === testID && typeof n.props.onPress === 'function').props.onPress();

    act(() => press('home-stage-avatar'));
    expect(lastIdentity()?.detailsOpen).toBe(true);
    act(() => (lastIdentity()?.onCloseDetails as () => void)());
    expect(lastIdentity()?.detailsOpen).toBe(false);

    act(() => press('home-stage-networth'));
    expect(lastIdentity()?.netWorthOpen).toBe(true);
    act(() => (lastIdentity()?.onCloseNetWorth as () => void)());
    expect(lastIdentity()?.netWorthOpen).toBe(false);
    unmount();
  });
});

describe('Home feed - the stage flag has one owner', () => {
  // HomeStage owns utils/weekPulse's on-screen flag (Stage 5 integration:
  // home.tsx and HomeStage both wrote it, and two writers raced on blur).
  it('on while the stage is mounted and active, off on unmount', () => {
    expect(isHomeStageVisible()).toBe(false);
    const { unmount } = renderHome(established);
    expect(isHomeStageVisible()).toBe(true);
    unmount();
    expect(isHomeStageVisible()).toBe(false);
  });
});

describe('Home feed - the Decisions row opens the inbox', () => {
  it('tapping the row asks the tab layout to open the inbox', () => {
    const opened = jest.fn();
    const stop = subscribeEventInboxRequests(opened);
    const { renderer, unmount } = renderHome((s) => ({
      ...established(s),
      pendingEvents: [{ id: 'e1', description: 'Something happens.', choices: [] }] as unknown as GameState['pendingEvents'],
    }));
    const row = renderer.root.findAllByType(DepthCard).find((n) => n.props.testID === 'home-row-decisions');
    expect(row).toBeDefined();
    act(() => { row!.props.onPress(); });
    expect(opened).toHaveBeenCalledTimes(1);
    stop();
    unmount();
  });
});

describe('Home feed - the Now rows', () => {
  it('arrears and decisions rank above the recap, as compact rows', () => {
    const { renderer, json, unmount } = renderHome((s) => ({
      ...established(s),
      overdueBalance: 250,
      pendingEvents: [{ id: 'e1', description: 'Something happens.', choices: [] }] as unknown as GameState['pendingEvents'],
      weekResult: { netChange: 30, incomeEarned: 100, expensesPaid: 70 },
    }));
    const order = ['home-row-arrears', 'home-row-decisions', 'last-week-recap-compact'];
    const j = json();
    const at = order.map((id) => j.indexOf(`"testID":"${id}"`));
    at.forEach((i) => expect(i).toBeGreaterThanOrEqual(0));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(j).toContain('A decision is waiting');
    const rows = renderer.root.findAllByType(DepthCard).filter((n) => ['home-row-arrears', 'home-row-decisions', 'last-week-recap-compact'].includes(n.props.testID));
    rows.forEach((n) => expect(n.props.level ?? 'e1').toBe('e1'));
    unmount();
  });

  it('a 20-year-old sees no retirement row', () => {
    const { renderer, unmount } = renderHome(established);
    expect(renderer.root.findAllByProps({ testID: 'home-row-elder' })).toHaveLength(0);
    unmount();
  });
});
