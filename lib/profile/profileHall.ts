/**
 * Profile hall (immersive Stage 6, S2 P1/P2): the pure reads behind the
 * Profile tab's stage, its trophy shelf and the achievement cabinet.
 *
 * Presentation only. Nothing here writes state: every value is derived from
 * fields the save already carries (`generationNumber`, `date.age`, the held
 * career, `achievementUnlocks`, `claimedProgressAchievements`).
 */
import type { GameState } from '@/contexts/game/types';
import { currentCareerOf } from '@/lib/careers/promotionState';
import { accent } from '@/lib/config/theme';

/** "Generation 2 · Age 45 · Engineering Manager" - the line under the name. */
export function profileIdentityLine(
  state: Pick<GameState, 'generationNumber' | 'date' | 'careers' | 'currentJob'> | null | undefined,
): string {
  const generation = Math.max(1, Math.floor(state?.generationNumber ?? 1));
  const age = Math.floor(state?.date?.age ?? 18);
  const career = currentCareerOf(state ?? undefined);
  const rung = career && Array.isArray(career.levels) ? career.levels[career.level] : undefined;
  const job = rung?.name ?? 'Unemployed';
  return [`Generation ${generation}`, `Age ${age}`, job].join(' · ');
}

/** What the shelf needs from one achievement row (`GroupedAchievement` fits). */
export interface ShelfAchievement {
  id: string;
  claimed: boolean;
}

type Unlocks = GameState['achievementUnlocks'];

/**
 * The `n` most recently EARNED achievements, newest first.
 *
 * Earned means claimed: the same definition as Profile's "42 / 159" count, so
 * the shelf can never show a trophy the count does not include. Order is the
 * existing record of when each was earned: `achievementUnlocks[id]` (stamped
 * by the claim) by `unlockedAt`, then `weeksLived`; an entry without a stamp
 * falls back to its position in `claimedProgressAchievements`, which the claim
 * appends to, so a later claim still reads as newer. Ties keep catalogue order.
 */
export function recentEarnedAchievements<T extends ShelfAchievement>(
  list: readonly T[],
  unlocks: Unlocks,
  claimedOrder: readonly string[] | undefined,
  n = 5,
): T[] {
  const order = new Map<string, number>();
  (claimedOrder ?? []).forEach((id, i) => order.set(id, i));
  const earned = list
    .map((a, index) => ({ a, index }))
    .filter(({ a }) => a.claimed);
  earned.sort((x, y) => {
    const ux = unlocks?.[x.a.id];
    const uy = unlocks?.[y.a.id];
    const tx = typeof ux?.unlockedAt === 'number' ? ux.unlockedAt : -1;
    const ty = typeof uy?.unlockedAt === 'number' ? uy.unlockedAt : -1;
    if (tx !== ty) return ty - tx;
    const wx = typeof ux?.weeksLived === 'number' ? ux.weeksLived : -1;
    const wy = typeof uy?.weeksLived === 'number' ? uy.weeksLived : -1;
    if (wx !== wy) return wy - wx;
    const ox = order.get(x.a.id) ?? -1;
    const oy = order.get(y.a.id) ?? -1;
    if (ox !== oy) return oy - ox;
    return x.index - y.index;
  });
  return earned.slice(0, Math.max(0, n)).map(({ a }) => a);
}

export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary';

/**
 * An achievement's rarity, from its reward and its place in its stack. The
 * rule the achievements list has always used (moved here unchanged so the
 * Profile shelf and the cabinet agree).
 */
export function achievementRarity(goldReward: number, stackIndex: number): AchievementRarity {
  if (goldReward >= 500 || stackIndex >= 4) return 'legendary';
  if (goldReward >= 200 || stackIndex >= 3) return 'epic';
  if (goldReward >= 100 || stackIndex >= 2) return 'rare';
  return 'common';
}

/**
 * Rarity is glow identity only (SYSTEM 3.2): the hue of the quiet pool behind
 * an earned trophy. Never a fill, a border or text colour.
 */
export const RARITY_GLOW: Record<AchievementRarity, string> = {
  common: accent.muted,
  rare: accent.brand,
  epic: accent.premiumText,
  legendary: accent.gold,
};

/** Locked trophies are the same art as a silhouette at this opacity. */
export const SILHOUETTE_OPACITY = 0.7;

/** 1,234 / 12.5K / 3.2M / 1.5B - counts in the trophy sheet, never money. */
export function formatCount(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  const short = (v: number, unit: string) => `${sign}${(Math.floor(v * 10) / 10).toString()}${unit}`;
  if (abs >= 1e9) return short(abs / 1e9, 'B');
  if (abs >= 1e6) return short(abs / 1e6, 'M');
  if (abs >= 1e4) return short(abs / 1e3, 'K');
  return `${sign}${Math.floor(abs).toLocaleString('en-US')}`;
}

/** A counter achievement's "62 / 100", or null for a yes/no one. */
export function achievementProgressCount(a: {
  progress: number;
  claimed?: boolean;
  progressSpec?: { kind: 'boolean' } | { kind: 'counter'; goal: number };
}): { current: number; goal: number } | null {
  const spec = a.progressSpec;
  if (!spec || spec.kind !== 'counter' || !(spec.goal > 0)) return null;
  const raw = Number.isFinite(a.progress) ? a.progress : 0;
  const current = a.claimed ? spec.goal : Math.min(spec.goal, Math.max(0, Math.floor(raw * spec.goal + 1e-6)));
  return { current, goal: spec.goal };
}
