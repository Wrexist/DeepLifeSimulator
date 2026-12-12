import React, { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import * as WeddingModule from '@/components/WeddingPopup';

const WeddingPopup = WeddingModule.default;
const loopMock = Animated.loop as unknown as jest.Mock;

/**
 * The wedding backdrop used to scatter 30 sparkles and 20 party poppers over
 * the screen (first with `Math.random()` in render, so it jumped on every
 * re-render; then from a fixed seed) behind three endless pulse/fade loops.
 * Immersive Stage 8 (S2 M5) removed the whole backdrop: the moment is the
 * couple on the plinth, with one-shot motes at the land. This pins that the
 * scatter and the loops stay gone, and that a re-render does not move a thing.
 */
function Seed({ tick }: { tick: number }) {
  const set = useSetGameState();
  useEffect(() => {
    set((prev) => ({
      ...prev,
      showWeddingPopup: true,
      weddingPartnerName: 'Alex Rivera',
      // An unrelated write, so the popup re-renders between snapshots.
      settings: { ...prev.settings, hapticFeedback: tick % 2 === 0 },
    }));
  }, [set, tick]);
  return null;
}

let bump: () => void = () => {};
function Driver() {
  const [tick, setTick] = useState(0);
  bump = () => setTick((t) => t + 1);
  return <Seed tick={tick} />;
}

describe('WeddingPopup backdrop scatter is gone', () => {
  it('no longer exports a scatter layout', () => {
    expect('weddingScatter' in WeddingModule).toBe(false);
  });

  it('starts no Animated.loop of its own while open', () => {
    loopMock.mockClear();
    const { unmount } = renderWithProviders(
      <>
        <Driver />
        <WeddingPopup />
      </>,
    );
    act(() => {});
    // HeroStage's ambient-gated idle drift is the frame's only loop.
    expect(loopMock.mock.calls.length).toBeLessThanOrEqual(1);
    unmount();
  });

  it('does not move when the popup re-renders', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <Driver />
        <WeddingPopup />
      </>,
    );
    act(() => {});
    const first = JSON.stringify(renderer.toJSON());
    expect(first).toContain('Alex Rivera');

    act(() => bump());
    act(() => {});
    expect(JSON.stringify(renderer.toJSON())).toBe(first);
    unmount();
  });
});
