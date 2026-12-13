/**
 * The year-end break's intro card (lib/ads/yearEndBreak.ts).
 *
 * AdMob's rewarded-interstitial policy requires an intro before the ad that
 * names the reward and lets the player opt out. This is it: "Year N complete -
 * an ad starts in 5 s for +15 gems", with No thanks and Watch now. Skipping
 * costs nothing and is never asked again for that boundary.
 *
 * A plain absolute-fill View, NOT a react-native Modal: the ad presents its own
 * fullscreen view controller, and presenting one over an open RN Modal strands
 * an invisible touch-swallowing window on iOS (see lib/ads/rewardedAd.ts). The
 * View still blocks touches to the tabs, so Next Week cannot be tapped under it.
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, Text, View } from 'react-native';
import Button from '@/components/ui/Button';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useTheme } from '@/hooks/useTheme';
import { useSetGameState, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import { useInterruptionSlot, INTERRUPTION_PRIORITY } from '@/contexts/InterruptionContext';
import { areAdsRemoved } from '@/lib/ads/rewardedAd';
import {
  YEAR_END_BREAK,
  applyYearEndReward,
  claimYearEndReward,
  closeYearEndOffer,
  getYearEndOffer,
  subscribeYearEndOffer,
  type YearEndOffer,
} from '@/lib/ads/yearEndBreak';
import { radius, typography, uiPalette, withAlpha } from '@/lib/config/theme';
import { Z_INDEX } from '@/utils/zIndexConstants';
import { fontScale, responsiveSpacing, scale } from '@/utils/scaling';
import { logger } from '@/utils/logger';

/** How long an offer may wait for the interruption slot before it is dropped. */
const SLOT_WAIT_MS = 8000;

export default function YearEndBreak() {
  const { theme } = useTheme();
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const getGameState = useGameStateGetter();
  const [offer, setOffer] = useState<YearEndOffer | null>(getYearEndOffer);
  const [secondsLeft, setSecondsLeft] = useState<number>(YEAR_END_BREAK.introSeconds);
  const [playing, setPlaying] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => subscribeYearEndOffer(setOffer), []);

  // Held for the whole offer, INCLUDING while the ad plays: releasing it when
  // the ad starts would let a reward Modal present under the ad.
  const granted = useInterruptionSlot('ad:year-end-break', INTERRUPTION_PRIORITY.AD_BREAK, !!offer);

  // An offer that never gets the slot (a life moment, the week's interruption
  // budget) is dropped: the break belongs to this boundary, not a later week.
  useEffect(() => {
    if (!offer || granted || playing) return undefined;
    const t = setTimeout(() => closeYearEndOffer(), SLOT_WAIT_MS);
    return () => clearTimeout(t);
  }, [offer, granted, playing]);

  // Reset for each new offer.
  useEffect(() => {
    if (!offer) return;
    startedRef.current = false;
    setPlaying(false);
    setSecondsLeft(YEAR_END_BREAK.introSeconds);
  }, [offer]);

  const play = async () => {
    const current = getYearEndOffer();
    if (!current || startedRef.current) return;
    startedRef.current = true;
    setPlaying(true);
    try {
      // Re-read the entitlement: a Remove Ads purchase may have landed while
      // the card was up.
      if (areAdsRemoved(getGameState())) return;
      const { adMobService } = await import('@/services/AdMobService');
      await adMobService.showRewardedInterstitialAd(() => {
        if (!claimYearEndReward(current.boundaryWeek)) return;
        setGameState((prev) => applyYearEndReward(prev, current.boundaryWeek));
        // A watched ad's reward must survive a force-quit inside the autosave
        // window; saveGame waits for the pending commit itself.
        void saveGame?.(false);
      }, { placement: 'year_end' });
    } catch (error) {
      logger.warn('[ads] year-end break failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      setPlaying(false);
      closeYearEndOffer();
    }
  };

  // Countdown, once the card is actually on screen.
  useEffect(() => {
    if (!offer || !granted || playing) return undefined;
    if (secondsLeft <= 0) {
      void play();
      return undefined;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- play reads live state through refs/getters
  }, [offer, granted, playing, secondsLeft]);

  useEffect(() => {
    if (offer && granted && !playing) {
      AccessibilityInfo?.announceForAccessibility?.(
        `Year ${offer.yearNumber} complete. An optional ad for ${YEAR_END_BREAK.rewardGems} gems starts soon. You can skip it.`,
      );
    }
  }, [offer, granted, playing]);

  if (!offer || !granted || playing) return null;

  return (
    <View style={styles.backdrop} accessibilityViewIsModal>
      <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
        {/* The gem object the player is offered (studio-night bake), not a
            purple disc behind a glyph (HOME-6; the daily reward's P1-3). */}
        <Image
          source={studioNightArt.gem.base}
          style={styles.gemObject}
          resizeMode="contain"
          accessible={false}
          testID="year-end-gem"
        />
        <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
          Year {offer.yearNumber} complete
        </Text>
        <Text style={[styles.body, { color: theme.textSecondary }]}>
          Watch a short ad and get +{YEAR_END_BREAK.rewardGems} gems.
        </Text>
        <Text style={[styles.countdown, { color: theme.textSecondary }]}>
          Ad starts in {secondsLeft}s
        </Text>
        <View style={styles.row}>
          <Button
            label="No thanks"
            emphasis="secondary"
            onPress={() => closeYearEndOffer()}
            accessibilityLabel="No thanks, skip the ad"
            style={styles.buttonSlot}
            testID="year-end-skip"
          />
          <Button
            label="Watch now"
            emphasis="primary"
            onPress={() => { void play(); }}
            accessibilityLabel={`Watch the ad now for ${YEAR_END_BREAK.rewardGems} gems`}
            style={styles.buttonSlot}
            testID="year-end-watch"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: withAlpha(uiPalette.navy, 0.6),
    justifyContent: 'center',
    alignItems: 'center',
    padding: responsiveSpacing.lg,
    zIndex: Z_INDEX.MODAL,
    elevation: Z_INDEX.MODAL,
  },
  card: {
    width: '100%',
    maxWidth: scale(360),
    borderRadius: radius.card,
    borderWidth: 1,
    padding: responsiveSpacing.lg,
    alignItems: 'flex-start',
  },
  gemObject: {
    width: scale(56),
    height: scale(56),
    marginBottom: responsiveSpacing.sm,
  },
  title: {
    fontSize: fontScale(20),
    fontWeight: typography.weight.bold,
    textAlign: 'left',
  },
  body: {
    fontSize: fontScale(15),
    textAlign: 'left',
    marginTop: responsiveSpacing.xs,
  },
  countdown: {
    fontSize: fontScale(13),
    marginTop: responsiveSpacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: responsiveSpacing.sm,
    marginTop: responsiveSpacing.md,
    alignSelf: 'stretch',
  },
  buttonSlot: {
    flex: 1,
  },
});
