/**
 * PERF-1: the Achievements sheet mounted every card (~159, each with a 512px
 * artwork Image) at once: a plain .map() inside the sheet's ScrollView. It is a
 * windowed FlatList now, and each card is memoized on what it shows, so a claim
 * re-renders only the claimed card.
 *
 * The jest react-native mock renders FlatList as an inert host tag, so this
 * file swaps in a minimal windowing FlatList that honours the props the real
 * one windows on (initialNumToRender, keyExtractor, renderItem, header/empty).
 */
import React from 'react';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import AchievementsModal from '@/components/AchievementsModal';
import { achievements as ACHIEVEMENTS } from '@/src/features/onboarding/achievementsData';

let gradientRenders = 0;
jest.mock('@/components/ui/Gradient', () => {
  const ReactActual = jest.requireActual('react');
  return {
    __esModule: true,
    default: (props: { children?: React.ReactNode }) => {
      gradientRenders += 1;
      return ReactActual.createElement('Gradient', null, props.children);
    },
  };
});

interface WindowedProps<T> {
  data: readonly T[];
  renderItem: (info: { item: T; index: number }) => React.ReactElement | null;
  keyExtractor: (item: T, index: number) => string;
  initialNumToRender?: number;
  ListHeaderComponent?: React.ReactElement | null;
  ListEmptyComponent?: React.ReactElement | null;
}

let lastListProps: WindowedProps<unknown> | null = null;
function WindowedFlatList<T>(props: WindowedProps<T>) {
  lastListProps = props as unknown as WindowedProps<unknown>;
  const count = props.initialNumToRender ?? 10; // RN's default
  const rows = props.data.slice(0, count);
  return React.createElement(
    'FlatList',
    null,
    props.ListHeaderComponent ?? null,
    props.data.length === 0 ? props.ListEmptyComponent ?? null : null,
    rows.map((item, index) =>
      React.createElement(React.Fragment, { key: props.keyExtractor(item, index) }, props.renderItem({ item, index }))
    )
  );
}

// The raw (mocked) module object - the namespace import is read-only getters.
const rnMutable: { FlatList: unknown } = jest.requireMock('react-native');
const realFlatList = rnMutable.FlatList;
beforeAll(() => {
  rnMutable.FlatList = WindowedFlatList;
});
afterAll(() => {
  rnMutable.FlatList = realFlatList;
});

function countImages(root: ReactTestInstance): number {
  return root.findAll((n) => String(n.type) === 'Image').length;
}

describe('Achievements sheet is windowed', () => {
  it('mounts a handful of cards, not the whole catalogue', () => {
    const r = renderWithProviders(<AchievementsModal visible onClose={() => {}} />);
    act(() => {});
    expect(lastListProps).not.toBeNull();
    expect(lastListProps?.data.length).toBeGreaterThan(100);
    expect(countImages(r.renderer.root)).toBeLessThan(20);
    // No outer ScrollView left holding the list (a VirtualizedList nested in a
    // same-direction ScrollView cannot window).
    expect(r.renderer.root.findAll((n) => String(n.type) === 'ScrollView' && !n.props.horizontal)).toHaveLength(0);
    r.unmount();
  });

  it('a claim re-renders only the claimed card', () => {
    let setGameStateRef: ReturnType<typeof useGame>['setGameState'] | null = null;
    function Harness() {
      const { setGameState } = useGame();
      setGameStateRef = setGameState;
      return <AchievementsModal visible onClose={() => {}} />;
    }
    const r = renderWithProviders(<Harness />);
    act(() => {});

    // Pick a visible, unclaimed, in-progress card (it renders a progress bar).
    const data = (lastListProps?.data ?? []) as { id: string; claimed: boolean; progress: number }[];
    const visible = data.slice(0, 6);
    const target = visible.find((a) => !a.claimed && a.progress < 0.9999);
    expect(target).toBeDefined();
    expect(ACHIEVEMENTS.some((a) => a.id === target?.id)).toBe(true);
    const progressBarsBefore = visible.filter((a) => !a.claimed && a.progress < 0.9999).length;
    expect(progressBarsBefore).toBeGreaterThan(1);

    gradientRenders = 0;
    act(() => {
      setGameStateRef?.((prev) => ({
        ...prev,
        claimedProgressAchievements: [...(prev.claimedProgressAchievements ?? []), target?.id ?? ''],
      }));
    });
    // The claimed card swaps its progress bar for a "Claimed" badge; every
    // other card is skipped by the memo, so no other progress bar re-renders.
    expect(gradientRenders).toBe(0);
    r.unmount();
  });
});
