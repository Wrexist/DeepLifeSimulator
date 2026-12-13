/**
 * One cached copy of the OS motion and transparency preferences (A11Y-1).
 *
 * `useReducedMotion` and `useReduceTransparency` used to ask the OS from every
 * component that mounted them: `useState(false)`, then the real answer once
 * `isReduceMotionEnabled()` resolved. The first frame therefore always read
 * "not reduced", so a Sheet, moment or ambient loop that mounts already open
 * started its entrance before the answer arrived, for exactly the players who
 * asked for no motion. It also meant ~70 native queries and listeners where
 * two will do.
 *
 * Now the question is asked ONCE, at boot (`initMotionPrefs()` from
 * `app/_layout.tsx`), the answer is cached here, and one listener per setting
 * keeps it current. The hooks read it through `useSyncExternalStore` with the
 * cached value as the first snapshot, so a component that mounts after boot
 * sees the real answer on its first render. The boot query resolves long before
 * any sheet can open; until it does, "unknown" reads as "not reduced", which is
 * the answer the old hooks started with.
 *
 * Same survivability rules as before: a missing or rejecting API reads as
 * "off" and never throws. No top-level side effects: nothing happens until a
 * caller initialises or subscribes.
 */
import { AccessibilityInfo } from 'react-native';

type PrefKey = 'reduceMotion' | 'reduceTransparency';

interface PrefState {
  value: boolean;
  /** True once the OS answered (or a listener fired). */
  known: boolean;
  listeners: Set<() => void>;
  started: boolean;
  subscription?: { remove?: () => void };
}

const prefs: Record<PrefKey, PrefState> = {
  reduceMotion: { value: false, known: false, listeners: new Set(), started: false },
  reduceTransparency: { value: false, known: false, listeners: new Set(), started: false },
};

const QUERY: Record<PrefKey, 'isReduceMotionEnabled' | 'isReduceTransparencyEnabled'> = {
  reduceMotion: 'isReduceMotionEnabled',
  reduceTransparency: 'isReduceTransparencyEnabled',
};

function setPref(key: PrefKey, next: boolean): void {
  const p = prefs[key];
  p.known = true;
  if (p.value === next) return;
  p.value = next;
  p.listeners.forEach((l) => {
    try {
      l();
    } catch {
      // One listener must not stop the others.
    }
  });
}

function start(key: PrefKey): Promise<void> {
  const p = prefs[key];
  if (p.started) return Promise.resolve();
  p.started = true;
  let pending: Promise<void> = Promise.resolve();
  try {
    const query = AccessibilityInfo?.[QUERY[key]];
    if (typeof query === 'function') {
      pending = Promise.resolve(query.call(AccessibilityInfo))
        .then((value) => setPref(key, !!value))
        .catch(() => {
          // A rejected query is just "not reduced".
        });
    }
    // Called directly: RN types `addEventListener` as an overload set.
    if (typeof AccessibilityInfo?.addEventListener === 'function') {
      p.subscription =
        key === 'reduceMotion'
          ? AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => setPref(key, !!v))
          : AccessibilityInfo.addEventListener('reduceTransparencyChanged', (v) => setPref(key, !!v));
    }
  } catch {
    // Platform without the API: stay at "not reduced".
  }
  return pending;
}

/**
 * Ask the OS once for both settings and keep one listener on each. Idempotent.
 * Resolves when both first answers are in (or have failed).
 */
export function initMotionPrefs(): Promise<void> {
  return Promise.all([start('reduceMotion'), start('reduceTransparency')]).then(() => undefined);
}

function makeChannel(key: PrefKey) {
  return {
    subscribe(listener: () => void): () => void {
      // A component that mounts before boot still triggers the one query.
      void start(key);
      prefs[key].listeners.add(listener);
      return () => {
        prefs[key].listeners.delete(listener);
      };
    },
    getSnapshot(): boolean {
      return prefs[key].value;
    },
  };
}

export const reduceMotionChannel = makeChannel('reduceMotion');
export const reduceTransparencyChannel = makeChannel('reduceTransparency');

/** The cached Reduce Motion answer, for non-React callers. */
export function isReduceMotionCached(): boolean {
  return prefs.reduceMotion.value;
}

/** Whether the OS has answered the Reduce Motion question yet. */
export function isReduceMotionKnown(): boolean {
  return prefs.reduceMotion.known;
}

/** Test-only: forget everything, so each test starts from a cold store. */
export function __resetMotionPrefsForTests(): void {
  (Object.keys(prefs) as PrefKey[]).forEach((key) => {
    const p = prefs[key];
    try {
      p.subscription?.remove?.();
    } catch {
      // ignore
    }
    p.value = false;
    p.known = false;
    p.started = false;
    p.subscription = undefined;
    p.listeners.clear();
  });
}
