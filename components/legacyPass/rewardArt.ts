/**
 * Which studio-night object stands for a Legacy Pass reward (immersive Stage 9,
 * audit S2 §5 G3: "the pass as a road of objects").
 *
 * Presentation only: this reads a reward's `kind` and cosmetic `id` and never
 * touches what the reward grants. The amount ("27 Gems") stays UI text under
 * the thumb; the art carries no numerals.
 *
 *   gems        -> one gem under 60, the small pile under 120, the large pile
 *                  above (free tiers give 27-75, premium 55-175)
 *   youthPills  -> pill
 *   cosmetic    -> frame for a frame, a small `room` for a theme
 *   anything else, or a cosmetic id the catalogue does not know -> giftBox
 *
 * `part` names the mask that lights when the reward is claimed, or null when
 * the object has no glow part.
 */
import type { ImageSourcePropType } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import type { LegacyPassReward } from '@/lib/legacyPass/legacyPass';

export type LegacyRewardArtKey = 'gem' | 'gemPileSmall' | 'gemPileLarge' | 'pill' | 'frame' | 'room' | 'giftBox';

export interface LegacyRewardArt {
  key: LegacyRewardArtKey;
  base: ImageSourcePropType;
  /** The mask lit when claimed, or null when the object has none. */
  part: { name: string; source: ImageSourcePropType } | null;
}

const ART: Record<LegacyRewardArtKey, LegacyRewardArt> = {
  gem: {
    key: 'gem',
    base: studioNightArt.gem.base,
    part: { name: 'gem', source: studioNightArt.gem.masks.gem },
  },
  gemPileSmall: {
    key: 'gemPileSmall',
    base: studioNightArt.gemPileSmall.base,
    part: { name: 'gem', source: studioNightArt.gemPileSmall.masks.gem },
  },
  gemPileLarge: {
    key: 'gemPileLarge',
    base: studioNightArt.gemPileLarge.base,
    part: { name: 'gem', source: studioNightArt.gemPileLarge.masks.gem },
  },
  pill: { key: 'pill', base: studioNightArt.pill.base, part: null },
  frame: { key: 'frame', base: studioNightArt.frame.base, part: null },
  // A theme is a look for the player's place, so it shows as the room with its
  // window lit once owned.
  room: {
    key: 'room',
    base: studioNightArt.room.base,
    part: { name: 'window', source: studioNightArt.room.masks.window },
  },
  giftBox: { key: 'giftBox', base: studioNightArt.giftBox.base, part: null },
};

/** The art key for a reward. Exhaustive over `LegacyPassRewardKind`. */
export function legacyRewardArtKey(reward: Pick<LegacyPassReward, 'kind' | 'id' | 'amount'>): LegacyRewardArtKey {
  switch (reward.kind) {
    case 'gems': {
      const amount = reward.amount ?? 0;
      if (amount < 60) return 'gem';
      if (amount < 120) return 'gemPileSmall';
      return 'gemPileLarge';
    }
    case 'youthPills':
      return 'pill';
    case 'cosmetic': {
      const cosmetic = reward.id ? getCosmetic(reward.id) : undefined;
      if (cosmetic?.type === 'frame') return 'frame';
      if (cosmetic?.type === 'theme') return 'room';
      return 'giftBox';
    }
    default: {
      // A new reward kind compiles to an error here until it gets an object.
      const unknownKind: never = reward.kind;
      void unknownKind;
      return 'giftBox';
    }
  }
}

export function legacyRewardArt(reward: Pick<LegacyPassReward, 'kind' | 'id' | 'amount'>): LegacyRewardArt {
  return ART[legacyRewardArtKey(reward)];
}
