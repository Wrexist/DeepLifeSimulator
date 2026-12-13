/**
 * Swarm 3 I2-1: "Nothing to file" printed the ABSOLUTE tax year, so an age-20
 * character read "tax year 3" in their first week while the section title
 * beside it (from `lifeTaxYear`) said "Tax year 1".
 */
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import TaxStatement from '@/components/banking/TaxStatement';
import { createTestGameState } from '../helpers/createTestGameState';
import { lifeTaxYear } from '@/lib/economy/lifeTaxYear';

function text(tree: renderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON()).replace(/","/g, '');
}

it('prints the life tax year, the same one the bank section title shows', () => {
  const state = createTestGameState();
  const banking = state.banking!;
  // An age-20 start: weeksLived seeded at 104, three weeks played.
  const lifeStartWeek = 104;
  const weeksLived = 107;
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <TaxStatement banking={banking} weeksLived={weeksLived} lifeStartWeek={lifeStartWeek} weeklyIncome={500} taxMult={1} darkMode />,
    );
  });
  expect(lifeTaxYear(weeksLived, lifeStartWeek)).toBe(1);
  const out = text(tree);
  expect(out).toContain('Nothing to file');
  expect(out).toMatch(/of tax year 1\./);
  expect(out).not.toMatch(/of tax year 3\./);
  act(() => tree.unmount());
});
