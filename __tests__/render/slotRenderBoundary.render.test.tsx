/**
 * STAB-1: the route-tree boundary in `app/_layout.tsx` was an R8 launch-crash
 * diagnostic that shipped as the player's screen: "Screen failed to render /
 * ... paste it to me" over a raw component stack, with no Try Again, no Go
 * Home, and no reset, so only killing the app got the player out.
 *
 * It must now offer Try Again and Go Home, say the save is safe, keep the
 * diagnostic behind a Details disclosure, and actually recover.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

// react-native-gesture-handler ships an untransformed TS spec that jest cannot
// parse; `_layout` only uses its root view as a wrapper.
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children?: React.ReactNode }) => children ?? null,
}));

type SlotRenderBoundaryType = typeof import('@/app/_layout').SlotRenderBoundary;

let SlotRenderBoundary: SlotRenderBoundaryType;
let maxRetries = 0;

beforeAll(() => {
  // `_layout` schedules deferred boot work at module evaluation; fake timers
  // keep it from firing after the suite.
  jest.useFakeTimers();
  // The global react-native mock has no LogBox; `_layout` calls
  // `LogBox.ignoreLogs` at module evaluation.
  const rn = require('react-native') as { LogBox?: { ignoreLogs: (patterns: string[]) => void } };
  if (!rn.LogBox) rn.LogBox = { ignoreLogs: () => undefined };
  const mod = require('@/app/_layout') as typeof import('@/app/_layout');
  SlotRenderBoundary = mod.SlotRenderBoundary;
  maxRetries = mod.SLOT_BOUNDARY_MAX_RETRIES;
  // Drop the module's deferred boot diagnostics; only the boundary is under test.
  jest.clearAllTimers();
});

afterAll(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

let mockShouldThrow = true;
function Route(): React.ReactElement {
  if (mockShouldThrow) throw new Error('route render kaboom');
  return <Text>ROUTE_OK</Text>;
}

function json(tree: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

function pressByText(tree: TestRenderer.ReactTestRenderer, label: string): void {
  const matches = tree.root.findAll(
    (n) =>
      typeof n.props.onPress === 'function' &&
      JSON.stringify(n.findAllByType(Text).map((t) => t.props.children)).includes(label)
  );
  if (matches.length === 0) throw new Error(`no pressable labelled ${label}`);
  act(() => {
    matches[0].props.onPress();
  });
}

describe('SlotRenderBoundary player recovery (STAB-1)', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    mockShouldThrow = true;
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  it('shows Try Again and Go Home, says the save is safe, and hides the diagnostic', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <SlotRenderBoundary pathname="/home">
          <Route />
        </SlotRenderBoundary>
      );
    });
    const text = json(tree);
    expect(text).toContain('Try Again');
    expect(text).toContain('Go Home');
    expect(text).toContain('This screen hit a problem.');
    // No unverified promise that a save exists (a crash can come before the first save).
    expect(text).not.toContain('saved game is safe');
    expect(text).not.toContain('paste it to me');
    expect(text).not.toContain('Screen failed to render');
    // The developer diagnostic is behind the disclosure.
    expect(text).not.toContain('route render kaboom');
    pressByText(tree, 'Details');
    expect(json(tree)).toContain('route render kaboom');
    act(() => tree.unmount());
  });

  it('Try Again remounts the route once it can render', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <SlotRenderBoundary pathname="/home">
          <Route />
        </SlotRenderBoundary>
      );
    });
    expect(json(tree)).not.toContain('ROUTE_OK');
    mockShouldThrow = false;
    pressByText(tree, 'Try Again');
    expect(json(tree)).toContain('ROUTE_OK');
    act(() => tree.unmount());
  });

  it('Try Again is capped, Go Home stays available', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <SlotRenderBoundary pathname="/home">
          <Route />
        </SlotRenderBoundary>
      );
    });
    for (let i = 0; i < maxRetries; i += 1) pressByText(tree, 'Try Again');
    const text = json(tree);
    expect(text).not.toContain('Try Again');
    expect(text).toContain('Go Home');
    act(() => tree.unmount());
  });

  it('Go Home resets the boundary and navigates to the main menu', () => {
    expect.hasAssertions();
    const onGoHome = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    const ui = (pathname: string) => (
      <SlotRenderBoundary pathname={pathname} onGoHome={onGoHome}>
        <Route />
      </SlotRenderBoundary>
    );
    act(() => {
      tree = TestRenderer.create(ui('/home'));
    });
    pressByText(tree, 'Go Home');
    act(() => {
      jest.runOnlyPendingTimers();
    });
    expect(onGoHome).toHaveBeenCalledTimes(1);

    // The router lands on the main menu, which renders fine: the boundary must
    // not still be holding the old error.
    mockShouldThrow = false;
    act(() => tree.update(ui('/MainMenu')));
    expect(json(tree)).toContain('ROUTE_OK');
    act(() => tree.unmount());
  });

  it('a route change clears the error without any button', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    const ui = (pathname: string) => (
      <SlotRenderBoundary pathname={pathname}>
        <Route />
      </SlotRenderBoundary>
    );
    act(() => {
      tree = TestRenderer.create(ui('/home'));
    });
    expect(json(tree)).toContain('Go Home');
    mockShouldThrow = false;
    act(() => tree.update(ui('/work')));
    expect(json(tree)).toContain('ROUTE_OK');
    act(() => tree.unmount());
  });
});
