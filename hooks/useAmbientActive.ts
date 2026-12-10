/**
 * useAmbientActive — may an AMBIENT (decorative, looping) animation run now?
 *
 * True only when all three hold:
 *  1. the screen that renders the caller is focused (react-navigation focus,
 *     the same signal `useIsFocused` reads). A component rendered OUTSIDE any
 *     navigator — a root-level overlay, a test harness — has no screen to lose
 *     focus, so it counts as focused;
 *  2. the app is in the foreground (`AppState` 'active');
 *  3. the OS "Reduce Motion" setting is off (`useReducedMotion`).
 *
 * Every `Animated.loop(` in components/, app/ and hooks/ starts only while this
 * is true and stops, resetting to its rest value, when it turns false — a glow
 * behind another tab or a backgrounded app is pure battery cost. A loop that is
 * load-bearing feedback (a busy spinner) may stay ungated, but must say so with
 * an `// ambient-exempt: <reason>` comment. `__tests__/tooling/ambientLoopGuard`
 * enforces both halves.
 *
 * Why not `useIsFocused()` directly: it THROWS outside a navigator, and several
 * loop owners (modals, popups, the HUD) are rendered from layouts. Reading the
 * navigation context gives the same answer inside a screen and a safe default
 * outside one.
 */

import * as React from 'react';
import { useContext, useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as ReactNavigation from '@react-navigation/native';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** The slice of the navigation object this hook uses. */
interface FocusSource {
  isFocused?: () => boolean;
  addListener?: (event: 'focus' | 'blur', callback: () => void) => (() => void) | undefined;
}

// A context nobody provides: stands in when the navigation library (or a test
// mock of it) exports no `NavigationContext`, so `useContext` always receives a
// real context and the hook order never changes.
const NoNavigationContext = React.createContext<FocusSource | undefined>(undefined);

const NavigationFocusContext: React.Context<FocusSource | undefined> =
  ('NavigationContext' in ReactNavigation && ReactNavigation.NavigationContext
    ? (ReactNavigation.NavigationContext as unknown as React.Context<FocusSource | undefined>)
    : NoNavigationContext);

function readFocused(navigation: FocusSource | undefined): boolean {
  if (!navigation || typeof navigation.isFocused !== 'function') return true;
  try {
    return navigation.isFocused();
  } catch {
    return true;
  }
}

/** Unknown / not-yet-reported states read as foreground, like a fresh launch. */
function isForeground(state: AppStateStatus | null | undefined): boolean {
  return state !== 'background' && state !== 'inactive';
}

export function useScreenFocused(enabled = true): boolean {
  const navigation = useContext(NavigationFocusContext);
  const [focused, setFocused] = useState(() => readFocused(navigation));

  useEffect(() => {
    if (!enabled) return undefined;
    setFocused(readFocused(navigation));
    if (!navigation || typeof navigation.addListener !== 'function') return undefined;
    const unsubscribers: ((() => void) | undefined)[] = [];
    try {
      unsubscribers.push(navigation.addListener('focus', () => setFocused(true)));
      unsubscribers.push(navigation.addListener('blur', () => setFocused(false)));
    } catch {
      // A navigation object without events cannot blur; stay focused.
    }
    return () => {
      unsubscribers.forEach((unsubscribe) => {
        try {
          unsubscribe?.();
        } catch {
          // Teardown must not throw.
        }
      });
    };
  }, [navigation, enabled]);

  return focused;
}

export function useAppForeground(enabled = true): boolean {
  const [foreground, setForeground] = useState(() => isForeground(AppState?.currentState));

  useEffect(() => {
    if (!enabled) return undefined;
    setForeground(isForeground(AppState?.currentState));
    let subscription: { remove?: () => void } | undefined;
    try {
      if (typeof AppState?.addEventListener === 'function') {
        subscription = AppState.addEventListener('change', (next) => setForeground(isForeground(next)));
      }
    } catch {
      // No AppState events: never report background.
    }
    return () => {
      try {
        subscription?.remove?.();
      } catch {
        // Teardown must not throw.
      }
    };
  }, [enabled]);

  return foreground;
}

/**
 * @param enabled  Pass `false` for an instance that will not animate anyway (a
 *   list avatar): it then subscribes to nothing and returns false. Lets a
 *   component mounted dozens of times stay free of per-instance listeners.
 */
export function useAmbientActive(enabled = true): boolean {
  const focused = useScreenFocused(enabled);
  const foreground = useAppForeground(enabled);
  const reduced = useReducedMotion();
  return enabled && focused && foreground && !reduced;
}

export default useAmbientActive;
