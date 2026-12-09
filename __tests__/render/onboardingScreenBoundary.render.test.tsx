/**
 * STAB-4: the onboarding screens had no error boundary. A render throw on
 * MainMenu or SaveSlots (slot meta read off disk, cloud probes, perks) went
 * straight to the root route boundary, and MainMenu is the only way into the
 * game. Every onboarding screen now renders through `screenLayout`, inside the
 * standard ErrorBoundary, so the player gets Try Again / Main Menu and the
 * Stack navigator stays mounted.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

let mockScreen: () => React.ReactElement = () => <Text>screen</Text>;

jest.mock('expo-router', () => {
  const ReactLocal = jest.requireActual('react');
  type LayoutFn = (args: { children: React.ReactElement }) => React.ReactElement;
  // Render the active screen the way the native stack does: through the
  // navigator's `screenLayout`, when one is given.
  const Stack = ({ screenLayout }: { screenLayout?: LayoutFn }) => {
    const screen = ReactLocal.createElement(() => mockScreen());
    return screenLayout ? screenLayout({ children: screen }) : screen;
  };
  Stack.Screen = () => null;
  return {
    Stack,
    router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  };
});

jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: <T,>(select: (s: undefined) => T): T => select(undefined),
}));

// eslint-disable-next-line import/first
import OnboardingLayout from '@/app/(onboarding)/_layout';

function SaveSlotsBoom(): React.ReactElement {
  throw new Error('slot meta is corrupt');
}

describe('onboarding screens render inside an ErrorBoundary (STAB-4)', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
    mockScreen = () => <Text>screen</Text>;
  });

  it('a throwing onboarding screen shows the recovery UI, not the route diagnostic', () => {
    expect.hasAssertions();
    mockScreen = () => <SaveSlotsBoom />;
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<OnboardingLayout />);
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('Something went wrong');
    expect(json).toContain('Try Again');
    expect(json).toContain('Main Menu');
    expect(json).not.toContain('paste it to me');
    expect(json).not.toContain('Screen failed to render');
    act(() => tree.unmount());
  });

  it('a healthy onboarding screen renders normally', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<OnboardingLayout />);
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('screen');
    expect(json).not.toContain('Something went wrong');
    act(() => tree.unmount());
  });
});
