/**
 * The sticky footer under every onboarding step (S1 O8): one bar surface that
 * holds the step's ONE primary button.
 *
 * Content scrolls UNDER it, so the bar is the `glass.bar` fill the tab bar
 * uses (opaque `glassOpaque.bar` under Reduce Transparency) with the bar's own
 * top hairline as a structural divider. It used to be a flat navy band the
 * width of the button, so a card scrolling under it was cut off at the
 * button's edges instead of at a bar.
 *
 *   floating (default)  absolutely pinned to the bottom edge, full width;
 *                       the screen's scroll content pads its own bottom
 *   in flow             a normal block at the end of the column (Customize,
 *                       where the keyboard needs the footer in the layout)
 */
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { glass, glassOpaque } from '@/lib/config/theme';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';
import { responsivePadding, responsiveSpacing } from '@/utils/scaling';

export interface OnboardingFooterBarProps {
  children: React.ReactNode;
  /** Pinned over the content (default) or in the column's flow. */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The bar's fill: translucent glass, opaque under Reduce Transparency. */
export function footerBarFill(reduceTransparency: boolean): string {
  return reduceTransparency ? glassOpaque.bar : glass.bar;
}

export default function OnboardingFooterBar({
  children,
  floating = true,
  style,
  testID = 'onboarding-footer-bar',
}: OnboardingFooterBarProps) {
  const insets = useSafeAreaInsets();
  const reduceTransparency = useReduceTransparency();
  return (
    <View
      testID={testID}
      style={[
        styles.bar,
        floating ? styles.floating : null,
        {
          backgroundColor: footerBarFill(reduceTransparency),
          paddingBottom: Math.max(responsiveSpacing.md, insets.bottom),
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingTop: responsiveSpacing.sm,
    paddingHorizontal: responsivePadding.large,
    // The bar's top divider (structural, Hard Rule #7's allowed hairline).
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.barHairline,
  },
  floating: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
  },
});
