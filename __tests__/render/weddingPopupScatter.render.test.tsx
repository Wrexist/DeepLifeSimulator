import React, { useEffect, useState } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import WeddingPopup, { weddingScatter } from '@/components/WeddingPopup';

/**
 * The wedding backdrop (30 sparkles, 20 confetti icons) used to place every
 * icon with `Math.random()` inside render, so any re-render of the popup
 * reshuffled all 50 and the backdrop visibly jumped. The layout is now drawn
 * once from a fixed seed: decoration only, no game state involved.
 */
function Seed({ tick }: { tick: number }) {
  const { setGameState } = useGame();
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showWeddingPopup: true,
      weddingPartnerName: 'Alex Rivera',
      // An unrelated write, so the popup re-renders between snapshots.
      settings: { ...prev.settings, hapticFeedback: tick % 2 === 0 },
    }));
  }, [setGameState, tick]);
  return null;
}

let bump: () => void = () => {};
function Driver() {
  const [tick, setTick] = useState(0);
  bump = () => setTick((t) => t + 1);
  return <Seed tick={tick} />;
}

describe('WeddingPopup backdrop scatter', () => {
  it('is a pure function of its inputs', () => {
    const a = weddingScatter(30, 'sparkles', 375, 667);
    const b = weddingScatter(30, 'sparkles', 375, 667);
    expect(a).toEqual(b);
    expect(a).toHaveLength(30);
    // Distinct salts give distinct layouts, so confetti does not sit on sparkles.
    expect(weddingScatter(30, 'confetti', 375, 667)).not.toEqual(a);
    for (const s of a) {
      expect(s.left).toBeGreaterThanOrEqual(0);
      expect(s.left).toBeLessThan(375);
      expect(s.top).toBeGreaterThanOrEqual(0);
      expect(s.top).toBeLessThan(667);
      expect(s.opacity).toBeGreaterThanOrEqual(0.6);
      expect(s.opacity).toBeLessThanOrEqual(1);
    }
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
