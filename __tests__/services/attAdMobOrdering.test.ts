/**
 * MON-4: ATT prompt FIRST, then the ad SDK.
 *
 * The boot used to race the ATT prompt against a 3s startup timeout. A player
 * who read the system alert for longer than that saw AdMob initialize behind
 * it with ATT still `undetermined`, so every request that session was
 * non-personalized, and the UMP consent form could present on top of the
 * alert. AdMob initialization now waits on the in-flight ATT request (the gate
 * in `utils/attGate.ts`), with a long safety timeout only for a native prompt
 * that never settles.
 */
import { Platform } from 'react-native';

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/services/RevenueCatService', () => ({
  revenueCatService: {
    trackAdLoaded: jest.fn().mockResolvedValue(true),
    trackAdDisplayed: jest.fn().mockResolvedValue(true),
    trackAdRevenue: jest.fn().mockResolvedValue(true),
    trackAdFailedToLoad: jest.fn().mockResolvedValue(true),
  },
}));

jest.mock('react-native-google-mobile-ads', () => {
  const initialize = jest.fn().mockResolvedValue(undefined);
  const fakeAd = () => ({
    addAdEventListener: () => () => {},
    load: jest.fn(),
    show: jest.fn().mockResolvedValue(undefined),
  });
  return {
    default: () => ({ initialize }),
    __initialize: initialize,
    AdsConsent: {
      gatherConsent: jest.fn().mockResolvedValue(undefined),
      requestInfoUpdate: jest.fn().mockResolvedValue(undefined),
      getConsentInfo: jest.fn().mockResolvedValue({ canRequestAds: true }),
      showPrivacyOptionsForm: jest.fn().mockResolvedValue(undefined),
    },
    InterstitialAd: { createForAdRequest: fakeAd },
    RewardedAd: { createForAdRequest: fakeAd },
    AdEventType: { LOADED: 'loaded', ERROR: 'error', CLOSED: 'closed', OPENED: 'opened', PAID: 'paid' },
    RewardedAdEventType: { LOADED: 'rewarded_loaded', EARNED_REWARD: 'earned_reward' },
    BannerAd: null,
    BannerAdSize: {},
    TestIds: { INTERSTITIAL: 'test-interstitial', REWARDED: 'test-rewarded', BANNER: 'test-banner' },
    RevenuePrecisions: { UNKNOWN: 0, ESTIMATED: 1, PUBLISHER_PROVIDED: 2, PRECISE: 3 },
  };
});

interface AdsSdkMock {
  __initialize: jest.Mock;
  AdsConsent: {
    gatherConsent: jest.Mock;
    requestInfoUpdate: jest.Mock;
    getConsentInfo: jest.Mock;
  };
}

type AttStatus = 'undetermined' | 'granted' | 'denied';

const ATT_SAFETY_MS = 60_000;
const originalOS = Platform.OS;

let nativeStatus: AttStatus;
let answerPrompt: (status: AttStatus) => void;

function installNativeAtt(): void {
  nativeStatus = 'undetermined';
  const native = {
    getTrackingPermissionsAsync: jest.fn(async () => ({ status: nativeStatus })),
    requestTrackingPermissionsAsync: jest.fn(
      () =>
        new Promise<{ status: AttStatus }>((resolve) => {
          answerPrompt = (status) => {
            nativeStatus = status;
            resolve({ status });
          };
        }),
    ),
  };
  jest.doMock('expo-tracking-transparency', () => native);
}

async function boot() {
  const tracking = await import('@/utils/trackingTransparency');
  const { adMobService } = await import('@/services/AdMobService');
  const sdk = jest.requireMock('react-native-google-mobile-ads') as AdsSdkMock;
  // The boot order: the ATT task starts the prompt, then the AdMob task runs.
  void tracking.requestTrackingPermission();
  const init = adMobService.initialize();
  return { service: adMobService, sdk, init };
}

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  Platform.OS = 'ios';
  installNativeAtt();
});

