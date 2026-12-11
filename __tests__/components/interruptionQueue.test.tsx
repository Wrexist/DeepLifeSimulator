/**
 * One queue, one winner.
 *
 * Before `InterruptionContext`, four independent popup chains could not see each
 * other, and a single "Next Week" press could stack up to seven concurrent
 * surfaces — three of them RN Modals with independent backdrops — in an order
 * nobody had defined. These tests pin the two properties that make the queue
 * worth having: exactly one surface shows, and it is the one the player most
 * needs to deal with.
 */

import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import {
  InterruptionProvider,
  useInterruptionSlot,
  INTERRUPTION_PRIORITY,
  MAX_INTERRUPTIONS_PER_WEEK,
  HANDOFF_SETTLE_MS,
  LIFE_MILESTONE_SLOT,
  type InterruptionSlotOptions,
} from '@/contexts/InterruptionContext';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import { createTestGameState } from '../helpers/createTestGameState';

function Surface({
  id,
  priority,
  wants,
  options,
}: {
  id: string;
  priority: number;
  wants: boolean;
  options?: InterruptionSlotOptions;
}) {
  const canShow = useInterruptionSlot(id, priority, wants, options);
  return canShow ? <Text>{`SHOWING:${id}`}</Text> : null;
}

/**
 * The repo renders with react-test-renderer against string-tag host components
 * (see jest.setup.js), so presence is asserted against the serialized tree
 * rather than a query API.
 */
function mount(element: React.ReactElement) {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return {
    renderer,
    tree: () => JSON.stringify(renderer.toJSON()),
    // An update that hands the slot on only lands after the settle gap, so
    // `update` lets that gap elapse - these tests are about WHO wins. The gap
    // itself is pinned separately below with `updateNow`.
    update: (next: React.ReactElement) => {
      act(() => renderer.update(next));
      settle();
    },
    updateNow: (next: React.ReactElement) => act(() => renderer.update(next)),
  };
}

function settle() {
  act(() => {
    jest.advanceTimersByTime(HANDOFF_SETTLE_MS);
  });
}

const shown = (tree: string, id: string) => tree.includes(`SHOWING:${id}`);

