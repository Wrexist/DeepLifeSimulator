/** HOME-10: "Spring in N weeks" counts Next Week presses until the season turns. */
import { nextSeasonLine } from '@/components/SeasonalIndicator';
import { getCurrentSeason } from '@/lib/events/seasonalEvents';

it('names the exact press count, and "next week" on the last week', () => {
  expect(nextSeasonLine('Spring', 0)).toBe('Spring in 13 weeks');
  expect(nextSeasonLine('Spring', 11)).toBe('Spring in 2 weeks');
  expect(nextSeasonLine('Spring', 12)).toBe('Spring next week');
});

it('agrees with the calendar: after N presses the season has changed, and not before', () => {
  for (let w = 0; w < 52; w++) {
    const now = getCurrentSeason(w);
    const line = nextSeasonLine('X', now.weekInSeason);
    const n = line.endsWith('next week') ? 1 : Number(/in (\d+) weeks/.exec(line)?.[1]);
    expect(getCurrentSeason(w + n).weekInSeason).toBe(0);
    for (let k = 1; k < n; k++) expect(getCurrentSeason(w + k).weekInSeason).not.toBe(0);
  }
});
