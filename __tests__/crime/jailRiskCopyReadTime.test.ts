/**
 * Jury D10-L4 (2026-12-09): jail activity `risk` strings are stored by value in
 * every save, so the corrected copy (LIFE-4 escape, LIFE-6 contraband and gang)
 * only reached new lives. An older save still warned that a failed escape
 * "increases wanted level" - the opposite of what happens. The jury chose a
 * read-time fix with no migration: JailScreen reads `risk` from the code
 * catalogue by id and falls back to the stored string.
 */
import fs from 'fs';
import path from 'path';
import { jailActivityRisk } from '@/components/jail/JailScreen';
import { initialGameState } from '@/contexts/game/initialState';

const OLD_ESCAPE = 'Failure adds 3 weeks to your sentence and increases wanted level.';

describe('jail risk copy is read from the code catalogue by id', () => {
  it('an old save carrying the backwards escape warning shows the honest copy', () => {
    const risk = jailActivityRisk({ id: 'escape_attempt', risk: OLD_ESCAPE });
    expect(risk).not.toBe(OLD_ESCAPE);
    // Wanted level is named only alongside success, and the 3 weeks on failure.
    expect(risk).toMatch(/Success makes you a fugitive \(\+5 wanted level\)/);
    expect(risk).toMatch(/Failure adds 3 weeks/);
    expect(risk).not.toMatch(/Failure[^.]*wanted/);
  });

  it('old contraband and gang strings are replaced by what the failure branch does', () => {
    expect(jailActivityRisk({ id: 'contraband_trade', risk: 'Risk of solitary confinement.' })).toMatch(/adds 1 week/);
    expect(jailActivityRisk({ id: 'prison_gang_join', risk: 'If refused, you lose respect.' })).toMatch(/15 happiness/);
  });

  it('every catalogued risk is the one the code ships', () => {
    for (const a of initialGameState.jailActivities) {
      expect(jailActivityRisk({ id: a.id, risk: 'stale' })).toBe(a.risk ?? 'stale');
    }
  });

  it('an id the code no longer knows keeps its stored string', () => {
    expect(jailActivityRisk({ id: 'retired_activity', risk: 'Stored copy.' })).toBe('Stored copy.');
    expect(jailActivityRisk({ id: 'retired_activity' })).toBeUndefined();
  });

  it('the confirm dialog reads the helper, not the stored field', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../components/jail/JailScreen.tsx'), 'utf8');
    expect(src).toMatch(/const riskLine = jailActivityRisk\(activity\)/);
    expect(src).not.toMatch(/\$\{activity\.risk\}/);
  });
});
