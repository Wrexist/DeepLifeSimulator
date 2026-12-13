/**
 * Acceptance §4: the Profile chapter card's kicker read "Chapter 1 · Chapter 1",
 * because every chapter's `title` is literally "Chapter N". The kicker now names
 * the chapter by its subtitle ("Fresh Start").
 */
import { chapterName, goalLineFor, selectChapter } from '@/components/profile/ProfileChapterCard';
import { LIFE_CHAPTERS } from '@/lib/progress/lifeChapters';
import { createTestGameState } from '../helpers/createTestGameState';

describe('ProfileChapterCard: the chapter is named once', () => {
  it('uses the subtitle when the title is only the chapter number', () => {
    expect(chapterName({ title: 'Chapter 1', subtitle: 'Fresh Start' })).toBe('Fresh Start');
    expect(chapterName({ title: 'chapter 12 ', subtitle: 'Late' })).toBe('Late');
  });

  it('keeps a title that is a real name', () => {
    expect(chapterName({ title: 'The Long Road', subtitle: 'Fresh Start' })).toBe('The Long Road');
    expect(chapterName({ title: 'Chapter 1', subtitle: '' })).toBe('Chapter 1');
  });

  it('no shipped chapter is named "Chapter N"', () => {
    for (const ch of LIFE_CHAPTERS) {
      expect(chapterName(ch)).not.toMatch(/^Chapter \d+$/);
    }
  });

  it('the selected view never repeats the number in the name', () => {
    const view = selectChapter(createTestGameState());
    if (view.kind === 'none') return;
    expect(view.chapterTitle).not.toMatch(/^Chapter \d+$/);
    expect(`Chapter ${view.number} · ${view.chapterTitle}`).not.toMatch(/Chapter (\d+) · Chapter \1/);
    if (view.kind === 'upcoming') expect(view.goalTitle).not.toMatch(/^Chapter \d+$/);
  });
});

describe('ProfileChapterCard: the line under the goal does not repeat it (WLP-14)', () => {
  it('"Earn $500" shows where the player stands, not "Earn $500 of your own"', () => {
    const s = createTestGameState();
    const goal = LIFE_CHAPTERS[0].goals.find((g) => g.id === 'ch1_earn_500')!;
    const line = goalLineFor(goal, s);
    expect(line).not.toBe(goal.description);
    expect(line).toMatch(/^\$[\d,]+ of \$500 earned\. Starting cash does not count\.$/);
  });

  it('other goals keep their description', () => {
    const s = createTestGameState();
    const goal = LIFE_CHAPTERS[0].goals.find((g) => g.id === 'ch1_get_job')!;
    expect(goalLineFor(goal, s)).toBe(goal.description);
  });
});
