/**
 * useAppZoom - an app grows out of its icon and shrinks back into it
 * (IM3-09, immersive 2 stage C).
 *
 * It is a phone, and on a phone an app opens from the tile you pressed. The
 * launcher used to swap the grid for the app in one render (a hard cut both
 * ways).
 *
 * HOW IT MOVES
 *  - One `Animated.Value` (`progress`, 0 = the icon, 1 = full screen) drives
 *    the app surface's opacity, translate and scale through interpolations,
 *    all on the native driver. No loop, no JS-driven frame.
 *  - On a tile press the icon is measured RELATIVE TO THE LAUNCHER CONTAINER
 *    (`measureLayout`), not the window. The container grows when the game
 *    chrome hides for a full-screen app and shrinks when it returns, but the
 *    grid inside it is top-anchored and stays mounted (scroll position kept),
 *    so a container-relative rect stays true for the whole open-and-close.
 *  - The start transform (`from`) is FROZEN for the length of a phase: it is
 *    computed from that rect and the container size as they stand when the
 *    phase begins, and only re-read at the next phase boundary. Opening hides
 *    the chrome, which resizes the container mid-open (closing brings it back
 *    mid-close); a `from` that followed the live size would rebuild every
 *    interpolation node under a running native animation, which can flash a
 *    frame at the start transform. A size change while a phase runs is kept
 *    and used from the next boundary on.
 *  - Open: `base` (260 ms) on `emphasized`. Close: `fast` (180 ms) on `exit`,
 *    back toward the same tile.
 *  - Reduce Motion: a cut, both ways.
 *
 * INPUT IS NEVER BLOCKED
 *  - A touch on the surface while it opens finishes the open at once.
 *  - Back (hardware or the app's own chevron) while it opens closes at once.
 *  - A second back, or a touch, while it closes finishes the close at once.
 *  - Measuring is guarded: a measure that fails or never answers opens the
 *    app anyway, from the centre.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, type View } from 'react-native';
import { duration, easing } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export type ZoomPhase = 'closed' | 'opening' | 'open' | 'closing';

export interface ZoomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ZoomSize {
  width: number;
  height: number;
}

/** The surface's transform at progress 0 (at progress 1 it is the identity). */
export interface ZoomFrom {
  translateX: number;
  translateY: number;
  scale: number;
}

/** No icon to grow from (a deep link): a small centred grow with the fade. */
export const ZOOM_NO_ORIGIN_SCALE = 0.92;
/** Floor on the start scale, so a zero-width measure cannot divide away. */
export const ZOOM_MIN_SCALE = 0.05;
/** Share of the progress over which the surface fades in (and out, reversed). */
export const ZOOM_OPACITY_LEAD = 0.35;
/** How long a tile press waits for its measure before opening from the centre. */
export const ZOOM_MEASURE_GUARD_MS = 120;

/**
 * Where the surface starts: centred on the icon, scaled to the icon's width.
 * RN applies `[translateX, translateY, scale]` as scale-about-centre, then
 * translate, so the translate is simply icon centre minus surface centre.
 */
export function zoomFrom(origin: ZoomRect | null, size: ZoomSize): ZoomFrom {
  if (!origin || size.width <= 0 || size.height <= 0 || origin.width <= 0) {
    return { translateX: 0, translateY: 0, scale: ZOOM_NO_ORIGIN_SCALE };
  }
  return {
    translateX: origin.x + origin.width / 2 - size.width / 2,
    translateY: origin.y + origin.height / 2 - size.height / 2,
    scale: Math.min(1, Math.max(ZOOM_MIN_SCALE, origin.width / size.width)),
  };
}

/** The interpolated style for the app surface. */
export function zoomSurfaceStyle(progress: Animated.Value, from: ZoomFrom) {
  return {
    opacity: progress.interpolate({
      inputRange: [0, ZOOM_OPACITY_LEAD, 1],
      outputRange: [0, 1, 1],
      extrapolate: 'clamp' as const,
    }),
    transform: [
      { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [from.translateX, 0] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [from.translateY, 0] }) },
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [from.scale, 1] }) },
    ],
  };
}

type Measurable = Pick<View, 'measureLayout'>;

