/**
 * Apps grow out of their icon and shrink back into it; tabs fade (IM3-09,
 * immersive 2 stage C).
 *
 *  - the surface starts on the pressed icon (centre, icon-width scale,
 *    opacity 0) and ends at the identity, on the native driver;
 *  - close runs the same value back toward the same tile, then unmounts;
 *  - Reduce Motion is a cut both ways (no timing at all);
 *  - input is never blocked: a touch mid-open finishes the open, back mid-open
 *    closes at once, a second back mid-close finishes the close;
 *  - a measure that fails or never answers still opens the app;
 *  - the launcher keeps its grid mounted under the app, out of touch and the
 *    screen reader;
 *  - the tab navigator fades (bottom-tabs 7 native fade), none under Reduce
 *    Motion, never `shift`.
 */
import React, { useEffect } from 'react';
import fs from 'fs';
import path from 'path';
import { Animated, View } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { duration } from '@/lib/config/motion';
import {
  useAppZoom,
  zoomFrom,
  zoomSurfaceStyle,
  ZOOM_MEASURE_GUARD_MS,
  ZOOM_MIN_SCALE,
  ZOOM_NO_ORIGIN_SCALE,
  ZOOM_OPACITY_LEAD,
} from '@/components/launcher/useAppZoom';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState, useGameSelector } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import AppLauncher from '@/components/launcher/AppLauncher';
import MotionPressable from '@/components/ui/MotionPressable';

let mockReduced = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduced,
  default: () => mockReduced,
}));

type Zoom = ReturnType<typeof useAppZoom>;
let zoom: Zoom;

/** One timing call recorded with a manual finish. */
interface Run {
  config: { toValue: number; duration: number; useNativeDriver: boolean };
  finish: (finished?: boolean) => void;
  stop: jest.Mock;
}
let runs: Run[] = [];
let value: { setValue: jest.Mock; interpolate: jest.Mock; stopAnimation: jest.Mock };

function Harness() {
  const z = useAppZoom();
  zoom = z;
  // The same memo AppLauncher builds its surface style with.
  React.useMemo(() => zoomSurfaceStyle(z.progress, z.from), [z.progress, z.from]);
  return <View ref={z.containerRef} onLayout={z.onContainerLayout} testID="container" />;
}

const SIZE = { width: 400, height: 800 };
const ICON = { x: 10, y: 300, width: 60, height: 60 };

function mountHarness(): ReactTestRenderer {
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<Harness />, { createNodeMock: () => ({}) });
  });
  act(() => {
    r.root.findByProps({ testID: 'container' }).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, ...SIZE } } });
  });
  return r;
}

const measurable = (rect = ICON) => ({
  measureLayout: jest.fn((_rel: unknown, ok: (x: number, y: number, w: number, h: number) => void) =>
    ok(rect.x, rect.y, rect.width, rect.height),
  ),
});

