/**
 * PossessionArt - an item's object on the Market shelf (immersive Stage 6,
 * S2 L2): its studio-night bake on a `HeroStage`, lit when it is yours, or,
 * for an item with no bake yet, its glyph centred in a quiet inset well of
 * the same height so the grid stays even.
 *
 * "Lit when owned" is S1's "lit when earned" rule: every mask part the item
 * has turns on in its own hue (`POSSESSION_ART`) when `owned`, off otherwise.
 * GlowMask mounts at its final state and reveals on a CHANGE, so buying from
 * the sheet watches the screen light up, and a plain screen visit does not.
 */
import React from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { Bike, BookUser, Guitar, Shirt, ShoppingBag, type LucideIcon } from 'lucide-react-native';
import { colors, elevation, radius } from '@/lib/config/theme';
import { possessionVisual, type PossessionIcon } from '@/lib/market/possessions';
import { scale } from '@/utils/scaling';
import HeroStage, { CONTACT_SHADOW_SPACE, STAGE_HEIGHT, type HeroStageSize } from '@/components/stage/HeroStage';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';

const ICONS: Record<PossessionIcon, LucideIcon> = {
  guitar: Guitar,
  bike: Bike,
  shirt: Shirt,
  passport: BookUser,
  bag: ShoppingBag,
};

/** The mask parts for an item at its ownership state, or undefined when it has none. */
export function possessionMasks(itemId: string, owned: boolean): GlowMaskPart[] | undefined {
  const visual = possessionVisual(itemId);
  if (visual.kind !== 'art') return undefined;
  const masks = studioNightArt[visual.art].masks as Record<string, ImageSourcePropType>;
  const parts = Object.entries(visual.parts)
    .filter(([part]) => !!masks[part])
    .map(([part, hue]) => ({ part, source: masks[part], active: owned, hue }));
  return parts.length > 0 ? parts : undefined;
}

export interface PossessionArtProps {
  itemId: string;
  owned: boolean;
  /** `card` on the shelf (default), `hero` in the item's sheet. */
  size?: Extract<HeroStageSize, 'card' | 'hero'>;
  testID?: string;
}

export default function PossessionArt({ itemId, owned, size = 'card', testID }: PossessionArtProps) {
  const visual = possessionVisual(itemId);
  if (visual.kind === 'icon') {
    const Icon = ICONS[visual.icon];
    return (
      <View
        testID={testID ? `${testID}-well` : undefined}
        style={[styles.well, { height: STAGE_HEIGHT[size] }, size === 'card' && styles.wellGutter]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Icon size={scale(size === 'card' ? 32 : 48)} color={owned ? colors.dark.text : colors.dark.textMuted} />
      </View>
    );
  }
  return (
    <HeroStage
      testID={testID}
      source={studioNightArt[visual.art].base}
      masks={possessionMasks(itemId, owned)}
      size={size}
      // One glow per screen (Stage 6 "rich = one glow"): the shelf is lit by
      // its masks, not by a pool per tile.
      glow="none"
      idle="none"
      scrimEdges={false}
    />
  );
}

const styles = StyleSheet.create({
  well: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: elevation.inset.fill,
    borderRadius: radius.card,
  },
  // The same room under the well that HeroStage leaves for a contact shadow,
  // so an icon tile is exactly as tall as an art tile.
  wellGutter: { marginBottom: CONTACT_SHADOW_SPACE.card },
});
