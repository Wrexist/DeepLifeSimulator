/**
 * STAB-2: `fallback={null}` means "render nothing".
 *
 * `ErrorBoundary.render` tested the fallback for truthiness, so `null` read as
 * "no fallback given" and every quiet boundary (TopStatsBar, the wedding and
 * sickness popups, the tabs overlays) put the full crash page on screen. Those
 * boundaries also claimed the single presentation slot, so a later real crash
 * in a default boundary rendered blank, and `onError` (the popups' auto-dismiss)
 * only ran after two awaited AsyncStorage reads.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { View, Text } from 'react-native';
import ErrorBoundary from '@/components/ErrorBoundary';

function Boom(): React.ReactElement {
  throw new Error('quiet kaboom');
}

function crashScreenCount(tree: TestRenderer.ReactTestRenderer): number {
  const json = JSON.stringify(tree.toJSON());
  return (json.match(/Something went wrong/g) || []).length;
}

describe('ErrorBoundary quiet fallback (STAB-2)', () => {
  let consoleError: jest.SpyInstance;
  beforeEach(() => {
    consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  it('fallback={null} renders nothing and calls onError synchronously', () => {
    expect.hasAssertions();
    const onError = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <View>
          <Text>game</Text>
          <ErrorBoundary fallback={null} onError={onError}>
            <Boom />
          </ErrorBoundary>
        </View>
      );
    });

    // No pending AsyncStorage work has been awaited here: onError must already
    // have run inside the commit.
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(crashScreenCount(tree)).toBe(0);
    // The rest of the screen is still there.
    expect(JSON.stringify(tree.toJSON())).toContain('game');
    act(() => tree.unmount());
  });

  it('a custom-fallback boundary in error does not silence a later default crash screen', () => {
    expect.hasAssertions();
    let tree!: TestRenderer.ReactTestRenderer;
    const ui = (secondCrash: boolean) => (
      <View>
        <ErrorBoundary fallback={null}>
          <Boom />
        </ErrorBoundary>
        <ErrorBoundary fallback={<Text>custom fallback</Text>}>
          <Boom />
        </ErrorBoundary>
        <ErrorBoundary>{secondCrash ? <Boom /> : <Text>screen ok</Text>}</ErrorBoundary>
      </View>
    );

    act(() => {
      tree = TestRenderer.create(ui(false));
    });
    expect(crashScreenCount(tree)).toBe(0);
    expect(JSON.stringify(tree.toJSON())).toContain('custom fallback');

    // A real screen crash later on must still show the recovery UI.
    act(() => tree.update(ui(true)));
    expect(crashScreenCount(tree)).toBe(1);
    act(() => tree.unmount());
  });
});
