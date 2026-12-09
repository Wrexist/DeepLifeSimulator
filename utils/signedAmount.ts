/**
 * Signed display of a figure that has a direction (earned / paid / decay).
 *
 * VIS2-26: rows built as `+${formatMoney(x)}` / `-${x}` printed "+$0", "-$0"
 * and "decay = -0" for a fresh life, with a green or red tint on nothing.
 * Zero has no direction: it prints bare, and `isZero` lets the caller drop the
 * success/danger colour for a neutral one.
 */
import { formatMoney } from '@/utils/moneyFormatting';

export type SignDirection = 'in' | 'out';

export interface SignedAmount {
  text: string;
  isZero: boolean;
}

function magnitude(amount: number): number {
  return typeof amount === 'number' && Number.isFinite(amount) ? Math.abs(amount) : 0;
}

/** Money with an explicit direction: `in` prints "+$5", `out` prints "-$5", zero prints "$0". */
export function signedMoney(amount: number, direction: SignDirection): SignedAmount {
  const abs = magnitude(amount);
  const text = formatMoney(abs);
  // A sub-dollar amount still formats as "$0", so it is zero to the reader too.
  if (text === '$0') return { text, isZero: true };
  return { text: `${direction === 'in' ? '+' : '-'}${text}`, isZero: false };
}

/** A plain count with an explicit direction: "+3", "-3", or "0". */
export function signedCount(amount: number, direction: SignDirection): SignedAmount {
  const abs = Math.round(magnitude(amount));
  if (abs === 0) return { text: '0', isZero: true };
  return { text: `${direction === 'in' ? '+' : '-'}${abs}`, isZero: false };
}
