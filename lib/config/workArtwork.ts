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
    ...(Object.values(UPGRADED_ART) as WorkArtKey[]),
  ]));
}

// ---------------------------------------------------------------------------
// Immersive 2 Stage B (IM2 W7): the workplace tells you where you are on the
// ladder. Two things move with the career level, both presentation only:
//
//   1. The place itself. The default office (`businessRealestate`) becomes
//      the corner office (`officeExec`) from UPGRADE_SHARE of the ladder up.
//   2. Which working lights are on. The screen (or LED) from the first rung,
//      the desk lamp from LAMP_SHARE, the window only at the top rung.

/** Where the player stands on a ladder, 0 (first rung) to 1 (top). A one-rung ladder is the top. */
export function ladderShare(level: number | undefined, levelCount: number | undefined): number {
  const count = typeof levelCount === 'number' && Number.isFinite(levelCount) ? Math.floor(levelCount) : 0;
  if (count <= 1) return 1;
  const lv = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : 0;
  return Math.max(0, Math.min(1, lv / (count - 1)));
}

/** From this share of the ladder the default office is drawn as the corner office. */
export const UPGRADE_SHARE = 0.6;
/** From this share the desk lamp is on (staying late is a senior's light). */
export const LAMP_SHARE = 0.4;

/** Base workplace -> the upgraded one drawn for the upper part of the ladder. */
export const UPGRADED_ART: Readonly<Partial<Record<WorkArtKey, WorkArtKey>>> = {
  businessRealestate: 'officeExec',
};

/** The workplace for a career at a ladder share: the upgraded place from UPGRADE_SHARE up. */
export function workArtworkTiered(id: string | undefined, title: string, share: number): WorkArtKey {
  const base = workArtwork(id, title, true) ?? DEFAULT_CAREER_ART;
  return share >= UPGRADE_SHARE ? UPGRADED_ART[base] ?? base : base;
}

/**
 * Is a working light on at this ladder share? `screen` and `led` from the
 * first rung, `lamp` from LAMP_SHARE, `window` at the top rung only.
 */
export function workLightOn(part: string, share: number): boolean {
  if (part === 'screen' || part === 'led') return true;
  if (part === 'lamp') return share >= LAMP_SHARE;
  if (part === 'window') return share >= 1;
  return false;
}
