/**
 * BAL-2 (swarm pass 2, 2026-12-09): a player who paid to remove ads used to
 * lose the Bank's weekly sponsored bonus, because `WatchAdRewardButton`
 * returned null for them. The orb and the daily doubler already honour the
 * purchase as an "Ad-free perk" (MON-5); the button now does the same: it
 * renders, says nothing about an ad, and a press grants directly with no ad.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Pressable } from 'react-native';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import WatchAdRewardButton from '@/components/WatchAdRewardButton';
import { AD_FREE_PERK_LABEL, adFreePerkCtaLabel } from '@/lib/ads/orbGates';
import { actionColors } from '@/lib/config/theme';

const mockAdsRemoved = jest.fn<boolean, []>();
const mockShowAd = jest.fn();
jest.mock('@/lib/ads/rewardedAd', () => {
  const actual = jest.requireActual('@/lib/ads/rewardedAd');
  return { ...actual, areAdsRemoved: () => mockAdsRemoved() };
});
jest.mock('@/services/AdMobService', () => ({
  adMobService: { showRewardedAdWithOutcome: (...args: unknown[]) => mockShowAd(...args) },
}));

beforeEach(() => {
  mockAdsRemoved.mockReset();
  mockShowAd.mockReset();
});

describe('BAL-2 - the Bank bonus pill for an ad-free player', () => {
  it('renders as a perk with no ad copy', () => {
    mockAdsRemoved.mockReturnValue(true);
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton label="Watch ad → cash bonus" sublabel="+$300 to your wallet · once a week" onReward={jest.fn()} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain(AD_FREE_PERK_LABEL);
    expect(json).toContain('cash bonus');
    expect(json).not.toMatch(/watch ad/i);
    unmount();
  });

  it('a press calls onReward exactly once and never shows an ad', async () => {
    mockAdsRemoved.mockReturnValue(true);
    const onReward = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton label="Watch ad → cash bonus" onReward={onReward} />,
    );
    const button = renderer.root.findByType(Pressable);
    await act(async () => {
      await button.props.onPress();
    });
    expect(onReward).toHaveBeenCalledTimes(1);
    expect(mockShowAd).not.toHaveBeenCalled();
    unmount();
  });

  it('still respects the weekly cooldown', async () => {
    mockAdsRemoved.mockReturnValue(true);
    const onReward = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton label="Watch ad → cash bonus" onReward={onReward} disabled disabledLabel="Available next week" />,
    );
    expect(JSON.stringify(renderer.toJSON())).toContain('Available next week');
    const button = renderer.root.findByType(Pressable);
    await act(async () => {
      await button.props.onPress();
    });
    expect(onReward).not.toHaveBeenCalled();
    unmount();
  });

  it('a player with ads keeps the ad copy', () => {
    mockAdsRemoved.mockReturnValue(false);
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton label="Watch ad → cash bonus" onReward={jest.fn()} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain('Watch ad');
    expect(json).not.toContain(AD_FREE_PERK_LABEL);
    unmount();
  });
});

describe('VIS2-7 - one accent', () => {
  it('the pill is the flat primary fill, not the old indigo gradient', () => {
    mockAdsRemoved.mockReturnValue(true);
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton label="Watch ad → cash bonus" onReward={jest.fn()} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain(actionColors.primary);
    expect(json).not.toContain('#6366F1');
    expect(json).not.toContain('#4338CA');
    unmount();
  });
});

describe('adFreePerkCtaLabel', () => {
  it('replaces a leading watch-ad phrase and prefixes anything else', () => {
    expect(adFreePerkCtaLabel('Watch ad → cash bonus')).toBe(`${AD_FREE_PERK_LABEL} → cash bonus`);
    expect(adFreePerkCtaLabel('Watch an ad for gems')).toBe(`${AD_FREE_PERK_LABEL} for gems`);
    expect(adFreePerkCtaLabel('Bonus cash')).toBe(`${AD_FREE_PERK_LABEL}: Bonus cash`);
    expect(adFreePerkCtaLabel('Watch ad')).toBe(AD_FREE_PERK_LABEL);
  });
});
