/**
 * useTrailingFlag: true while the flag is up and for `ms` after it drops, so a
 * surface can wait out another RN Modal's dismissal (MODAL_HANDOFF_MS).
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { useTrailingFlag } from '@/hooks/useTrailingFlag';

function Probe({ flag, ms }: { flag: boolean; ms: number }) {
  return <Text testID="v">{String(useTrailingFlag(flag, ms))}</Text>;
}
const value = (r: ReactTestRenderer) => r.root.findByProps({ testID: 'v' }).props.children;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('useTrailingFlag', () => {
  it('is false when mounted with the flag down (nothing to wait for)', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<Probe flag={false} ms={450} />);
    });
    expect(value(r)).toBe('false');
  });

  it('stays true for ms after the flag drops, then falls', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<Probe flag ms={450} />);
    });
    expect(value(r)).toBe('true');
    act(() => r.update(<Probe flag={false} ms={450} />));
    expect(value(r)).toBe('true');
    act(() => {
      jest.advanceTimersByTime(449);
    });
    expect(value(r)).toBe('true');
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(value(r)).toBe('false');
  });

  it('a flag that rises again inside the window cancels the fall', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<Probe flag ms={450} />);
    });
    act(() => r.update(<Probe flag={false} ms={450} />));
    act(() => {
      jest.advanceTimersByTime(300);
    });
    act(() => r.update(<Probe flag ms={450} />));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(value(r)).toBe('true');
    act(() => r.unmount());
  });
});
