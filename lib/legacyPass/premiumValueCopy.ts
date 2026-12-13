/**
 * The one line under the Legacy Pass "Upgrade to Premium" row.
 *
 * It sits beside a purchase button, so it may only name what buying premium
 * actually delivers. The old copy picked a season-wide "headline" (always the
 * tier-25 "3 Youth Pills") and printed it as "already waiting" to a player at
 * tier 2, whose waiting rewards were two gem drops (swarm 3 OSM-1). Both
 * branches are now built from the reward table itself:
 *
 *  - waiting: only the premium tiers REACHED and NOT claimed, with the gems and
 *    Youth Pills in them summed;
 *  - season: what the whole premium track holds as the player levels up, with
 *    the pills summed from `PREMIUM_REWARDS` instead of a hard-coded number.
 */
import {
  getTierForXp,
  getLegacyPassReward,
  MAX_TIER,
  PREMIUM_REWARDS,
} from './legacyPass';
import type { LegacyPassState } from '@/contexts/game/types';

function pills(n: number): string {
  return `${n} Youth Pill${n === 1 ? '' : 's'}`;
}

export function premiumValueCopy(
  pass: Pick<LegacyPassState, 'xp' | 'claimedPremiumTiers'>,
): string {
  const reached = Math.min(getTierForXp(pass.xp), MAX_TIER);
  const claimed = new Set(pass.claimedPremiumTiers);
  let count = 0;
  let gems = 0;
  let youthPills = 0;
  let cosmetics = 0;
  for (let tier = 1; tier <= reached; tier++) {
    if (claimed.has(tier)) continue;
    const r = getLegacyPassReward('premium', tier);
    if (!r) continue;
    count += 1;
    if (r.kind === 'gems') gems += r.amount ?? 0;
    else if (r.kind === 'youthPills') youthPills += r.amount ?? 0;
    else cosmetics += 1;
  }

  if (count > 0) {
    const parts: string[] = [];
    if (gems > 0) parts.push(`${gems} gems`);
    if (youthPills > 0) parts.push(pills(youthPills));
    if (cosmetics > 0) parts.push(`${cosmetics} cosmetic${cosmetics === 1 ? '' : 's'}`);
    return `${count} premium reward${count === 1 ? '' : 's'} waiting for you: ${parts.join(', ')}`;
  }

  const total = PREMIUM_REWARDS.length;
  const seasonPills = PREMIUM_REWARDS.reduce(
    (sum, r) => sum + (r.kind === 'youthPills' ? r.amount ?? 0 : 0),
    0,
  );
  return seasonPills > 0
    ? `${total} premium rewards as you level up, including ${pills(seasonPills)}`
    : `${total} premium rewards as you level up`;
}
