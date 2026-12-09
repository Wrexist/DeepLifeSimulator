import React from 'react';
import { act } from 'react-test-renderer';

/**
 * PLAY-4: reloading or deep-linking straight onto a tab URL (`/home`) mounts
 * the tab layout on the provider's template state, which is exactly what the
 * VIS-1 guard bounces to the main menu. On that first commit the root
 * navigator is not mounted yet, so the unguarded `router.replace` threw
 * "Attempted to navigate before mounting the Root Layout component" and the
 * player got the crash screen. The bounce must wait for the navigator.
 */

const mockReplace = jest.fn();
let mockReady = false;
const mockListeners: Array<() => void> = [];

jest.mock('expo-router', () => {
  const ReactLocal = jest.requireActual('react');
  const Tabs = ({ children }: { children?: React.ReactNode }) =>
    ReactLocal.createElement(ReactLocal.Fragment, null, children);
  Tabs.Screen = () => null;
  return {
    Tabs,
    useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
    useSegments: () => ['(tabs)', 'home'],
    useLocalSearchParams: () => ({}),
    usePathname: () => '/home',
    useFocusEffect: jest.fn(),
    useNavigation: () => ({ addListener: jest.fn(() => jest.fn()), setOptions: jest.fn() }),
    useNavigationContainerRef: () => mockRef,
  };
});

const mockRef = {
  isReady: () => mockReady,
  addListener: (_event: string, cb: () => void) => {
    mockListeners.push(cb);
    return () => undefined;
  },
};

// The layout's ambient overlays are irrelevant here and pull large graphs.
jest.mock('@/components/feedback/WeekChangeToast', () => () => null);
jest.mock('@/components/SmartNotificationTicker', () => () => null);
jest.mock('@/components/PremiumPassPromo', () => () => null);
jest.mock('@/components/AdRewardOrb', () => () => null);
jest.mock('@/components/YearEndBreak', () => () => null);
jest.mock('@/components/RemoveAdsOrb', () => () => null);
jest.mock('@/components/InAppReviewPrompt', () => () => null);

// eslint-disable-next-line import/first
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
// eslint-disable-next-line import/first
import TabLayout from '@/app/(tabs)/_layout';

describe('tab layout template-state bounce waits for the root navigator (PLAY-4)', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    mockListeners.length = 0;
  });

  it('does not navigate before the navigator is mounted, then bounces once it is', () => {
    mockReady = false;
    const { unmount } = renderWithProviders(<TabLayout />);
    act(() => {});
    // Provider starts on the template state - but the navigator is not ready.
    expect(mockReplace).not.toHaveBeenCalled();

    act(() => {
      mockReady = true;
      mockListeners.forEach((cb) => cb());
    });
    expect(mockReplace).toHaveBeenCalledWith('/(onboarding)/MainMenu');
    unmount();
  });

  it('bounces immediately when the navigator is already mounted', () => {
    mockReady = true;
    const { unmount } = renderWithProviders(<TabLayout />);
    act(() => {});
    expect(mockReplace).toHaveBeenCalledWith('/(onboarding)/MainMenu');
    unmount();
  });
});
