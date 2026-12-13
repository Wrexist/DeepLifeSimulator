/**
 * useAppBack — Android hardware back inside a hosted app steps back ONE level.
 *
 * Swarm 3 APP-2: the launcher was the only place that listened for hardware
 * back, and it closes the whole app. So from a Mail message, a Bank account
 * page, a Hustle company or a Pulse post, system back dropped the player on
 * the launcher grid instead of the screen they came from.
 *
 * One mechanism, not one `BackHandler` per app. The launcher owns the only
 * hardware-back listener and a small stack of app back handlers. An app
 * registers a handler while it has a sub-view open:
 *
 *   useAppBack(detail != null, () => setDetail(null));
 *
 * On a back press the launcher asks the newest registered handler first (so a
 * conversation inside the Pulse DMs screen closes before the DMs screen does),
 * and only closes the app when nothing is registered. Ordering is the stack's,
 * never `BackHandler`'s registration order, which changes whenever an effect
 * re-runs.
 *
 * Outside a launcher (an app rendered on its own, as in tests or a preview)
 * the hook falls back to a direct `BackHandler` listener, so it still works.
 *
 * Constraint: the stack follows effect order, and React runs a child's effects
 * before its parent's in one commit. Open nested levels on separate commits
 * (one tap each, as every caller does today). A deep link that activates a
 * parent level and a child level in the SAME commit would put the parent on
 * top, so back would close the outer level first; give registrations a depth
 * before adding one.
 */
import { createContext, useContext, useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

export interface AppBackRegistry {
  /** Add a handler on top of the stack; returns its remover. */
  register: (handler: () => void) => () => void;
  /** Run the newest handler. True when one ran (the press is consumed). */
  handle: () => boolean;
  /** How many handlers are registered (for tests and diagnostics). */
  size: () => number;
}

export function createAppBackRegistry(): AppBackRegistry {
  const stack: (() => void)[] = [];
  return {
    register(handler) {
      stack.push(handler);
      return () => {
        const i = stack.lastIndexOf(handler);
        if (i >= 0) stack.splice(i, 1);
      };
    },
    handle() {
      const top = stack[stack.length - 1];
      if (!top) return false;
      top();
      return true;
    },
    size: () => stack.length,
  };
}

export const AppBackContext = createContext<AppBackRegistry | null>(null);

/**
 * While `active`, a hardware back press calls `onBack` instead of closing the
 * app. `onBack` may change between renders; the latest one runs.
 */
export function useAppBack(active: boolean, onBack: () => void): void {
  const registry = useContext(AppBackContext);
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return undefined;
    const run = () => latest.current();
    if (registry) return registry.register(run);
    if (Platform.OS !== 'android') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      run();
      return true;
    });
    return () => subscription.remove();
  }, [active, registry]);
}