beforeEach(() => {
  mockReduced = false;
  runs = [];
  value = { setValue: jest.fn(), interpolate: jest.fn(() => 0), stopAnimation: jest.fn() };
  (Animated.Value as unknown as jest.Mock).mockImplementation(() => value);
  (Animated.timing as jest.Mock).mockImplementation((_v: unknown, config: Run['config']) => {
    let cb: ((r: { finished: boolean }) => void) | undefined;
    const stop = jest.fn(() => cb?.({ finished: false }));
    const run: Run = { config, stop, finish: (finished = true) => act(() => cb?.({ finished })) };
    runs.push(run);
    return { start: jest.fn((c) => { cb = c; }), stop };
  });
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('zoomFrom: where the surface starts', () => {
  it('centres on the icon and scales to its width', () => {
    expect(zoomFrom(ICON, SIZE)).toEqual({ translateX: 40 - 200, translateY: 330 - 400, scale: 60 / 400 });
  });
  it('grows from the centre when there is no icon or no size yet', () => {
    const centred = { translateX: 0, translateY: 0, scale: ZOOM_NO_ORIGIN_SCALE };
    expect(zoomFrom(null, SIZE)).toEqual(centred);
    expect(zoomFrom(ICON, { width: 0, height: 0 })).toEqual(centred);
  });
  it('never scales to zero or past full size', () => {
    expect(zoomFrom({ ...ICON, width: 0.5 }, SIZE).scale).toBe(ZOOM_MIN_SCALE);
    expect(zoomFrom({ ...ICON, width: 900 }, SIZE).scale).toBe(1);
  });
  it('interpolates opacity, translate and scale from one value to the identity', () => {
    zoomSurfaceStyle(value as unknown as Animated.Value, zoomFrom(ICON, SIZE));
    const outputs = value.interpolate.mock.calls.map((c) => c[0].outputRange);
    expect(value.interpolate.mock.calls[0][0].inputRange).toEqual([0, ZOOM_OPACITY_LEAD, 1]);
    expect(outputs).toEqual([[0, 1, 1], [-160, 0], [-70, 0], [60 / 400, 1]]);
  });
});

describe('open and close', () => {
  it('opens from the measured icon on the native driver over base, then rests open', () => {
    mountHarness();
    const icon = measurable();
    act(() => zoom.open('bank', icon));
    expect(icon.measureLayout).toHaveBeenCalledTimes(1);
    expect(zoom.activeApp).toBe('bank');
    expect(zoom.phase).toBe('opening');
    expect(zoom.from).toEqual(zoomFrom(ICON, SIZE));
    expect(value.setValue).toHaveBeenLastCalledWith(0);
    expect(runs).toHaveLength(1);
    expect(runs[0].config).toMatchObject({ toValue: 1, duration: duration.base, useNativeDriver: true });
    runs[0].finish();
    expect(zoom.phase).toBe('open');
  });

  it('closes back toward the same tile over fast, then unmounts the app', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    runs[0].finish();
    act(() => zoom.close());
    expect(zoom.phase).toBe('closing');
    expect(zoom.activeApp).toBe('bank');
    expect(zoom.from).toEqual(zoomFrom(ICON, SIZE));
    expect(runs[1].config).toMatchObject({ toValue: 0, duration: duration.fast, useNativeDriver: true });
    runs[1].finish();
    expect(zoom.phase).toBe('closed');
    expect(zoom.activeApp).toBeNull();
  });

  it('P2-3: a resize mid-open (the chrome hiding) does not rebuild from or the interpolations', () => {
    const r = mountHarness();
    act(() => zoom.open('bank', measurable()));
    const fromAtStart = zoom.from;
    const styleCalls = value.interpolate.mock.calls.length;
    const tall = { width: 400, height: 900 };
    act(() => {
      r.root.findByProps({ testID: 'container' }).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, ...tall } } });
    });
    expect(zoom.phase).toBe('opening');
    expect(zoom.from).toBe(fromAtStart);
    expect(zoom.from).toEqual(zoomFrom(ICON, SIZE));
    // The surface style memo (keyed on from, as in AppLauncher) is not rebuilt.
    expect(value.interpolate.mock.calls.length).toBe(styleCalls);
    // The next boundary reads the new size.
    runs[0].finish();
    expect(zoom.phase).toBe('open');
    act(() => zoom.close());
    expect(zoom.from).toEqual(zoomFrom(ICON, tall));
  });

  it('P2-3: a resize mid-close (the chrome returning) keeps the close on one config', () => {
    const r = mountHarness();
    act(() => zoom.open('bank', measurable()));
    runs[0].finish();
    act(() => zoom.close());
    const fromAtClose = zoom.from;
    const styleCalls = value.interpolate.mock.calls.length;
    act(() => {
      r.root.findByProps({ testID: 'container' }).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 700 } } });
    });
    expect(zoom.phase).toBe('closing');
    expect(zoom.from).toBe(fromAtClose);
    expect(value.interpolate.mock.calls.length).toBe(styleCalls);
    runs[1].finish();
    expect(zoom.phase).toBe('closed');
  });

  it('Reduce Motion: a cut both ways, no timing', () => {
    mockReduced = true;
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    expect(zoom.phase).toBe('open');
    expect(value.setValue).toHaveBeenLastCalledWith(1);
    act(() => zoom.close());
    expect(zoom.phase).toBe('closed');
    expect(zoom.activeApp).toBeNull();
    expect(value.setValue).toHaveBeenLastCalledWith(0);
    expect(runs).toHaveLength(0);
  });
});

