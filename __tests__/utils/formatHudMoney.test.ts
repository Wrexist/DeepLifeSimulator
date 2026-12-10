/**
 * Stage 0 (S1 U1, finding 3): the HUD cash chip read "$9...." for a whole
 * $9M life on a 375pt phone. `formatHudMoney` is the compact, width-bounded
 * formatter the chip now uses; `formatMoney` is untouched for every other
 * surface.
 */
import { formatHudMoney, formatMoney, HUD_MONEY_MAX_CHARS } from '@/utils/moneyFormatting';

describe('formatHudMoney', () => {
  it.each<[number, string]>([
    [0, '$0'],
    [12, '$12'],
    [999, '$999'],
    [999.99, '$999'],
    [1_000, '$1,000'],
    [1_500, '$1,500'],
    [9_999, '$9,999'],
    [10_000, '$10K'],
    [12_345, '$12.3K'],
    [999_999, '$999K'],
    [1_000_000, '$1M'],
    [4_350_000, '$4.35M'],
    [9_999_999, '$9.99M'],
    [13_737_000, '$13.7M'],
    [14_410_000, '$14.4M'],
    [137_000_000, '$137M'],
    [999_999_999, '$999M'],
    [1_200_000_000, '$1.2B'],
    [2_500_000_000_000, '$2.5T'],
    [7e15, '$7Q'],
  ])('%p -> %p', (value, expected) => {
    expect(formatHudMoney(value)).toBe(expected);
  });

  it('truncates, never rounds up: the chip never shows money the player lacks', () => {
    // formatMoney rounds $9,999,999 to "$10M"; the balance chip must not.
    expect(formatMoney(9_999_999)).toBe('$10M');
    expect(formatHudMoney(9_999_999)).toBe('$9.99M');
    expect(formatHudMoney(999_999)).toBe('$999K');
    expect(formatHudMoney(9_999.99)).toBe('$9,999');
  });

  it('puts the sign outside the dollar for debt', () => {
    expect(formatHudMoney(-500)).toBe('-$500');
    expect(formatHudMoney(-9_999)).toBe('-$9,999');
    expect(formatHudMoney(-12_345)).toBe('-$12.3K');
    expect(formatHudMoney(-9_999_999)).toBe('-$9.99M');
    expect(formatHudMoney(-1_200_000_000)).toBe('-$1.2B');
  });

  it('does not print "-$0" for a sub-dollar debt or a negative zero', () => {
    expect(formatHudMoney(-0.4)).toBe('$0');
    expect(formatHudMoney(-0)).toBe('$0');
  });

  it('degrades non-finite input to $0', () => {
    expect(formatHudMoney(NaN)).toBe('$0');
    expect(formatHudMoney(Infinity)).toBe('$0');
    expect(formatHudMoney(-Infinity)).toBe('$0');
  });

  it('caps past the last tier instead of growing', () => {
    expect(formatHudMoney(5e18)).toBe('$999Q+');
    expect(formatHudMoney(-5e18)).toBe('-$999Q+');
  });

  it(`never exceeds ${HUD_MONEY_MAX_CHARS} characters across the whole range`, () => {
    const probes: number[] = [];
    for (let e = 0; e <= 19; e++) {
      for (const m of [1, 1.2, 4.35, 9.99, 9.999999]) probes.push(m * 10 ** e, -m * 10 ** e);
      probes.push(10 ** e - 1, -(10 ** e - 1));
    }
    for (const v of probes) {
      const text = formatHudMoney(v);
      expect(`${v}: ${text.length <= HUD_MONEY_MAX_CHARS}`).toBe(`${v}: true`);
      expect(text).not.toMatch(/\.\.|…|NaN|Infinity|e\+/);
      // Truncation must never roll a mantissa over to four digits ("$1000M").
      expect(text).not.toMatch(/\d{4}[KMBTQ]/);
    }
  });
});
