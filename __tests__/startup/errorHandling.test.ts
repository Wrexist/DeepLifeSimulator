/**
 * The REAL global error handlers in `app/_layout.tsx` (swarm pass 2, STAB-7).
 *
 * This suite used to assert on stand-ins that `jest.setup.js` installed (its
 * own `ErrorUtils` whose handler pushed into its own `__errorQueue`), so it
 * passed whatever `_layout` did. That is how STAB-5 (every non-fatal error
 * after boot raised the "App Initialization Error" screen) went unpinned.
 *
 * Each test loads `app/_layout` in a fresh module registry, against a fake
 * `ErrorUtils` installed first, and drives the handler the module itself
 * registered.
 */
import type TestRendererTypes from 'react-test-renderer';
import { loadLayout, type LoadedLayout } from '../helpers/loadLayout';

describe('app/_layout global error handlers', () => {
  let layout: LoadedLayout;

  beforeEach(() => {
    layout = loadLayout();
  });

  afterEach(() => {
    layout.dispose();
  });

  it('registers exactly one global handler, and keeps the original for dev forwarding', () => {
    expect.hasAssertions();
    expect(layout.errorUtils.setGlobalHandler).toHaveBeenCalledTimes(1);
    expect(typeof layout.handler()).toBe('function');
  });

  it('during boot, a non-fatal uncaught error is captured as the early init error', () => {
    expect.hasAssertions();
    const result = layout.handler()(new Error('boot kaboom'), false);
    // Returning undefined is the "do not escalate to native" contract.
    expect(result).toBeUndefined();
    expect(layout.earlyError()).toMatchObject({ message: 'boot kaboom', isFatal: false });
  });

  it('during boot, a fatal uncaught error is captured with isFatal true', () => {
    expect.hasAssertions();
    layout.handler()(new Error('fatal at boot'), true);
    expect(layout.earlyError()).toMatchObject({ message: 'fatal at boot', isFatal: true });
  });

  it('a thrown non-Error value is captured as text, not lost', () => {
    expect.hasAssertions();
    layout.handler()('a bare string', false);
    expect(layout.earlyError()?.message).toBe('a bare string');
  });

  it('during boot, an unhandled rejection is captured and queued as unhandledRejection', () => {
    expect.hasAssertions();
    const preventDefault = jest.fn();
    const handled = layout.rejectionHandler()({ reason: new Error('rejected at boot'), preventDefault });
    expect(handled).toBe(true);
    expect(preventDefault).toHaveBeenCalled();
    expect(layout.earlyError()?.message).toContain('rejected at boot');
    const queue = layout.errorQueue();
    expect(queue[queue.length - 1]).toMatchObject({ type: 'unhandledRejection', isFatal: false });
  });

  it('the known splash-screen rejection is swallowed without raising anything', () => {
    expect.hasAssertions();
    const preventDefault = jest.fn();
    layout.rejectionHandler()({
      reason: new Error('No native splash screen registered for given view controller'),
      preventDefault,
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(layout.earlyError()).toBeNull();
    expect(layout.errorQueue()).toHaveLength(0);
  });

  it('chains to an onunhandledrejection that was installed before it', () => {
    expect.hasAssertions();
    layout.dispose();
    const previous = jest.fn();
    layout = loadLayout({ previousRejectionHandler: previous });
    const event = { reason: new Error('chained'), preventDefault: jest.fn() };
    layout.rejectionHandler()(event);
    expect(previous).toHaveBeenCalledWith(event);
  });
});

/**
 * STAB-5 scope, written against the intended behaviour (fixer F2's change to
 * `app/_layout.tsx`): once the first frame has rendered, an uncaught non-fatal
 * error is logged and the game stays mounted. Before that change the handler
 * called `setEarlyError` for every error for the whole session, and RootLayout
 * swapped the whole provider tree for "App Initialization Error".
 */
describe('app/_layout global error handlers after boot (STAB-5)', () => {
  let layout: LoadedLayout;
  let tree: TestRendererTypes.ReactTestRenderer | undefined;

  beforeEach(() => {
    layout = loadLayout();
  });

  afterEach(() => {
    if (tree) layout.TestRenderer.act(() => tree?.unmount());
    tree = undefined;
    layout.dispose();
  });

  function bootRootLayout(): TestRendererTypes.ReactTestRenderer {
    const { RootLayout, React, TestRenderer } = layout;
    let t!: TestRendererTypes.ReactTestRenderer;
    TestRenderer.act(() => {
      t = TestRenderer.create(React.createElement(RootLayout));
    });
    // First frame: RootLayout marks boot complete inside requestAnimationFrame.
    TestRenderer.act(() => {
      jest.advanceTimersByTime(50);
    });
    return t;
  }

  it('a non-fatal uncaught error after the first frame does not raise the fatal screen', () => {
    expect.hasAssertions();
    tree = bootRootLayout();
    expect(JSON.stringify(tree.toJSON())).not.toContain('App Initialization Error');

    layout.TestRenderer.act(() => {
      layout.handler()(new Error('onPress kaboom, week 200'), false);
    });
    layout.TestRenderer.act(() => {
      jest.advanceTimersByTime(50);
    });

    expect(layout.earlyError()).toBeNull();
    expect(JSON.stringify(tree.toJSON())).not.toContain('App Initialization Error');
    // Positive control: the after-boot path really ran (it logs instead), so the
    // null above is not just a render that never reached the first frame.
    const logged = layout.loggerError.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logged).toContain('after boot');
  });

  it('an unhandled rejection after the first frame does not raise the fatal screen', () => {
    expect.hasAssertions();
    tree = bootRootLayout();
    layout.TestRenderer.act(() => {
      layout.rejectionHandler()({ reason: new Error('late rejection'), preventDefault: () => {} });
    });
    layout.TestRenderer.act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(layout.earlyError()).toBeNull();
    expect(JSON.stringify(tree.toJSON())).not.toContain('App Initialization Error');
  });
});
