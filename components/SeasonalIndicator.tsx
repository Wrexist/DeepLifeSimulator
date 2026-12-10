import { uiPalette } from '@/lib/config/theme';
import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Leaf, Sun, Snowflake, Heart, Ghost, Trees, Sparkles, Rabbit, Flag, Utensils, ShoppingBag } from 'lucide-react-native';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { getCurrentSeason, WEEKS_PER_SEASON } from '@/lib/events/seasonalEvents';
import { isIPad, touchTargets, fontScale, scale, responsiveSpacing, responsiveBorderRadius } from '@/utils/scaling';
import BaseModal from '@/components/ui/BaseModal';
import { useTheme } from '@/hooks/useTheme';
import LiquidGlassDisc from '@/components/ui/LiquidGlassDisc';
import { tier2 } from '@/lib/config/hierarchy';

interface SeasonalIndicatorProps {
  size?: number;
}

export default function SeasonalIndicator({ size = 22 }: SeasonalIndicatorProps) {
  const { theme } = useTheme();
  const weeksLived = useGameSelector((s) => s.weeksLived);
  const [showInfo, setShowInfo] = useState(false);
  const seasonData = getCurrentSeason(weeksLived || 0);

  /**
   * Weeks left BEFORE the next season starts.
   *
   * This was `13 - weekInSeason`, which mixes the 0-based index with the
   * `weekInSeason + 1` printed one row above it in the same card: on "Week in
   * Season 8 / 13" it claimed the next season was 6 weeks away when 5 weeks
   * remain (screenshot report, 2026-09-04). The two lines are derived from one
   * number and have to agree.
   */
  const weeksUntilNext = Math.max(0, WEEKS_PER_SEASON - 1 - seasonData.weekInSeason);

  const getSeasonConfig = () => {
    switch (seasonData.season) {
      case 'spring':
        return {
          icon: Leaf,
          color: '#10B981',
          name: 'Spring',
          nextSeason: 'Summer',
          nextIcon: Sun,
          nextColor: '#F59E0B',
        };
      case 'summer':
        return {
          icon: Sun,
          color: '#F59E0B',
          name: 'Summer',
          nextSeason: 'Fall',
          nextIcon: Leaf,
          nextColor: '#EF4444',
        };
      case 'fall':
        return {
          icon: Leaf, // Using Leaf for fall (LeafFall doesn't exist in lucide-react-native)
          color: '#EF4444',
          name: 'Fall',
          nextSeason: 'Winter',
          nextIcon: Snowflake,
          nextColor: '#3B82F6',
        };
      case 'winter':
        return {
          icon: Snowflake,
          color: '#3B82F6',
          name: 'Winter',
          nextSeason: 'Spring',
          nextIcon: Leaf,
          nextColor: '#10B981',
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
      newyear: { name: 'New Year', icon: Sparkles, color: '#3B82F6' },
      valentines: { name: "Valentine's Day", icon: Heart, color: '#EC4899' },
      // Rabbit, not Egg: the egg outline at HUD size read as an empty circle
      // or a broken icon (VIS-26).
      easter: { name: 'Easter', icon: Rabbit, color: '#A78BFA' },
      independence: { name: 'Independence Day', icon: Flag, color: '#3B82F6' },
      halloween: { name: 'Halloween', icon: Ghost, color: '#F59E0B' },
      thanksgiving: { name: 'Thanksgiving', icon: Utensils, color: '#D97706' },
      blackfriday: { name: 'Black Friday', icon: ShoppingBag, color: uiPalette.muted },
      christmas: { name: 'Christmas', icon: Trees, color: '#10B981' },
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

  return (
    <>
      <TouchableOpacity
        style={[styles.container, { width: containerSize, height: containerSize, borderRadius }]}
        onPress={() => setShowInfo(true)}
        activeOpacity={0.7}
        // The modal's close button was labelled; the button that OPENS it was
        // not, so a screen reader announced the HUD's season control as an
        // unnamed button. It is also what a UI capture has to find it by.
        accessibilityRole="button"
        accessibilityLabel={holiday ? `${holiday.name}, ${config.name} season` : `${config.name} season`}
        accessibilityHint="Shows the season, the week within it and any active holiday"
      >
        {/* One round surface; season and holiday colour lives on the glyph. */}
        <LiquidGlassDisc>
          {holiday && HolidayIcon ? (
            <HolidayIcon size={iconSize} color={holiday.color} />
          ) : (
            <SeasonIcon size={iconSize} color={config.color} />
          )}
        </LiquidGlassDisc>
      </TouchableOpacity>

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
                {weeksUntilNext === 0
                  ? `${config.nextSeason} next week`
                  : `${config.nextSeason} in ${weeksUntilNext} week${weeksUntilNext === 1 ? '' : 's'}`}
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
    textAlign: 'center',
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
