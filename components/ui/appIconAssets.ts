import type { ImageSourcePropType } from 'react-native';

/**
 * Launcher icon tiles (assets/images/AppIcons/), keyed by the catalogue id in
 * `components/launcher/appCatalog.ts`. Every catalogue app has one: all 19 are
 * GENERATED from one template by `scripts/generate-app-icons.mjs` (one hue
 * family per tile, white Lucide glyph, 1 px top highlight; audit/S3.md §L1).
 * Re-run that script to rebuild them; do not hand-edit a tile. An id missing
 * here would fall back to its Lucide glyph on the catalogue tint, so a missing
 * icon never breaks the grid.
 *
 * Note the id ↔ filename aliases: the launcher ids don't all match the app's
 * display name. Spark is `tinder`, Pulse is `social`, Crypto is `bitcoin`, Dark
 * Web is `onion`, YouVideo is `gaming`, Garage is `vehicle`, Politics is
 * `political`. Pets is `pet` everywhere (the old desktop `paw` spelling is gone).
 */
const APP_ICON_ASSETS: Record<string, ImageSourcePropType> = {
  // Phone apps
  tinder: require('@/assets/images/AppIcons/spark.webp'),
  contacts: require('@/assets/images/AppIcons/contacts.webp'),
  mail: require('@/assets/images/AppIcons/mail.webp'),
  social: require('@/assets/images/AppIcons/pulse.webp'),
  stocks: require('@/assets/images/AppIcons/stocks.webp'),
  bank: require('@/assets/images/AppIcons/bank.webp'),
  education: require('@/assets/images/AppIcons/education.webp'),
  company: require('@/assets/images/AppIcons/hustle.webp'),
  pet: require('@/assets/images/AppIcons/pets.webp'),
  // Computer / desktop apps
  bitcoin: require('@/assets/images/AppIcons/crypto.webp'),
  realestate: require('@/assets/images/AppIcons/realestate.webp'),
  onion: require('@/assets/images/AppIcons/darkweb.webp'),
  gaming: require('@/assets/images/AppIcons/youvideo.webp'),
  streaming: require('@/assets/images/AppIcons/streaming.webp'),
  travel: require('@/assets/images/AppIcons/travel.webp'),
  political: require('@/assets/images/AppIcons/politics.webp'),
  statistics: require('@/assets/images/AppIcons/statistics.webp'),
  vehicle: require('@/assets/images/AppIcons/garage.webp'),
  luxury: require('@/assets/images/AppIcons/luxury.webp'),
};

/** The icon tile for an app id, or undefined to fall back to the Lucide glyph. */
export function getAppIconAsset(id: string): ImageSourcePropType | undefined {
  return APP_ICON_ASSETS[id];
}

