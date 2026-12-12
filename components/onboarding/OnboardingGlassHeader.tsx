import { colors, radius } from '@/lib/config/theme';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowLeft, Info } from 'lucide-react-native';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { fontScale, responsivePadding, responsiveSpacing, scale } from '@/utils/scaling';

interface OnboardingGlassHeaderProps {
  title: string;
  onBack: () => void;
  onInfo?: () => void;
}

/** Disc size: comfortably above the 44 pt target. */
const DISC = Math.max(MIN_TARGET, scale(44));

/**
 * The onboarding step header: back, title, optional info (S1 O8 keeps it).
 * Flat discs on the raised surface, no drop shadow (nothing in a header
 * floats), and the title at the step's chrome weight so the cards below stay
 * the heaviest thing on screen (Program 4).
 */
export default function OnboardingGlassHeader({ title, onBack, onInfo }: OnboardingGlassHeaderProps) {
  const theme = colors.dark;
  return (
    <View style={styles.header}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Go back"
        onPress={onBack}
        style={[styles.disc, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
      >
        <ArrowLeft size={scale(22)} color={theme.text} />
      </TouchableOpacity>

      <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
        {title}
      </Text>

      {onInfo ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="More information"
          onPress={onInfo}
          style={[styles.disc, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
        >
          <Info size={scale(20)} color={theme.textSecondary} />
        </TouchableOpacity>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.sm,
    paddingHorizontal: responsivePadding.large,
    paddingTop: responsiveSpacing.md,
    paddingBottom: responsiveSpacing.md,
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: radius.control,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: fontScale(18),
    lineHeight: fontScale(24),
    fontWeight: '600',
  },
  placeholder: {
    width: DISC,
    height: DISC,
  },
});
