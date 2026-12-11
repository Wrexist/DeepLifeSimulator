/**
 * `cue()` with the REAL device modules: the player's settings reach it through
 * `utils/haptics.ts`'s flag (save load + settings toggle) and `soundManager`'s
 * enabled flag (GameAudioBridge), with no game state read by the runner.
 */
import { setHapticsEnabled } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';
import { cue, resetCueHistory } from '@/utils/cue';
import * as ExpoHaptics from 'expo-haptics';
import { createAudioPlayer } from 'expo-audio';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  createAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    remove: jest.fn(),
    seekTo: jest.fn().mockResolvedValue(undefined),
    volume: 0,
  })),
}));

const mockImpact = jest.mocked(ExpoHaptics.impactAsync);
const mockNotify = jest.mocked(ExpoHaptics.notificationAsync);
/** Every player the sound manager created; created once, kept across tests. */
const players = () => jest.mocked(createAudioPlayer).mock.results.map((r) => r.value as { play: jest.Mock });

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const plays = () => players().reduce((n, p) => n + p.play.mock.calls.length, 0);

beforeEach(() => {
  resetCueHistory();
  // Haptic mocks only: the audio players are created once (the manager
  // initializes once) and their play counts are read as deltas below.
  mockImpact.mockClear();
  mockNotify.mockClear();
});
afterAll(() => {
  setHapticsEnabled(true);
  soundManager.setEnabled(false);
});

it('fires the success haptic and plays a sound when both settings are on', async () => {
  setHapticsEnabled(true);
  soundManager.setEnabled(true);
  const before = plays();
  cue('moneyIn', { now: 0 });
  await flush();
  await flush();
  expect(mockNotify).toHaveBeenCalledWith('success');
  expect(players().length).toBeGreaterThan(0);
  expect(plays() - before).toBe(1);
});

it('the haptics setting off suppresses the haptic (the module flag)', async () => {
  setHapticsEnabled(false);
  soundManager.setEnabled(true);
  cue('purchase', { now: 10_000 });
  await flush();
  expect(mockNotify).not.toHaveBeenCalled();
  expect(mockImpact).not.toHaveBeenCalled();
});

it('the sound setting off suppresses the sound (the manager flag)', async () => {
  setHapticsEnabled(true);
  soundManager.setEnabled(false);
  const before = plays();
  cue('levelUp', { now: 20_000 });
  await flush();
  await flush();
  expect(players().length).toBeGreaterThan(0);
  expect(plays() - before).toBe(0);
  expect(mockNotify).toHaveBeenCalledWith('success');
});

it('the sound manager does not mute a sound after the device clock is rewound (Stage 4 review)', async () => {
  // soundManager's 120 ms per-sound limit compares Date.now() stamps: a negative
  // gap (clock set back) used to read as "too soon" and drop the sound.
  setHapticsEnabled(true);
  soundManager.setEnabled(true);
  const spy = jest.spyOn(Date, 'now');
  try {
    spy.mockReturnValue(5_000_000);
    const before = plays();
    await soundManager.playSound('money');
    await flush();
    spy.mockReturnValue(5_000_000 - 3_600_000);
    await soundManager.playSound('money');
    await flush();
    expect(plays() - before).toBe(2);
  } finally {
    spy.mockRestore();
  }
});
