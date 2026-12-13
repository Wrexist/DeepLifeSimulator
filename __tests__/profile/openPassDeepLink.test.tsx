/**
 * WLP-15: the Legacy Pass deep link opened only once. The effect keyed on the
 * param's value, which stays '1' on the route entry, so a second push changed
 * nothing. The hook now clears the param after acting on it.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';

let mockParams: { openPass?: string } = {};
const mockSetParams = jest.fn((next: { openPass?: string }) => {
  mockParams = { ...mockParams, ...next };
});
const mockRouter = { setParams: mockSetParams };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => mockRouter,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useOpenPassDeepLink } = require('@/hooks/useOpenPassDeepLink');

const onOpen = jest.fn();
function Probe() {
  useOpenPassDeepLink(onOpen);
  return null;
}

describe('useOpenPassDeepLink', () => {
  beforeEach(() => {
    mockParams = {};
    jest.clearAllMocks();
  });

  it('opens the pass on every push, not only the first', () => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<Probe />);
    });
    expect(onOpen).not.toHaveBeenCalled();

    // First push of ?openPass=1.
    mockParams = { openPass: '1' };
    act(() => r!.update(<Probe />));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(mockSetParams).toHaveBeenCalledWith({ openPass: undefined });
    // The router applies the cleared param.
    act(() => r!.update(<Probe />));
    expect(onOpen).toHaveBeenCalledTimes(1);

    // Second push of the same link.
    mockParams = { openPass: '1' };
    act(() => r!.update(<Probe />));
    expect(onOpen).toHaveBeenCalledTimes(2);
    act(() => r!.unmount());
  });

  it('ignores any other value', () => {
    mockParams = { openPass: '0' };
    act(() => {
      TestRenderer.create(<Probe />).unmount();
    });
    expect(onOpen).not.toHaveBeenCalled();
    expect(mockSetParams).not.toHaveBeenCalled();
  });
});
