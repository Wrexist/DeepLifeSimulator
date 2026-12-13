/**
 * What buying a phone or a computer actually opens, read from the unlock
 * registry instead of promised in copy (swarm 3, TXT-1).
 *
 * The Market's purchase dialog used to say "This unlocks the phone apps:
 * Bank, Spark and Pulse" to a first-life player for whom Bank waits on
 * Chapter 1 and Spark and Pulse on Chapter 2. The line is now built from
 * `isFeatureUnlocked` / `unlockRequirement`, so it names what opens today and
 * says when the rest will.
 */
import type { GameState } from '@/contexts/game/types';
import { isFeatureUnlocked, unlockRequirement } from './featureUnlocks';

export type DeviceId = 'smartphone' | 'computer';

interface DeviceApp {
  /** Feature id in `FEATURE_UNLOCKS` (`app:<launcher id>`). */
  feature: string;
  /** The launcher name (`components/launcher/appCatalog.ts`). */
  name: string;
}

/** The apps each device's dialog names. Kept in step with the launcher names. */
export const DEVICE_FEATURED_APPS: Record<DeviceId, readonly DeviceApp[]> = {
  smartphone: [
    { feature: 'app:mail', name: 'DeepMail' },
    { feature: 'app:bank', name: 'Bank' },
    { feature: 'app:tinder', name: 'Spark' },
    { feature: 'app:social', name: 'Pulse' },
  ],
  computer: [
    { feature: 'app:realestate', name: 'Real Estate' },
    { feature: 'app:bitcoin', name: 'Crypto' },
    { feature: 'app:gaming', name: 'YouVideo' },
  ],
};

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function lowerFirst(text: string): string {
  return text ? text[0].toLowerCase() + text.slice(1) : text;
}

/**
 * One short paragraph for the purchase dialog: which of the device's apps
 * open now, and the chapter each locked one waits on.
 */
export function deviceAppsLine(state: GameState | undefined | null, device: DeviceId): string {
  const apps = DEVICE_FEATURED_APPS[device];
  const label = device === 'smartphone' ? 'phone' : 'computer';
  const open = apps.filter((a) => isFeatureUnlocked(state, a.feature)).map((a) => a.name);
  if (open.length === apps.length) return `This opens the ${label} apps: ${joinNames(open)}.`;

  // Group the locked apps by the requirement they wait on, in registry order.
  const groups = new Map<string, string[]>();
  for (const app of apps) {
    if (isFeatureUnlocked(state, app.feature)) continue;
    const req = unlockRequirement(state, app.feature);
    groups.set(req, [...(groups.get(req) ?? []), app.name]);
  }

  const parts: string[] = [];
  if (open.length > 0) parts.push(`This opens ${joinNames(open)} now.`);
  for (const [req, names] of groups) {
    const verb = names.length === 1 ? 'opens' : 'open';
    parts.push(`${joinNames(names)} ${verb} when you ${lowerFirst(req)}.`);
  }
  return parts.join(' ');
}
