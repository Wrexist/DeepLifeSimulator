/**
 * UX-7: a perk's card must describe the income it actually multiplies.
 * Unscoped `incomeMultiplier`s are applied to TOTAL weekly income in
 * computeWeeklyIncome, so their cards must not promise "salary".
 */
import fs from 'fs';
import path from 'path';
import { perks } from '@/src/features/onboarding/perksData';
import { SOURCE_SCOPED_PERK_IDS } from '@/contexts/game/actions/weekly/applyIncome';

describe('perk card copy matches the income it boosts', () => {
  const unscoped = perks.filter(
    (p) => !SOURCE_SCOPED_PERK_IDS.has(p.id) && typeof p.effects.incomeMultiplier === 'number' && p.effects.incomeMultiplier !== 1,
  );

  it('has unscoped income perks to check', () => {
    expect(unscoped.length).toBeGreaterThanOrEqual(4);
  });

  it.each(unscoped.map((p) => [p.id, p] as const))('%s says income, not salary', (_id, perk) => {
    expect(perk.description).not.toMatch(/salary/i);
    const pct = Math.round((perk.effects.incomeMultiplier! - 1) * 100);
    expect(perk.description).toContain(`+${pct}% income`);
  });

  it('financial_guru is scoped to career salary, not "all jobs"', () => {
    const guru = perks.find((p) => p.id === 'financial_guru');
    expect(guru?.description).toContain('career salary');
    expect(guru?.description).not.toMatch(/all jobs/);
  });

  it('family_first promises the plain reputation it grants', () => {
    const ff = perks.find((p) => p.id === 'family_first');
    expect(ff?.effects.statBoosts).toEqual({ reputation: 10 });
    expect(ff?.description).not.toMatch(/with family/);
  });

  it('escape_master does not reuse crime_boss artwork', () => {
    // Image requires are stubbed to one value under jest, so read the source.
    const src = fs.readFileSync(path.join(__dirname, '../../src/features/onboarding/perksData.ts'), 'utf8');
    const start = src.indexOf("id: 'escape_master'");
    const block = src.slice(start, src.indexOf('},', start));
    expect(start).toBeGreaterThan(-1);
    expect(block).not.toContain('Crime Boss.webp');
  });
});
