/**
 * VIS-1: the Life Story joined first and last name with '' ("AuroraHill") and
 * children with ',' ("Emma,Liam"). VIS-26: chapter age spans read "18–24" for
 * a life that began at 20, and "20–20" when the span was one year.
 */
import { generateLifeStory } from '@/lib/lifeMoments/storyGenerator';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { Relationship } from '@/contexts/game/types';

function child(id: string, name: string): Relationship {
  return { id, name, type: 'child', relationshipScore: 70, personality: 'Kind', gender: 'female', age: 4 };
}

function aurora() {
  const s = createTestGameState();
  return {
    ...s,
    userProfile: { ...s.userProfile, firstName: 'Aurora', lastName: 'Hill', name: 'Player' },
  };
}

describe('generateLifeStory names', () => {
  it('spaces the first and last name in the title, opening and closing', () => {
    const story = generateLifeStory(aurora());
    expect(story.title).toBe('The Life of Aurora Hill');
    expect(story.chapters[0].paragraphs[0]).toContain('Aurora Hill was born');
    expect(story.summary).toContain('Aurora Hill');
    expect(JSON.stringify(story)).not.toContain('AuroraHill');
  });

  it('lists two children with a comma and a space', () => {
    const s = aurora();
    const state = {
      ...s,
      date: { ...s.date, age: 30 },
      weeksLived: 12 * 52,
      relationships: [child('c1', 'Emma'), child('c2', 'Liam')],
    };
    const story = generateLifeStory(state);
    const text = story.chapters.flatMap((c) => c.paragraphs).join(' ');
    expect(text).toContain('Emma, Liam');
  });
});

describe('generateLifeStory age spans', () => {
  it('starts chapter 1 at the age the life began and never prints "x–x"', () => {
    const s = aurora();
    const state = {
      ...s,
      date: { ...s.date, age: 20 },
      weeksLived: 104 + 5,
      lifeStartWeek: 104,
      journal: [{ id: 'j1', atWeek: 106, title: 'Moved in', details: '', tags: [] }],
    };
    const story = generateLifeStory(state);
    expect(story.chapters[0].ageRange).toBe('20');
    for (const ch of story.chapters) {
      expect(ch.ageRange).not.toMatch(/^(\d+)–\1$/);
    }
  });
});
