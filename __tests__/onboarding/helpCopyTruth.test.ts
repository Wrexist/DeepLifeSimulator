/**
 * UX-3 / UX-6: Help answers must describe the game that shipped.
 *
 * - Rent was quoted as "0.5-2% of property value per week"; the tick pays
 *   `RENT_INCOME_RATE` (0.15%).
 * - The pity timer was "6 weeks"; the engine uses 12 / 16.
 * - The hacking tree was called "Technology"; Hustle and Stocks were described
 *   as computer-only; the app lists left out half the catalogue; a hospital
 *   stay was said to cure ALL curable diseases, critical ones included.
 */
import fs from 'fs';
import path from 'path';
import { helpContent, HELP_MID_GAME_PITY_WEEKS, HELP_MID_GAME_PITY_END_WEEK } from '@/components/HelpModal';
import { APP_CATALOG } from '@/components/launcher/appCatalog';
import { RENT_INCOME_RATE, EARLY_GAME_PITY_THRESHOLD } from '@/lib/config/gameConstants';
import { PITY_THRESHOLD_WEEKLY_EVENTS } from '@/lib/randomness/randomnessConstants';

function answer(question: string): string {
  for (const section of helpContent) {
    const item = section.items.find((i) => i.question === question);
    if (item) return item.answer;
  }
  throw new Error(`No Help item "${question}"`);
}

const ALL_TEXT = helpContent
  .flatMap((s) => s.items.map((i) => `${i.question} ${i.answer}`))
  .join('\n');

describe('Help copy matches the shipped game', () => {
  it('quotes the rent rate the tick pays (UX-3)', () => {
    const text = answer('How do I invest in real estate?');
    const weekly = `${+(RENT_INCOME_RATE * 100).toFixed(2)}%`;
    expect(text).toContain(weekly);
    expect(text).toContain(`${Math.round(RENT_INCOME_RATE * 52 * 100)}% a year`);
    expect(text).not.toContain('0.5-2%');
  });

  it('quotes the event pity thresholds the engine uses', () => {
    const text = answer('How do random events work?');
    expect(text).not.toMatch(/\b6 weeks without/);
    expect(text).toContain(`${HELP_MID_GAME_PITY_WEEKS} weeks`);
    expect(text).toContain(`${PITY_THRESHOLD_WEEKLY_EVENTS} weeks`);
    expect(text).toContain(`${EARLY_GAME_PITY_THRESHOLD}`);

    // The 12 / 50 literals are mirrored from the engine; pin them to its source.
    const engine = fs.readFileSync(path.join(__dirname, '../../lib/events/engine.ts'), 'utf8');
    expect(engine).toContain(
      `weeksThisLifeForPacing < ${HELP_MID_GAME_PITY_END_WEEK} ? ${HELP_MID_GAME_PITY_WEEKS} : PITY_THRESHOLD_WEEKLY_EVENTS`,
    );
  });

  it('names every launcher app in the app answers, on the right device', () => {
    const phone = answer('What mobile apps are available?');
    const computer = answer('What computer apps are available?');
    for (const app of APP_CATALOG) {
      if (app.onPhone) {
        expect(phone).toContain(app.name);
      } else {
        expect(computer).toContain(app.name);
        expect(phone).not.toContain(`${app.name} (`);
      }
    }
  });

  it('does not say phone apps need a computer', () => {
    expect(answer('How do I start a company?')).not.toMatch(/Buy a computer/);
    expect(answer('How do stocks work?')).not.toContain('(requires computer)');
  });

  it('names the real talent trees', () => {
    expect(ALL_TEXT).not.toContain('Technology');
    const trees = answer('What are talent trees?');
    for (const name of ['Shadow Arts', 'Digital Dominion', 'Lock Mastery', 'Hacking']) {
      expect(trees).toContain(name);
    }
  });

  it('does not promise a hospital stay cures critical illnesses', () => {
    const text = answer('How do I cure diseases?');
    expect(text).not.toContain('ALL curable');
    expect(text).toMatch(/except critical/);
  });
});
