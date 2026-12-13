import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius , fontScale, responsiveBorderRadius, responsiveSpacing, scale, verticalScale } from '@/utils/scaling';
import { actionColors, colors, uiPalette, withAlpha, accent as themeAccent, duration, typography } from '@/lib/config/theme';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View, Pressable } from 'react-native';
import { Check, Heart } from 'lucide-react-native';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
// Aliased: this component's own prop is called `accent` (vitality / diet).
import BlurViewFallback from '@/components/fallbacks/BlurViewFallback';

export type HealthStat = 'health' | 'happiness' | 'energy' | 'fitness';

export interface HealthDelta {
  stat: HealthStat;
  /** Positive for gain, negative for cost. */
  delta: number;
}

export type HealthAccent = 'vitality' | 'diet';

interface HealthCardProps {
  compact?: boolean;
  title: string;
  description: string;
  /** Formatted price label, e.g. "$25" or "$45 / wk". */
  priceLabel: string;
  /** Stat deltas shown as inline chips. Skip zero-value entries before passing. */
  deltas: HealthDelta[];
  buttonText: string;
  onPress: () => void;
  accent?: HealthAccent;
  locked?: boolean;
  lockReason?: string;
  /** When true, render the active-state highlight (used for the chosen diet plan). */
  active?: boolean;
  /** Transient feedback line shown below the button. */
  feedback?: string;
  /** 'primary' is the one saturated button on the screen (the treatment lead);
   *  everything in a list is 'secondary' - tonal, a tier down. */
  emphasis?: 'primary' | 'secondary';
}

// One action accent for the screen (the info blue every primary action in
// the app uses). 'vitality' used to be the danger red - every "see a doctor"
// button read as "delete", and a free activity's price was painted like a
// failure - and 'diet' used the success green, which then also meant
// "selected". Red is danger, green is a gain; neither is a button.
// `tint` is the tonal button's label/check colour - the brand accent.
const ACCENT: Record<HealthAccent, { reward: string; tint: string }> = {
  vitality: { reward: uiPalette.line, tint: colors.palette.primaryLight },
  diet: { reward: uiPalette.line, tint: colors.palette.primaryLight },
};

// Identity from the one source (red heart, amber face, blue bolt) - these
// chips used to paint health green, the opposite of the HUD above them.
const STAT_META: Record<HealthStat, { Icon: typeof Heart; color: string; label: string }> = {
  health: { Icon: STAT_IDENTITY.health.Icon, color: STAT_IDENTITY.health.color, label: 'Health' },
  happiness: { Icon: STAT_IDENTITY.happiness.Icon, color: STAT_IDENTITY.happiness.color, label: 'Happiness' },
  energy: { Icon: STAT_IDENTITY.energy.Icon, color: STAT_IDENTITY.energy.color, label: 'Energy' },
  fitness: { Icon: STAT_IDENTITY.fitness.Icon, color: STAT_IDENTITY.fitness.color, label: 'Fitness' },
};

