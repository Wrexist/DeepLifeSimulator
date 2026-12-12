/**
 * SceneHeader - the chrome title band for a screen or a section: optional
 * kicker, title, optional subtitle, and a trailing action (SYSTEM §4.1
 * `SceneHeader`, chrome half).
 *
 * Type ladder: kicker = `kicker` (10/14, 600, caps, muted), title =
 * `tier1Title` (20/26, 700), subtitle = `tier3` (14/20, 400, textSecondary).
 * Caps: kicker and title `textCaps.kicker` / `chrome` (1.3); subtitle `body`.
 *
 * The world version of §4.1 (a short `HeroStage` behind the title, scrim into
 * the canvas, collapse on scroll) lives in `components/stage/` and composes
 * this one for its text; that is why `scene` / `scrollY` are not here.
 *
 * Trailing slot: `action` renders a `plain` `Button` (44 pt, brandText) so a
 * header link is a real target; `right` takes any node (a `NumberHero
 * size="large"`, a `Button` of another emphasis). `right` wins when both are
 * passed.
 */
import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/lib/config/theme';
import { kicker as kickerStyle, textCaps, tier1Title, tier3 } from '@/lib/config/hierarchy';
import { responsiveSpacing } from '@/utils/scaling';
import Button from '@/components/ui/Button';

export interface SceneHeaderAction {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  accessibilityLabel?: string;
}

export interface SceneHeaderProps {
  title: string;
  subtitle?: string;
  /** Small sentence-case label above the title ("Next step"). */
  kicker?: string;
  /** Kicker colour. Default `textMuted`; pass `accent.brandText` for a brand kicker. */
  kickerColor?: string;
  /** A plain trailing button ("See all"). */
  action?: SceneHeaderAction;
  /** Any trailing node. Wins over `action`. */
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function SceneHeader({
  title,
  subtitle,
  kicker,
  kickerColor,
  action,
  right,
  style,
  testID,
}: SceneHeaderProps) {
  const trailing =
    right ??
    (action ? (
      <Button
        label={action.label}
        onPress={action.onPress}
        emphasis="plain"
        icon={action.icon}
        accessibilityLabel={action.accessibilityLabel}
      />
    ) : null);

  return (
    <View testID={testID} style={[styles.row, style]}>
      <View style={styles.text}>
        {kicker ? (
          <Text
            style={[styles.kicker, kickerColor ? { color: kickerColor } : null]}
            maxFontSizeMultiplier={textCaps.kicker}
            numberOfLines={1}
          >
            {kicker}
          </Text>
        ) : null}
        <Text
          style={styles.title}
          accessibilityRole="header"
          maxFontSizeMultiplier={textCaps.chrome}
          numberOfLines={2}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} maxFontSizeMultiplier={textCaps.body} numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  text: { flex: 1, minWidth: 0, gap: responsiveSpacing.xs },
  kicker: { ...kickerStyle, color: colors.dark.textMuted },
  title: { ...tier1Title, color: colors.dark.text },
  subtitle: { ...tier3, color: colors.dark.textSecondary },
  trailing: { flexShrink: 0 },
});
