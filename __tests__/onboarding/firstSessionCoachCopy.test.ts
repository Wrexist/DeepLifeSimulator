/**
 * UX-11: the coach's 'pending' card promised "you can apply again right away",
 * but an entry-tier opening can rotate off the board in the week it rejects
 * the player (lib/careers/applicationOdds.ts), so the retry is not guaranteed.
 */
import fs from 'fs';
import path from 'path';

const SRC = fs.readFileSync(path.join(__dirname, '../../components/FirstSessionCoach.tsx'), 'utf8');

describe('first-session coach pending copy', () => {
  it('does not promise an immediate retry', () => {
    const pending = SRC.slice(SRC.indexOf('pending: {'), SRC.indexOf('advance: {'));
    expect(pending).toContain('Application under review');
    expect(pending).not.toMatch(/apply again right away/);
    expect(pending).toContain('try again or pick another job');
  });
});
