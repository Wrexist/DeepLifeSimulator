import { withArticle, plural, countOf, capitalizeFirst } from '@/utils/grammar';
import { buildMilestones } from '@/lib/statistics/milestones';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

describe('grammar helpers', () => {
  it('picks the article from the first letter', () => {
    expect(withArticle('Exotic Supercar')).toBe('an Exotic Supercar');
    expect(withArticle('Entry Supercar')).toBe('an Entry Supercar');
    expect(withArticle('Sedan')).toBe('a Sedan');
  });

  // Swarm 3 TXT-3: interpolated job titles, kinds and numbers.
  it('handles the interpolations that shipped "a Engineering Manager"', () => {
    expect(capitalizeFirst(withArticle('Engineering Manager'))).toBe('An Engineering Manager');
    expect(withArticle('auto')).toBe('an auto');
    expect(withArticle('adventure')).toBe('an adventure');
    expect(withArticle('influencer')).toBe('an influencer');
    expect(withArticle('Advanced Miner')).toBe('an Advanced Miner');
  });

  it('reads numbers aloud', () => {
    expect(withArticle('80%')).toBe('an 80%');
    expect(withArticle('8-day')).toBe('an 8-day');
    expect(withArticle('11-week')).toBe('an 11-week');
    expect(withArticle('18%')).toBe('an 18%');
    expect(withArticle('18,000')).toBe('an 18,000');
    expect(withArticle('10%')).toBe('a 10%');
    expect(withArticle('1%')).toBe('a 1%');
    expect(withArticle('110')).toBe('a 110');
    expect(withArticle('1,800')).toBe('a 1,800');
  });

  it('pluralises on the count', () => {
    expect(countOf(1, 'week')).toBe('1 week');
    expect(countOf(0, 'week')).toBe('0 weeks');
    expect(countOf(3, 'property', 'properties')).toBe('3 properties');
    expect(plural(1, 'remains', 'remain')).toBe('remains');
  });
});

describe('milestone labels carry no "(s)" placeholders', () => {
  it('one property reads singular, two companies read plural', () => {
    const base = createTestGameState();
    const state = createTestGameState({
      lifetimeStatistics: { ...base.lifetimeStatistics!, totalPropertiesOwned: 1, totalCompaniesOwned: 2 },
    });
    const labels = buildMilestones(state).map((m) => m.label);
    expect(labels.join('\n')).not.toMatch(/\(s\)/);
    expect(labels).toContain('Owned 1 property');
    expect(labels).toContain('Founded 2 companies');
  });
});