afterEach(() => {
  Platform.OS = originalOS;
  jest.useRealTimers();
  jest.dontMock('expo-tracking-transparency');
});

describe('AdMob waits for the ATT answer (MON-4)', () => {
  it('initializes only after ATT resolves, and personalizes when the player allows', async () => {
    const { service, sdk, init } = await boot();

    // Well past the old 3s race: the player is still reading the alert.
    await jest.advanceTimersByTimeAsync(4_000);
    expect(sdk.AdsConsent.gatherConsent).not.toHaveBeenCalled();
    expect(sdk.AdsConsent.requestInfoUpdate).not.toHaveBeenCalled();
    expect(sdk.__initialize).not.toHaveBeenCalled();

    answerPrompt('granted');
    await jest.advanceTimersByTimeAsync(500);
    await init;

    expect(sdk.AdsConsent.gatherConsent).toHaveBeenCalledTimes(1);
    expect(sdk.__initialize).toHaveBeenCalledTimes(1);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: false });
    service.cleanup();
  });

  it('still initializes, non-personalized, when the player denies ATT', async () => {
    const { service, sdk, init } = await boot();

    await jest.advanceTimersByTimeAsync(2_000);
    expect(sdk.__initialize).not.toHaveBeenCalled();

    answerPrompt('denied');
    await jest.advanceTimersByTimeAsync(500);
    await init;

    expect(sdk.__initialize).toHaveBeenCalledTimes(1);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: true });
    service.cleanup();
  });

  it('initializes after the safety timeout when the prompt never resolves, without presenting UMP', async () => {
    const { service, sdk, init } = await boot();

    await jest.advanceTimersByTimeAsync(ATT_SAFETY_MS - 1_000);
    expect(sdk.__initialize).not.toHaveBeenCalled();
    expect(sdk.AdsConsent.gatherConsent).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1_500);
    await init;

    // UMP refreshed without UI: the ATT alert may still be on screen.
    expect(sdk.AdsConsent.requestInfoUpdate).toHaveBeenCalledTimes(1);
    expect(sdk.AdsConsent.gatherConsent).not.toHaveBeenCalled();
    expect(sdk.__initialize).toHaveBeenCalledTimes(1);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: true });

    // A late answer is picked up instead of being cached away for the session.
    answerPrompt('granted');
    await jest.advanceTimersByTimeAsync(500);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: false });
    service.cleanup();
  });

  it('defers a required UMP form until a late ATT answer, then initializes', async () => {
    const { service, sdk, init } = await boot();
    // Fresh EEA install: no stored UMP choice yet.
    sdk.AdsConsent.getConsentInfo.mockResolvedValueOnce({ canRequestAds: false });

    await jest.advanceTimersByTimeAsync(ATT_SAFETY_MS + 500);
    await init;
    expect(sdk.AdsConsent.gatherConsent).not.toHaveBeenCalled();
    expect(sdk.__initialize).not.toHaveBeenCalled();

    answerPrompt('denied');
    await jest.advanceTimersByTimeAsync(500);

    expect(sdk.AdsConsent.gatherConsent).toHaveBeenCalledTimes(1);
    expect(sdk.__initialize).toHaveBeenCalledTimes(1);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: true });
    service.cleanup();
  });

  it('does not wait at all when no ATT request is in flight', async () => {
    const { adMobService: service } = await import('@/services/AdMobService');
    const sdk = jest.requireMock('react-native-google-mobile-ads') as AdsSdkMock;
    nativeStatus = 'granted';
    const init = service.initialize();
    await jest.advanceTimersByTimeAsync(200);
    await init;
    expect(sdk.AdsConsent.gatherConsent).toHaveBeenCalledTimes(1);
    expect(sdk.__initialize).toHaveBeenCalledTimes(1);
    expect(service.adRequestOptions()).toEqual({ requestNonPersonalizedAds: false });
    service.cleanup();
  });
});
