import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import type { ChildInfo, GameState } from '@/contexts/game/types';

/**
 * SAVE-4: a heir transition that fails must not revive the dead character.
 *
 * `startNewLifeFromLegacy` swallowed every error inside its updater and
 * returned the dead parent; the death screen then cleared `showDeathPopup` and
 * `deathReason` on that same parent in a second updater and saved it. The
 * transition and the clear are one state change now, and the caller is told.
 */
jest.mock('@/lib/prestige/prestigeExecution', () => {
  const actual = jest.requireActual('@/lib/prestige/prestigeExecution');
  return {
    ...actual,
    continueAsChild: jest.fn(actual.continueAsChild),
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prestigeExecution = require('@/lib/prestige/prestigeExecution') as { continueAsChild: jest.Mock };

const heir: ChildInfo = {
  id: 'heir-1',
  name: 'Heir',
  type: 'child',
  relationshipScore: 70,
  personality: 'Calm',
  gender: 'male',
  age: 20,
};

type Ctx = ReturnType<typeof useGame>;
let ctx: Ctx | null = null;

function Probe() {
  const game = useGame();
  ctx = game;
  const { setGameState } = game;
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      stats: { ...prev.stats, health: 0, money: 500_000 },
      family: { ...prev.family, children: [heir] },
    }));
  }, [setGameState]);
  return null;
}

function current(): GameState {
  if (!ctx) throw new Error('probe not mounted');
  return ctx.gameState;
}

describe('SAVE-4 - a failed heir transition keeps the death', () => {
  afterEach(() => {
    prestigeExecution.continueAsChild.mockReset();
    const actual = jest.requireActual('@/lib/prestige/prestigeExecution');
    prestigeExecution.continueAsChild.mockImplementation(actual.continueAsChild);
  });

  it('a throwing transition reports failure and leaves the dead life untouched', async () => {
    const { unmount } = renderWithProviders(<Probe />);
    act(() => {});
    expect(current().showDeathPopup).toBe(true);

    prestigeExecution.continueAsChild.mockImplementation(() => {
      throw new Error('malformed family tree');
    });
    let started: Promise<boolean> = Promise.resolve(true);
    act(() => {
      started = ctx!.startNewLifeFromLegacy('heir-1', { mindsetId: 'frugal' });
    });

    await expect(started).resolves.toBe(false);
    expect(current().showDeathPopup).toBe(true);
    expect(current().deathReason).toBe('health');
    expect(current().stats.health).toBe(0);
    unmount();
  });

  it('a missing child reports failure', async () => {
    const { unmount } = renderWithProviders(<Probe />);
    act(() => {});
    let started: Promise<boolean> = Promise.resolve(true);
    act(() => {
      started = ctx!.startNewLifeFromLegacy('nobody');
    });
    await expect(started).resolves.toBe(false);
    expect(current().showDeathPopup).toBe(true);
    unmount();
  });

  it('a successful transition clears the death and applies the mindset in the same commit', async () => {
    const { unmount } = renderWithProviders(<Probe />);
    act(() => {});
    const before = current();
    let started: Promise<boolean> = Promise.resolve(false);
    act(() => {
      started = ctx!.startNewLifeFromLegacy('heir-1', { mindsetId: 'frugal' });
    });
    await expect(started).resolves.toBe(true);
    const after = current();
    expect(after).not.toBe(before);
    expect(after.showDeathPopup).toBe(false);
    expect(after.deathReason).toBeUndefined();
    expect(after.mindset?.activeTraitId).toBe('frugal');
    expect(after.generationNumber).toBe((before.generationNumber || 1) + 1);
    unmount();
  });

  it('a rebuild that fails against a newer state reports failure (review N4)', async () => {
    const { unmount } = renderWithProviders(<Probe />);
    act(() => {});
    let started: Promise<boolean> = Promise.resolve(true);
    act(() => {
      // An update queued before the transition and not yet committed: the
      // snapshot still holds the heir, the state the update applies to does not.
      ctx!.setGameState((prev) => ({ ...prev, family: { ...prev.family, children: [] } }));
      started = ctx!.startNewLifeFromLegacy('heir-1', { mindsetId: 'frugal' });
    });
    await expect(started).resolves.toBe(false);
    expect(current().showDeathPopup).toBe(true);
    expect(current().deathReason).toBe('health');
    unmount();
  });

  it('the death screen only saves after a successful transition', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('fs') as typeof import('fs');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const path = require('path') as typeof import('path');
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'DeathPopup.tsx'), 'utf8');
    const start = src.indexOf('const handleContinueLegacy');
    const body = src.slice(start, src.indexOf('const handleReviveWithPack', start));
    // Awaited: the outcome is only known once the update has been applied.
    expect(body).toMatch(/started = await startNewLifeFromLegacy\(/);
    expect(body.indexOf('if (!started)')).toBeLessThan(body.indexOf('saveGame(true)'));
    // The handler no longer clears the death itself.
    expect(body).not.toMatch(/showDeathPopup: false/);
  });
});
