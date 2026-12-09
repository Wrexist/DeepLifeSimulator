/**
 * PLAY-6 (RestoreBackupSheet half): a restore point printed the ABSOLUTE
 * `weeksLived` ("164 weeks") next to a slot card saying "Weeks 60". It now
 * prints weeks in this life, and only when the backup recorded the baseline.
 */
import { describeRestorePoint } from '@/components/onboarding/RestoreBackupSheet';

const meta = (gameInfo: { characterName: string; age: number; money: number; weeksLived: number }) => ({
  id: 'b',
  slot: 1,
  timestamp: 0,
  size: 0,
  reason: 'manual',
  gameInfo,
});

describe('describeRestorePoint weeks', () => {
  it('shows weeks since the life began when the backup has the baseline', () => {
    const gameInfo = { characterName: 'Penelope Perez', age: 21, money: 100, weeksLived: 164, lifeStartWeek: 104 };
    const text = describeRestorePoint(meta(gameInfo));
    expect(text).toContain('Age 21');
    expect(text).toContain('60 weeks');
    expect(text).not.toContain('164');
  });

  it('omits the absolute counter for an older backup with no baseline', () => {
    const text = describeRestorePoint(meta({ characterName: 'Jason Brooks', age: 18, money: 0, weeksLived: 164 }));
    expect(text).not.toContain('164');
    expect(text).toContain('Jason Brooks');
  });
});
