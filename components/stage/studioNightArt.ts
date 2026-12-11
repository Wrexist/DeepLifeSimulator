/**
 * Studio-night sample art for the world primitives (immersive Stage 4).
 *
 * The bake (`art/studio-night/`, see its README) writes `<id>.webp` plus one
 * `<id>.mask.<part>.webp` per glow part; this is the SHIPPED subset copied to
 * `assets/images/studio-night/` so the primitives' render tests and the dev
 * screen have real, registered art: the room (Home's proof asset, with its
 * window / screen / lamp / candle masks) and one hero object (the laptop).
 * Stage 4 shipped seven files (~50 KB); Stage 5 adds Home's scene tiers, the
 * plinth and the lead-card / event objects (~410 KB). A screen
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
  // ---- Stage 5: Home's scenes, the avatar plinth, lead-card and event objects.
  // Scenes are 720x540, objects 512x512. Window = home is fine, screen = job or
  // study, lamp / candle = a close bond (S1 H-target). Exterior house scenes
  // only carry a window part.
  city: {
    base: require('@/assets/images/studio-night/city.webp'),
    masks: {
      window: require('@/assets/images/studio-night/city.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  home: {
    base: require('@/assets/images/studio-night/home.webp'),
    masks: {
      candle: require('@/assets/images/studio-night/home.mask.candle.webp'),
      window: require('@/assets/images/studio-night/home.mask.window.webp'),
    },
  } as StudioNightAsset<'candle' | 'window'>,
  houseStudio: {
    base: require('@/assets/images/studio-night/house-studio.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-studio.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  houseCondo: {
    base: require('@/assets/images/studio-night/house-condo.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-condo.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  houseSuburban: {
    base: require('@/assets/images/studio-night/house-suburban.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-suburban.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  houseTownhouse: {
    base: require('@/assets/images/studio-night/house-townhouse.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-townhouse.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  housePenthouse: {
    base: require('@/assets/images/studio-night/house-penthouse.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-penthouse.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  houseMansion: {
    base: require('@/assets/images/studio-night/house-mansion.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-mansion.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  plinth: {
    base: require('@/assets/images/studio-night/plinth.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  briefcase: {
    base: require('@/assets/images/studio-night/briefcase.webp'),
    masks: {
      clasp: require('@/assets/images/studio-night/briefcase.mask.clasp.webp'),
    },
  } as StudioNightAsset<'clasp'>,
  keys: {
    base: require('@/assets/images/studio-night/keys.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  gem: {
    base: require('@/assets/images/studio-night/gem.webp'),
    masks: {
      gem: require('@/assets/images/studio-night/gem.mask.gem.webp'),
    },
  } as StudioNightAsset<'gem'>,
  pillBottle: {
    base: require('@/assets/images/studio-night/pill-bottle.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  diploma: {
    base: require('@/assets/images/studio-night/diploma.webp'),
    masks: {
      seal: require('@/assets/images/studio-night/diploma.mask.seal.webp'),
    },
  } as StudioNightAsset<'seal'>,
  coinStack: {
    base: require('@/assets/images/studio-night/coin-stack.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  phone: {
    base: require('@/assets/images/studio-night/phone.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/phone.mask.screen.webp'),
    },
  } as StudioNightAsset<'screen'>,
  memorial: {
    base: require('@/assets/images/studio-night/memorial.webp'),
    masks: {
      candle: require('@/assets/images/studio-night/memorial.mask.candle.webp'),
    },
  } as StudioNightAsset<'candle'>,
  wallet: {
    base: require('@/assets/images/studio-night/wallet.webp'),
    masks: {
      chip: require('@/assets/images/studio-night/wallet.mask.chip.webp'),
      edge: require('@/assets/images/studio-night/wallet.mask.edge.webp'),
    },
  } as StudioNightAsset<'chip' | 'edge'>,
  gradCap: {
    base: require('@/assets/images/studio-night/grad-cap.webp'),
    masks: {},
  } as StudioNightAsset<never>,
} as const;

export type StudioNightRoomPart = keyof typeof studioNightArt.room.masks;
