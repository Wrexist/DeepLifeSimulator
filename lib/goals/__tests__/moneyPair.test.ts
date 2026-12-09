/**
 * VIS-3: goal money progress must never round UP to the target.
 * $4,726 against a $5k rung read "$5k / $5k" with the bar still short, and
 * $1,697 read "$2k".
 */
import { GOAL_CATALOGUE } from '@/lib/goals/catalogue';

const format = (c: number, t: number) => {
  const d = GOAL_CATALOGUE.find((g) => g.id === 'now_bank_savings');
  if (!d) throw new Error('missing now_bank_savings');
  return d.format(c, t);
};

describe('savings goal label', () => {
  it('does not show a short goal as complete', () => {
    expect(format(4726, 5000)).not.toBe('$5k / $5k');
    expect(format(4726, 5000)).toBe('$4.7k / $5k');
    expect(format(4999, 5000)).toBe('$4.9k / $5k');
  });

  it('does not round a small balance up', () => {
    expect(format(1697, 5000).startsWith('$2k')).toBe(false);
    expect(format(1697, 5000)).toBe('$1.6k / $5k');
  });

  it('keeps round targets and large values tidy', () => {
    expect(format(5000, 25000)).toBe('$5k / $25k');
    expect(format(24_999, 25_000)).toBe('$24k / $25k');
    expect(format(999, 1000)).toBe('$999 / $1k');
    expect(format(999_999, 1_000_000)).toBe('$999k / $1M');
    expect(format(1_950_000, 5_000_000)).toBe('$1.9M / $5M');
  });
});
