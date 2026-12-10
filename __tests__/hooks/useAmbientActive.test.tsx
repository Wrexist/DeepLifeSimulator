/**
 * useAmbientActive: an ambient loop may run only while the screen is focused,
 * the app is foregrounded and Reduce Motion is off. Each of the three must turn
 * it off on its own, and a component outside any navigator counts as focused.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { AppState } from 'react-native';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { useReducedMotion } from '@/hooks/useReducedMotion';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: jest.fn(() => false) }));

// The shared setup mock of @react-navigation/native has no NavigationContext;
// this one provides a real context so focus can be driven from the test.
jest.mock('@react-navigation/native', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  return {
    NavigationContext: ReactActual.createContext(undefined),
    useIsFocused: jest.fn(() => true),
    useNavigation: jest.fn(() => ({})),
    useFocusEffect: jest.fn(),
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports -- the mocked module, read after jest.mock
const { NavigationContext } = require('@react-navigation/native') as {
  NavigationContext: React.Context<unknown>;
};

type Listener = () => void;

function makeNavigation(initiallyFocused: boolean) {
  let focused = initiallyFocused;
  const listeners: Record<'focus' | 'blur', Set<Listener>> = { focus: new Set(), blur: new Set() };
  return {
    isFocused: () => focused,
    addListener: (event: 'focus' | 'blur', cb: Listener) => {
      listeners[event].add(cb);
      return () => listeners[event].delete(cb);
    },
    emit(event: 'focus' | 'blur') {
      focused = event === 'focus';
      listeners[event].forEach((cb) => cb());
    },
    listenerCount: () => listeners.focus.size + listeners.blur.size,
  };
}

let latest: boolean | undefined;
function Probe({ enabled }: { enabled?: boolean }) {
  latest = useAmbientActive(enabled);
  return null;
}

function appStateListener(): (state: string) => void {
  const calls = jest.mocked(AppState.addEventListener).mock.calls;
  expect(calls.length).toBeGreaterThan(0);
  return calls[calls.length - 1][1] as unknown as (state: string) => void;
}

beforeEach(() => {
  latest = undefined;
  jest.mocked(useReducedMotion).mockReturnValue(false);
  jest.mocked(AppState.addEventListener).mockClear();
});

describe('useAmbientActive', () => {
  it('defaults to active outside any navigator', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<Probe />); });
    expect(latest).toBe(true);
    act(() => tree.unmount());
  });

  it('turns off when the screen blurs and back on when it refocuses', () => {
    const nav = makeNavigation(true);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <NavigationContext.Provider value={nav}><Probe /></NavigationContext.Provider>,
      );
    });
    expect(latest).toBe(true);
    act(() => nav.emit('blur'));
    expect(latest).toBe(false);
    act(() => nav.emit('focus'));
    expect(latest).toBe(true);
    act(() => tree.unmount());
    expect(nav.listenerCount()).toBe(0);
  });

  it('starts off on a screen that is mounted unfocused', () => {
    const nav = makeNavigation(false);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <NavigationContext.Provider value={nav}><Probe /></NavigationContext.Provider>,
      );
    });
    expect(latest).toBe(false);
    act(() => tree.unmount());
  });

  it('turns off when the app backgrounds and back on when it returns', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<Probe />); });
    const listener = appStateListener();
    act(() => listener('background'));
    expect(latest).toBe(false);
    act(() => listener('active'));
    expect(latest).toBe(true);
    act(() => listener('inactive'));
    expect(latest).toBe(false);
    act(() => tree.unmount());
  });

  it('turns off under Reduce Motion', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => { tree = TestRenderer.create(<Probe />); });
    expect(latest).toBe(true);
    jest.mocked(useReducedMotion).mockReturnValue(true);
    act(() => tree.update(<Probe />));
    expect(latest).toBe(false);
    act(() => tree.unmount());
  });

  it('disabled: returns false and subscribes to nothing', () => {
    const nav = makeNavigation(true);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <NavigationContext.Provider value={nav}><Probe enabled={false} /></NavigationContext.Provider>,
      );
    });
    expect(latest).toBe(false);
    expect(AppState.addEventListener).not.toHaveBeenCalled();
    expect(nav.listenerCount()).toBe(0);
    act(() => tree.unmount());
  });
});
