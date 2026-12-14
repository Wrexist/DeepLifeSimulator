/**
 * Who stands with the player on Home's plinth (Immersive 2 IM2 W3, IM3-08):
 * the partner or spouse, up to two children, and the car in use.
 *
 * Presentation only, read-only. The partner is the live `relationships`
 * record (spouse before partner, the rule `homeIdentityLine` and
 * `childParentSources` use, so the plinth, the identity line and the
 * children's faces agree); the children are `family.children`, oldest first
 * (`orderChildrenByAge`, the Family stage's order); the car is the ACTIVE
 * vehicle (`activeVehicleId`, set on the first purchase and by "Drive"), and
 * only a car or a motorcycle: a plane does not park on the drive.
 */
import type { GameState } from '@/contexts/game/types';
import { orderChildrenByAge } from '@/lib/family/familyPortrait';

/** Children drawn on the plinth; the rest are counted as "+N". */
export const HOUSEHOLD_MAX_CHILDREN = 2;

export interface HouseholdPerson {
  id: string;
  name: string;
  gender?: string;
  age?: number;
}

export interface HouseholdPartner extends HouseholdPerson {
  role: 'spouse' | 'partner';
}

export interface HouseholdChild extends HouseholdPerson {
  age: number;
}

export interface HomeHousehold {
  partner: HouseholdPartner | null;
  /** At most `HOUSEHOLD_MAX_CHILDREN`, oldest first. */
  children: HouseholdChild[];
  /** Children not drawn. */
  moreChildren: number;
  /**
   * The vehicle in use: its catalogue id, its name, and which generic
   * studio-night model draws it (`car-sedan` or `motorbike`).
   */
  car: { id: string; name: string; kind: 'car' | 'motorcycle' } | null;
}

type HouseholdState = Pick<GameState, 'relationships' | 'family' | 'vehicles' | 'activeVehicleId'>;

const EMPTY: HomeHousehold = { partner: null, children: [], moreChildren: 0, car: null };

function finiteAge(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function selectHousehold(state: HouseholdState | null | undefined): HomeHousehold {
  if (!state) return EMPTY;
  const rels = Array.isArray(state.relationships) ? state.relationships : [];
  const partnerRel = rels.find((r) => r?.type === 'spouse') ?? rels.find((r) => r?.type === 'partner');
  const partner: HouseholdPartner | null = partnerRel && typeof partnerRel.id === 'string'
    ? {
        id: partnerRel.id,
        name: partnerRel.name ?? '',
        gender: partnerRel.gender,
        age: typeof partnerRel.age === 'number' ? partnerRel.age : undefined,
        role: partnerRel.type === 'spouse' ? 'spouse' : 'partner',
      }
    : null;

  const kids = (Array.isArray(state.family?.children) ? state.family.children : [])
    .filter((c) => c && typeof c.id === 'string')
    .map((c) => ({ id: c.id, name: c.name ?? '', gender: c.gender, age: finiteAge(c.age) }));
  const ordered = orderChildrenByAge(kids);

  const vehicles = Array.isArray(state.vehicles) ? state.vehicles : [];
  const active = vehicles.find((v) => v?.id === state.activeVehicleId && v.owned !== false);
  const car = active && (active.type === 'car' || active.type === 'motorcycle')
    ? { id: active.id, name: active.name || (active.type === 'motorcycle' ? 'Your motorcycle' : 'Your car'), kind: active.type }
    : null;

  if (!partner && ordered.length === 0 && !car) return EMPTY;
  return {
    partner,
    children: ordered.slice(0, HOUSEHOLD_MAX_CHILDREN),
    moreChildren: Math.max(0, ordered.length - HOUSEHOLD_MAX_CHILDREN),
    car,
  };
}

/** True when nobody and nothing stands beside the player (today's look). */
export function householdEmpty(h: HomeHousehold): boolean {
  return !h.partner && h.children.length === 0 && !h.car;
}

/** One string per household, for a selector's equality check. */
export function householdKey(h: HomeHousehold): string {
  return JSON.stringify(h);
}

/**
 * The household in words for the scene's label: "With you: Sam, your spouse;
 * Mia, 6; Leo, 3; and 1 more child. Your car: Economy Sedan." Empty string for
 * an empty household.
 */
export function describeHousehold(h: HomeHousehold): string {
  const people: string[] = [];
  if (h.partner) people.push(`${h.partner.name || 'your partner'}, your ${h.partner.role}`);
  for (const child of h.children) people.push(`${child.name || 'your child'}, ${Math.floor(child.age)}`);
  if (h.moreChildren > 0) people.push(`and ${h.moreChildren} more ${h.moreChildren === 1 ? 'child' : 'children'}`);
  const parts: string[] = [];
  if (people.length > 0) parts.push(`With you: ${people.join('; ')}.`);
  if (h.car) parts.push(`Your ${h.car.kind === 'motorcycle' ? 'motorcycle' : 'car'}: ${h.car.name}.`);
  return parts.join(' ');
}
