/**
 * Centralized money formatting utility
 * Formats money with M, B, T, Q abbreviations and max 2 decimals
 */

/**
 * The suffix tiers, smallest first. LATE-9: the tier used to be picked BEFORE
 * rounding, so 999,995 printed "$1000K", 999,995,000 "$1000M" and
 * 999,999,999,999 "$1000B" (late-game net worth sits on these values on the
 * HUD, the death screen and the prestige button). `tiered` rounds first and
 * promotes a mantissa that rounded up to 1000 into the next tier.
 */
function tiered(
  absAmount: number,
  thousands: { min: number; inclusive: boolean; suffix: string; decimals: number },
): string | null {
  const ladder = [
    { div: 1_000, suffix: thousands.suffix, decimals: thousands.decimals },
    { div: 1_000_000, suffix: 'M', decimals: 2 },
    { div: 1_000_000_000, suffix: 'B', decimals: 2 },
    { div: 1_000_000_000_000, suffix: 'T', decimals: 2 },
    { div: 1_000_000_000_000_000, suffix: 'Q', decimals: 2 },
  ];
  let i = -1;
  for (let t = ladder.length - 1; t >= 1; t--) {
    if (absAmount >= ladder[t].div) { i = t; break; }
  }
  if (i < 0) {
    const inK = thousands.inclusive ? absAmount >= thousands.min : absAmount > thousands.min;
    if (!inK) return null;
    i = 0;
  }
  let text = (absAmount / ladder[i].div).toFixed(ladder[i].decimals);
  while (Number(text) >= 1000 && i < ladder.length - 1) {
    i += 1;
    text = (absAmount / ladder[i].div).toFixed(ladder[i].decimals);
  }
  return `${text}${ladder[i].suffix}`;
}

export function formatMoney(amount: number, showDollarSign: boolean = true): string {
  // BUGFIX: NaN/Infinity/undefined from upstream calc bugs would otherwise
  // render as "$NaN" or "$Infinity" in the UI — actively confusing for players.
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return showDollarSign ? '$0' : '0';
  }
  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  let formatted: string =
    tiered(absAmount, { min: 10_000, inclusive: false, suffix: 'K', decimals: 2 }) ??
    // Regular numbers (0-10,000) - show full number
    Math.floor(absAmount).toLocaleString('en-US');
  
  // Remove trailing zeros and the decimal point when not needed. The lookahead
  // matters: suffixed values end in K/M/B/T/Q, so an end-of-string anchor alone
  // never fires and "$250.00K" ships to the UI.
  formatted = formatted.replace(/\.00(?=[KMBTQ]?$)/, '').replace(/(\.\d)0(?=[KMBTQ]?$)/, '$1');

  // Sign goes OUTSIDE the dollar sign so negatives read "-$5M", not "$-5M".
  return showDollarSign ? `${sign}$${formatted}` : `${sign}${formatted}`;
}

/**
 * Tighter sibling of `formatMoney` for dense, numeric-heavy screens (the crypto
 * mining dashboard) where a column of "$12.34K" values is harder to scan than
 * "$12.3K". Same finite guard and the same sign-OUTSIDE-the-dollar rule; the
 * only difference is one decimal on the thousands tier. The suffix used to be a
 * lowercase `k`, so "-$398.5k" sat beside "$90.16K" on neighbouring screens
 * (swarm 3 APP-15); one case app-wide now.
 *
 * This and `formatHudMoney` (the HUD cash chip, where width is the hard
 * constraint) are the ONLY sanctioned variants - every other surface uses
 * `formatMoney`. Do not add another money format; divergent local copies are
 * what this module exists to replace.
 */
export function formatMoneyCompact(amount: number, showDollarSign: boolean = true): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return showDollarSign ? '$0' : '0';
  }
  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  let formatted: string =
    tiered(absAmount, { min: 10_000, inclusive: true, suffix: 'K', decimals: 1 }) ??
    Math.round(absAmount).toLocaleString('en-US');

  // Same trailing-zero trim as formatMoney (the class still accepts a
  // lowercase k, harmlessly), so "$10.0K" never ships.
  formatted = formatted
    .replace(/\.00(?=[kKMBTQ]?$)/, '')
    .replace(/(\.\d)0(?=[kKMBTQ]?$)/, '$1')
    .replace(/\.0(?=[kKMBTQ]?$)/, '');

  return showDollarSign ? `${sign}$${formatted}` : `${sign}${formatted}`;
}

