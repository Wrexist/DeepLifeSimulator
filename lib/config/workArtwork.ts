/**
 * Which studio-night workplace a job is drawn in (immersive Stage 6, S2 §1
 * "Work target"). Returns a key of `studioNightArt`: the Work stage, the job
 * rows and the street / crime rows all read the art through this one table.
 *
 * `lib/` may not import values from `components/`, so the art table is
 * referenced by TYPE only here; `__tests__/work/workArtwork.test.ts` pins
 * every key below against the real `studioNightArt`.
 */
import type { studioNightArt } from '@/components/stage/studioNightArt';

export type WorkArtKey = keyof typeof studioNightArt;

/** Stable street-job ids, not translated labels. Unmapped jobs get no unrelated art. */
export const STREET_JOB_ART: Readonly<Record<string, WorkArtKey>> = {
  steal_from_cars: 'workLostItems',
  hack_public_wifi: 'workNetwork',
  drug_dealing: 'workRetail',
  steal_cars_basic: 'workVehicle',
  car_theft: 'workVehicle',
  wash_cars: 'workCleaning',
  sell_water: 'workRetail',
  delivery: 'workDelivery',
  food_delivery: 'workDelivery',
  dog_walking: 'workPetCare',
  lawn_mowing: 'workGarden',
  tutoring: 'workStudy',
  recycling: 'workRecycling',
};

/**
 * Careers by id + current title, first match wins. Order matters: "Teaching
 * Assistant" is a teacher before it is an assistant, "Engineering Manager" an
 * engineer before a manager, a bank's "VP of Retail Banking" a banker
 * before a shop worker, and a fast-food "Assistant Manager" still works
 * in a restaurant (the id is part of the haystack).
 */
const CAREER_ART: readonly (readonly [RegExp, WorkArtKey])[] = [
  [/food|cook|chef|restaurant/i, 'businessRestaurant'],
  [/doctor|nurse|medical|surgeon|veterinar|\bvet\b|therapist/i, 'destinationClinic'],
  [/janitor|clean/i, 'workCleaning'],
  [/bank|financ|accountant|accounting|analyst/i, 'businessBank'],
  [/retail|cashier|sales/i, 'workRetail'],
  [/teach|professor|tutor|research|scientist/i, 'destinationUniversity'],
  [/driver|mechanic|truck/i, 'workVehicle'],
  [/developer|engineer|programmer|technician|software/i, 'businessAi'],
  [/artist|musician|design|writer|reporter|journalist|creative|celebrity|influencer/i, 'destinationStudio'],
  [/trainer|athlete|fitness/i, 'destinationGym'],
  [/farm/i, 'workGarden'],
  [/office|manager|assistant/i, 'businessRealestate'],
];

/** Every career has a place: an office is the default workplace. */
export const DEFAULT_CAREER_ART: WorkArtKey = 'businessRealestate';

export function workArtwork(id: string | undefined, title: string, career: boolean): WorkArtKey | undefined {
  if (!career) return id ? STREET_JOB_ART[id] : undefined;
  const haystack = `${id ?? ''} ${title}`;
  for (const [pattern, key] of CAREER_ART) {
    if (pattern.test(haystack)) return key;
  }
  return DEFAULT_CAREER_ART;
}

/** Every key this module can return, for the registration test. */
export function allWorkArtKeys(): WorkArtKey[] {
  return Array.from(new Set<WorkArtKey>([
    ...Object.values(STREET_JOB_ART),
    ...CAREER_ART.map(([, key]) => key),
    DEFAULT_CAREER_ART,
  ]));
}
