/**
 * "Ready to claim": an achievement whose progress is complete and that the
 * player has not yet claimed by hand. One predicate, read by the achievements
 * screen's header and by Profile's trophy shelf (WLP-4), so the two counts can
 * never disagree.
 */
export interface ClaimableAchievementLike {
  progress: number;
  claimed: boolean;
}

export function isReadyToClaim(a: ClaimableAchievementLike): boolean {
  return a.progress >= 1 && !a.claimed;
}

export function readyToClaimCount(list: readonly ClaimableAchievementLike[]): number {
  let n = 0;
  for (const a of list) if (isReadyToClaim(a)) n += 1;
  return n;
}
