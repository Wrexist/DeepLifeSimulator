/**
 * Health segment presentation helpers (immersive Stage 6, S2 L1).
 *
 * Pure functions only: what colour the clinic's heart monitor glows, which
 * group an activity is listed under, which treatment the danger card offers.
 * Nothing here reads or writes game state beyond the values it is handed, so
 * every rule is testable without a provider tree.
 */
import { accent } from '@/lib/config/theme';
import { POLICY_DISCOUNTED_ACTIVITY_IDS } from '@/lib/politics/healthcarePerks';
import type { Disease, HealthActivity } from '@/contexts/game/types';

// ---------------------------------------------------------------------------
// The heart monitor (the clinic's `screen` mask)
// ---------------------------------------------------------------------------

/** Health at or above this reads as a steady green monitor. */
export const MONITOR_GOOD = 60;
/** Health below this is critical: one `glow.critical` pulse, then a steady danger tint. */
export const MONITOR_CRITICAL = 30;

export type MonitorBand = 'good' | 'warning' | 'critical';

export function monitorBand(health: number | undefined | null): MonitorBand {
  const h = typeof health === 'number' && Number.isFinite(health) ? health : 100;
  if (h >= MONITOR_GOOD) return 'good';
  if (h >= MONITOR_CRITICAL) return 'warning';
  return 'critical';
}

/** The monitor part's own hue (a lit part sets its own colour, Stage 4 finding). */
export const MONITOR_HUE: Record<MonitorBand, string> = {
  good: accent.success,
  warning: accent.warning,
  critical: accent.danger,
};

/** Words for the monitor, so the colour is never the only signal (SYSTEM 5.5 rule 2). */
export const MONITOR_WORD: Record<MonitorBand, string> = {
  good: 'steady',
  warning: 'unsteady',
  critical: 'critical',
};

// ---------------------------------------------------------------------------
// Activity groups: Free · Paid · Medical
// ---------------------------------------------------------------------------

export type ActivityGroup = 'free' | 'paid' | 'medical';

export const ACTIVITY_GROUP_ORDER: readonly ActivityGroup[] = ['free', 'paid', 'medical'];

export const ACTIVITY_GROUP_LABEL: Record<ActivityGroup, string> = {
  free: 'Free',
  paid: 'Paid',
  medical: 'Medical',
};

const MEDICAL_IDS: ReadonlySet<string> = new Set(POLICY_DISCOUNTED_ACTIVITY_IDS);

/**
 * Medical is the catalogue's own medical list (the ids healthcare policy
 * discounts, the same list `performHealthActivity` treats as medicine). The
 * rest split on the price the player will actually be charged.
 */
export function activityGroup(activityId: string, chargedPrice: number): ActivityGroup {
  if (MEDICAL_IDS.has(activityId)) return 'medical';
  return chargedPrice > 0 ? 'paid' : 'free';
}

export function groupActivities<T extends { id: string }>(
  activities: readonly T[],
  priceOf: (activity: T) => number,
): { group: ActivityGroup; items: T[] }[] {
  const buckets: Record<ActivityGroup, T[]> = { free: [], paid: [], medical: [] };
  for (const a of activities) buckets[activityGroup(a.id, priceOf(a))].push(a);
  return ACTIVITY_GROUP_ORDER.filter((g) => buckets[g].length > 0).map((group) => ({ group, items: buckets[group] }));
}

/** A paid row worth a second tap: it costs more than this share of cash. */
export const CONFIRM_CASH_SHARE = 0.05;

export function isConfirmWorthy(chargedPrice: number, cash: number): boolean {
  if (!(chargedPrice > 0)) return false;
  const c = Number.isFinite(cash) ? Math.max(0, cash) : 0;
  return chargedPrice > c * CONFIRM_CASH_SHARE;
}

// ---------------------------------------------------------------------------
// The danger card's one treatment
// ---------------------------------------------------------------------------

/**
 * The treatment the danger card offers as its one primary button.
 *
 * Mirrors the cure rules `HealthIssuesCard` already states in words: a
 * curable CRITICAL illness needs Experimental Treatment; anything else that
 * a clinic can cure or manage goes to the hospital (it cures non-critical
 * curable illnesses outright), or the doctor when the hospital is out of
 * reach. With no illness a clinic can help (only low vitals, or a condition
 * nothing cures), the first free recovery activity the player can do (or the
 * first one, out of reach, so the card still names the way back). Returns
 * null when there is nothing to offer.
 */
export function bestTreatmentId(
  diseases: readonly (Disease | null | undefined)[] | undefined,
  canPerform: (activityId: string) => boolean,
  freeRecoveryIds: readonly string[],
): string | null {
  const active = (diseases ?? []).filter((d): d is Disease => !!d && !!d.name);
  if (active.some((d) => d.curable && d.severity === 'critical')) return 'experimental';
  const clinic = active.some((d) => (d.curable && d.severity !== 'critical') || (!d.curable && d.treatmentRequired));
  if (clinic) {
    const ladder = ['hospital', 'doctor'];
    return ladder.find(canPerform) ?? ladder[ladder.length - 1];
  }
  // Out of reach still names the way back (shown disabled, with its reason).
  return freeRecoveryIds.find(canPerform) ?? freeRecoveryIds[0] ?? null;
}

/** "3 weeks left untreated" / "Clears in about 2 weeks" / null. */
export function diseaseWeeksLine(d: Disease | null | undefined): string | null {
  if (!d) return null;
  const plural = (n: number) => `${n} week${n === 1 ? '' : 's'}`;
  if (typeof d.weeksUntilDeath === 'number' && Number.isFinite(d.weeksUntilDeath)) {
    return `${plural(Math.max(0, Math.ceil(d.weeksUntilDeath)))} left untreated`;
  }
  if (typeof d.naturalRecoveryWeeks === 'number' && Number.isFinite(d.naturalRecoveryWeeks) && d.naturalRecoveryWeeks > 0) {
    return `Clears in about ${plural(Math.ceil(d.naturalRecoveryWeeks))}`;
  }
  return null;
}

// ---------------------------------------------------------------------------
// The effect line
// ---------------------------------------------------------------------------

/** "+8" / "-4": the sign is the non-colour signal. */
export function signedEffect(n: number): string {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : `${r}`;
}

/** Only HealthActivity is needed for the row helpers; re-exported for callers. */
export type { HealthActivity };
