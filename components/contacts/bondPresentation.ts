/**
 * How Contacts SHOWS a bond (immersive Stage 7 wave C, audit/S3.md §A2).
 *
 * Presentation only. What a score MEANS lives in `lib/social/closeness.ts`
 * (CLAUDE.md §4.7); this file reads its bands and words and restates no
 * threshold. The one other number it reads, when a contact is overdue, is the
 * app's existing stale rule (`DEFAULT_ATTENTION_STALE_WEEKS`, the same weeks
 * the Attention list uses).
 *
 * Colour rule (S3 §1.1): the bond ring is the one global accent. Red
 * (`dangerText`) only for `estranged`, amber only when contact is overdue.
 * The ladder is not a traffic light: 50 is not "amber" and 80 is not "green".
 */
import { accent } from '@/lib/config/theme';
import { bondTier, type BondTier } from '@/lib/social/closeness';
import { DEFAULT_ATTENTION_STALE_WEEKS, type ContactView } from '@/lib/contacts/aggregator';

/** The ladder, bottom to top, in the order `bondTier` climbs it. */
const LADDER: readonly BondTier[] = ['estranged', 'known', 'close', 'trusted', 'confidant'];

/** The ladder word for a score ("close"). The word IS the tier's name in closeness.ts. */
export function bondWord(score: number | undefined): BondTier {
  return bondTier(score);
}

/** True when the player has not been in touch for the app's stale window. */
export function isContactOverdue(weeksSinceContact: number | undefined): boolean {
  return typeof weeksSinceContact === 'number' && weeksSinceContact >= DEFAULT_ATTENTION_STALE_WEEKS;
}

/** The ring colour: brand by default, `dangerText` estranged, amber overdue. */
export function bondRingColor(score: number | undefined, overdue: boolean): string {
  if (bondTier(score) === 'estranged') return accent.dangerText;
  if (overdue) return accent.warning;
  return accent.brand;
}

/** Did a change move the bond UP a rung of the ladder (known -> close, close -> trusted, ...)? */
export function crossedUp(before: number, after: number): boolean {
  return LADDER.indexOf(bondTier(after)) > LADDER.indexOf(bondTier(before));
}

/**
 * The stage line-up: the three strongest bonds, the closest in the MIDDLE
 * (second, first, third), so the centre slot is always the top bond.
 */
export function stageLineup<T extends Pick<ContactView, 'strength'>>(contacts: readonly T[]): T[] {
  const top = [...contacts].sort((a, b) => b.strength - a.strength).slice(0, 3);
  if (top.length < 2) return top;
  return top.length === 2 ? [top[1], top[0]] : [top[1], top[0], top[2]];
}
