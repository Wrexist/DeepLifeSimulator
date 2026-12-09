/**
 * VIS-25: the weekly "Happiness Warning" toast and Home's inline tip showed at
 * the same time, with different copy and different advice. Home's tip owns the
 * warning (it names the free fix and routes to it); the toast stands down for
 * a vital while that tip is ON SCREEN, and comes back once the player has
 * dismissed it.
 *
 * Review N5: the stand-down used to re-derive Home's ladder from state alone,
 * so a player on Work or in an app (the HUD advances the week from every tab)
 * got neither the toast nor the tip. It now follows what Home's tip host
 * reports while it is the focused screen, and `utils/` no longer imports the
 * component module to find out.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { smartNotificationSystem, type NotificationContext } from '@/utils/smartNotifications';
import { __resetTipDismissalCacheForTests, useContextualTip } from '@/components/ContextualTip';
import { pickContextualTip, setHomeTipVitalOnScreen, tipVital } from '@/lib/goals/vitalAlerts';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const PREFS = {
  showTips: true,
  showMilestones: true,
  showWarnings: true,
  showSuggestions: true,
  notificationFrequency: 'medium' as const,
};

const ctx = (gameState: GameState): NotificationContext => ({
  gameState,
  timeOfDay: 'morning',
  dayOfWeek: 3,
  season: 'spring',
  recentActions: [],
  userPreferences: PREFS,
});

const ids = (s: GameState) => smartNotificationSystem.evaluateNotifications(ctx(s)).map((n) => n.id);

const base = createTestGameState();
const sad = createTestGameState({
  stats: { ...base.stats, health: 90, happiness: 10, energy: 90, money: 5_000 },
  shownNotificationIds: [],
});

/** Mount Home's tip hook (the dismissal record loads, as on Home) and keep it mounted. */
async function mountHomeTip(state: GameState) {
  const Probe = () => {
    useContextualTip(state);
    return null;
  };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    r = TestRenderer.create(<Probe />);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  return r;
}

beforeEach(() => {
  smartNotificationSystem.clearHistory();
  __resetTipDismissalCacheForTests();
  setHomeTipVitalOnScreen(null);
  jest.mocked(useIsFocused).mockReturnValue(true);
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => null);
});

describe('vital warnings defer to the Home tip only while it is on screen', () => {
  it('the ladder picks the happiness tip for this state (the premise)', () => {
    const pick = pickContextualTip({
      health: 90, happiness: 10, energy: 90, money: 5_000, homeless: false, promotionReady: false,
    });
    expect(tipVital(pick?.type)).toBe('happiness');
  });

  it('no happiness toast while Home is focused and showing the happiness tip', async () => {
    const r = await mountHomeTip(sad);
    expect(ids(sad)).not.toContain('low_happiness_warning');
    act(() => r.unmount());
    // Leaving Home (unmount) hands the warning back to the toast.
    expect(ids(sad)).toContain('low_happiness_warning');
  });

  it('the toast fires when Home is mounted but another screen is focused', async () => {
    jest.mocked(useIsFocused).mockReturnValue(false);
    const r = await mountHomeTip(sad);
    expect(ids(sad)).toContain('low_happiness_warning');
    act(() => r.unmount());
  });

  it('the toast fires when Home has never been mounted', () => {
    expect(ids(sad)).toContain('low_happiness_warning');
  });

  it('the toast returns once the tip has been dismissed for this life', async () => {
    const lifeKey = `${sad.lineageId}:${sad.generationNumber}`;
    const stored = JSON.stringify({ [lifeKey]: { low_happiness: sad.weeksLived } });
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) =>
      k === 'contextual_tip_dismissals_v1' ? stored : null,
    );
    const r = await mountHomeTip(sad);
    expect(ids(sad)).toContain('low_happiness_warning');
    act(() => r.unmount());
  });

  it('utils/smartNotifications does not import a component module', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'smartNotifications.ts'), 'utf8');
    expect(src).not.toMatch(/from ['"]@\/components\//);
  });
});