describe('input is never blocked', () => {
  it('a touch mid-open finishes the open at once', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    act(() => zoom.finish());
    expect(runs[0].stop).toHaveBeenCalled();
    expect(value.setValue).toHaveBeenLastCalledWith(1);
    expect(zoom.phase).toBe('open');
    // The stopped run's late callback changes nothing.
    runs[0].finish();
    expect(zoom.phase).toBe('open');
  });

  it('back mid-open closes at once', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    act(() => zoom.close());
    expect(zoom.phase).toBe('closed');
    expect(zoom.activeApp).toBeNull();
    expect(runs).toHaveLength(1);
  });

  it('a second back mid-close finishes the close at once', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    runs[0].finish();
    act(() => zoom.close());
    act(() => zoom.close());
    expect(runs[1].stop).toHaveBeenCalled();
    expect(zoom.phase).toBe('closed');
    expect(zoom.activeApp).toBeNull();
  });

  it('a tile pressed mid-close finishes the close and opens the new app', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    runs[0].finish();
    act(() => zoom.close());
    act(() => zoom.open('mail', measurable({ ...ICON, x: 110 })));
    expect(zoom.activeApp).toBe('mail');
    expect(zoom.phase).toBe('opening');
    expect(zoom.from.translateX).toBe(140 - 200);
  });

  it('a failed measure opens from the centre', () => {
    mountHarness();
    const icon = { measureLayout: jest.fn((_r: unknown, _ok: unknown, fail: () => void) => fail()) };
    act(() => zoom.open('bank', icon));
    expect(zoom.activeApp).toBe('bank');
    expect(zoom.from.scale).toBe(ZOOM_NO_ORIGIN_SCALE);
  });

  it('a measure that never answers still opens after the guard', () => {
    mountHarness();
    act(() => zoom.open('bank', { measureLayout: jest.fn() }));
    expect(zoom.activeApp).toBeNull();
    act(() => jest.advanceTimersByTime(ZOOM_MEASURE_GUARD_MS));
    expect(zoom.activeApp).toBe('bank');
    expect(zoom.from.scale).toBe(ZOOM_NO_ORIGIN_SCALE);
  });

  it('closeNow (tab re-press) resets from any phase without animating', () => {
    mountHarness();
    act(() => zoom.open('bank', measurable()));
    runs[0].finish();
    act(() => zoom.closeNow());
    expect(zoom.phase).toBe('closed');
    expect(runs).toHaveLength(1);
  });
});

