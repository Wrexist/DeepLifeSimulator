import { responsiveSpacing as layoutSpace , fontScale, responsiveBorderRadius, responsiveSpacing, scale, touchTargets } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * AppHeader - the one top bar for every launcher-hosted app.
 *
 * The launcher renders each of the 19 phone/desktop apps full-screen with a
 * single `onBack` prop and nothing else, so every app had built its own
 * header: 24 hand-rolled copies of the same three slots (back arrow, title,
 * a trailing pill), under two sets of style keys (`topBar/backBtn/appTitle`
 * vs `header/headerBtn/headerTitle`), with the trailing cash chip unlabeled
 * for screen readers in most of them. This is that bar, once.
 *
 * Three slots, no more:
 *   - back: 44pt, labeled, `hitSlop` 8. The title beside it says where you
 *     are, so the arrow carries no text.
 *   - title: swaps to the sub-view's name when the app pushes one (the app
 *     passes the current name; this component holds no routing state).
 *   - right: a `HeaderChip` (cash, week, heat, followers) or any node.
 *
 * Deliberately NOT `ScreenHeader`: that is the tab-screen title block (icon
 * bubble + subtitle, no back), a different job. Nothing is forked - the two
 * share the type ladder and nothing else.
 */
import React from 'react';
import { StyleSheet, Text, View, ViewStyle, Pressable } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { withAlpha } from '@/lib/config/theme';


interface AppHeaderProps {
  title: string;
  onBack: () => void;
  /** Screen-reader label for the back control. Default "Back". */
  backLabel?: string;
  right?: React.ReactNode;
  style?: ViewStyle;
}

export default function AppHeader({ title, onBack, backLabel = 'Back', right, style }: AppHeaderProps) {
  const { theme } = useTheme();
  return (
    <View style={[styles.bar, style]}>
      <AppBackButton onBack={onBack} label={backLabel} />
      <Text
        style={[styles.title, { color: theme.text }]}
        numberOfLines={2}
        accessibilityRole="header"
      >
        {title}
      </Text>
      {right != null && <View style={styles.right}>{right}</View>}
    </View>
  );
}

/** Shared leading navigation control, also used by branded search/toolbars. */
export function AppBackButton({ onBack, label = 'Back' }: { onBack: () => void; label?: string }) {
  const { theme } = useTheme();
  return (
    <Pressable onPress={onBack} hitSlop={8} style={({ pressed }) => [styles.back, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={label}>
      <ArrowLeft size={scale(22)} color={theme.text} />
    </Pressable>
  );
}

/**
 * HeaderChip - the trailing readout (cash balance, week, heat, followers).
 * Labeled for screen readers: a chip that reads "$12,400" visually must not
 * be silent to VoiceOver, which is what 6 of the hand-rolled copies were.
 * `tint` is a 6-digit accent; default is the neutral surface.
 */
export function HeaderChip({
  label,
  value,
  tint,
  icon,
  onPress,
}: {
  /** What the number is - "Cash", "Week", "Heat". Read to screen readers, not shown. */
  label: string;
  value: string;
  tint?: string;
  icon?: React.ReactNode;
  onPress?: () => void;
}) {
  const { theme } = useTheme();
  const fill = tint ? withAlpha(tint, 0.14) : theme.surfaceElevated;
  const rim = tint ? withAlpha(tint, 0.3) : theme.border;
  const body = (
    <>
      {icon}
      <Text style={[styles.chipText, { color: theme.text }]} numberOfLines={1}>
        {value}
      </Text>
    </>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={6}
        style={({ pressed }) => [styles.chip, styles.interactiveChip, { backgroundColor: fill, borderColor: rim }, pressed && { opacity: PRESSED_OPACITY }]}
        accessibilityRole="button"
        accessibilityLabel={`${label} ${value}`}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View
      style={[styles.chip, { backgroundColor: fill, borderColor: rim }]}
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${label} ${value}`}
    >
      {body}
    </View>
  );
}

/**
 * Cash is a number, not a verdict: neutral surface, white text (S3 1.2). It
 * used to tint with `financeColors.cash`, so a green pill sat in the corner of
 * every app saying "money" in the colour that means "good". Colour is kept for
 * a signed change, never for a balance.
 */
export function CashChip({ value, onPress }: { value: string; onPress?: () => void }) {
  return <HeaderChip label="Cash" value={value} onPress={onPress} />;
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    gap: responsiveSpacing.xs,
  },
  back: {
    width: touchTargets.minimum,
    height: touchTargets.minimum,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontSize: fontScale(18),
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  right: {
    maxWidth: '50%',
    flexShrink: 1,
    minWidth: touchTargets.minimum,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: layoutSpace.xs,
    paddingHorizontal: layoutSpace.sm,
    paddingVertical: layoutSpace.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: scale(32),
  },
  interactiveChip: { minHeight: touchTargets.minimum },
  chipText: {
    flexShrink: 1,
    fontSize: fontScale(13),
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
