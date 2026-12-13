import { uiPalette, typography, accent, withAlpha, colors } from '@/lib/config/theme';
/**
 * DeepLifePlusUpsell - one component, three looks, all opening the DeepLife+
 * paywall via the shared `useDeepLifePlusUpsell` hook and all self-hiding for
 * existing members.
 *
 *   variant="banner"  - the full-width card over the owner's crown art, for the store.
 *   variant="inline"  - a compact "go ad-free" pill for the rewarded-ad sheet.
 *   variant="badge"   - the crest, pinned beside the player avatar.
 *
 * All three are still: nothing on them moves or glints (plain pass, owner
 * 2026-12-12; Stage 9 removed the last Animated values).
 *
 * Each instance owns its own SubscriptionModal fallback (only shown when the
 * RevenueCat paywall isn't available), so you can drop it anywhere.
 */
import React from 'react';
import { View, Text, StyleSheet, Image, ImageBackground, StyleProp, ViewStyle, Pressable } from 'react-native';
import { Crown, ChevronRight } from 'lucide-react-native';
import SubscriptionModal from '@/components/SubscriptionModal';
import { useDeepLifePlusUpsell } from '@/hooks/useDeepLifePlusUpsell';
import { useEntryPointTrialDays } from '@/hooks/useEntryPointTrialDays';
import { scale, fontScale } from '@/utils/scaling';
import { kicker as kickerStyle } from '@/lib/config/hierarchy';
import { DEEP_LIFE_PLUS_INCOME_MULTIPLIER } from '@/lib/subscription/deepLifePlus';

/** "+25%": the career-income boost, from the constant payroll multiplies by. */
const INCOME_BOOST_PCT = Math.round((DEEP_LIFE_PLUS_INCOME_MULTIPLIER - 1) * 100);

// Bespoke banner art: a glowing gold crown anchored left over a dark navy field,
// with a deliberately clean center so the DeepLife+ copy stays legible on top.
const BANNER_ART = require('@/assets/images/deeplife-plus-banner.webp');

// The DeepLife+ crest: the illustrated gold crown on its dark gold-framed plate.
// Shared with the paywall hero (components/SubscriptionModal.tsx) so the badge a
// player taps and the crest they land on are the same mark - the badge reads as
// a door to the paywall rather than as a separate gold pip.
const CREST_ART = require('@/assets/images/deeplife-plus-crest.webp');


const GOLD = accent.gold;
const GOLD_SOFT = '#FDE68A';

// QA/testing escape hatch: when this build-time env is 'true', the upsell renders
// even for members (who normally never see it), so the banner/badge/pill can be
// verified on a premium account in an internal-testing build. Metro inlines
// EXPO_PUBLIC_* at build time, so it is compiled to `false` in any normal
// production build where the flag is unset - it can never leak to real users.
const FORCE_UPSELL = process.env.EXPO_PUBLIC_FORCE_DEEPLIFE_UPSELL === 'true';

interface Props {
  variant?: 'banner' | 'inline' | 'badge';
  /** Analytics label for which surface opened the paywall. */
  surface: string;
  /** Optional positioning/style from the parent (used for the avatar badge). */
  style?: StyleProp<ViewStyle>;
}

