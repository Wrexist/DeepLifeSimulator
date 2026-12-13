import { colors, financeColors, uiPalette } from '@/lib/config/theme';
import React, { useState } from 'react';
import { View, Text, Pressable, StyleSheet, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Leaf, Sun, Snowflake, Heart, Ghost, Trees, Sparkles, Rabbit, Flag, Utensils, ShoppingBag } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { getCurrentSeason, WEEKS_PER_SEASON } from '@/lib/events/seasonalEvents';
import { isIPad, touchTargets, fontScale, scale, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import BaseModal from '@/components/ui/BaseModal';
import { useTheme } from '@/hooks/useTheme';
import LiquidGlassDisc from '@/components/ui/LiquidGlassDisc';
import { tier2 } from '@/lib/config/hierarchy';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface SeasonalIndicatorProps {
  size?: number;
  /**
   * `disc` (default): the 44 pt round control.
   * `inline`: the HUD date line (S1 U1) - the season glyph sits inline before
   * `label`, and the whole line is the control that opens the season sheet, so
   * the HUD needs no separate season disc. The target is still 44 pt tall.
   */
  variant?: 'disc' | 'inline';
  /** The inline line's visible text (the date). */
  label?: string;
  /** Spoken before the season name, e.g. the full date with the age. */
  accessibilityPrefix?: string;
  /** Inline text style, owned by the caller (the HUD). */
  labelStyle?: StyleProp<TextStyle>;
  /** Inline row style, owned by the caller (the HUD). */
  inlineStyle?: StyleProp<ViewStyle>;
}

/**
 * When the next season starts, counted in Next Week presses (HOME-10).
 *
 * `weekInSeason` is 0-based, so on week 1/13 the next season is 13 presses
 * away, and on 13/13 it is the next one. The 2026-09-04 version printed
 * `13 - 1 - weekInSeason` ("weeks left after this one") under the words "in N
 * weeks", which read one short everywhere except the last week. Exported for
 * tests.
 */
export function nextSeasonLine(nextSeason: string, weekInSeason: number): string {
  const presses = Math.max(1, WEEKS_PER_SEASON - Math.max(0, Math.floor(weekInSeason)));
  return presses === 1 ? `${nextSeason} next week` : `${nextSeason} in ${presses} weeks`;
}

export default function SeasonalIndicator({
  size = 22,
  variant = 'disc',
  label,
  accessibilityPrefix,
  labelStyle,
  inlineStyle,
}: SeasonalIndicatorProps) {
  const { theme } = useTheme();
  const weeksLived = useGameSelector((s) => s.weeksLived);
  const [showInfo, setShowInfo] = useState(false);
  const seasonData = getCurrentSeason(weeksLived || 0);

  const getSeasonConfig = () => {
    switch (seasonData.season) {
      case 'spring':
        return {
          icon: Leaf,
          color: colors.palette.success,
          name: 'Spring',
          nextSeason: 'Summer',
          nextIcon: Sun,
          nextColor: colors.palette.warning,
        };
      case 'summer':
        return {
          icon: Sun,
          color: colors.palette.warning,
          name: 'Summer',
          nextSeason: 'Fall',
          nextIcon: Leaf,
          nextColor: colors.palette.danger,
        };
      case 'fall':
        return {
          icon: Leaf, // Using Leaf for fall (LeafFall doesn't exist in lucide-react-native)
          color: colors.palette.danger,
          name: 'Fall',
          nextSeason: 'Winter',
          nextIcon: Snowflake,
          nextColor: colors.palette.info,
        };
      case 'winter':
        return {
          icon: Snowflake,
          color: colors.palette.info,
          name: 'Winter',
          nextSeason: 'Spring',
          nextIcon: Leaf,
          nextColor: colors.palette.success,
        };
    }
  };

  const config = getSeasonConfig();
  const SeasonIcon = config.icon;
  // The "Next Season" row shows the NEXT season's glyph - it used to repeat the
  // current one, so "Spring in 11 weeks" sat beside a snowflake (VIS-28).
  const NextSeasonIcon = config.nextIcon;

  const getHolidayInfo = () => {
    if (!seasonData.holiday) return null;
    
    // All eight holidays `getCurrentSeason` can return. Four of them
    // (easter, independence, thanksgiving, blackfriday) were missing, so the
    // lookup fell through to null and the holiday card did not render on those
    // weeks even though the events themselves were firing.
    const holidays = {
      newyear: { name: 'New Year', icon: Sparkles, color: colors.palette.info },
      valentines: { name: "Valentine's Day", icon: Heart, color: colors.palette.reputation },
      // Rabbit, not Egg: the egg outline at HUD size read as an empty circle
      // or a broken icon (VIS-26).
      easter: { name: 'Easter', icon: Rabbit, color: financeColors.investment },
      independence: { name: 'Independence Day', icon: Flag, color: colors.palette.info },
      halloween: { name: 'Halloween', icon: Ghost, color: colors.palette.warning },
      thanksgiving: { name: 'Thanksgiving', icon: Utensils, color: '#D97706' },
      blackfriday: { name: 'Black Friday', icon: ShoppingBag, color: uiPalette.muted },
      christmas: { name: 'Christmas', icon: Trees, color: colors.palette.success },
    };
    
    return holidays[seasonData.holiday as keyof typeof holidays] || null;
  };

  const holiday = getHolidayInfo();
  const HolidayIcon = holiday?.icon;

  const _hasHoliday = !!holiday; // Unused but kept for potential future use
  // Match iconButton dimensions from TopStatsBar
  // Exactly the HUD icon-button footprint. A hard-coded 50 inside the 44pt
  // clipped wrapper drew a disc larger than its clip, so the glyph - centred
  // on the 50 box - sat off-centre in the 44 circle the player saw.
  const containerSize = isIPad() ? touchTargets.large : touchTargets.minimum;
  const borderRadius = containerSize / 2;
  const iconSize = size;

  const seasonLabel = holiday ? `${holiday.name}, ${config.name} season` : `${config.name} season`;
  const glyph = holiday && HolidayIcon ? (
    <HolidayIcon size={iconSize} color={holiday.color} />
  ) : (
    <SeasonIcon size={iconSize} color={config.color} />
  );

  return (
    <>
      {/* One control, two shapes: the 44 pt disc, or the HUD date line where
          the season glyph sits inline before the date (S1 U1). Either way the
          tap opens the season sheet below. */}
      <Pressable
        testID={variant === 'inline' ? 'hud-date-line' : undefined}
        style={({ pressed }) => [variant === 'inline'
          ? [styles.inline, inlineStyle]
          : [styles.container, { width: containerSize, height: containerSize, borderRadius }], pressed && { opacity: PRESSED_OPACITY }]}
        onPress={() => setShowInfo(true)}
        // The modal's close button was labelled; the button that OPENS it was
        // not, so a screen reader announced the HUD's season control as an
        // unnamed button. It is also what a UI capture has to find it by.
        accessibilityRole="button"
        accessibilityLabel={accessibilityPrefix ? `${accessibilityPrefix}. ${seasonLabel}` : seasonLabel}
        accessibilityHint="Shows the season, the week within it and any active holiday"
      >
        {variant === 'inline' ? (
          <>
            {glyph}
            {label ? (
              <Text
                maxFontSizeMultiplier={1.3}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
                style={[styles.inlineLabel, labelStyle]}
              >
                {label}
              </Text>
            ) : null}
          </>
        ) : (
          // One round surface; season and holiday colour lives on the glyph.
          <LiquidGlassDisc>
            {glyph}
          </LiquidGlassDisc>
        )}
      </Pressable>

      {/* BaseModal's standard neutral header and round close button (VIS2-23).
          This used to be a full saturated slab in the season colour with white
          text, a header no other modal has; the colour now lives on the icons. */}
      <BaseModal
        visible={showInfo}
        onClose={() => setShowInfo(false)}
        title={`${config.name} season`}
        testID="season-info-modal"
      >
        {holiday && HolidayIcon && (
          <View style={[styles.card, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
            <HolidayIcon size={scale(32)} color={holiday.color} style={styles.holidayIcon} />
            <Text style={[styles.holidayName, { color: theme.text }]}>{holiday.name}</Text>
            <Text style={[styles.holidayDescription, { color: theme.textSecondary }]}>
              Holiday events can happen this week.
            </Text>
          </View>
        )}

        <View style={styles.infoSection}>
          <View style={styles.infoRow}>
            <SeasonIcon size={scale(20)} color={config.color} />
            <View style={styles.infoTextContainer}>
              <Text style={[styles.infoLabel, { color: theme.textMuted }]}>Week in season</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>
                {seasonData.weekInSeason + 1} / {WEEKS_PER_SEASON}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <NextSeasonIcon size={scale(20)} color={config.nextColor} />
            <View style={styles.infoTextContainer}>
              <Text style={[styles.infoLabel, { color: theme.textMuted }]}>Next season</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>
                {nextSeasonLine(config.nextSeason, seasonData.weekInSeason)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, styles.tipCard, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
          <Text style={[styles.tipTitle, { color: theme.text }]}>Season events</Text>
          <Text style={[styles.tipText, { color: theme.textSecondary }]}>
            Some events only happen in {config.name.toLowerCase()}. Expect one or two before the season ends.
          </Text>
        </View>
      </BaseModal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {},
  // The HUD date line: one row, glyph then text, 44 pt tall so the line is a
  // full touch target without a disc around it.
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
    minHeight: touchTargets.minimum,
    minWidth: 0,
    flexShrink: 1,
  },
  inlineLabel: {
    flexShrink: 1,
  },
  card: {
    alignItems: 'center',
    marginBottom: responsiveSpacing.md,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tipCard: {
    alignItems: 'stretch',
    marginBottom: 0,
  },
  holidayIcon: {
    marginBottom: responsiveSpacing.sm,
  },
  holidayName: {
    ...tier2,
    marginBottom: scale(4),
  },
  holidayDescription: {
    fontSize: fontScale(14),
    textAlign: 'left',
  },
  infoSection: {
    gap: responsiveSpacing.md,
    marginBottom: responsiveSpacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: fontScale(14),
    marginBottom: scale(2),
  },
  infoValue: {
    fontSize: fontScale(16),
    fontWeight: '600',
  },
  tipTitle: {
    ...tier2,
    marginBottom: responsiveSpacing.sm,
  },
  tipText: {
    fontSize: fontScale(14),
    lineHeight: fontScale(20),
  },
});