describe('InterruptionContext', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('grants the slot to the highest-priority claimant', () => {
    const { tree } = mount(
      <InterruptionProvider>
        <Surface id="orb" priority={INTERRUPTION_PRIORITY.AD_ORB} wants />
        <Surface id="death" priority={INTERRUPTION_PRIORITY.DEATH} wants />
        <Surface id="promo" priority={INTERRUPTION_PRIORITY.PROMO} wants />
      </InterruptionProvider>
    );

    expect(shown(tree(), 'death')).toBe(true);
    expect(shown(tree(), 'orb')).toBe(false);
    expect(shown(tree(), 'promo')).toBe(false);
  });

  it('shows exactly one surface even when everything wants to show at once', () => {
    // The worst realistic "Next Week" press from the audit.
    const all = [
      ['death', INTERRUPTION_PRIORITY.DEATH],
      ['wedding', INTERRUPTION_PRIORITY.WEDDING],
      ['life-moment', INTERRUPTION_PRIORITY.LIFE_MOMENT],
      ['inbox', INTERRUPTION_PRIORITY.EVENT_INBOX],
      ['daily', INTERRUPTION_PRIORITY.DAILY_REWARD],
      ['community', INTERRUPTION_PRIORITY.COMMUNITY_REWARD],
      ['promo', INTERRUPTION_PRIORITY.PROMO],
      ['orb', INTERRUPTION_PRIORITY.AD_ORB],
    ] as const;

    const { tree } = mount(
      <InterruptionProvider>
        {all.map(([id, p]) => (
          <Surface key={id} id={id} priority={p} wants />
        ))}
      </InterruptionProvider>
    );

    const rendered = tree();
    const visible = all.filter(([id]) => shown(rendered, id));
    expect(visible).toHaveLength(1);
    expect(visible[0][0]).toBe('death');
  });

  it('passes the slot down when the winner stops wanting to show', () => {
    const harness = (deathWants: boolean) => (
      <InterruptionProvider>
        <Surface id="death" priority={INTERRUPTION_PRIORITY.DEATH} wants={deathWants} />
        <Surface id="daily" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants />
      </InterruptionProvider>
    );

    const { tree, update } = mount(harness(true));
    expect(shown(tree(), 'death')).toBe(true);
    expect(shown(tree(), 'daily')).toBe(false);

    update(harness(false));

    expect(shown(tree(), 'death')).toBe(false);
    expect(shown(tree(), 'daily')).toBe(true);
  });

  it('releases the slot when the winning surface unmounts', () => {
    // The robustness property: a claim is derived from `wants`, so there is no
    // imperative release that can be skipped and no way to wedge the queue.
    const harness = (mountDeath: boolean) => (
      <InterruptionProvider>
        {mountDeath ? (
          <Surface id="death" priority={INTERRUPTION_PRIORITY.DEATH} wants />
        ) : null}
        <Surface id="promo" priority={INTERRUPTION_PRIORITY.PROMO} wants />
      </InterruptionProvider>
    );

    const { tree, update } = mount(harness(true));
    expect(shown(tree(), 'promo')).toBe(false);

    update(harness(false));

    expect(shown(tree(), 'promo')).toBe(true);
  });

  it('shows nothing when no surface wants the slot', () => {
    const { tree } = mount(
      <InterruptionProvider>
        <Surface id="promo" priority={INTERRUPTION_PRIORITY.PROMO} wants={false} />
        <Surface id="orb" priority={INTERRUPTION_PRIORITY.AD_ORB} wants={false} />
      </InterruptionProvider>
    );

    expect(shown(tree(), 'promo')).toBe(false);
    expect(shown(tree(), 'orb')).toBe(false);
  });

  it('falls back to the surface own flag when no provider is mounted', () => {
    // A surface rendered in isolation (test harness, screenshot tooling) must
    // behave exactly as it did before the queue existed rather than vanish.
    const { tree } = mount(
      <Surface id="lonely" priority={INTERRUPTION_PRIORITY.PROMO} wants />
    );
    expect(shown(tree(), 'lonely')).toBe(true);
  });

  it('ranks monetization below everything the player must act on', () => {
    // Guards the ordering itself, which is the whole editorial point.
    // AD_BREAK is the year-end rewarded break - optional and skippable, so it
    // is monetization too.
    const { PROMO, AD_BREAK, AD_ORB, ...mustAct } = INTERRUPTION_PRIORITY;
    for (const [name, priority] of Object.entries(mustAct)) {
      expect(`${name}:${priority > PROMO}`).toBe(`${name}:true`);
      expect(`${name}:${priority > AD_BREAK}`).toBe(`${name}:true`);
      expect(`${name}:${priority > AD_ORB}`).toBe(`${name}:true`);
    }
    expect(AD_BREAK).toBeLessThan(PROMO);
    expect(AD_ORB).toBeLessThan(AD_BREAK);
  });

  it('defers budgeted surfaces past MAX_INTERRUPTIONS_PER_WEEK', () => {
    // Three budgeted claimants dismissed one after another: the third must NOT
    // present this week - the budget is the fix for "one Next Week press,
    // eight dismissals in a row".
    const harness = (aWants: boolean, bWants: boolean) => (
      <InterruptionProvider>
        <Surface id="a" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={aWants} />
        <Surface id="b" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={bWants} />
        <Surface id="c" priority={INTERRUPTION_PRIORITY.COMMUNITY_REWARD} wants />
      </InterruptionProvider>
    );

    const { tree, update } = mount(harness(true, true));
    expect(shown(tree(), 'a')).toBe(true);

    update(harness(false, true)); // dismiss a -> second grant goes to b
    expect(shown(tree(), 'b')).toBe(true);

    update(harness(false, false)); // dismiss b -> budget (2) is spent
    expect(shown(tree(), 'c')).toBe(false);
    expect(MAX_INTERRUPTIONS_PER_WEEK).toBe(2);
  });

  it('never defers a player-initiated (countsTowardBudget: false) surface', () => {
    const harness = (aWants: boolean, bWants: boolean, inboxWants: boolean) => (
      <InterruptionProvider>
        <Surface id="a" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={aWants} />
        <Surface id="b" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={bWants} />
        <Surface
          id="inbox"
          priority={INTERRUPTION_PRIORITY.EVENT_INBOX}
          wants={inboxWants}
          options={{ countsTowardBudget: false }}
        />
      </InterruptionProvider>
    );

    const { tree, update } = mount(harness(true, true, false));
    update(harness(false, true, false)); // spend grant 1, then grant 2
    expect(shown(tree(), 'b')).toBe(true);
    update(harness(false, false, true)); // budget spent; player taps the pill
    expect(shown(tree(), 'inbox')).toBe(true);
  });

  it('resets the budget when the game week advances', () => {
    // A minimal GameStore stub: the provider only reads `weeksLived` and
    // subscribes for changes.
    let week = 100;
    const listeners = new Set<() => void>();
    const store: GameStore = {
      subscribe: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
      getSnapshot: () => ({ weeksLived: week } as any),
      getSlotSnapshot: () => 1,
      setGameState: () => {},
    };
    const advanceWeek = () => {
      week += 1;
      listeners.forEach((fn) => fn());
    };

    const harness = (aWants: boolean, bWants: boolean) => (
      <GameStoreContext.Provider value={store}>
        <InterruptionProvider>
          <Surface id="a" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={aWants} />
          <Surface id="b" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={bWants} />
          <Surface id="c" priority={INTERRUPTION_PRIORITY.COMMUNITY_REWARD} wants />
        </InterruptionProvider>
      </GameStoreContext.Provider>
    );

    const { tree, update, renderer } = mount(harness(true, true));
    update(harness(false, true));
    update(harness(false, false));
    expect(shown(tree(), 'c')).toBe(false); // budget spent this week

    act(() => advanceWeek());
    act(() => renderer.update(harness(false, false)));
    settle();
    expect(shown(tree(), 'c')).toBe(true); // fresh week, fresh budget
  });
  it('never presents the next surface in the commit that dismisses the last one', () => {
    // The Home freeze: welcome back closes and the daily reward it was queued
    // in front of used to present in the very next commit, while iOS was still
    // dismissing the first Modal - which can strand a transparent layer that
    // swallows every touch. The slot now passes through nothing for a beat.
    const harness = (aWants: boolean) => (
      <InterruptionProvider>
        <Surface id="welcome" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={aWants} />
        <Surface id="daily" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants />
      </InterruptionProvider>
    );
    const { tree, updateNow } = mount(harness(true));
    expect(shown(tree(), 'welcome')).toBe(true);

    updateNow(harness(false));
    expect(shown(tree(), 'welcome')).toBe(false);
    expect(shown(tree(), 'daily')).toBe(false);

    act(() => {
      jest.advanceTimersByTime(HANDOFF_SETTLE_MS - 1);
    });
    expect(shown(tree(), 'daily')).toBe(false);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(shown(tree(), 'daily')).toBe(true);
  });

  it('does not pull the slot from a presented surface when a higher one arrives', () => {
    const harness = (welcomeWants: boolean, dailyWants: boolean) => (
      <InterruptionProvider>
        <Surface id="welcome" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={welcomeWants} />
        <Surface id="daily" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={dailyWants} />
      </InterruptionProvider>
    );
    const { tree, update } = mount(harness(false, true));
    expect(shown(tree(), 'daily')).toBe(true);

    // Higher priority turns up while the daily reward is on screen: it waits.
    update(harness(true, true));
    expect(shown(tree(), 'daily')).toBe(true);
    expect(shown(tree(), 'welcome')).toBe(false);

    // ...and presents once the daily reward closes.
    update(harness(true, false));
    expect(shown(tree(), 'welcome')).toBe(true);
  });

  it('lets a preemptible surface (the floating orb) yield to one that matters', () => {
    const harness = (dailyWants: boolean) => (
      <InterruptionProvider>
        <Surface
          id="orb"
          priority={INTERRUPTION_PRIORITY.AD_ORB}
          wants
          options={{ preemptible: true }}
        />
        <Surface id="daily" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={dailyWants} />
      </InterruptionProvider>
    );
    const { tree, update } = mount(harness(false));
    expect(shown(tree(), 'orb')).toBe(true);

    update(harness(true));
    expect(shown(tree(), 'orb')).toBe(false);
    expect(shown(tree(), 'daily')).toBe(true);
  });

  it('keeps a promo off an open disease sheet, then lets it present after', () => {
    // SicknessModal sat outside the queue: the premium promo fires 1.8s after a
    // week advance, so tapping the HUD disease badge inside that window stacked
    // a paywall Modal on the sheet. Both now claim; the open sheet holds.
    const harness = (sickWants: boolean, promoWants: boolean) => (
      <InterruptionProvider>
        <Surface
          id="sickness"
          priority={INTERRUPTION_PRIORITY.SICKNESS}
          wants={sickWants}
          options={{ countsTowardBudget: false }}
        />
        <Surface id="promo" priority={INTERRUPTION_PRIORITY.PROMO} wants={promoWants} />
      </InterruptionProvider>
    );
    const { tree, update } = mount(harness(true, false));
    expect(shown(tree(), 'sickness')).toBe(true);

    update(harness(true, true));
    expect(shown(tree(), 'sickness')).toBe(true);
    expect(shown(tree(), 'promo')).toBe(false);

    update(harness(false, true));
    expect(shown(tree(), 'promo')).toBe(true);
  });

  it('opens the disease sheet on a tap even after the week budget is spent', () => {
    const harness = (aWants: boolean, bWants: boolean, sickWants: boolean) => (
      <InterruptionProvider>
        <Surface id="a" priority={INTERRUPTION_PRIORITY.WELCOME_BACK} wants={aWants} />
        <Surface id="b" priority={INTERRUPTION_PRIORITY.DAILY_REWARD} wants={bWants} />
        <Surface
          id="sickness"
          priority={INTERRUPTION_PRIORITY.SICKNESS}
          wants={sickWants}
          options={{ countsTowardBudget: false }}
        />
      </InterruptionProvider>
    );
    const { tree, update } = mount(harness(true, true, false));
    update(harness(false, true, false));
    update(harness(false, false, true)); // budget spent; player taps the badge
    expect(shown(tree(), 'sickness')).toBe(true);
  });

  it('ranks the disease sheet below the event inbox and above the reward beats', () => {
    const P = INTERRUPTION_PRIORITY;
    expect(P.SICKNESS).toBeLessThan(P.EVENT_INBOX);
    expect(P.SICKNESS).toBeGreaterThan(P.WELCOME_BACK);
    // 60 was GOAL_COMPLETE; the gap is kept so no surface below reorders.
    expect(Object.values(P)).not.toContain(60);
    expect(new Set(Object.values(P)).size).toBe(Object.values(P).length);
  });
  describe('LIFE_MILESTONE (the MilestoneSheet slot)', () => {
    const P = INTERRUPTION_PRIORITY;

    it('sits in the gap between the wedding and the life moment', () => {
      expect(P.LIFE_MILESTONE).toBeLessThan(P.WEDDING);
      expect(P.LIFE_MILESTONE).toBeGreaterThan(P.LIFE_MOMENT);
      // No renumbering: every pre-existing slot kept its number.
      expect([P.DEATH, P.WEDDING, P.LIFE_MOMENT, P.EVENT_INBOX, P.SICKNESS]).toEqual([100, 90, 80, 70, 65]);
      expect([P.WELCOME_BACK, P.DAILY_REWARD, P.COMMUNITY_REWARD, P.PROMO, P.AD_BREAK, P.AD_ORB]).toEqual([55, 50, 42, 20, 15, 10]);
    });

    it('is budgeted and not preemptible', () => {
      expect(LIFE_MILESTONE_SLOT).toEqual({ countsTowardBudget: true, preemptible: false });
    });

    it('presents before a life moment drawn the same week', () => {
      const { tree } = mount(
        <InterruptionProvider>
          <Surface id="moment" priority={P.LIFE_MOMENT} wants />
          <Surface id="milestone" priority={P.LIFE_MILESTONE} wants options={LIFE_MILESTONE_SLOT} />
        </InterruptionProvider>
      );
      expect(shown(tree(), 'milestone')).toBe(true);
      expect(shown(tree(), 'moment')).toBe(false);
    });

    it('waits for an open wedding and is never covered by a reward or a promo', () => {
      const harness = (weddingWants: boolean) => (
        <InterruptionProvider>
          <Surface id="wedding" priority={P.WEDDING} wants={weddingWants} />
          <Surface id="milestone" priority={P.LIFE_MILESTONE} wants options={LIFE_MILESTONE_SLOT} />
          <Surface id="daily" priority={P.DAILY_REWARD} wants />
          <Surface id="promo" priority={P.PROMO} wants />
        </InterruptionProvider>
      );
      const { tree, update } = mount(harness(true));
      expect(shown(tree(), 'wedding')).toBe(true);
      update(harness(false));
      expect(shown(tree(), 'milestone')).toBe(true);
      expect(shown(tree(), 'daily')).toBe(false);
      expect(shown(tree(), 'promo')).toBe(false);
    });

    it('spends the week budget, and is deferred (not lost) once it is spent', () => {
      let snapshot = createTestGameState({ weeksLived: 100 });
      const listeners = new Set<() => void>();
      const store: GameStore = {
        subscribe: (fn) => {
          listeners.add(fn);
          return () => listeners.delete(fn);
        },
        getSnapshot: () => snapshot,
        getSlotSnapshot: () => 1,
        setGameState: () => {},
      };
      const harness = (aWants: boolean, bWants: boolean) => (
        <GameStoreContext.Provider value={store}>
          <InterruptionProvider>
            <Surface id="a" priority={P.WELCOME_BACK} wants={aWants} />
            <Surface id="b" priority={P.DAILY_REWARD} wants={bWants} />
            <Surface id="milestone" priority={P.LIFE_MILESTONE} wants={!aWants && !bWants} options={LIFE_MILESTONE_SLOT} />
          </InterruptionProvider>
        </GameStoreContext.Provider>
      );
      const { tree, update } = mount(harness(true, true));
      update(harness(false, true));
      update(harness(false, false)); // two grants spent this week
      expect(shown(tree(), 'milestone')).toBe(false);

      act(() => {
        snapshot = createTestGameState({ weeksLived: 101 });
        listeners.forEach((fn) => fn());
      });
      update(harness(false, false));
      expect(shown(tree(), 'milestone')).toBe(true); // next week, still claiming
    });
  });
});
