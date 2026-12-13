/** HOME-9: the login streak's one-day grace forgives a missed day. */
import { dayKeyDiff, nextLoginStreak } from '@/lib/home/loginStreak';

describe('nextLoginStreak', () => {
  it('continues on the next day', () => {
    expect(nextLoginStreak(4, '2026-12-01', '2026-12-02')).toBe(5);
  });
  it('forgives one missed day (D+2), whatever the hour', () => {
    expect(nextLoginStreak(4, '2026-12-01', '2026-12-03')).toBe(5);
  });
  it('restarts after two missed days', () => {
    expect(nextLoginStreak(4, '2026-12-01', '2026-12-04')).toBe(1);
  });
  it('starts at 1 with no record or a malformed one', () => {
    expect(nextLoginStreak(0, undefined, '2026-12-04')).toBe(1);
    expect(nextLoginStreak(3, 'garbage', '2026-12-04')).toBe(3);
  });
  it('counts across a month and a year boundary', () => {
    expect(dayKeyDiff('2026-12-31', '2027-01-01')).toBe(1);
    expect(nextLoginStreak(9, '2026-02-28', '2026-03-02')).toBe(10);
  });
});
