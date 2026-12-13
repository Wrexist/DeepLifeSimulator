/**
 * WLP-13: Restart Game's confirm read "No / Yes" for an irreversible action, and
 * `confirmRestart` had no in-flight guard, so a double tap ran the stash, the
 * backup snapshot and the slot delete twice.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createTestGameState } from '../helpers/createTestGameState';

const mockSetGameState = jest.fn();
const mockPush = jest.fn();
let resolveStash: (() => void) | null = null;
const mockStash = jest.fn(
  () =>
    new Promise<void>((resolve) => {
      resolveStash = resolve;
    }),
);
const mockDeleteSaveSlot = jest.fn(async () => undefined);

jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({
    gameState: createTestGameState(),
    setGameState: mockSetGameState,
    currentSlot: 1,
  }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/hooks/useTranslation', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock('@/utils/newLifeCarryOver', () => ({ stashNewLifeCarryOver: () => mockStash() }));
jest.mock('@/utils/saveValidation', () => ({ deleteSaveSlot: () => mockDeleteSaveSlot() }));
jest.mock('@/utils/saveBackup', () => ({ snapshotOutgoingSave: async () => undefined }));
jest.mock('@/utils/saveSlotMeta', () => ({ deleteSaveSlotMeta: async () => undefined }));
jest.mock('@/utils/safeStorage', () => ({ safeRemoveItem: async () => undefined }));
jest.mock('@/utils/autosaveSuspension', () => ({ suspendLifeAutosave: jest.fn() }));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const DangerZone = require('@/components/settings/DangerZone').default;

type Node = TestRenderer.ReactTestInstance;
const textOf = (n: Node): string =>
  n.findAll((x) => typeof x.props?.children === 'string').map((x) => x.props.children as string).join('');

describe('Restart Game confirm', () => {
  let r: TestRenderer.ReactTestRenderer;
  beforeEach(() => {
    jest.clearAllMocks();
    resolveStash = null;
    act(() => {
      r = TestRenderer.create(<DangerZone onModalClose={() => undefined} />);
    });
  });
  afterEach(() => act(() => r.unmount()));

  const button = (id: string) =>
    r.root.findAll((n) => n.props?.testID === id && typeof n.props?.onPress === 'function')[0];

  it('the buttons say what they do', () => {
    expect(textOf(button('restart-cancel'))).toBe('Cancel');
    expect(textOf(button('restart-confirm'))).toBe('Restart and delete this life');
  });

  it('a double tap restarts once', async () => {
    const confirm = button('restart-confirm');
    await act(async () => {
      confirm.props.onPress();
      confirm.props.onPress();
    });
    expect(mockSetGameState).toHaveBeenCalledTimes(1);
    expect(mockStash).toHaveBeenCalledTimes(1);
    // The button is disabled while the restart runs.
    expect(button('restart-confirm').props.disabled).toBe(true);
    await act(async () => {
      resolveStash?.();
      await Promise.resolve();
    });
    // A third tap after the first finished still does not run it again.
    await act(async () => {
      button('restart-confirm').props.onPress();
    });
    expect(mockStash).toHaveBeenCalledTimes(1);
  });
});
