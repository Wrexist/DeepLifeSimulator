import { typography, accent, withAlpha, colors } from '@/lib/config/theme';
/**
 * DeepLifePlusUpsell - one component, three looks, all opening the DeepLife+
 * paywall via the shared `useDeepLifePlusUpsell` hook and all self-hiding for
 * existing members.
 *
 *   variant="banner"  - a flat e1 row with the crest object, for the store.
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
import { View, Text, StyleSheet, Image, StyleProp, ViewStyle, Pressable } from 'react-native';
import DepthCard from '@/components/ui/DepthCard';
import { Crown, ChevronRight } from 'lucide-react-native';
import SubscriptionModal from '@/components/SubscriptionModal';
import { useDeepLifePlusUpsell } from '@/hooks/useDeepLifePlusUpsell';
import { useEntryPointTrialDays } from '@/hooks/useEntryPointTrialDays';
import { scale, fontScale } from '@/utils/scaling';
import { kicker as kickerStyle, textCaps, tier2, tier4 } from '@/lib/config/hierarchy';
import { DEEP_LIFE_PLUS_INCOME_MULTIPLIER } from '@/lib/subscription/deepLifePlus';

/** "+25%": the career-income boost, from the constant payroll multiplies by. */
const INCOME_BOOST_PCT = Math.round((DEEP_LIFE_PLUS_INCOME_MULTIPLIER - 1) * 100);

// The store banner used to sit on `assets/images/deeplife-plus-banner.webp`, a
// gold bokeh photo with light streaks and sparkles - decorative glow the owner's
// plain rules rule out (Stage 10, P1-7). It is a flat row with the crest object
// now. The banner file stays in the repo (an owner call whether to delete it);
// nothing renders it.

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

  // ── Store banner: a flat e1 row with the crest object ──
  //
  // The same crest the paywall hero shows, so the row a player taps and the
  // sheet they land on carry one mark. Gold lives only in the crest and the "+"
  // of the wordmark; the row itself is the store's ordinary card.
  return (
    <>
      <DepthCard
        level="e1"
        padding="compact"
        onPress={present}
        accessibilityLabel={`DeepLife Plus${showTrial ? `, ${trialDays}-day free trial` : ''}. Ad-free, plus ${INCOME_BOOST_PCT} percent career income and daily gems`}
        style={[styles.banner, style]}
        testID="deeplife-plus-banner"
      >
        <View style={styles.bannerRow}>
          <Image source={CREST_ART} style={styles.bannerCrest} resizeMode="contain" accessible={false} />
          <View style={styles.bannerBody}>
            {/* The offer word as a sentence-case kicker, not a gold flag. */}
            <Text style={styles.bannerKicker} maxFontSizeMultiplier={textCaps.kicker}>{trialText}</Text>
            <Text style={styles.bannerTitle} maxFontSizeMultiplier={textCaps.body}>
              DeepLife<Text style={styles.bannerPlus}>+</Text>
            </Text>
            <Text style={styles.bannerSub} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
              Ad-free · +{INCOME_BOOST_PCT}% career income · daily gems
            </Text>
          </View>
          <ChevronRight size={fontScale(18)} color={colors.dark.textMuted} />
        </View>
      </DepthCard>
      {modal}
    </>
  );
}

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

  // Shop banner: a flat row, the store's ordinary card.
  banner: { marginBottom: scale(14) },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: scale(12) },
  bannerCrest: { width: scale(48), height: scale(48) },
  bannerBody: { flex: 1, minWidth: 0, gap: scale(2) },
  bannerKicker: { ...kickerStyle, color: colors.dark.textSecondary },
  bannerTitle: { ...tier2, color: colors.dark.text },
  bannerPlus: { color: GOLD },
  bannerSub: { ...tier4, color: colors.dark.textSecondary },
});