/**
 * The longest string `formatHudMoney` can return ("-$9.99M", "-$9,999").
 * The HUD cash chip is sized for this, so the most-read number in the game
 * never needs an ellipsis.
 */
export const HUD_MONEY_MAX_CHARS = 7;

/**
 * Cash for the HUD chip, where width is the constraint (Stage 0, S1 U1).
 * `formatMoney` keeps two decimals at every tier ("$13.73M", "-$250.5K"), which
 * on a 375pt phone left the chip reading "$9...." for a whole late-game life.
 *
 * - Under $10,000: exact whole dollars ("$999", "$1,500", "$9,999").
 * - From $10,000: three significant digits with a K/M/B/T/Q suffix
 *   ("$12.3K", "$9.99M", "$13.7M", "$1.2B"), trailing zeros trimmed.
 * - The magnitude is TRUNCATED, never rounded: $9,999,999 reads "$9.99M", not
 *   "$10M", so a positive balance never shows money the player does not have,
 *   and the tier can never roll over to "$1000K". For a debt this truncates
 *   toward zero (-$12,399 reads "-$12.3K"), understating it by under 1% of the
 *   shown figure; exact amounts live in the bank and net-worth breakdowns.
 * - Sign outside the dollar ("-$5M"), the `formatMoney` rule. Non-finite -> "$0".
 *
 * Every output is at most `HUD_MONEY_MAX_CHARS` characters.
 */
export function formatHudMoney(amount: number): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '$0';
  const abs = Math.abs(amount);

  if (abs < 10_000) {
    const whole = Math.floor(abs);
    // A sub-dollar debt is not worth a "-$0".
    const sign = amount < 0 && whole > 0 ? '-' : '';
    return `${sign}$${whole.toLocaleString('en-US')}`;
  }

  const sign = amount < 0 ? '-' : '';
  const ladder: Array<[number, string]> = [
    [1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K'],
  ];
  const [div, suffix] = ladder.find(([d]) => abs >= d) ?? [1e3, 'K'];
  const mantissa = abs / div;
  // Past 999Q there is no tier left; say so rather than grow the string.
  if (mantissa >= 1000) return `${sign}$999Q+`;
  const decimals = mantissa >= 100 ? 0 : mantissa >= 10 ? 1 : 2;
  const factor = 10 ** decimals;
  // Divide by the unit of the last shown digit (1e4 for "$4.35M") rather than
  // multiply the mantissa: 4.35 * 100 is 434.99999999999994, while
  // 4,350,000 / 1e4 is exactly 435, and no epsilon can roll 999,999,999 up.
  const truncated = Math.floor(abs / (div / factor)) / factor;
  let text = truncated.toFixed(decimals);
  if (text.includes('.')) text = text.replace(/\.?0+$/, '');
  return `${sign}$${text}${suffix}`;
}

export function formatMoneyNoSign(amount: number): string {
  return formatMoney(amount, false);
}

export function formatMoneyWithSign(amount: number): string {
  return formatMoney(amount, true);
}

// For gems and other currencies that don't use dollar sign
export function formatCurrency(amount: number, currency: string = ''): string {
  // BUGFIX: same NaN/Infinity guard as formatMoney.
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return currency ? `0 ${currency}` : '0';
  }
  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  let formatted: string =
    tiered(absAmount, { min: 10_000, inclusive: false, suffix: 'K', decimals: 2 }) ??
    // Regular numbers (0-10,000) - show full number
    Math.floor(absAmount).toLocaleString('en-US');
  
  // Remove trailing zeros and the decimal point when not needed (lookahead:
  // suffixed values end in K/M/B/T/Q - same fix as formatMoney above).
  formatted = formatted.replace(/\.00(?=[KMBTQ]?$)/, '').replace(/(\.\d)0(?=[KMBTQ]?$)/, '$1');

  return `${sign}${formatted}${currency ? ` ${currency}` : ''}`;
}
