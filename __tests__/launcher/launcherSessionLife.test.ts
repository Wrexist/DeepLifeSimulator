/**
 * The launcher's session memory belongs to one life (Stage 7D review S1):
 * loading another save or starting the next generation must not make every
 * app "install" at once.
 */
import { noteLockedApps, resetLauncherSession, takeNewlyUnlocked } from '@/components/launcher/launcherSession';

beforeEach(() => resetLauncherSession());

describe('launcherSession, per life', () => {
  it('an app seen locked in this life installs once when it opens', () => {
    noteLockedApps(['stocks', 'pet'], 'L:1');
    expect(takeNewlyUnlocked(['stocks'], 'L:1')).toEqual(['stocks']);
    expect(takeNewlyUnlocked(['stocks'], 'L:1')).toEqual([]);
  });

  it('a different life (another save, the next generation) starts with no record', () => {
    noteLockedApps(['stocks', 'pet', 'bank'], 'fresh:1');
    // Loading an advanced save where all three are open: nothing installs.
    expect(takeNewlyUnlocked(['stocks', 'pet', 'bank'], 'late:3')).toEqual([]);
    // Prestige to the next generation of the same lineage: same rule.
    noteLockedApps(['pet'], 'late:3');
    expect(takeNewlyUnlocked(['pet'], 'late:4')).toEqual([]);
  });
});
