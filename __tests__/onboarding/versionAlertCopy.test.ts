/**
 * UX-9: the "Version Incompatible" alert put the validator's internal text in
 * front of the player ("Save version 1 is too old (minimum supported: 2)…")
 * and told every case to update the game, which cannot fix an old or
 * unreadable save.
 */
import { versionAlertCopy } from '@/app/(onboarding)/MainMenu';
import { CURRENT_STATE_VERSION, SAVE_FROM_FUTURE_MESSAGE } from '@/utils/saveMigrations';

describe('versionAlertCopy', () => {
  it('tells a save from a newer build to update', () => {
    const copy = versionAlertCopy(CURRENT_STATE_VERSION + 1);
    expect(copy.message).toBe(SAVE_FROM_FUTURE_MESSAGE);
  });

  it.each([[1], [undefined], ['12'], [Number.NaN]])('gives no update advice and no schema numbers for %p', (version) => {
    const copy = versionAlertCopy(version);
    const text = `${copy.title} ${copy.message}`;
    expect(text).not.toMatch(/update/i);
    expect(text).not.toMatch(/version \d+/i);
    expect(text).not.toMatch(/minimum supported|Missing or invalid/i);
    expect(copy.message).toMatch(/Restore/);
  });
});
