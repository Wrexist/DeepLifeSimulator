/**
 * LATE-9 (swarm pass 2): the money formatters picked the suffix tier BEFORE
 * rounding, so values just under a tier printed "$1000K", "$1000M", "$1000B".
 */
import { formatCurrency, formatMoney, formatMoneyCompact } from '@/utils/moneyFormatting';

describe('a mantissa that rounds to 1000 moves up a tier', () => {
  it('formatMoney', () => {
    expect(formatMoney(999_995)).toBe('$1M');
    expect(formatMoney(999_995_000)).toBe('$1B');
    expect(formatMoney(999_999_999_999)).toBe('$1T');
    expect(formatMoney(999_999_999_999_999)).toBe('$1Q');
    expect(formatMoney(-999_995)).toBe('-$1M');
  });

  it('formatMoneyCompact', () => {
    expect(formatMoneyCompact(999_950)).toBe('$1M');
    expect(formatMoneyCompact(999_995_000)).toBe('$1B');
    expect(formatMoneyCompact(999_999_999_999)).toBe('$1T');
  });

  it('formatCurrency', () => {
    expect(formatCurrency(999_995)).toBe('1M');
    expect(formatCurrency(999_995_000, 'gems')).toBe('1B gems');
  });

  it('values that do not round up are unchanged', () => {
    expect(formatMoney(999_994)).toBe('$999.99K');
    expect(formatMoney(10_000)).toBe('$10,000');
    expect(formatMoney(10_001)).toBe('$10K');
    expect(formatMoney(250_000)).toBe('$250K');
    expect(formatMoney(1_500_000)).toBe('$1.5M');
    expect(formatMoney(2_000_000_000_000_000_000)).toBe('$2000Q');
    expect(formatMoneyCompact(12_345)).toBe('$12.3k');
    expect(formatMoneyCompact(10_000)).toBe('$10k');
    expect(formatMoneyCompact(9_999)).toBe('$9,999');
  });
});
