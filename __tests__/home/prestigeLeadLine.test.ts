/** HOME-12: the Prestige lead says what its figure counts and what it is measured against. */
import { prestigeLeadLine } from '@/components/home/HomeLeadCard';

it('names the family business when the stage figure is larger', () => {
  const line = prestigeLeadLine(12_000_000, 10_000_000, 62_000_000);
  expect(line).toContain('earned this life (family business not counted)');
  expect(line).toContain('of $10M needed');
});

it('reads plainly when both figures agree', () => {
  const line = prestigeLeadLine(12_000_000, 10_000_000, 12_000_000);
  expect(line).not.toContain('family business');
  expect(line).toMatch(/net worth, of \$10M needed/);
});
