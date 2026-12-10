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
 * "$12.3k". Same finite guard and the same sign-OUTSIDE-the-dollar rule; the
 * only differences are the lowercase `k` and one decimal on the thousands tier.
 *
 * This is the ONLY sanctioned variant - every other surface uses `formatMoney`.
 * Do not add a third money format; divergent local copies are what this module
 * exists to replace.
 */
export function formatMoneyCompact(amount: number, showDollarSign: boolean = true): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    return showDollarSign ? '$0' : '0';
  }
  const absAmount = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  let formatted: string =
    tiered(absAmount, { min: 10_000, inclusive: true, suffix: 'k', decimals: 1 }) ??
    Math.round(absAmount).toLocaleString('en-US');

  // Same trailing-zero trim as formatMoney - the lookahead has to include the
  // lowercase k, or "$10.0k" ships.
  formatted = formatted
    .replace(/\.00(?=[kKMBTQ]?$)/, '')
    .replace(/(\.\d)0(?=[kKMBTQ]?$)/, '$1')
    .replace(/\.0(?=[kKMBTQ]?$)/, '');

  return showDollarSign ? `${sign}$${formatted}` : `${sign}${formatted}`;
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
