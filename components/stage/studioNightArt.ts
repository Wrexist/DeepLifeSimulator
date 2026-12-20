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
 *
 * Art reset (2026-12-19, tasks/art-reset/PLAN.md): every 4:3 scene here except
 * `travelMap` is now a generated photoreal scale model at 1080x810 (`scene-r`
 * class), with masks derived from the new image by
 * `scripts/art/derive-masks.mjs`. The 720x540 sizes in the comments below are
 * the original bakes; the aspect, and so every normalised hotspot, is unchanged.
 * Batch O (2026-12-20) did the same for the objects: every 512x512 hero is
 * generated (`hero-r`, same canvas and frame as the bake; `card` last, from a
 * straight-on master, since WalletDeck crops its face and chip by pixel
 * rects), and the season strips are 1080x270 (`strip-r`, same 4:1).
 */
import type { ImageSourcePropType } from 'react-native';

export interface StudioNightAsset<Part extends string> {
  /** `<id>.webp`, the rest state. */
  base: ImageSourcePropType;
  /** `<id>.mask.<part>.webp`, one per glow part, same canvas as `base`. */
  masks: Record<Part, ImageSourcePropType>;
}

export const studioNightArt = {
  /** 4:3 scene: the starter room. Window = home, screen = job/study, lamp = a close bond. */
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
  // carry all three since Immersive 2 Stage B (IM2 W2): a study window
  // (screen) and a living-room window (lamp) beside the home's own windows,
  // so owning a home keeps the job and bond lights.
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
  /** Immersive 2 Stage B (IM2 W7): the shared room and the bedsit, so the three cheapest rentals stop sharing `room`. Same four parts as `room`. */
  roomShared: {
    base: require('@/assets/images/studio-night/room-shared.webp'),
    masks: {
      window: require('@/assets/images/studio-night/room-shared.mask.window.webp'),
      screen: require('@/assets/images/studio-night/room-shared.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/room-shared.mask.lamp.webp'),
      candle: require('@/assets/images/studio-night/room-shared.mask.candle.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp' | 'candle'>,
  roomBedsit: {
    base: require('@/assets/images/studio-night/room-bedsit.webp'),
    masks: {
      window: require('@/assets/images/studio-night/room-bedsit.mask.window.webp'),
      screen: require('@/assets/images/studio-night/room-bedsit.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/room-bedsit.mask.lamp.webp'),
      candle: require('@/assets/images/studio-night/room-bedsit.mask.candle.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp' | 'candle'>,
  /**
   * Immersive 2 Stage B (IM2 W15): Home's static seasonal ground strip,
   * 4:1 (1080x270 `strip-r` since the art reset), one per season. No glow parts.
   */
  seasonWinter: {
    base: require('@/assets/images/studio-night/season-winter.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  seasonSpring: {
    base: require('@/assets/images/studio-night/season-spring.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  seasonSummer: {
    base: require('@/assets/images/studio-night/season-summer.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  seasonAutumn: {
    base: require('@/assets/images/studio-night/season-autumn.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  houseStudio: {
    base: require('@/assets/images/studio-night/house-studio.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-studio.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-studio.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-studio.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  houseCondo: {
    base: require('@/assets/images/studio-night/house-condo.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-condo.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-condo.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-condo.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  houseSuburban: {
    base: require('@/assets/images/studio-night/house-suburban.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-suburban.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-suburban.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-suburban.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  houseTownhouse: {
    base: require('@/assets/images/studio-night/house-townhouse.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-townhouse.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-townhouse.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-townhouse.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  housePenthouse: {
    base: require('@/assets/images/studio-night/house-penthouse.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-penthouse.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-penthouse.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-penthouse.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  houseMansion: {
    base: require('@/assets/images/studio-night/house-mansion.webp'),
    masks: {
      window: require('@/assets/images/studio-night/house-mansion.mask.window.webp'),
      screen: require('@/assets/images/studio-night/house-mansion.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/house-mansion.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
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
  /** Stage 9: the store's gem ladder and the Youth Pill capsule. */
  gemPileSmall: {
    base: require('@/assets/images/studio-night/gem-pile-small.webp'),
    masks: {
      gem: require('@/assets/images/studio-night/gem-pile-small.mask.gem.webp'),
    },
  } as StudioNightAsset<'gem'>,
  gemPileLarge: {
    base: require('@/assets/images/studio-night/gem-pile-large.webp'),
    masks: {
      gem: require('@/assets/images/studio-night/gem-pile-large.mask.gem.webp'),
    },
  } as StudioNightAsset<'gem'>,
  pill: {
    base: require('@/assets/images/studio-night/pill.webp'),
    masks: {},
  } as StudioNightAsset<never>,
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
  // ---- Stage 6: workplaces (Work stage + job rows), the clinic (Health), the
  // wide plinth (Family portrait), possessions (Market shelf). Scenes 720x540,
  // objects 512x512. A lit screen/lamp = on shift / owned / in use.
  businessAi: {
    base: require('@/assets/images/studio-night/business-ai.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/business-ai.mask.lamp.webp'),
      led: require('@/assets/images/studio-night/business-ai.mask.led.webp'),
      screen: require('@/assets/images/studio-night/business-ai.mask.screen.webp'),
      window: require('@/assets/images/studio-night/business-ai.mask.window.webp'),
    },
  } as StudioNightAsset<'lamp' | 'led' | 'screen' | 'window'>,
  businessBank: {
    base: require('@/assets/images/studio-night/business-bank.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/business-bank.mask.screen.webp'),
      vault: require('@/assets/images/studio-night/business-bank.mask.vault.webp'),
      window: require('@/assets/images/studio-night/business-bank.mask.window.webp'),
    },
  } as StudioNightAsset<'screen' | 'vault' | 'window'>,
  businessRealestate: {
    base: require('@/assets/images/studio-night/business-realestate.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/business-realestate.mask.lamp.webp'),
      screen: require('@/assets/images/studio-night/business-realestate.mask.screen.webp'),
      window: require('@/assets/images/studio-night/business-realestate.mask.window.webp'),
    },
  } as StudioNightAsset<'lamp' | 'screen' | 'window'>,
  /** Immersive 2 Stage B (IM2 W7): the corner office, the top tier of the default workplace (`businessRealestate`). */
  officeExec: {
    base: require('@/assets/images/studio-night/office-exec.webp'),
    masks: {
      window: require('@/assets/images/studio-night/office-exec.mask.window.webp'),
      screen: require('@/assets/images/studio-night/office-exec.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/office-exec.mask.lamp.webp'),
    },
  } as StudioNightAsset<'window' | 'screen' | 'lamp'>,
  businessRestaurant: {
    base: require('@/assets/images/studio-night/business-restaurant.webp'),
    masks: {
      window: require('@/assets/images/studio-night/business-restaurant.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  // Stage 7 wave C: the fifth HQ interior (Hustle), baked with the others.
  businessFactory: {
    base: require('@/assets/images/studio-night/business-factory.webp'),
    masks: {
      window: require('@/assets/images/studio-night/business-factory.mask.window.webp'),
      screen: require('@/assets/images/studio-night/business-factory.mask.screen.webp'),
    },
  } as StudioNightAsset<'window' | 'screen'>,
  destinationClinic: {
    base: require('@/assets/images/studio-night/destination-clinic.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/destination-clinic.mask.lamp.webp'),
      screen: require('@/assets/images/studio-night/destination-clinic.mask.screen.webp'),
      window: require('@/assets/images/studio-night/destination-clinic.mask.window.webp'),
    },
  } as StudioNightAsset<'lamp' | 'screen' | 'window'>,
  destinationGym: {
    base: require('@/assets/images/studio-night/destination-gym.webp'),
    masks: {
      window: require('@/assets/images/studio-night/destination-gym.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  destinationStudio: {
    base: require('@/assets/images/studio-night/destination-studio.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/destination-studio.mask.lamp.webp'),
      screen: require('@/assets/images/studio-night/destination-studio.mask.screen.webp'),
      window: require('@/assets/images/studio-night/destination-studio.mask.window.webp'),
    },
  } as StudioNightAsset<'lamp' | 'screen' | 'window'>,
  destinationUniversity: {
    base: require('@/assets/images/studio-night/destination-university.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/destination-university.mask.lamp.webp'),
      screen: require('@/assets/images/studio-night/destination-university.mask.screen.webp'),
      window: require('@/assets/images/studio-night/destination-university.mask.window.webp'),
    },
  } as StudioNightAsset<'lamp' | 'screen' | 'window'>,
  /**
   * Art reset (style R): the Work tab's Underworld, a back alley at night.
   * It replaced `city`, which made crime look like Home's nice street. The
   * window is the one lit upstairs room over the alley.
   */
  workUnderworld: {
    base: require('@/assets/images/studio-night/work-underworld.webp'),
    masks: {
      window: require('@/assets/images/studio-night/work-underworld.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  workCleaning: {
    base: require('@/assets/images/studio-night/work-cleaning.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workRetail: {
    base: require('@/assets/images/studio-night/work-retail.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/work-retail.mask.screen.webp'),
    },
  } as StudioNightAsset<'screen'>,
  workVehicle: {
    base: require('@/assets/images/studio-night/work-vehicle.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workDelivery: {
    base: require('@/assets/images/studio-night/work-delivery.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workGarden: {
    base: require('@/assets/images/studio-night/work-garden.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workPetCare: {
    base: require('@/assets/images/studio-night/work-pet-care.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workNetwork: {
    base: require('@/assets/images/studio-night/work-network.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/work-network.mask.screen.webp'),
    },
  } as StudioNightAsset<'screen'>,
  workStudy: {
    base: require('@/assets/images/studio-night/work-study.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workRecycling: {
    base: require('@/assets/images/studio-night/work-recycling.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  workLostItems: {
    base: require('@/assets/images/studio-night/work-lost-items.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  plinthWide: {
    base: require('@/assets/images/studio-night/plinth-wide.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  bed: {
    base: require('@/assets/images/studio-night/bed.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  desk: {
    base: require('@/assets/images/studio-night/desk.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/desk.mask.lamp.webp'),
      screen: require('@/assets/images/studio-night/desk.mask.screen.webp'),
    },
  } as StudioNightAsset<'lamp' | 'screen'>,
  bookStack: {
    base: require('@/assets/images/studio-night/book-stack.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  card: {
    base: require('@/assets/images/studio-night/card.webp'),
    masks: {
      chip: require('@/assets/images/studio-night/card.mask.chip.webp'),
      edge: require('@/assets/images/studio-night/card.mask.edge.webp'),
    },
  } as StudioNightAsset<'chip' | 'edge'>,
  lamp: {
    base: require('@/assets/images/studio-night/lamp.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/lamp.mask.lamp.webp'),
    },
  } as StudioNightAsset<'lamp'>,
  // ---- Stage 7 wave A: the finance apps. The coin is Crypto's row glyph and
  // detail hero; the server rack is the Mine tab's stage, one LED strip lit
  // while rigs run.
  coin: {
    base: require('@/assets/images/studio-night/coin.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  serverRack: {
    base: require('@/assets/images/studio-night/server-rack.webp'),
    masks: {
      led: require('@/assets/images/studio-night/server-rack.mask.led.webp'),
    },
  } as StudioNightAsset<'led'>,
  // ---- Stage 9: onboarding and store objects. 512x512 heroes; a lit part
  // (strip, chip, interior, screen, ring, dial, stones, LED) = active or owned.
  deliveryBag: {
    base: require('@/assets/images/studio-night/delivery-bag.webp'),
    masks: {
      led: require('@/assets/images/studio-night/delivery-bag.mask.led.webp'),
    },
  } as StudioNightAsset<'led'>,
  idBadge: {
    base: require('@/assets/images/studio-night/id-badge.webp'),
    masks: {
      chip: require('@/assets/images/studio-night/id-badge.mask.chip.webp'),
    },
  } as StudioNightAsset<'chip'>,
  shopShutter: {
    base: require('@/assets/images/studio-night/shop-shutter.webp'),
    masks: {
      window: require('@/assets/images/studio-night/shop-shutter.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  kettlebell: {
    base: require('@/assets/images/studio-night/kettlebell.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  backpack: {
    base: require('@/assets/images/studio-night/backpack.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  cashPhone: {
    base: require('@/assets/images/studio-night/cash-phone.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/cash-phone.mask.screen.webp'),
    },
  } as StudioNightAsset<'screen'>,
  ringLight: {
    base: require('@/assets/images/studio-night/ring-light.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/ring-light.mask.lamp.webp'),
    },
  } as StudioNightAsset<'lamp'>,
  safe: {
    base: require('@/assets/images/studio-night/safe.webp'),
    masks: {
      vault: require('@/assets/images/studio-night/safe.mask.vault.webp'),
    },
  } as StudioNightAsset<'vault'>,
  suitcase: {
    base: require('@/assets/images/studio-night/suitcase.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  keyTag: {
    base: require('@/assets/images/studio-night/key-tag.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  stroller: {
    base: require('@/assets/images/studio-night/stroller.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  stethoscope: {
    base: require('@/assets/images/studio-night/stethoscope.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  duffel: {
    base: require('@/assets/images/studio-night/duffel.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  rentSign: {
    base: require('@/assets/images/studio-night/rent-sign.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  hourglass: {
    base: require('@/assets/images/studio-night/hourglass.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  crown: {
    base: require('@/assets/images/studio-night/crown.webp'),
    masks: {
      gem: require('@/assets/images/studio-night/crown.mask.gem.webp'),
    },
  } as StudioNightAsset<'gem'>,
  dice: {
    base: require('@/assets/images/studio-night/dice.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  giftBox: {
    base: require('@/assets/images/studio-night/gift-box.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  headphones: {
    base: require('@/assets/images/studio-night/headphones.webp'),
    masks: {
      led: require('@/assets/images/studio-night/headphones.mask.led.webp'),
    },
  } as StudioNightAsset<'led'>,
  frame: {
    base: require('@/assets/images/studio-night/frame.webp'),
    masks: {},
  } as StudioNightAsset<never>,
  // ---- Immersive 2 Stage B: the household's vehicle on Home's plinth. Original,
  // generic models (no badge, no grille logo, no brand cue), 512x512 heroes.
  // lamp = headlights (and, on the car, the cabin glass): lit means it is yours.
  carSedan: {
    base: require('@/assets/images/studio-night/car-sedan.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/car-sedan.mask.lamp.webp'),
    },
  } as StudioNightAsset<'lamp'>,
  motorbike: {
    base: require('@/assets/images/studio-night/motorbike.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/motorbike.mask.lamp.webp'),
    },
  } as StudioNightAsset<'lamp'>,
  // ---- Immersive 2 Stage D (IM2 W4): the Market possessions as real objects,
  // 512x512 heroes, original and badge-free. One lit part each, and the light
  // means "this is yours": the bike's headlamp, the guitar's rosette and
  // strings, the suit's buttons and tie clip, the passport's seal, the gym
  // bag's membership fob.
  bicycle: {
    base: require('@/assets/images/studio-night/bicycle.webp'),
    masks: {
      lamp: require('@/assets/images/studio-night/bicycle.mask.lamp.webp'),
    },
  } as StudioNightAsset<'lamp'>,
  guitar: {
    base: require('@/assets/images/studio-night/guitar.webp'),
    masks: {
      inlay: require('@/assets/images/studio-night/guitar.mask.inlay.webp'),
    },
  } as StudioNightAsset<'inlay'>,
  suitHanger: {
    base: require('@/assets/images/studio-night/suit-hanger.webp'),
    masks: {
      clasp: require('@/assets/images/studio-night/suit-hanger.mask.clasp.webp'),
    },
  } as StudioNightAsset<'clasp'>,
  passport: {
    base: require('@/assets/images/studio-night/passport.webp'),
    masks: {
      seal: require('@/assets/images/studio-night/passport.mask.seal.webp'),
    },
  } as StudioNightAsset<'seal'>,
  gymBag: {
    base: require('@/assets/images/studio-night/gym-bag.webp'),
    masks: {
      chip: require('@/assets/images/studio-night/gym-bag.mask.chip.webp'),
    },
  } as StudioNightAsset<'chip'>,
  /**
   * Immersive 2 Stage D (IM2 W5, IM4-03): the creator desk, 720x540, shared by
   * YouVideo's Studio tab and Streaming's Shop. Each piece of gear the shop
   * sells is its own part, lit when owned: screen = the PC (monitor and
   * tower), lamp = the studio light, mic, camera = the webcam, backdrop = the
   * green screen.
   */
  creatorDesk: {
    base: require('@/assets/images/studio-night/creator-desk.webp'),
    masks: {
      screen: require('@/assets/images/studio-night/creator-desk.mask.screen.webp'),
      lamp: require('@/assets/images/studio-night/creator-desk.mask.lamp.webp'),
      mic: require('@/assets/images/studio-night/creator-desk.mask.mic.webp'),
      camera: require('@/assets/images/studio-night/creator-desk.mask.camera.webp'),
      backdrop: require('@/assets/images/studio-night/creator-desk.mask.backdrop.webp'),
    },
  } as StudioNightAsset<'screen' | 'lamp' | 'mic' | 'camera' | 'backdrop'>,
  /**
   * Immersive 2 Stage D (IM2 W9): the two date places, 720x540 scenes baked in
   * Stage 5 and shipped now. The window lights when the date went well.
   */
  destinationCafe: {
    base: require('@/assets/images/studio-night/destination-cafe.webp'),
    masks: {
      window: require('@/assets/images/studio-night/destination-cafe.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  destinationLounge: {
    base: require('@/assets/images/studio-night/destination-lounge.webp'),
    masks: {
      window: require('@/assets/images/studio-night/destination-lounge.mask.window.webp'),
    },
  } as StudioNightAsset<'window'>,
  /**
   * Immersive 2 Stage E (IM4-02): the Travel map, 720x540. A stylised pixel
   * world raised on a plate of water. No masks: the app draws the pins over it
   * (lit = visited), placed by `lib/travel/mapCoordinates.ts`, which carries
   * the bake's grid and camera numbers.
   */
  travelMap: {
    base: require('@/assets/images/studio-night/travel-map.webp'),
    masks: {},
  } as StudioNightAsset<never>,
} as const;

export type StudioNightRoomPart = keyof typeof studioNightArt.room.masks;
