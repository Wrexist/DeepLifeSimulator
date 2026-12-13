/**
 * Swarm 3 A11Y-1: Reduce Motion is read from ONE cached answer, so the first
 * render after boot already carries it.
 *
 * Before, `useReducedMotion` started every instance at `false` and asked the OS
 * per component; a Sheet mounted already visible started its slide and fade on
 * that first `false` frame, for exactly the players who asked for no motion.
 * The hook is deliberately NOT mocked here (most suites mock it with a constant,
 * which is why none of them could see this).
 */
import React from 'react';
import { Animated, Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import {
  __resetMotionPrefsForTests,
  initMotionPrefs,
  isReduceMotionKnown,
} from '@/lib/a11y/motionPrefs';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';
import Sheet from '@/components/ui/Sheet';

type Listener = (v: boolean) => void;
const listeners: Record<string, Listener[]> = {};

// The repo's react-native mock has no AccessibilityInfo; give it a mutable one.
// `lib/a11y/motionPrefs.ts` reads it through the module object, so this is live.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const rnModule = require('react-native') as Record<string, unknown>;
function a11yObject(): Record<string, unknown> {
  if (!rnModule.AccessibilityInfo) rnModule.AccessibilityInfo = {};
  return rnModule.AccessibilityInfo as Record<string, unknown>;
}

function stubAccessibility(reduceMotion: boolean, reduceTransparency = false) {
  const a11y = a11yObject();
  a11y.isReduceMotionEnabled = jest.fn(() => Promise.resolve(reduceMotion));
  a11y.isReduceTransparencyEnabled = jest.fn(() => Promise.resolve(reduceTransparency));
  a11y.addEventListener = jest.fn((event: string, fn: Listener) => {
    (listeners[event] ||= []).push(fn);
    return { remove: jest.fn() };
  });
}

beforeEach(() => {
  __resetMotionPrefsForTests();
  for (const k of Object.keys(listeners)) delete listeners[k];
  jest.restoreAllMocks();
});

describe('motion preference store', () => {
  it('first render after boot reads the cached Reduce Motion answer', async () => {
    stubAccessibility(true, true);
    await initMotionPrefs();
    expect(isReduceMotionKnown()).toBe(true);

    const seen: boolean[] = [];
    const seenT: boolean[] = [];
    function Probe() {
      seen.push(useReducedMotion());
      seenT.push(useReduceTransparency());
      return null;
    }
    act(() => {
      TestRenderer.create(<Probe />);
    });
    expect(seen[0]).toBe(true);
    expect(seenT[0]).toBe(true);
  });

  it('queries the OS once however many components read it', async () => {
    stubAccessibility(false);
    await initMotionPrefs();
    function Probe() {
      useReducedMotion();
      return null;
    }
    act(() => {
      TestRenderer.create(
        <>
          <Probe />
          <Probe />
          <Probe />
        </>,
      );
    });
    expect(a11yObject().isReduceMotionEnabled).toHaveBeenCalledTimes(1);
    expect(listeners.reduceMotionChanged).toHaveLength(1);
  });

  it('a live toggle re-renders readers', async () => {
    stubAccessibility(false);
    await initMotionPrefs();
    let last = false;
    function Probe() {
      last = useReducedMotion();
      return null;
    }
    act(() => {
      TestRenderer.create(<Probe />);
    });
    expect(last).toBe(false);
    act(() => {
      listeners.reduceMotionChanged[0](true);
    });
    expect(last).toBe(true);
  });

  it('a missing API reads as not reduced and does not throw', async () => {
    const a11y = a11yObject();
    a11y.isReduceMotionEnabled = undefined;
    a11y.isReduceTransparencyEnabled = undefined;
    a11y.addEventListener = undefined;
    await expect(initMotionPrefs()).resolves.toBeUndefined();
    let last: boolean | null = null;
    function Probe() {
      last = useReducedMotion();
      return null;
    }
    act(() => {
      TestRenderer.create(<Probe />);
    });
    expect(last).toBe(false);
  });

  it('a Sheet mounted visible under Reduce Motion plays no entrance', async () => {
    stubAccessibility(true);
    await initMotionPrefs();
    const timing = jest.spyOn(Animated, 'timing');
    act(() => {
      TestRenderer.create(
        <Sheet visible onClose={() => {}} title="Test">
          <Text>Body</Text>
        </Sheet>,
      );
    });
    expect(timing).not.toHaveBeenCalled();
  });
});