export default function HealthCard({
  compact = false,
  title,
  description,
  priceLabel,
  deltas,
  buttonText,
  onPress,
  accent = 'vitality',
  locked = false,
  lockReason,
  active = false,
  feedback,
  emphasis = 'secondary',
}: HealthCardProps) {
  const palette = ACCENT[accent];

  // "Alive" entrance for the feedback toast.
  const feedbackAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (feedback) {
      feedbackAnim.setValue(0);
      // motion-exempt: opacity fade only, no movement
      Animated.sequence([
        Animated.timing(feedbackAnim, {
          toValue: 1,
          duration: duration.fast,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(2200),
        Animated.timing(feedbackAnim, {
          toValue: 0,
          duration: duration.fast,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [feedback, feedbackAnim]);

  return (
    <View
      style={[
        styles.card,
        active && styles.cardActive,
      ]}
    >
      <BlurViewFallback intensity={28} tint="dark" style={StyleSheet.absoluteFill} />

      <View style={[styles.body, compact && styles.bodyCompact]}>
      {active ? (
        <View style={styles.activeStripe}>
          <View style={styles.activeDot} />
          <Text style={styles.activeLabel}>Active</Text>
        </View>
      ) : null}

        <View style={styles.headerRow}>
          <Text style={styles.title} numberOfLines={2}>{title}</Text>
          <Text
            style={[
              styles.price,
              { color: locked ? withAlpha(colors.palette.light200, 0.45) : priceLabel === 'Free' ? themeAccent.success : palette.reward },
            ]}
            numberOfLines={1}
          >
            {priceLabel}
          </Text>
        </View>

        {(locked && lockReason) || description ? (
          <Text style={styles.description} numberOfLines={3}>
            {locked && lockReason ? lockReason : description}
          </Text>
        ) : null}

        {deltas.length > 0 ? (
          <>
            {!compact && <View style={styles.divider} />}
            <View style={styles.statsRow}>
              {deltas.map(({ stat, delta }) => {
                const meta = STAT_META[stat];
                const positive = delta >= 0;
                const sign = positive ? '+' : '−';
                const magnitude = Math.abs(delta);
                return (
                  <View key={stat} style={styles.statCell}>
                    <View style={[styles.statIcon, { backgroundColor: withAlpha(meta.color, 0.09), borderColor: withAlpha(meta.color, 0.25) }]}>
                      <meta.Icon size={scale(12)} color={meta.color} />
                    </View>
                    <Text style={[styles.statValue, { color: positive ? uiPalette.line : withAlpha(colors.palette.dangerLight, 0.95) }]}>
                      {sign}{magnitude}
                    </Text>
                    <Text style={styles.statLabel}>{meta.label}</Text>
                  </View>
                );
              })}
            </View>
          </>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={buttonText}
          accessibilityState={{ disabled: locked }}
          disabled={locked}
          onPress={onPress}
          style={({ pressed }) => [styles.buttonWrap, pressed && { opacity: 0.85 }]}
        >
          {emphasis === 'primary' && !locked && !active ? (
            <View style={[styles.button, styles.buttonPrimary]}>
              <Text style={styles.buttonText}>{buttonText}</Text>
            </View>
          ) : (
            <View style={[styles.button, styles.buttonTonal, locked && styles.buttonTonalLocked]}>
              {active ? <Check size={scale(14)} color={palette.tint} style={{ marginRight: layoutSpace.xs }} /> : null}
              <Text style={[styles.buttonText, styles.buttonTextTonal, locked && styles.buttonTextLocked]}>{buttonText}</Text>
            </View>
          )}
        </Pressable>

        {feedback ? (
          <Animated.View
            style={[
              styles.feedback,
              {
                opacity: feedbackAnim,
                transform: [{
                  translateY: feedbackAnim.interpolate({ inputRange: [0, 1], outputRange: [verticalScale(6), 0] }),
                }],
              },
            ]}
          >
            <Text style={styles.feedbackText}>{feedback}</Text>
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: layoutSpace.sm,
    borderRadius: responsiveBorderRadius.md,
    overflow: 'hidden',
    backgroundColor: withAlpha(uiPalette.ink, 0.55),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.white, 0.08),
  },
  cardActive: {
    borderColor: withAlpha(colors.palette.successLight, 0.45),
  },
  activeStripe: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
    paddingHorizontal: layoutSpace.sm,
    paddingVertical: layoutSpace.xs,
    borderRadius: scale(999),
    backgroundColor: withAlpha(colors.palette.successLight, 0.12),
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(colors.palette.successLight, 0.4),
    zIndex: 1,
  },
  activeDot: {
    width: scale(6),
    height: scale(6),
    borderRadius: layoutRadius.sm,
    backgroundColor: colors.palette.successLight,
  },
  activeLabel: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: colors.palette.successLight,
  },
  body: {
    padding: responsiveSpacing.md,
    gap: layoutSpace.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: layoutSpace.compact,
  },
  bodyCompact: {
    padding: layoutSpace.compact,
    gap: layoutSpace.xs,
  },
  title: {
    flex: 1,
    fontSize: fontScale(17),
    lineHeight: fontScale(22),
    fontWeight: typography.weight.bold,
    color: uiPalette.paper,
    letterSpacing: -0.2,
  },
  price: {
    fontSize: fontScale(15),
    fontWeight: typography.weight.bold,
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  description: {
    fontSize: fontScale(13),
    lineHeight: fontScale(18),
    color: withAlpha(colors.palette.light200, 0.68),
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: withAlpha(colors.palette.white, 0.08),
    marginVertical: layoutSpace.xs,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: layoutSpace.compact,
    rowGap: layoutSpace.sm,
  },
  statCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
  },
  statIcon: {
    width: scale(22),
    height: scale(22),
    borderRadius: layoutRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: fontScale(13),
    fontWeight: typography.weight.bold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  statLabel: {
    fontSize: fontScale(11),
    fontWeight: '500',
    color: withAlpha(colors.palette.light200, 0.55),
  },
  buttonWrap: {
    marginTop: layoutSpace.xs,
    borderRadius: responsiveBorderRadius.sm,
    overflow: 'hidden',
  },
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: layoutSpace.compact,
  },
  // VIS-12: one action language with the rest of the app - a flat brand fill
  // for the lead action, a brand-tinted tonal button for the list, both in
  // sentence case ("Do it", not an all-caps "DO IT").
  buttonPrimary: {
    backgroundColor: actionColors.primary,
    borderRadius: responsiveBorderRadius.sm,
  },
  buttonTonal: {
    backgroundColor: withAlpha(colors.palette.primary, 0.14),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.primary, 0.35),
    borderRadius: responsiveBorderRadius.sm,
  },
  buttonTonalLocked: {
    backgroundColor: colors.dark.surfaceInset,
    borderColor: colors.dark.border,
  },
  buttonTextTonal: {
    color: colors.palette.primaryLight,
  },
  buttonText: {
    fontSize: fontScale(15),
    fontWeight: '600',
    color: uiPalette.white,
  },
  buttonTextLocked: {
    color: colors.dark.textMuted,
  },
  feedback: {
    alignSelf: 'center',
    backgroundColor: withAlpha(uiPalette.ink, 0.88),
    paddingHorizontal: layoutSpace.compact,
    paddingVertical: layoutSpace.xs,
    borderRadius: responsiveBorderRadius.full,
    marginTop: layoutSpace.xs,
  },
  feedbackText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.paper,
  },
});
