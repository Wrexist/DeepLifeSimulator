import type { ImageSourcePropType } from 'react-native';

/**
 * Custom app-icon PNGs (assets/images/AppIcons/), keyed by the app `id` used in
 * the mobile.tsx / computer.tsx `appsList` arrays. Any id NOT present here falls
 * back to its Lucide glyph on a gradient, so the set can be filled in
 * incrementally — a missing icon never breaks the grid.
 *
 * Note the id ↔ filename aliases: the launcher ids don't all match the app's
 * display name. Spark is `tinder`, Pulse is `social`, Crypto is `bitcoin`, Dark
 * Web is `onion`, YouVideo is `gaming`, Garage is `vehicle`, Politics is
 * `political`, and Pets is `pet` on the phone but `paw` on the computer — both
 * point at pets.png.
 */
const APP_ICON_ASSETS: Record<string, ImageSourcePropType> = {
  // Phone apps
  tinder: require('@/assets/images/AppIcons/spark.webp'),
  contacts: require('@/assets/images/AppIcons/contacts.webp'),
  social: require('@/assets/images/AppIcons/pulse.webp'),
  stocks: require('@/assets/images/AppIcons/stocks.webp'),
  bank: require('@/assets/images/AppIcons/bank.webp'),
  education: require('@/assets/images/AppIcons/education.webp'),
  company: require('@/assets/images/AppIcons/hustle.webp'),
  pet: require('@/assets/images/AppIcons/pets.webp'),
  // Computer / desktop apps
  paw: require('@/assets/images/AppIcons/pets.webp'),
  bitcoin: require('@/assets/images/AppIcons/crypto.webp'),
  realestate: require('@/assets/images/AppIcons/realestate.webp'),
  onion: require('@/assets/images/AppIcons/darkweb.webp'),
  gaming: require('@/assets/images/AppIcons/youvideo.webp'),
  streaming: require('@/assets/images/AppIcons/streaming.webp'),
  travel: require('@/assets/images/AppIcons/travel.webp'),
  political: require('@/assets/images/AppIcons/politics.webp'),
  statistics: require('@/assets/images/AppIcons/statistics.webp'),
  vehicle: require('@/assets/images/AppIcons/garage.webp'),
};

/** The custom PNG for an app id, or undefined to fall back to the Lucide glyph. */
export function getAppIconAsset(id: string): ImageSourcePropType | undefined {
  return APP_ICON_ASSETS[id];
}

/**
 * Tile colour for apps that have no painted icon yet. The launcher draws the
 * app's Lucide glyph in white on this flat fill, so the tile sits in the grid
 * of full-bleed painted icons instead of reading as a grey placeholder.
 *
 * Luxury is the only app without art (there is no AppIcons/luxury.webp and no
 * suitable existing painting in assets/ or art/ - VIS2-20). Gold says
 * "luxury"; yellow-700 rather than the bright gold token keeps the white glyph
 * at ~4.9:1. Delete the entry once the owner supplies luxury.webp and it is
 * mapped above.
 */
const APP_ICON_FALLBACK_TINTS: Record<string, string> = {
  luxury: '#A16207',
};

/** The flat tile colour for an app with no icon art, or undefined for the neutral chip. */
export function getAppIconFallbackTint(id: string): string | undefined {
  return APP_ICON_FALLBACK_TINTS[id];
}
