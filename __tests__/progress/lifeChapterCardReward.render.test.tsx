/**
 * Swarm 3 F2-1. The chapter card reads its reward through `chapterRewardFor`,
 * the figure the tick pays: a chapter whose gems an earlier life already
 * collected (save v60 `prestige.paidRewardIds`) shows its cash and no gems.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import LifeChapterCard from '@/components/LifeChapterCard';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { getActiveChapter } from '@/lib/progress/lifeChapters';
import { chapterRewardFor, chapterRewardId } from '@/lib/progress/paidRewards';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  useEffect(() => {
    set(() => state);
  }, [state, set]);
  return null;
}

const allText = (root: ReactTestInstance) =>
  root
    .findAll((n) => (n.type as unknown) === 'Text')
    .map((n) => [n.props.children].flat(Infinity).filter((c) => typeof c === 'string' || typeof c === 'number').join(''))
    .join('\n');

function render(state: GameState) {
  const view = renderWithProviders(
    <>
      <Seed state={state} />
      <LifeChapterCard />
    </>,
  );
  act(() => {});
  return view;
}

describe('LifeChapterCard reward line (F2-1)', () => {
  const fresh = createTestGameState();
  const chapter = getActiveChapter(fresh);

  it('the test state has an active chapter that pays gems', () => {
    expect(chapter).toBeDefined();
    expect(chapterRewardFor(fresh, chapter!).gems).toBeGreaterThan(0);
  });

  it('a chapter never paid on this account promises its gems', () => {
    const view = render(fresh);
    const reward = chapterRewardFor(fresh, chapter!);
    expect(allText(view.renderer.root)).toContain(
      `Reward: $${reward.money.toLocaleString('en-US')} + ${reward.gems} gems`,
    );
    view.unmount();
  });

  it('a chapter whose gems were already paid promises the cash only', () => {
    const paid: GameState = {
      ...fresh,
      prestige: { ...fresh.prestige!, paidRewardIds: [chapterRewardId(chapter!.id)] },
    };
    const reward = chapterRewardFor(paid, chapter!);
    expect(reward.gemsAlreadyPaid).toBe(true);
    const view = render(paid);
    const text = allText(view.renderer.root);
    expect(text).toContain(`Reward: $${reward.money.toLocaleString('en-US')}`);
    expect(text).not.toMatch(/gems/);
    view.unmount();
  });
});
