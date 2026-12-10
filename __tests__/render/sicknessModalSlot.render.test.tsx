/**
 * Review B1 (immersive Stage 0): the sickness sheet joined the interruption
 * queue, and on a fresh mount the slot is granted one effect AFTER the first
 * render. The first render's hide branch used to start a fade-out of a sheet
 * that was never shown, set the processing guard, and swallow the grant: the
 * sheet stayed invisible while it held the slot, blocking every other surface
 * until the next week. These mount the REAL SicknessModal under the real
 * InterruptionProvider and assert the sheet actually appears.
 */
import React from 'react';
import { Animated, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import SicknessModal from '@/components/SicknessModal';
import {
  InterruptionProvider,
  useInterruptionSlot,
  INTERRUPTION_PRIORITY,
  HANDOFF_SETTLE_MS,
} from '@/contexts/InterruptionContext';

let mockGameState: Record<string, unknown>;
const mockDismiss = jest.fn();

jest.mock('@/contexts/game', () => ({
  useGame: () => ({ gameState: mockGameState, dismissSicknessModal: mockDismiss }),
  useItemActions: () => ({ performHealthActivity: jest.fn() }),
}));

// AlertHost reads the theme through the game store; the sheet's own content is
// what is under test here, so the confirm-dialog host is stubbed out.
jest.mock('@/components/ui/AlertHost', () => () => null);

function Blocker({ wants }: { wants: boolean }) {
  const granted = useInterruptionSlot('test:death', INTERRUPTION_PRIORITY.DEATH, wants);
  return granted ? <Text>BLOCKER</Text> : null;
}

const SHEET_MARKER = 'Flu';

function tree(r: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(r.toJSON());
}

function runAnimations() {
  act(() => {
    jest.advanceTimersByTime(HANDOFF_SETTLE_MS + 1000);
  });
}

describe('SicknessModal under the interruption queue', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // jest.setup's Animated.timing finishes synchronously, which hides the bug:
    // on a device the fade-out takes its duration, and that window is where the
    // grant used to be swallowed. Finish each animation after its duration.
    jest.spyOn(Animated, 'timing').mockImplementation(((_v: unknown, cfg: { duration?: number }) => ({
      start: (cb?: (r: { finished: boolean }) => void) => {
        setTimeout(() => cb?.({ finished: true }), cfg?.duration ?? 0);
      },
      stop: jest.fn(),
      reset: jest.fn(),
    })) as unknown as typeof Animated.timing);
    mockGameState = {
      week: 3,
      showSicknessModal: true,
      diseases: [{ id: 'flu', name: SHEET_MARKER, severity: 'mild', effects: {}, curable: true }],
      settings: { darkMode: true, hapticFeedback: false },
      stats: { money: 5000, health: 60, happiness: 60, energy: 60, fitness: 20, reputation: 0 },
    };
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('shows the sheet when the badge is tapped with nothing else queued', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <InterruptionProvider>
          <SicknessModal />
        </InterruptionProvider>
      );
    });
    runAnimations();
    expect(tree(r)).toContain(SHEET_MARKER);
    act(() => r.unmount());
  });

  it('shows the sheet once a higher-priority surface hands the slot over', () => {
    const ui = (blocking: boolean) => (
      <InterruptionProvider>
        <Blocker wants={blocking} />
        <SicknessModal />
      </InterruptionProvider>
    );
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(ui(true));
    });
    runAnimations();
    expect(tree(r)).toContain('BLOCKER');
    expect(tree(r)).not.toContain(SHEET_MARKER);

    act(() => r.update(ui(false)));
    runAnimations();
    expect(tree(r)).not.toContain('BLOCKER');
    expect(tree(r)).toContain(SHEET_MARKER);
    act(() => r.unmount());
  });
});