export default function DeepLifePlusUpsell({ variant = 'banner', surface, style }: Props) {
  const { active, open, present, close } = useDeepLifePlusUpsell(surface);
  // MON-10: 0 (show "PREMIUM") while subscription health is unknown, once a
  // current/prior subscription is observed (the intro offer is used), and when
  // the loaded store product reports no intro offer. Never inferred from the
  // configured constant alone.
  const trialDays = useEntryPointTrialDays();

  // A member normally hides every surface - unless the force flag is on (QA).
  const memberHidden = active && !FORCE_UPSELL;

  // Never upsell an existing member (unless the QA force flag is on).
  if (memberHidden) return null;

  const showTrial = trialDays > 0;
  const trialText = showTrial ? `${trialDays}-day free trial` : 'Premium';
  const modal = <SubscriptionModal visible={open} onClose={close} />;

  // ── Avatar badge: the DeepLife+ crest, which the parent positions absolutely.
  //
  // This was a hand-built gold "coin": an SVG radial gradient, a white rim and a
  // lucide crown glyph on top. At badge size the glyph sat under the pulsing
  // halo and the whole thing read as a featureless gold pip rather than a crown.
  // It is the illustrated crest now - the SAME art as the paywall hero, so the
  // thing a player taps is visibly the thing they arrive at.
  //
  // Still: no halo, no breathe, no glint. The art brings its own gold frame, so
  // no border is drawn here.
  if (variant === 'badge') {
    return (
      <>
        <Pressable
          onPress={present}

          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Open DeepLife Plus${showTrial ? `, ${trialDays}-day free trial` : ''}`}
          style={({ pressed }) => [styles.badgeWrap, style, pressed && { opacity: 0.85 }]}
        >
          <View style={styles.badgeCrest}>
            <Image source={CREST_ART} style={styles.badgeCrestArt} resizeMode="contain" />
          </View>
        </Pressable>
        {modal}
      </>
    );
  }

  // ── Ad-sheet inline: a compact "go ad-free" pill ──
  if (variant === 'inline') {
    return (
      <>
        <Pressable
          onPress={present}

          accessibilityRole="button"
          accessibilityLabel="Remove ads with DeepLife Plus"
          style={({ pressed }) => [styles.inline, style, pressed && { opacity: 0.85 }]}
        >
          <Crown size={fontScale(15)} color={GOLD} fill={GOLD} />
          <Text style={styles.inlineText}>
            Tired of ads? Go ad-free with <Text style={styles.inlineBrand}>DeepLife+</Text>
          </Text>
          <ChevronRight size={fontScale(15)} color={GOLD_SOFT} />
        </Pressable>
        {modal}
      </>
    );
  }

  // ── Store banner: the full-width card over the owner's crown art ──
  return (
    <>
      <Pressable
        onPress={present}

        accessibilityRole="button"
        accessibilityLabel={`DeepLife Plus${showTrial ? `, ${trialDays}-day free trial` : ''}. Ad-free, plus ${INCOME_BOOST_PCT} percent career income and daily gems`}
        style={({ pressed }) => [styles.banner, style, pressed && { opacity: 0.9 }]}
      >
        <ImageBackground
          source={BANNER_ART}
          style={styles.bannerFill}
          imageStyle={styles.bannerImg}
          resizeMode="cover"
        >
          {/* The art keeps the crown on the left; reserve that zone so the copy
              lands on the dark center. Text shadows on the title/subtitle keep
              them legible no matter how the art crops across screen widths.
              (No scrim overlay: this component's LinearGradient is the flat
              the flat gradient stub, which could not render a directional scrim, and
              a flat tint would dim the crown the design depends on.) */}
          <View style={styles.bannerCrownSpacer} pointerEvents="none" />

          <View style={styles.bannerBody}>
            {/* The offer word as a sentence-case kicker, not a gold flag. */}
            <Text style={styles.bannerKicker}>{trialText}</Text>
            <Text style={styles.bannerTitle}>
              DeepLife<Text style={styles.bannerPlus}>+</Text>
            </Text>
            <Text style={styles.bannerSub} numberOfLines={2}>
              Ad-free · +{INCOME_BOOST_PCT}% career income · daily gems
            </Text>
          </View>

          <ChevronRight size={fontScale(22)} color={GOLD_SOFT} />
        </ImageBackground>
      </Pressable>
      {modal}
    </>
  );
}

/** Legibility over the banner art: the kicker and the sub-line share one shadow. */
const BANNER_TEXT_SHADOW = {
  textShadowColor: withAlpha(colors.palette.black, 0.7),
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 4,
} as const;

const styles = StyleSheet.create({
  // Avatar badge
  badgeWrap: { width: scale(46), height: scale(46), alignItems: 'center', justifyContent: 'center' },
  badgeCrest: {
    // Sized generously: the crest carries its own frame and inner margin, so the
    // crown inside it renders a good deal smaller than a bare glyph would at the
    // same box size.
    width: scale(42),
    height: scale(42),
    alignItems: 'center',
    justifyContent: 'center',
    // NO SHADOW HERE - deliberately.
    //
    // The coin this replaced was a circle (`borderRadius: scale(13)` on a 26pt
    // box), so its drop shadow was drawn round and read as soft depth. The crest
    // is ALPHA ART inside a square box: a shadow follows the view's bounds, not
    // the artwork's silhouette, so the same shadow rendered as a hard rectangle
    // floating around the badge - visible as a stray box outline over the
    // avatar. That is true on every platform, not just web: iOS derives the
    // shadow from the layer bounds without an explicit shadowPath, and Android's
    // elevation uses the bounds outline.
    //
    // Matching `borderRadius` to the art would only approximate its silhouette
    // and still bleed at the corners. The art does not need the help - it ships
    // with a luminous gold frame - and the crest art supplies the depth.
  },
  badgeCrestArt: { width: '100%', height: '100%' },

  // Ad-sheet inline pill
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    alignSelf: 'stretch',
    justifyContent: 'center',
    marginTop: scale(12),
    paddingVertical: scale(9),
    paddingHorizontal: scale(12),
    borderRadius: scale(14),
    backgroundColor: withAlpha(GOLD, 0.1),
    borderWidth: 1,
    borderColor: withAlpha(GOLD, 0.4),
  },
  inlineText: { flexShrink: 1, color: GOLD_SOFT, fontSize: fontScale(13), fontWeight: typography.weight.bold },
  inlineBrand: { color: GOLD, fontWeight: typography.weight.bold },

  // Shop banner
  banner: { borderRadius: scale(18), overflow: 'hidden', marginBottom: scale(14) },
  bannerFill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(12),
    minHeight: scale(88),
    paddingVertical: scale(14),
    paddingHorizontal: scale(16),
    borderWidth: 1,
    borderColor: withAlpha(GOLD, 0.45),
    borderRadius: scale(18),
  },
  bannerImg: { borderRadius: scale(18) },
  // Leaves the art's left-anchored crown uncovered; the copy sits on the dark center.
  bannerCrownSpacer: { width: '30%' },
  bannerBody: { flex: 1, gap: scale(3) },
  bannerKicker: {
    ...kickerStyle,
    color: GOLD_SOFT,
    ...BANNER_TEXT_SHADOW,
  },
  bannerTitle: {
    color: uiPalette.white,
    fontSize: fontScale(18),
    fontWeight: typography.weight.bold,
    textShadowColor: withAlpha(colors.palette.black, 0.7),
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 5,
  },
  bannerPlus: { color: GOLD },
  bannerSub: {
    color: withAlpha(GOLD_SOFT, 0.95),
    fontSize: fontScale(12),
    fontWeight: '600',
    ...BANNER_TEXT_SHADOW,
  },
});
