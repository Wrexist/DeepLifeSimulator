/**
 * Stage 8: the session record behind the birth moment
 * (lib/moments/sessionMoments.ts). Presentation memory only: a moment exists
 * for something that happened while this session watched, never for history
 * already in the save.
 */
import {
  lifeKeyOf,
  markBirthsSeen,
  pendingBirths,
  resetSessionMoments,
} from '@/lib/moments/sessionMoments';
import { createTestGameState } from '../helpers/createTestGameState';

beforeEach(() => resetSessionMoments());

const LIFE = 'lin-a:1';

describe('lifeKeyOf', () => {
  it('is lineageId:generationNumber', () => {
    const s = createTestGameState({ lineageId: 'lin-x', generationNumber: 3 });
    expect(lifeKeyOf(s)).toBe('lin-x:3');
  });
  it('degrades a missing lineage or generation', () => {
    expect(lifeKeyOf(null)).toBe('unknown-lineage:1');
  });
});

describe('pendingBirths', () => {
  it('the first sighting is a baseline: births already in the save never show', () => {
    const kids = [
      { id: 'old', birthWeeksLived: 90 },
      { id: 'same-week', birthWeeksLived: 100 },
    ];
    expect(pendingBirths(LIFE, 100, kids)).toEqual([]);
  });

  it('a child born after the baseline is pending until seen', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [{ id: 'sam', birthWeeksLived: 101 }];
    expect(pendingBirths(LIFE, 101, kids)).toEqual(['sam']);
    // Deferred by the budget: still pending on a later week.
    expect(pendingBirths(LIFE, 105, kids)).toEqual(['sam']);
    markBirthsSeen(LIFE, ['sam']);
    expect(pendingBirths(LIFE, 105, kids)).toEqual([]);
  });

  it('twins (the same birth week) are one group', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [
      { id: 'b', birthWeeksLived: 110 },
      { id: 'a', birthWeeksLived: 110 },
    ];
    expect(pendingBirths(LIFE, 110, kids)).toEqual(['a', 'b']);
  });

  it('two births in different weeks show one after the other, earliest first', () => {
    pendingBirths(LIFE, 100, []);
    const kids = [
      { id: 'late', birthWeeksLived: 130 },
      { id: 'early', birthWeeksLived: 120 },
    ];
    expect(pendingBirths(LIFE, 130, kids)).toEqual(['early']);
    markBirthsSeen(LIFE, ['early']);
    expect(pendingBirths(LIFE, 130, kids)).toEqual(['late']);
  });

  it('ignores children without a finite birth week', () => {
    pendingBirths(LIFE, 100, []);
    expect(pendingBirths(LIFE, 120, [{ id: 'x' }, { id: 'y', birthWeeksLived: Number.NaN }])).toEqual([]);
  });

  it('keeps a record per life: a new life baselines on its own', () => {
    pendingBirths(LIFE, 100, []);
    const heirKids = [{ id: 'g2', birthWeeksLived: 400 }];
    // Generation 2 is first seen at 400: its existing child is history.
    expect(pendingBirths('lin-a:2', 400, heirKids)).toEqual([]);
    // Back on the first life, its own baseline still applies.
    expect(pendingBirths(LIFE, 150, [{ id: 'sam', birthWeeksLived: 140 }])).toEqual(['sam']);
  });

  it('marking an unknown life does nothing', () => {
    expect(() => markBirthsSeen('nobody:1', ['x'])).not.toThrow();
  });
});
