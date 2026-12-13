/**
 * Who stands on Home's plinth (Immersive 2 IM2 W3, IM3-08).
 */
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { ChildInfo, Relationship, Vehicle } from '@/contexts/game/types';
import { createVehicleFromTemplate, getVehicleTemplate } from '@/lib/vehicles/vehicles';
import {
  HOUSEHOLD_MAX_CHILDREN,
  describeHousehold,
  householdEmpty,
  householdKey,
  selectHousehold,
} from '@/lib/home/homeHousehold';

function rel(id: string, type: Relationship['type'], name = id): Relationship {
  return { id, name, type, relationshipScore: 70, personality: 'kind', gender: 'female', age: 30 };
}
function child(id: string, age: number): ChildInfo {
  return { id, name: id.toUpperCase(), type: 'child', relationshipScore: 80, personality: 'kind', gender: 'male', age };
}
function car(id: string): Vehicle {
  const template = getVehicleTemplate(id);
  if (!template) throw new Error(`no template ${id}`);
  return createVehicleFromTemplate(template, 0);
}

describe('selectHousehold', () => {
  it('an empty life is an empty household (today\'s look)', () => {
    const h = selectHousehold(createTestGameState({ relationships: [], vehicles: [] }));
    expect(householdEmpty(h)).toBe(true);
    expect(describeHousehold(h)).toBe('');
  });

  it('prefers the spouse over a partner listed first', () => {
    const state = createTestGameState({ relationships: [rel('p', 'partner'), rel('s', 'spouse', 'Sam')] });
    expect(selectHousehold(state).partner).toMatchObject({ id: 's', name: 'Sam', role: 'spouse' });
  });

  it('draws two children, oldest first, and counts the rest', () => {
    const state = createTestGameState({
      relationships: [],
      family: { ...createTestGameState().family, children: [child('a', 2), child('b', 9), child('c', 5)] },
    });
    const h = selectHousehold(state);
    expect(h.children.map((c) => c.id)).toEqual(['b', 'c']);
    expect(h.children).toHaveLength(HOUSEHOLD_MAX_CHILDREN);
    expect(h.moreChildren).toBe(1);
  });

  it('the car is the active one, and only a car or a motorcycle', () => {
    const sedan = car('economy_sedan');
    expect(selectHousehold(createTestGameState({ vehicles: [sedan], activeVehicleId: sedan.id })).car).toEqual({
      id: 'economy_sedan', name: sedan.name, kind: 'car',
    });
    const bike: Vehicle = { ...sedan, id: 'bike_x', type: 'motorcycle' };
    expect(selectHousehold(createTestGameState({ vehicles: [bike], activeVehicleId: 'bike_x' })).car).toMatchObject({
      id: 'bike_x', kind: 'motorcycle',
    });
    expect(selectHousehold(createTestGameState({ vehicles: [sedan], activeVehicleId: undefined })).car).toBeNull();
    const plane: Vehicle = { ...sedan, id: 'light_jet', type: 'plane' };
    expect(selectHousehold(createTestGameState({ vehicles: [plane], activeVehicleId: 'light_jet' })).car).toBeNull();
  });

  it('says the household in words', () => {
    const sedan = car('economy_sedan');
    const state = createTestGameState({
      relationships: [rel('s', 'spouse', 'Sam')],
      family: { ...createTestGameState().family, children: [child('mia', 6), child('leo', 3), child('ada', 1)] },
      vehicles: [sedan],
      activeVehicleId: sedan.id,
    });
    expect(describeHousehold(selectHousehold(state))).toBe(
      `With you: Sam, your spouse; MIA, 6; LEO, 3; and 1 more child. Your car: ${sedan.name}.`,
    );
  });

  it('the key changes only when the household does', () => {
    const a = selectHousehold(createTestGameState({ relationships: [rel('s', 'spouse')] }));
    const b = selectHousehold(createTestGameState({ relationships: [rel('s', 'spouse')] }));
    expect(householdKey(a)).toBe(householdKey(b));
    const c = selectHousehold(createTestGameState({ relationships: [rel('t', 'spouse')] }));
    expect(householdKey(a)).not.toBe(householdKey(c));
  });

  it('tolerates missing slices', () => {
    expect(householdEmpty(selectHousehold(null))).toBe(true);
  });
});

describe('jury B: a motorcycle is not called a car', () => {
  it('says motorcycle in the label', () => {
    const h = { partner: null, children: [], moreChildren: 0, car: { id: 'm', name: 'Street 500', kind: 'motorcycle' as const } };
    expect(describeHousehold(h)).toBe('Your motorcycle: Street 500.');
  });
});
