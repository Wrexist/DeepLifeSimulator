/**
 * The startup globals `app/_layout.tsx` installs at module evaluation
 * (swarm pass 2, STAB-7).
 *
 * This suite used to reinstall `ErrorUtils`, `RCTFatal` and
 * `__STARTUP_HEALTH_CHECK__` in its own `beforeEach` and then assert that they
 * existed, read `__IOS_VERSION_INFO__` as an object (production sets a
 * function), skipped every check behind an `if`, and waited 600 ms twice to
 * read a static fixture from `jest.setup.js`. It could not fail. These tests
 * load the real module and check what it actually installs.
 */
import { loadLayout, type LoadedLayout } from '../helpers/loadLayout';

describe('app/_layout startup globals', () => {
  let layout: LoadedLayout;

  beforeEach(() => {
    layout = loadLayout();
  });

  afterEach(() => {
    layout.dispose();
  });

  it('stubs RCTFatal with a no-op so a native abort cannot fire from JS', () => {
    expect.hasAssertions();
    const rctFatal = layout.globals().RCTFatal;
    expect(typeof rctFatal).toBe('function');
    expect(() => (rctFatal as (e?: unknown) => unknown)(new Error('native abort'))).not.toThrow();
    // A no-op: it does not route into the boot fatal screen.
    expect(layout.earlyError()).toBeNull();
  });

  it('exposes the early-init-error getter, empty until something is captured', () => {
    expect.hasAssertions();
    expect(typeof layout.globals().__EARLY_INIT_ERROR__).toBe('function');
    expect(layout.earlyError()).toBeNull();
  });

  it('installs an onunhandledrejection handler', () => {
    expect.hasAssertions();
    expect(typeof layout.globals().onunhandledrejection).toBe('function');
  });

  it('the startup health check is not ready at evaluation and becomes ready after the deferred pass', () => {
    expect.hasAssertions();
    const getter = layout.globals().__STARTUP_HEALTH_CHECK__ as () => { ready: boolean; failedModules: string[] };
    expect(typeof getter).toBe('function');
    expect(getter().ready).toBe(false);
    jest.advanceTimersByTime(1);
    expect(getter().ready).toBe(true);
    expect(getter().failedModules).toEqual([]);
  });

  it('exposes iOS version info as a getter (the production shape), after the deferred detection', () => {
    expect.hasAssertions();
    expect(layout.globals().__IOS_VERSION_INFO__).toBeUndefined();
    jest.advanceTimersByTime(1);
    const getter = layout.globals().__IOS_VERSION_INFO__;
    expect(typeof getter).toBe('function');
    // The jest RN mock reports Platform.Version as the number 17; detection
    // must survive a non-string version rather than throw out of the timer.
    expect(() => (getter as () => unknown)()).not.toThrow();
  });
});
