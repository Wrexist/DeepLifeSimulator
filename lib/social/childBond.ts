/**
 * A child's bond with the player, read from ONE place (SOC-6).
 *
 * A child lives in two records: `family.children[]` (the Family tab, nurture,
 * heirs) and `relationships[]` (Contacts, the neglect drag, the want cycle).
 * Both carry a `relationshipScore`. The Family record is the authoritative one:
 * the weekly merge never lets the Contacts copy overwrite it (R3-F5), parenting
 * writes it first and copies it onto the contact (SOC-2), and the Contacts
 * writers mirror their result back onto it (SOC2-5).
 *
 * The weekly social passes, though, move only the Contacts copy, so the two
 * drifted: Family said "bond 80%" while Contacts labelled the same child
 * "close". Every screen that shows a child's bond reads it through
 * `childBondScore`, so the two screens show one number, and
 * `reconcileChildBondsAfterTick` is the tick-side half that keeps the two
 * stored copies equal.
 */
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';

const clampBond = (n: number): number => Math.max(0, Math.min(100, n));
const isScore = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * The bond to show for a child: the Family record's score, falling back to the
 * Contacts record only when there is no Family record (or it holds no number).
 * Undefined when the id is not a child at all.
 */
export function childBondScore(
  state: Pick<GameState, 'family' | 'relationships'> | null | undefined,
  childId: string,
): number | undefined {
  if (!state) return undefined;
  const fam = (state.family?.children ?? []).find((c) => c?.id === childId);
  if (fam && isScore(fam.relationshipScore)) return clampBond(fam.relationshipScore);
  const rel = (state.relationships ?? []).find((r) => r?.id === childId && r.type === 'child');
  if (rel && isScore(rel.relationshipScore)) return clampBond(rel.relationshipScore);
  return undefined;
}

/**
 * Contacts' view of the list, with every child's strength read through
 * `childBondScore`. Returns the same array when nothing changes, so a memo
 * downstream keeps its identity.
 */
export function withChildBondsFromFamily<V extends { id: string; strength: number; raw?: unknown }>(
  views: V[],
  state: Pick<GameState, 'family' | 'relationships'> | null | undefined,
): V[] {
  let changed = false;
  const out = views.map((v) => {
    const raw = v.raw as { type?: unknown } | undefined;
    if (!raw || raw.type !== 'child') return v;
    const bond = childBondScore(state, v.id);
    if (bond == null || bond === v.strength) return v;
    changed = true;
    return { ...v, strength: bond };
  });
  return changed ? out : views;
}

/**
 * The tick-side half. After the weekly passes have run, each child's Contacts
 * score has moved by some delta (decay, wants, neglect, life events). Apply
 * that delta to the authoritative Family bond and write the result onto the
 * Contacts copy, so the two stored numbers are equal at the end of every week
 * and the weekly passes still count. A newborn (no Family record yet) keeps
 * the score it was born with. Pure; returns the same array when nothing moves.
 */
export function reconcileChildBondsAfterTick(
  prevRelationships: readonly Relationship[] | null | undefined,
  processedRelationships: Relationship[],
  prevChildren: readonly ChildInfo[] | null | undefined,
): Relationship[] {
  const before = new Map<string, number>();
  for (const r of prevRelationships ?? []) {
    if (r && r.type === 'child' && isScore(r.relationshipScore)) before.set(r.id, r.relationshipScore);
  }
  const family = new Map<string, number>();
  for (const c of prevChildren ?? []) {
    if (c && c.id != null && isScore(c.relationshipScore)) family.set(c.id, c.relationshipScore);
  }
  let changed = false;
  const out = processedRelationships.map((r) => {
    if (!r || r.type !== 'child' || !isScore(r.relationshipScore)) return r;
    const famBond = family.get(r.id);
    if (famBond == null) return r;
    const was = before.get(r.id);
    const delta = was == null ? 0 : r.relationshipScore - was;
    const next = clampBond(famBond + delta);
    if (next === r.relationshipScore) return r;
    changed = true;
    return { ...r, relationshipScore: next };
  });
  return changed ? out : processedRelationships;
}
