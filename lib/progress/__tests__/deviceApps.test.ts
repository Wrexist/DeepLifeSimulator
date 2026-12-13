import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { DEVICE_FEATURED_APPS, deviceAppsLine } from '@/lib/progress/deviceApps';
import { FEATURE_UNLOCKS, isFeatureUnlocked } from '@/lib/progress/featureUnlocks';

// Swarm 3 TXT-1: the purchase dialog reads lock state from the registry.
describe('deviceAppsLine', () => {
  const fresh = () => createTestGameState({ completedChapters: [], lifeStartWeek: 0, weeksLived: 0 });

  it('every featured app is a registered feature', () => {
    const ids = new Set(FEATURE_UNLOCKS.map(f => f.id));
    for (const apps of Object.values(DEVICE_FEATURED_APPS)) {
      for (const app of apps) expect(ids.has(app.feature)).toBe(true);
    }
  });

  it('a fresh first life is told which apps wait on which chapter', () => {
    const state = fresh();
    expect(deviceAppsLine(state, 'smartphone')).toBe(
      'This opens DeepMail now. Bank opens when you finish Chapter 1: Fresh Start. '
      + 'Spark and Pulse open when you finish Chapter 2: Settling In.',
    );
    expect(deviceAppsLine(state, 'computer')).toBe(
      'Real Estate opens when you finish Chapter 2: Settling In. '
      + 'Crypto opens when you finish Chapter 3: On the Rise. '
      + 'YouVideo opens when you finish Chapter 4: Building an Empire.',
    );
  });

  it('never calls a locked app open', () => {
    const state = fresh();
    for (const device of ['smartphone', 'computer'] as const) {
      const line = deviceAppsLine(state, device);
      const opensNow = /This opens (.*) now\./.exec(line)?.[1] ?? '';
      for (const app of DEVICE_FEATURED_APPS[device]) {
        if (opensNow.includes(app.name)) expect(isFeatureUnlocked(state, app.feature)).toBe(true);
      }
    }
  });

  it('a veteran save gets the plain list', () => {
    const state = createTestGameState({ prestige: { ...createTestGameState().prestige, totalPrestiges: 1 } });
    expect(deviceAppsLine(state, 'smartphone')).toBe('This opens the phone apps: DeepMail, Bank, Spark and Pulse.');
    expect(deviceAppsLine(state, 'computer')).toBe('This opens the computer apps: Real Estate, Crypto and YouVideo.');
  });
});
