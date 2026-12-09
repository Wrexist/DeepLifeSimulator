/**
 * VIS-25: the weekly "Happiness Warning" toast and Home's inline tip showed at
 * the same time, with different copy and different advice. Home's tip owns the
 * warning (it names the free fix and routes to it); the toast stands down for
 * a vital while that tip is showing, and comes back once the player has
 * dismissed it.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { smartNotificationSystem, type NotificationContext } from '@/utils/smartNotifications';
import {
  __resetTipDismissalCacheForTests,
  isVitalTipShowing,
  useContextualTip,
} from '@/components/ContextualTip';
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

/** Mount the hook once so the per-life dismissal record loads, as Home does. */
async function loadDismissalsLikeHome(state: GameState) {
  const Probe = () => {
    useContextualTip(state);
    return null;
  };
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    r = TestRenderer.create(<Probe />);
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  act(() => r.unmount());
}

beforeEach(() => {
  smartNotificationSystem.clearHistory();
  __resetTipDismissalCacheForTests();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async () => null);
});

describe('vital warnings defer to the Home tip', () => {
  it('no happiness toast while the happiness tip is showing', () => {
    expect(isVitalTipShowing('happiness', sad)).toBe(true);
    expect(ids(sad)).not.toContain('low_happiness_warning');
  });

  it('the toast returns once the tip has been dismissed for this life', async () => {
    const lifeKey = `${sad.lineageId}:${sad.generationNumber}`;
    const stored = JSON.stringify({ [lifeKey]: { low_happiness: sad.weeksLived } });
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) =>
      k === 'contextual_tip_dismissals_v1' ? stored : null,
    );
    await loadDismissalsLikeHome(sad);
    expect(isVitalTipShowing('happiness', sad)).toBe(false);
    expect(ids(sad)).toContain('low_happiness_warning');
  });
});
