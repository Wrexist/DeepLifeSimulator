/**
 * GroupedList - the iOS grouped inset list (immersive Stage 6, S2 P1 / S-1).
 *
 *   GroupedSection  a muted small-caps title over ONE `DepthCard e1` group;
 *                   its rows are divided by hairlines (structural row
 *                   dividers, the allowed exception to Hard Rule #7).
 *   GroupedRow      48 pt row: neutral icon chip, label, an optional one-line
 *                   secondary text, and a chevron (navigates), a Switch
 *                   (toggle) or nothing. `danger` is Apple's destructive row:
 *                   the label in `accent.dangerText`, no fill, no panel - the
 *                   confirm dialog does the warning.
 *
 * Quiet chrome on purpose: one surface per group, one accent (the Switch's
 * "on" track), no per-row colour. Profile's tools list and Settings share it.
 */
import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import { accent, colors, radius, uiPalette } from '@/lib/config/theme';
import { kicker, tier3, tier4, textCaps } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';

/** Row height: 48 pt (iOS grouped rows sit at 44-52). */
export const ROW_HEIGHT = Math.max(MIN_TARGET, scale(48));
const CHIP = scale(28);

export interface GroupedSectionProps {
  /** Small-caps group title. Omit for an untitled group (Restart Game). */
  title?: string;
  /** A muted line under the group. */
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function GroupedSection({ title, footer, children, style, testID }: GroupedSectionProps) {
  const rows = React.Children.toArray(children).filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <View style={[styles.section, style]} testID={testID}>
      {title ? (
        <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={textCaps.body}>
          {title}
        </Text>
      ) : null}
      <DepthCard level="e1" padding="none" style={styles.group}>
        {rows.map((row, i) => (
          <React.Fragment key={(row as React.ReactElement).key ?? i}>
            {i > 0 ? <View style={styles.divider} /> : null}
            {row}
          </React.Fragment>
        ))}
      </DepthCard>
      {footer ? <Text style={styles.footer}>{footer}</Text> : null}
    </View>
  );
}

export interface GroupedRowToggle {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export interface GroupedRowProps {
  label: string;
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  /** One line under the label ("Welcome bonus · $5,000", a toggle's subtitle). */
  secondary?: string;
  /**
   * Lines the secondary text may use. 1 by default; disclosure copy (what a
   * privacy toggle shares) passes `0` to wrap in full (Stage 6 review S2).
   */
  secondaryLines?: number;
  /** Navigational row: a chevron, the whole row is the button. */
  onPress?: () => void;
  /** Toggle row: a Switch at the trailing edge (the row itself is not a button). */
  toggle?: GroupedRowToggle;
  /** Trailing content in place of the chevron (a badge, a value). */
  trailing?: React.ReactNode;
  /** Destructive: dangerText label, no icon chip, no chevron. */
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** The row's id for tests and the settings row inventory. */
  testID?: string;
  /** testID on the icon chip. */
  iconTestID?: string;
}

export function GroupedRow({
  label,
  icon: Icon,
  secondary,
  secondaryLines,
  onPress,
  toggle,
  trailing,
  danger = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  iconTestID,
}: GroupedRowProps) {
  const body = (
    <>
      {Icon && !danger ? (
        <View testID={iconTestID} style={styles.chip}>
          <Icon size={scale(16)} color={colors.dark.textSecondary} />
        </View>
      ) : null}
      <View style={styles.text}>
        <Text
          style={[styles.label, danger && styles.labelDanger]}
          numberOfLines={1}
          maxFontSizeMultiplier={textCaps.body}
        >
          {label}
        </Text>
        {secondary ? (
          <Text style={styles.secondary} numberOfLines={secondaryLines === 0 ? undefined : secondaryLines ?? 1} maxFontSizeMultiplier={textCaps.body}>
            {secondary}
          </Text>
        ) : null}
      </View>
      {trailing}
      {toggle ? (
        <Switch
          value={toggle.value}
          disabled={toggle.disabled}
          onValueChange={toggle.onValueChange}
          trackColor={{ false: uiPalette.lightSecondary, true: colors.palette.success }}
          thumbColor={toggle.value ? uiPalette.white : uiPalette.lightSurface}
          ios_backgroundColor={uiPalette.lightSecondary}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityHint={accessibilityHint}
          accessibilityRole="switch"
          accessibilityState={{ checked: toggle.value, disabled: !!toggle.disabled }}
        />
      ) : onPress && !danger ? (
        <ChevronRight size={scale(16)} color={colors.dark.textMuted} />
      ) : null}
    </>
  );

  if (toggle || !onPress) {
    return (
      <View style={styles.row} testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: responsiveSpacing.sm },
  title: { ...kicker, color: colors.dark.textMuted, paddingHorizontal: responsiveSpacing.md },
  group: { overflow: 'hidden' },
  footer: { ...tier4, color: colors.dark.textMuted, paddingHorizontal: responsiveSpacing.md },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.dark.border,
    marginLeft: responsiveSpacing.md,
  },
  row: {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
  },
  pressed: { backgroundColor: colors.dark.surfaceInset },
  disabled: { opacity: 0.5 },
  chip: {
    width: CHIP,
    height: CHIP,
    borderRadius: radius.control,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.dark.border,
    backgroundColor: colors.dark.surfaceInset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  label: { ...tier3, fontWeight: '500', color: colors.dark.text },
  labelDanger: { color: accent.dangerText },
  secondary: { ...tier4, color: colors.dark.textSecondary },
});
