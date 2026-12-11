/**
 * The family portrait's pure rules (immersive Stage 6, S2 L3): figure order,
 * figure size by age, the lamp, and which family action leads the tier-1 card.
 */
import { createTestGameState } from '../helpers/createTestGameState';
import type { Relationship } from '@/contexts/game/types';
import {
  FULL_HEIGHT_AGE,
  MIN_CHILD_SCALE,
  childFigureScale,
  familyLampOn,
  orderChildrenByAge,
  pickFamilyAction,
  portraitFigures,
} from '@/lib/family/familyPortrait';

describe('childFigureScale', () => {
  it('is half an adult at birth and a full adult at 18', () => {
    expect(childFigureScale(0)).toBe(MIN_CHILD_SCALE);
    expect(childFigureScale(FULL_HEIGHT_AGE)).toBe(1);
    expect(childFigureScale(40)).toBe(1);
  });

  it('grows with age', () => {
    expect(childFigureScale(3)).toBeLessThan(childFigureScale(9));
    expect(childFigureScale(9)).toBeLessThan(childFigureScale(15));
  });

  it('treats a missing or broken age as a newborn instead of throwing', () => {
    expect(childFigureScale(undefined)).toBe(MIN_CHILD_SCALE);
    expect(childFigureScale(Number.NaN)).toBe(MIN_CHILD_SCALE);
    expect(childFigureScale(-4)).toBe(MIN_CHILD_SCALE);
  });
});

describe('portrait order', () => {
  const kids = [
    { id: 'baby', age: 1 },
    { id: 'teen', age: 14 },
    { id: 'kid', age: 8 },
  ];

  it('orders children oldest first and keeps ties stable', () => {
    expect(orderChildrenByAge(kids).map((k) => k.id)).toEqual(['teen', 'kid', 'baby']);
    const twins = [
      { id: 'a', age: 5 },
      { id: 'b', age: 5 },
    ];
    expect(orderChildrenByAge(twins).map((k) => k.id)).toEqual(['a', 'b']);
  });

  it('stands the player, then the partner, then the children by age', () => {
    const figures = portraitFigures({ id: 'alex' }, kids);
    expect(figures.map((f) => f.key)).toEqual(['player', 'alex', 'teen', 'kid', 'baby']);
    expect(figures.map((f) => f.role)).toEqual(['player', 'partner', 'child', 'child', 'child']);
    expect(figures[2].scale).toBeGreaterThan(figures[4].scale);
  });

  it('a single life is just the player', () => {
    expect(portraitFigures(null, [])).toEqual([{ key: 'player', role: 'player', scale: 1 }]);
  });
});

describe('familyLampOn', () => {
  const rel = (over: Partial<Relationship>): Relationship =>
    ({ id: 'r', name: 'R', type: 'friend', relationshipScore: 50, ...over }) as Relationship;

  it('is lit by any close bond, the same closeCircle rule Home uses', () => {
    const state = createTestGameState();
    expect(familyLampOn({ ...state, relationships: [] })).toBe(false);
    expect(familyLampOn({ ...state, relationships: [rel({ relationshipScore: 59 })] })).toBe(false);
    expect(familyLampOn({ ...state, relationships: [rel({ relationshipScore: 60 })] })).toBe(true);
    expect(familyLampOn({ ...state, relationships: [rel({ type: 'partner', relationshipScore: 82 })] })).toBe(true);
  });

  it('a child alone does not light it (closeCircle excludes children)', () => {
    const state = createTestGameState();
    expect(familyLampOn({ ...state, relationships: [rel({ type: 'child', relationshipScore: 90 })] })).toBe(false);
  });
});

describe('pickFamilyAction', () => {
  it('leads with the first AVAILABLE action by priority, whatever order it is given in', () => {
    const picked = pickFamilyAction([
      { id: 'try_for_baby', lockedReason: null },
      { id: 'move_in', lockedReason: null },
      { id: 'propose', lockedReason: 'Needs 60% bond' },
    ]);
    expect(picked).toEqual({ option: { id: 'move_in', lockedReason: null }, available: true });
  });

  it('the agreed wedding outranks everything', () => {
    expect(
      pickFamilyAction([
        { id: 'try_for_baby', lockedReason: null },
        { id: 'plan_wedding', lockedReason: null },
      ])?.option.id,
    ).toBe('plan_wedding');
  });

  it('when everything is locked, says what the next step needs', () => {
    const picked = pickFamilyAction([
      { id: 'try_for_baby', lockedReason: 'Move in together or get engaged first' },
      { id: 'propose', lockedReason: 'Needs 60% bond' },
    ]);
    expect(picked).toEqual({ option: { id: 'propose', lockedReason: 'Needs 60% bond' }, available: false });
  });

  it('nothing to offer is null', () => {
    expect(pickFamilyAction([])).toBeNull();
  });
});
