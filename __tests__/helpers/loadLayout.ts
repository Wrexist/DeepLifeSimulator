/**
 * Load the REAL `app/_layout` module against a fake `ErrorUtils`, so a test can
 * drive the global handlers production installs (swarm pass 2, STAB-7).
 *
 * `jest.setup.js` no longer fakes any startup global. The module installs its
 * handlers at evaluation time, so the fake has to be in place BEFORE the
 * require, and every load gets a fresh module registry (`isolateModules`) so
 * module-level state such as `layoutEarlyError` starts empty.
 *
 * Fake timers stay on for the life of a load: `_layout` schedules deferred
 * work (crash recovery at 100 ms, the module audit at 500 ms) that must not
 * fire after the test has finished.
 */
import type React from 'react';

type GlobalHandler = (error: unknown, isFatal?: boolean) => unknown;
type RejectionHandler = (event: unknown) => unknown;

interface QueuedErrorShape {
  message: string;
  isFatal: boolean;
  type?: string;
}

interface EarlyErrorShape {
  message: string;
  isFatal?: boolean;
  stack?: string;
}

/** The startup globals `_layout` reads and writes, by name. */
interface StartupGlobals {
  ErrorUtils?: unknown;
  RCTFatal?: unknown;
  onunhandledrejection?: unknown;
  __errorQueue?: unknown;
  __EARLY_INIT_ERROR__?: unknown;
  __STARTUP_HEALTH_CHECK__?: unknown;
  __IOS_VERSION_INFO__?: unknown;
  __MODULE_AUDIT_REPORT__?: unknown;
}

const STARTUP_KEYS: Array<keyof StartupGlobals> = [
  'ErrorUtils',
  'RCTFatal',
  'onunhandledrejection',
  '__errorQueue',
  '__EARLY_INIT_ERROR__',
  '__STARTUP_HEALTH_CHECK__',
  '__IOS_VERSION_INFO__',
  '__MODULE_AUDIT_REPORT__',
];

export interface FakeErrorUtils {
  setGlobalHandler: jest.Mock<void, [GlobalHandler]>;
  getGlobalHandler: jest.Mock<GlobalHandler | undefined, []>;
  originalHandler: jest.Mock;
}

export interface LoadedLayout {
  errorUtils: FakeErrorUtils;
  /** The handler `_layout` registered with `ErrorUtils.setGlobalHandler`. */
  handler(): GlobalHandler;
  /** The `onunhandledrejection` `_layout` installed. */
  rejectionHandler(): RejectionHandler;
  /** What `global.__EARLY_INIT_ERROR__()` returns: the boot fatal screen's input. */
  earlyError(): EarlyErrorShape | null;
  errorQueue(): QueuedErrorShape[];
  globals(): StartupGlobals;
  RootLayout: React.ComponentType;
  /**
   * React and the test renderer from the SAME isolated registry as the module.
   * Rendering `RootLayout` with the test file's own copies fails on hooks:
   * `isolateModules` gave the layout a second React instance.
   */
  React: typeof import('react');
  TestRenderer: typeof import('react-test-renderer');
  /** `logger.error` of the isolated `utils/logger`, spied before the module loaded. */
  loggerError: jest.SpyInstance;
  dispose(): void;
}

function startupGlobals(): StartupGlobals {
  return globalThis as unknown as StartupGlobals;
}

export interface LoadLayoutOptions {
  previousRejectionHandler?: RejectionHandler;
  /**
   * Runs INSIDE the isolated registry, before `_layout` is required, so a test
   * can `jest.doMock` a module the layout imports (e.g. the save check).
   */
  beforeLoad?: () => void;
}

export function loadLayout(opts: LoadLayoutOptions = {}): LoadedLayout {
  const g = startupGlobals();
  const saved: StartupGlobals = {};
  for (const k of STARTUP_KEYS) saved[k] = g[k];
  for (const k of STARTUP_KEYS) delete g[k];

  jest.useFakeTimers();

  let installed: GlobalHandler | undefined;
  const originalHandler = jest.fn();
  const errorUtils: FakeErrorUtils = {
    originalHandler,
    setGlobalHandler: jest.fn((h: GlobalHandler) => {
      installed = h;
    }),
    getGlobalHandler: jest.fn(() => installed ?? originalHandler),
  };
  g.ErrorUtils = errorUtils;
  if (opts.previousRejectionHandler) g.onunhandledrejection = opts.previousRejectionHandler;

  let RootLayout: React.ComponentType | undefined;
  let IsolatedReact: typeof import('react') | undefined;
  let IsolatedRenderer: typeof import('react-test-renderer') | undefined;
  let loggerError: jest.SpyInstance | undefined;
  const restore = () => {
    jest.clearAllTimers();
    jest.useRealTimers();
    for (const k of STARTUP_KEYS) delete g[k];
    for (const k of STARTUP_KEYS) if (saved[k] !== undefined) g[k] = saved[k];
  };
  try {
    jest.isolateModules(() => {
      // react-native-gesture-handler ships an untransformed TS spec that jest
      // cannot parse; `_layout` only uses its root view as a wrapper.
      jest.doMock('react-native-gesture-handler', () => ({
        GestureHandlerRootView: ({ children }: { children?: React.ReactNode }) => children ?? null,
      }));
      opts.beforeLoad?.();
      const { logger } = require('@/utils/logger') as typeof import('@/utils/logger');
      loggerError = jest.spyOn(logger, 'error').mockImplementation(() => {});
      // The default export is the component; the module's side effects are the point.
      const mod = require('@/app/_layout') as { default: React.ComponentType };
      RootLayout = mod.default;
      IsolatedReact = require('react') as typeof import('react');
      IsolatedRenderer = require('react-test-renderer') as typeof import('react-test-renderer');
    });
  } catch (error) {
    restore();
    throw error;
  }

  return {
    errorUtils,
    handler() {
      if (!installed) throw new Error('app/_layout did not register a global handler');
      return installed;
    },
    rejectionHandler() {
      const h = g.onunhandledrejection;
      if (typeof h !== 'function') throw new Error('app/_layout did not install onunhandledrejection');
      return h as RejectionHandler;
    },
    earlyError() {
      const getter = g.__EARLY_INIT_ERROR__;
      if (typeof getter !== 'function') throw new Error('app/_layout did not expose __EARLY_INIT_ERROR__');
      return (getter as () => EarlyErrorShape | null)();
    },
    errorQueue() {
      return Array.isArray(g.__errorQueue) ? (g.__errorQueue as QueuedErrorShape[]) : [];
    },
    globals: () => g,
    RootLayout: RootLayout as React.ComponentType,
    React: IsolatedReact as typeof import('react'),
    TestRenderer: IsolatedRenderer as typeof import('react-test-renderer'),
    loggerError: loggerError as jest.SpyInstance,
    dispose: restore,
  };
}
