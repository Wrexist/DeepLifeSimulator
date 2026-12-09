import fs from 'fs';
import path from 'path';
import React, { useEffect, useState } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import ErrorBoundary from '@/components/ErrorBoundary';
import DeathFallback from '@/components/DeathFallback';
import type { GameState } from '@/contexts/game/types';

/**
 * TICK-2: a DeathPopup render error used to clear `showDeathPopup` - the tick's
 * only death gate - so the character kept living for free. The death boundary
 * now keeps the flag and shows the eager DeathFallback.
 */
const LAYOUT = fs.readFileSync(path.join(__dirname, '..', '..', 'app', '_layout.tsx'), 'utf8');

function Boom(): React.ReactElement {
  throw new Error('heir maths exploded');
}

let latest: GameState | null = null;
function SeedDeath() {
  const { setGameState, gameState } = useGame();
  latest = gameState;
  useEffect(() => {
    setGameState((prev) => ({ ...prev, showDeathPopup: true, deathReason: 'health' }));
  }, [setGameState]);
  return null;
}

/** The layout's wiring, with the real DeathPopup swapped for one that throws. */
function DeathSlot() {
  const [key, setKey] = useState(0);
  const fallback = <DeathFallback onRetry={() => setKey((k) => k + 1)} />;
  return (
    <ErrorBoundary key={key} fallback={fallback} onError={() => {}}>
      <Boom />
    </ErrorBoundary>
  );
}

describe('TICK-2 - a death screen that fails to render keeps the death', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  afterAll(() => spy.mockRestore());

  it('the layout does not dismiss the death popup on error and renders the fallback', () => {
    const block = LAYOUT.slice(LAYOUT.indexOf('{showDeathPopup && ('), LAYOUT.indexOf('<DeathPopup />'));
    expect(block).not.toMatch(/dismissPopupOnError\('showDeathPopup'\)/);
    expect(block).toMatch(/fallback=\{deathFallback\}/);
    expect(LAYOUT).toMatch(/import DeathFallback from '@\/components\/DeathFallback'/);
    expect(LAYOUT).not.toMatch(/dismissPopupOnError\('showDeathPopup'\)/);
  });

  it('shows the fallback and leaves showDeathPopup set', async () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathSlot />
      </>,
    );
    await act(async () => {});
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain('Your life has ended');
    expect(json).toContain('Start New Life');
    expect(json).toContain('Main Menu');
    expect(latest?.showDeathPopup).toBe(true);
    expect(latest?.deathReason).toBe('health');
    unmount();
  });
});
