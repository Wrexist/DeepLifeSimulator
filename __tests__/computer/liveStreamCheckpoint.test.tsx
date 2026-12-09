import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { AppState } from 'react-native';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import GamingStreamingApp from '@/components/computer/GamingStreamingApp';
import { LIVE_SAVE_EVERY_TICKS } from '@/contexts/game/actions/ContentActions';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

/**
 * Review N1: while live, the screen holds up to a few measured seconds outside
 * GameState (PERF-6 batching). Those seconds must be committed and saved when
 * the app goes to the background (an OS kill there gets no further JS turn),
 * and the crash checkpoint must stay at ~10 s (it had drifted to ~20 s when it
 * was counted in commits).
 */

const mockSaveCalls: number[] = [];
jest.mock('@/contexts/GameContext', () => {
  const actual = jest.requireActual('@/contexts/GameContext');
  return {
    ...actual,
    useGame: () => {
      const g = actual.useGame();
      return {
        ...g,
        saveGame: (force?: boolean) => {
          mockSaveCalls.push(Date.now());
          return g.saveGame(force);
        },
      };
    },
  };
});

function liveState(): GameState {
  const base = createTestGameState({ stats: { money: 1000, energy: 70 }, weeksLived: 5 });
  return {
    ...base,
    gamingStreaming: {
      ...(base.gamingStreaming ?? ({} as never)),
      followers: 1200,
      currentStream: {
        id: 'live-checkpoint', game: 'RPG Marathon', duration: 0, viewers: 0, earnings: 0,
        followers: 0, subscribers: 0, chatMessages: 0, donations: 0,
        live: true, startedAtMs: Date.now(), elapsedSeconds: 0, uploadedAt: 5,
      },
    },
  };
}

describe('live stream checkpoints (review N1)', () => {
  let appStateListeners: ((s: string) => void)[];
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    mockSaveCalls.length = 0;
    appStateListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((type: string, cb: (s: string) => void) => {
      if (type === 'change') appStateListeners.push(cb);
      return { remove: () => { appStateListeners = appStateListeners.filter((l) => l !== cb); } };
    }) as unknown as typeof AppState.addEventListener);
  });
  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  function mount() {
    const seen = { live: false, latest: null as GameState | null };
    function Harness() {
      const { gameState, setGameState } = useGame();
      const seeded = React.useRef(false);
      useEffect(() => {
        if (seeded.current) return;
        seeded.current = true;
        setGameState((prev) => {
          const live = liveState();
          return { ...prev, stats: live.stats, gamingStreaming: live.gamingStreaming };
        });
      }, [setGameState]);
      if (gameState.gamingStreaming?.currentStream?.live) seen.live = true;
      seen.latest = gameState;
      return seen.live ? <GamingStreamingApp onBack={() => {}} /> : null;
    }
    const r = renderWithProviders(<Harness />);
    act(() => {});
    return { seen, r };
  }

  const elapsed = (s: GameState | null) => s?.gamingStreaming?.currentStream?.elapsedSeconds ?? 0;

  it('commits the pending seconds and saves when the app goes to the background', () => {
    const { seen, r } = mount();
    for (let i = 0; i < 7; i++) act(() => { jest.advanceTimersByTime(1000); });
    // 5 committed, 2 pending (not yet in GameState).
    expect(elapsed(seen.latest)).toBeCloseTo(5, 9);
    const savesBefore = mockSaveCalls.length;
    expect(appStateListeners.length).toBeGreaterThan(0);

    act(() => { appStateListeners.forEach((l) => l('background')); });

    expect(elapsed(seen.latest)).toBeCloseTo(7, 9);
    expect(mockSaveCalls.length).toBe(savesBefore + 1);
    r.unmount();
    expect(appStateListeners.length).toBe(0);
  });

  it('an inactive transition with nothing pending does not save again', () => {
    const { r } = mount();
    for (let i = 0; i < 5; i++) act(() => { jest.advanceTimersByTime(1000); });
    const savesBefore = mockSaveCalls.length;
    act(() => { appStateListeners.forEach((l) => l('inactive')); });
    expect(mockSaveCalls.length).toBe(savesBefore);
    r.unmount();
  });

  it('checkpoints every ~10 s of streaming, counted in ticks', () => {
    expect(LIVE_SAVE_EVERY_TICKS).toBe(10);
    const { seen, r } = mount();
    const savesAtStart = mockSaveCalls.length;
    for (let i = 0; i < 9; i++) act(() => { jest.advanceTimersByTime(1000); });
    expect(mockSaveCalls.length).toBe(savesAtStart);
    act(() => { jest.advanceTimersByTime(1000); });
    // The checkpoint commits everything measured so far before it saves.
    expect(mockSaveCalls.length).toBe(savesAtStart + 1);
    expect(elapsed(seen.latest)).toBeCloseTo(10, 9);
    for (let i = 0; i < 10; i++) act(() => { jest.advanceTimersByTime(1000); });
    expect(mockSaveCalls.length).toBe(savesAtStart + 2);
    r.unmount();
  });
});
