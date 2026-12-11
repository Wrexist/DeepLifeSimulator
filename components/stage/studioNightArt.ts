/**
 * Studio-night sample art for the world primitives (immersive Stage 4).
 *
 * The bake (`art/studio-night/`, see its README) writes `<id>.webp` plus one
 * `<id>.mask.<part>.webp` per glow part; this is the SHIPPED subset copied to
 * `assets/images/studio-night/` so the primitives' render tests and the dev
 * screen have real, registered art: the room (Home's proof asset, with its
 * window / screen / lamp / candle masks) and one hero object (the laptop).
 * Seven files, ~50 KB. No screen is wired to these yet (Stage 5+); a screen
 * that adopts studio-night art adds its asset here rather than requiring the
 * file inline, so the shipped set stays in one table.
 *
 * Metro needs every asset as a literal `require`, which is also what
 * `scripts/lib/assetBudget.js` counts.
 */
import type { ImageSourcePropType } from 'react-native';

export interface StudioNightAsset<Part extends string> {
  /** `<id>.webp`, the rest state. */
  base: ImageSourcePropType;
  /** `<id>.mask.<part>.webp`, one per glow part, same canvas as `base`. */
  masks: Record<Part, ImageSourcePropType>;
}

export const studioNightArt = {
  /** 720x540 scene: the starter room. Window = home, screen = job/study, lamp = a close bond. */
  room: {
    base: require('@/assets/images/studio-night/room.webp'),
    masks: {
      window: require('@/assets/images/studio-night/room.mask.window.webp'),
      screen: require('@/assets/images/studio-night/room.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/room.mask.lamp.webp'),
      candle: require('@/assets/images/studio-night/room.mask.candle.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp' | 'candle'>,
  /** 512x512 hero object. */
  laptop: {
    base: require('@/assets/images/studio-night/laptop.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/laptop.mask.screen.webp'),
    },
  } as StudioNightAsset<'screen'>,
} as const;

export type StudioNightRoomPart = keyof typeof studioNightArt.room.masks;
