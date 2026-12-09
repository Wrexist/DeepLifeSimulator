/**
 * SOC-9: the dead `proposeToPartner` context API is gone.
 *
 * No UI called it (proposals go through `DatingActions.proposeMarriage`, the
 * ring flow), but it was still exported: a flat $5,000, no ring, milestone or
 * Pulse post, always "accepted", and "She's said YES!" whatever the partner's
 * gender - even when its own updater had rejected the proposal. A second,
 * wrong proposal path is a bug waiting for a caller.
 */

/* eslint-disable import/first -- jest.mock goes above the imports, matching the stress suites. */

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';

const { act } = TestRenderer;
const h = React.createElement;

let actions: ReturnType<typeof useGameActions> | null = null;

function ProbeComponent() {
  actions = useGameActions();
  return null;
}

describe('SOC-9: the game actions context does not expose proposeToPartner', () => {
  jest.setTimeout(60000);

  it('only the ring flow can propose', () => {
    let root: { unmount: () => void } | undefined;
    act(() => {
      root = TestRenderer.create(
        h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent))),
      );
    });
    try {
      expect(actions).not.toBeNull();
      expect('proposeToPartner' in (actions as object)).toBe(false);
      // The neighbouring relationship actions are still there.
      expect(typeof actions!.breakUpWithPartner).toBe('function');
      expect(typeof actions!.moveInTogether).toBe('function');
    } finally {
      act(() => root?.unmount());
    }
  });
});