export function useAppZoom() {
  const reducedMotion = useReducedMotion();
  const [activeApp, setActiveApp] = useState<string | null>(null);
  const [phase, setPhaseState] = useState<ZoomPhase>('closed');
  const [origin, setOrigin] = useState<ZoomRect | null>(null);
  // The container's latest size. A ref, not state: it is only READ at a phase
  // boundary (see `from` below), so a resize mid-move must not re-render.
  const sizeRef = useRef<ZoomSize>({ width: 0, height: 0 });
  const [progress] = useState(() => new Animated.Value(0));
  const containerRef = useRef<View>(null);

  // The phase callbacks read synchronously, so a ref is the source of truth
  // and the state mirrors it for render.
  const phaseRef = useRef<ZoomPhase>('closed');
  const setPhase = useCallback((next: ZoomPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const running = useRef<{ anim: Animated.CompositeAnimation | null; gen: number }>({ anim: null, gen: 0 });
  const openToken = useRef(0);
  const guardTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearGuard = useCallback(() => {
    if (guardTimer.current) clearTimeout(guardTimer.current);
    guardTimer.current = null;
  }, []);

  const stopRunning = useCallback(() => {
    running.current.gen += 1;
    const anim = running.current.anim;
    running.current.anim = null;
    anim?.stop();
  }, []);

  const settleClosed = useCallback(() => {
    setActiveApp(null);
    setOrigin(null);
    setPhase('closed');
  }, [setPhase]);

  /** Close with no animation: tab re-press, a stale id, back mid-open. */
  const closeNow = useCallback(() => {
    openToken.current += 1;
    clearGuard();
    if (phaseRef.current === 'closed') return;
    stopRunning();
    progress.setValue(0);
    settleClosed();
  }, [clearGuard, stopRunning, progress, settleClosed]);

  /** Finish whatever is moving, at once (a second tap or back). */
  const finish = useCallback(() => {
    if (phaseRef.current === 'opening') {
      stopRunning();
      progress.setValue(1);
      setPhase('open');
    } else if (phaseRef.current === 'closing') {
      closeNow();
    }
  }, [stopRunning, progress, setPhase, closeNow]);

  /** Open `appId`, growing from `icon` when it can be measured. */
  const open = useCallback(
    (appId: string, icon?: Measurable | null) => {
      if (phaseRef.current !== 'closed') closeNow();
      const token = ++openToken.current;
      const begin = (rect: ZoomRect | null) => {
        if (token !== openToken.current) return;
        openToken.current += 1;
        clearGuard();
        progress.setValue(0);
        setOrigin(rect);
        setActiveApp(appId);
        setPhase('opening');
      };
      const container = containerRef.current;
      if (!icon || !container || typeof icon.measureLayout !== 'function') {
        begin(null);
        return;
      }
      guardTimer.current = setTimeout(() => begin(null), ZOOM_MEASURE_GUARD_MS);
      try {
        icon.measureLayout(
          container,
          (x, y, width, height) => begin({ x, y, width, height }),
          () => begin(null),
        );
      } catch {
        begin(null);
      }
    },
    [closeNow, clearGuard, progress, setPhase],
  );

  /** Close toward the icon (the app's back chevron, hardware back). */
  const close = useCallback(() => {
    const current = phaseRef.current;
    if (current === 'open') setPhase('closing');
    else if (current === 'opening' || current === 'closing') closeNow();
  }, [setPhase, closeNow]);

  // Start the move after the commit that mounted (or kept) the surface, so the
  // native-driven value is attached to a mounted view before it animates.
  useLayoutEffect(() => {
    if (phase !== 'opening' && phase !== 'closing') return;
    const opening = phase === 'opening';
    const toValue = opening ? 1 : 0;
    stopRunning();
    const gen = running.current.gen;
    const settle = () => {
      if (opening) setPhase('open');
      else settleClosed();
    };
    if (reducedMotion) {
      progress.setValue(toValue);
      settle();
      return;
    }
    const anim = Animated.timing(progress, {
      toValue,
      duration: opening ? duration.base : duration.fast,
      easing: opening ? easing.emphasized : easing.exit,
      useNativeDriver: true,
    });
    running.current.anim = anim;
    anim.start(({ finished }) => {
      if (finished && running.current.gen === gen) {
        running.current.anim = null;
        settle();
      }
    });
  }, [phase, reducedMotion, progress, stopRunning, setPhase, settleClosed]);

  useEffect(
    () => () => {
      clearGuard();
      stopRunning();
    },
    [clearGuard, stopRunning],
  );

  const onContainerLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    sizeRef.current = { width, height };
  }, []);

  // Frozen per phase (P2-3): recomputed only when the phase or the origin
  // changes, never on a resize, so the interpolation config handed to the
  // surface is the same object for the whole of an open or a close. Both
  // change together at `begin`, so an open reads the size of that moment.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const from = useMemo(() => zoomFrom(origin, sizeRef.current), [origin, phase]);

  return {
    activeApp,
    phase,
    progress,
    from,
    containerRef,
    onContainerLayout,
    open,
    close,
    closeNow,
    finish,
  };
}