describe('the launcher hosts the zoom', () => {
  const src = fs.readFileSync(path.join(process.cwd(), 'components', 'launcher', 'AppLauncher.tsx'), 'utf8');
  it('opens a tile through the zoom with its measured icon slot', () => {
    expect(src).toMatch(/openApp\(app\.id, iconRefs\.current\.get\(app\.id\)\)/);
    expect(src).not.toMatch(/setActiveApp\(/);
  });
  it('keeps the grid mounted under the app, hidden from touch and the screen reader', () => {
    expect(src).toMatch(/pointerEvents=\{activeApp \? 'none' : 'auto'\}/);
    expect(src).toMatch(/importantForAccessibility=\{activeApp \? 'no-hide-descendants' : 'auto'\}/);
    expect(src).toMatch(/accessibilityElementsHidden=\{!!activeApp\}/);
  });
  it('a touch on the moving surface finishes the move; a closing surface takes the touch itself', () => {
    expect(src).toMatch(/onTouchStart=\{moving \? finishZoom : undefined\}/);
    expect(src).toMatch(/pointerEvents=\{zoom\.phase === 'closing' \? 'box-only' : 'auto'\}/);
  });
  it('hardware back mid-move closes at once instead of waiting', () => {
    expect(src).toMatch(/zoom\.phase === 'opening' \|\| zoom\.phase === 'closing'\) \{\s*closeAppNow\(\);\s*return true;/);
  });
  it('uses no JS-driven animation', () => {
    const hook = fs.readFileSync(path.join(process.cwd(), 'components', 'launcher', 'useAppZoom.ts'), 'utf8');
    expect(hook).not.toMatch(/useNativeDriver:\s*false/);
    expect(src).not.toMatch(/useNativeDriver:\s*false/);
  });
});

describe('tabs fade (bottom-tabs 7 native fade)', () => {
  const layout = fs.readFileSync(path.join(process.cwd(), 'app', '(tabs)', '_layout.tsx'), 'utf8');
  it('screenOptions animate with the reduce-motion-aware option', () => {
    expect(layout).toMatch(/animation: tabAnimation\(reducedMotion\)/);
    expect(layout).toMatch(/return reducedMotion \? 'none' : 'fade';/);
    expect(layout).toMatch(/const reducedMotion = useReducedMotion\(\);/);
  });
  it('never shifts: movement belongs to the world, not the chrome', () => {
    expect(layout).not.toMatch(/['"]shift['"]/);
  });
  it('keeps screens frozen on blur (no remount, no re-render of hidden tabs)', () => {
    expect(layout).toMatch(/freezeOnBlur: true/);
  });
});

describe('AppLauncher render: open, back, close', () => {
  function Seed({ state }: { state: GameState }) {
    const set = useSetGameState();
    useEffect(() => {
      set(() => state);
    }, [set, state]);
    return null;
  }
  function Later({ children }: { children: React.ReactNode }) {
    const landed = useGameSelector((s) => s.weeksLived === 777);
    const seen = React.useRef(false);
    if (landed) seen.current = true;
    return seen.current ? <>{children}</> : null;
  }

  it('a tile press mounts the surface over a still-mounted, hidden grid; back shrinks it away', () => {
    const state = createTestGameState({ weeksLived: 777, lifeStartWeek: 0 });
    const r = renderWithProviders(
      <>
        <Seed state={state} />
        <Later>
          <AppLauncher host="phone" />
        </Later>
      </>,
    );
    act(() => {});
    const root = r.renderer.root;
    const openTile = root
      .findAllByType(MotionPressable)
      .find((n) =>
        typeof n.props.testID === 'string' &&
        n.props.testID.startsWith('launcher-tile-') &&
        !String(n.props.accessibilityLabel).endsWith('locked'),
      );
    if (!openTile) throw new Error('no open tile on a fresh phone launcher');
    const before = runs.length;
    act(() => openTile.props.onPress());

    const surface = () => root.findAll((n) => n.props.testID === 'launcher-app-surface');
    const grid = () => root.find((n) => n.props.testID === 'launcher-grid' && (n.type as unknown) === 'View');
    expect(surface().length).toBeGreaterThan(0);
    expect(grid().props.pointerEvents).toBe('none');
    expect(grid().props.importantForAccessibility).toBe('no-hide-descendants');
    // The opening run is the app's, on the native driver.
    const opening = runs.slice(before).find((run) => run.config.toValue === 1 && run.config.duration === duration.base);
    expect(opening?.config.useNativeDriver).toBe(true);
    opening!.finish();

    // The hosted app's own back closes toward the icon.
    const hosted = surface()[0].findAll((n) => typeof n.props.onBack === 'function')[0];
    const beforeClose = runs.length;
    act(() => hosted.props.onBack());
    const closing = runs.slice(beforeClose).find((run) => run.config.toValue === 0 && run.config.duration === duration.fast);
    expect(closing?.config.useNativeDriver).toBe(true);
    expect(surface().length).toBeGreaterThan(0);
    closing!.finish();
    expect(surface()).toHaveLength(0);
    expect(grid().props.pointerEvents).toBe('auto');
    r.unmount();
  });
});
