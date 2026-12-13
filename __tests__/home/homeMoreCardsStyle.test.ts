/**
 * HOME-7: the eight cards behind Home's "More" follow the owner's rules: one
 * accent (theme tokens, no raw hues), no labels under 12 pt, no caps or
 * letter-spaced labels. A source scan, because the cards only render with a
 * populated late-game state and the rule is about what the files may contain.
 */
import * as fs from 'fs';
import * as path from 'path';

const CARDS = [
  'NextGoalsCard', 'WeekAheadCard', 'LifeChapterCard', 'AmbitionCard',
  'LiveEventsCard', 'WeeklyChallengeCard', 'PrestigeStatsCard', 'AchievementsSummaryCard',
];

/** Source with comments removed (string contents kept). */
function code(file: string): string {
  const src = fs.readFileSync(path.join(__dirname, '../../components', `${file}.tsx`), 'utf8');
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

describe.each(CARDS)('%s', (file) => {
  const src = code(file);
  it('has no raw hex colour', () => {
    expect(src.match(/['"]#[0-9A-Fa-f]{3,8}['"]/g) ?? []).toEqual([]);
  });
  it('has no label under 12 pt', () => {
    const small = [...src.matchAll(/fontScale\((\d+(?:\.\d+)?)\)|fontSize:\s*(\d+(?:\.\d+)?)\b/g)]
      .map((m) => Number(m[1] ?? m[2]))
      .filter((n) => n < 12);
    expect(small).toEqual([]);
  });
  it('has no caps or letter-spaced labels', () => {
    expect(src).not.toMatch(/textTransform:\s*['"]uppercase/);
    expect(src).not.toMatch(/letterSpacing:\s*[1-9]/);
  });
});
