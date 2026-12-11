import { responsiveSpacing as layoutSpace, responsiveBorderRadius as layoutRadius, scale } from '@/utils/scaling';
/**
 * Card - THE home-feed card container. One card, one border.
 *
 * Nine feed cards used to share this container byte-for-byte except for the
 * borderColor, which cycled blue/purple/pink/sky/violet/yellow/white per card.
 * The hue encoded nothing - it just made the feed read as a rainbow - so the
 * container is unified on one neutral hairline. Meaning stays where it belongs:
 * each card's ACCENT color lives on its icon bubble, kicker text and inline
 * chips, never on the container border (and never as a one-sided accent bar -
 * Hard Rule #7 in CLAUDE.md bans those outright).
 *
 * A card may still override the border for a genuine STATE change (e.g. the
 * amber "complete" border AmbitionCard/WeeklyChallengeCard apply) by passing
 * `style` - that encodes something; a per-card identity hue does not.
 *
 * For a pressable card (a TouchableOpacity container), spread the exported
 * `cardStyle` onto the touchable instead of nesting a View.
 *
 * Named exports only, no default: exporting `Card` both ways made every
 * consumer's `import Card from` trip `import/no-named-as-default` - nine
 * lint warnings for one avoidable ambiguity.
 */
import { elevation, elevationStyle, radius, withAlpha } from '@/lib/config/theme';
import React from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

/**
 * The e1 unit (SYSTEM §3.1): fill, four-sided border, top highlight and
 * shadow, all from `lib/config/depth.ts`. A feed card is the canonical e1
 * surface ("feed cards, list groups"); the fill lift from #102235 to #132840
 * (1.16 -> 1.25 : 1 against the canvas) is what separates a card from the
 * navy behind it instead of a 10% hairline doing all the work.
 */
const E1 = elevation.e1;


/** The shared container style, for cards whose root must stay a touchable. */
export const cardStyle: ViewStyle = {
  // No horizontal margin: the feed's ScrollView already pads 16, and a card
  // margin on top of it gave every Card a 32pt gutter next to full-width
  // neighbours (IdentityCard, the coach) - the one card type on Home that
  // was visibly narrower than the rest. Education's Cards had been overriding
  // this to 0 for the same reason. Containers own the gutter; cards fill it.
  marginBottom: layoutSpace.compact,
  padding: layoutSpace.md,
  borderRadius: radius.card,
  backgroundColor: E1.fill,
  borderWidth: 1,
  // The neutral hairline - the one border color a feed card gets. All four
  // sides (Hard Rule #7).
  borderColor: E1.border ?? undefined,
  gap: layoutSpace.compact,
  ...elevationStyle('e1'),
};

/**
 * Whether the top highlight needs drawing as a view. On web `elevationStyle`
 * already carries it as an inset `boxShadow`; native Phase A cannot draw an
 * inset shadow, so SYSTEM §5.2's fallback applies: a 1 px structural hairline
 * on the TOP edge (Hard Rule #7 allows it - it is the light catching the
 * edge, not a side stripe). Exported for the render test.
 */
export const CARD_DRAWS_HIGHLIGHT = Platform.OS !== 'web' && E1.highlight !== null;

export function Card({
  style,
  children,
}: {
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  // Feed cards use fixed navy text/art styling, including in legacy light-mode saves.
  // Adaptive callers pass their paired surface/text treatment through style.
  return (
    <View style={[styles.card, style]}>
      {children}
      {CARD_DRAWS_HIGHLIGHT ? (
        <View
          testID="card-top-highlight"
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={styles.highlight}
        />
      ) : null}
    </View>
  );
}

/**
 * IconBubble - the shared 40×40 rounded icon chip ("crest") the feed cards
 * re-declared per card. Tints its background with the card's accent at ~13%
 * alpha and draws a full four-sided hairline in the same accent at ~40% -
 * exactly the treatment five of the feed cards already used. `color` must be
 * a 6-digit hex accent (e.g. '#F472B6'); the alpha is appended as hex.
 */
export function IconBubble({
  color,
  style,
  children,
}: {
  color: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  return (
    <View
      style={[
        styles.iconBubble,
        { backgroundColor: withAlpha(color, 0.13), borderColor: withAlpha(color, 0.4) },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: cardStyle,
  // Absolutely positioned, so it takes no part in layout or `gap`. Inset from
  // the corners by the radius so the straight line never pokes past a
  // rounded corner (the card does not clip: `overflow: hidden` would also
  // clip its iOS shadow).
  highlight: {
    position: 'absolute',
    top: 0,
    left: radius.card,
    right: radius.card,
    height: E1.highlight?.y ?? 1,
    backgroundColor: E1.highlight?.color,
  },
  iconBubble: {
    width: scale(40),
    height: scale(40),
    borderRadius: layoutRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});

