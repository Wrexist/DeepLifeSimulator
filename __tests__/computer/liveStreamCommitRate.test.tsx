import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import GamingStreamingApp from '@/components/computer/GamingStreamingApp';
import {
  applyLiveSteps,
  finalizeLiveStream,
  tickLiveStream,
  tickLiveStreamSteps,
} from '@/contexts/game/actions/ContentActions';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';
import { createSetGameStateStub } from '../helpers/setGameStateStub';

/**
 * PERF-6: a live broadcast used to commit the whole GameState once a second
 * (and save every 10s), re-rendering every subscriber for ~62 commits per
 * full-energy stream. The loop now accumulates ticks and commits them in one
 * updater every few seconds and on Stop. These tests pin that the batched path
 * pays EXACTLY what the 1 Hz path paid.
 */

const STARTED_AT = Date.now();

function liveState(energy = 100): GameState {
  const base = createTestGameState({ stats: { money: 1000, energy }, weeksLived: 5 });
  return {
    ...base,
    gamingStreaming: {
      ...(base.gamingStreaming ?? ({} as never)),
      followers: 1200,
      currentStream: {
        id: 'live-commit-rate', game: 'RPG Marathon', duration: 0, viewers: 0, earnings: 0,
        followers: 0, subscribers: 0, chatMessages: 0, donations: 0,
        live: true, startedAtMs: STARTED_AT, elapsedSeconds: 0, uploadedAt: 5,
      },
    },
  };
}

describe('batched live ticks equal the 1 Hz path', () => {
  const runs: { name: string; deltas: number[] }[] = [
    { name: 'regular one-second ticks', deltas: Array.from({ length: 30 }, () => 1) },
    { name: 'irregular wall-clock gaps', deltas: [1, 1.2, 0.8, 3, 1, 0.4, 2.5, 1, 1, 1, 1.7, 0.3, 3, 1, 1] },
  ];

  it.each(runs)('$name: same state and same payout', ({ deltas }) => {
    const oneHz = createSetGameStateStub(liveState());
    for (const d of deltas) tickLiveStream(oneHz.setGameState, d);

    const batched = createSetGameStateStub(liveState());
    for (let i = 0; i < deltas.length; i += 5) tickLiveStreamSteps(batched.setGameState, deltas.slice(i, i + 5));

    expect(batched.calls()).toBe(Math.ceil(deltas.length / 5));
    expect(oneHz.calls()).toBe(deltas.length);
    expect(batched.current()).toEqual(oneHz.current());

    const rolls = { rollHype: 0.5, rollOrganic: 0.5 };
    const a = finalizeLiveStream(oneHz.current(), oneHz.setGameState, rolls, 5);
    const b = finalizeLiveStream(batched.current(), batched.setGameState, rolls, 5);
    expect(a.success).toBe(true);
    expect(b.earnings).toBe(a.earnings);
    expect(b.outcome).toEqual(a.outcome);
    expect(batched.current().stats.money).toBe(oneHz.current().stats.money);
  });

  it('the per-step update is pure (StrictMode double-invoke gives one answer)', () => {
    const s = liveState();
    expect(applyLiveSteps(s, [1, 1, 1])).toEqual(applyLiveSteps(s, [1, 1, 1]));
  });
});

describe('the streaming screen commits at a coarse cadence', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
  });
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function mount() {
    const seen = { seed: null as GameState | null, latest: null as GameState | null, streamCommits: 0 };
    let lastStream: unknown = null;
    function Harness() {
      const { gameState, setGameState } = useGame();
      const seeded = React.useRef(false);
      useEffect(() => {
        if (seeded.current) return;
        seeded.current = true;
        setGameState((prev) => {
          const live = liveState(70);
          const ch = live.gamingStreaming;
          const stream = ch?.currentStream;
          return {
            ...prev,
            stats: live.stats,
            // Stamped now (fake clock), so the first tick measures from here.
            gamingStreaming: ch && stream ? { ...ch, currentStream: { ...stream, startedAtMs: Date.now() } } : ch,
          };
        });
      }, [setGameState]);
      const stream = gameState.gamingStreaming?.currentStream ?? null;
      if (stream?.live && !seen.seed) seen.seed = gameState;
      if (seen.seed && stream !== lastStream) seen.streamCommits += 1;
      lastStream = stream;
      seen.latest = gameState;
      return seen.seed ? <GamingStreamingApp onBack={() => {}} /> : null;
    }
    const r = renderWithProviders(<Harness />);
    act(() => {});
    return { seen, r };
  }

  it('30s live makes at most 6 commits and lands exactly where 30 one-second ticks land', () => {
    const { seen, r } = mount();
    const before = seen.streamCommits; // the seed commit itself
    for (let i = 0; i < 30; i++) act(() => { jest.advanceTimersByTime(1000); });
    expect(seen.streamCommits - before).toBeLessThanOrEqual(6);

    const seed = seen.seed as GameState;
    const expected = applyLiveSteps(seed, Array.from({ length: 30 }, () => 1));
    expect(seen.latest?.gamingStreaming?.currentStream).toEqual(expected.gamingStreaming?.currentStream);
    expect(seen.latest?.stats.energy).toBeCloseTo(expected.stats.energy, 9);
    r.unmount();
  });

  it('Stop pays for the seconds that were not committed yet', () => {
    const { seen, r } = mount();
    for (let i = 0; i < 7; i++) act(() => { jest.advanceTimersByTime(1000); });
    // 7 ticks: 5 committed, 2 still pending when Stop is pressed.
    expect(seen.latest?.gamingStreaming?.currentStream?.elapsedSeconds).toBeCloseTo(5, 9);

    const seed = seen.seed as GameState;
    const projected = applyLiveSteps(seed, Array.from({ length: 7 }, () => 1));
    const ref = createSetGameStateStub(projected);
    const expected = finalizeLiveStream(projected, ref.setGameState, { rollHype: 0.5, rollOrganic: 0.5 }, seed.weeksLived);

    const stop = r.renderer.root.findAll(
      (n) => n.props.accessibilityLabel === 'Stop stream' && typeof n.props.onPress === 'function'
    )[0];
    act(() => { stop.props.onPress(); });

    const ch = seen.latest?.gamingStreaming;
    expect(ch?.currentStream).toBeNull();
    expect(ch?.streamHistory[0]?.earnings).toBe(expected.earnings);
    expect(seen.latest?.stats.money).toBe(ref.current().stats.money);
    expect(seen.latest?.stats.energy).toBeCloseTo(projected.stats.energy, 9);
    r.unmount();
  });
});
