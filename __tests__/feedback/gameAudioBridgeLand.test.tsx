/**
 * Stage 5: the week sound plays when the numbers land (SYSTEM 3.8 step 6),
 * duration.reveal after the commit, once, and at once under Reduce Motion.
 */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { duration } from '@/lib/config/motion';

let mockState = { settings: { soundEnabled: true }, weeksLived: 10, lineageId: 'l', generationNumber: 1 };
let mockReduced = false;
const mockPlay = jest.fn(() => Promise.resolve());

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (sel: (s: unknown) => unknown) => sel(mockState),
  shallowEqual: () => false,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReduced }));
jest.mock('@/utils/soundManager', () => ({
  soundManager: {
    playSound: (...a: unknown[]) => mockPlay(...(a as [])),
    setEnabled: jest.fn(),
    initialize: jest.fn(() => Promise.resolve()),
  },
}));

// eslint-disable-next-line import/first
import GameAudioBridge from '@/components/feedback/GameAudioBridge';

beforeEach(() => {
  jest.useFakeTimers();
  mockPlay.mockClear();
  mockReduced = false;
  mockState = { settings: { soundEnabled: true }, weeksLived: 10, lineageId: 'l', generationNumber: 1 };
});
afterEach(() => jest.useRealTimers());

function advanceWeek(r: ReturnType<typeof create>) {
  mockState = { ...mockState, weeksLived: mockState.weeksLived + 1 };
  act(() => r.update(<GameAudioBridge />));
}

it('plays the week sound at land, not at commit', () => {
  let r!: ReturnType<typeof create>;
  act(() => { r = create(<GameAudioBridge />); });
  advanceWeek(r);
  expect(mockPlay).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(duration.reveal - 1); });
  expect(mockPlay).not.toHaveBeenCalled();
  act(() => { jest.advanceTimersByTime(1); });
  expect(mockPlay).toHaveBeenCalledTimes(1);
  expect(mockPlay).toHaveBeenCalledWith('week');
});

it('plays at once under Reduce Motion', () => {
  mockReduced = true;
  let r!: ReturnType<typeof create>;
  act(() => { r = create(<GameAudioBridge />); });
  advanceWeek(r);
  expect(mockPlay).toHaveBeenCalledTimes(1);
});

it('a quick second week replaces the pending sound instead of stacking', () => {
  let r!: ReturnType<typeof create>;
  act(() => { r = create(<GameAudioBridge />); });
  advanceWeek(r);
  act(() => { jest.advanceTimersByTime(100); });
  advanceWeek(r);
  act(() => { jest.advanceTimersByTime(duration.reveal); });
  expect(mockPlay).toHaveBeenCalledTimes(1);
});

it('unmounting cancels a pending sound, and a non-consecutive jump plays nothing', () => {
  let r!: ReturnType<typeof create>;
  act(() => { r = create(<GameAudioBridge />); });
  advanceWeek(r);
  act(() => r.unmount());
  act(() => { jest.advanceTimersByTime(duration.reveal * 2); });
  expect(mockPlay).not.toHaveBeenCalled();

  act(() => { r = create(<GameAudioBridge />); });
  mockState = { ...mockState, weeksLived: mockState.weeksLived + 5 };
  act(() => r.update(<GameAudioBridge />));
  act(() => { jest.advanceTimersByTime(duration.reveal); });
  expect(mockPlay).not.toHaveBeenCalled();
});
