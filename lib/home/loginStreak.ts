/**
 * The daily-login streak, compared by UTC day key.
 *
 * `lastLoginDate` is stored as a `YYYY-MM-DD` day key. The old check measured
 * hours from `new Date(key)`, which is UTC midnight of the claim day, so a claim
 * on day D+2 at any hour was already past the 48 h grace: missing one day
 * always reset the streak, against the constant's own promise ("miss 1 day,
 * keep streak") (HOME-9). Comparing day keys keeps that promise exactly: the
 * next day or the day after continues the streak, anything later restarts it.
 */
import { LOGIN_STREAK_GRACE_HOURS } from '@/lib/config/gameConstants';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole UTC days from one `YYYY-MM-DD` key to another; NaN when either is malformed. */
export function dayKeyDiff(from: string, to: string): number {
  const parse = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(k) ? Date.parse(`${k}T00:00:00Z`) : NaN);
  return Math.round((parse(to) - parse(from)) / DAY_MS);
}

/** The streak after a claim on `todayKey`. */
export function nextLoginStreak(currentStreak: number, lastLoginKey: string | undefined | null, todayKey: string): number {
  const current = Number.isFinite(currentStreak) && currentStreak > 0 ? Math.floor(currentStreak) : 0;
  if (!lastLoginKey) return 1;
  const diff = dayKeyDiff(lastLoginKey, todayKey);
  if (!Number.isFinite(diff) || diff < 1) return Math.max(1, current);
  return diff <= LOGIN_STREAK_GRACE_HOURS / 24 ? current + 1 : 1;
}
