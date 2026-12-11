/**
 * App IDENTITY - the one hue each in-phone app owns (audit/S3.md §1.1).
 *
 * Before this table, seven apps borrowed their colour from the SEMANTIC
 * tokens: Real Estate wore `accent.success` green, Garage and Crypto wore
 * amber, Education, Luxury, Travel and Politics wore `accent.info` blue. So a
 * "Buy this home" button was green, a "+0 rep" chip was amber, and colour
 * stopped meaning anything.
 *
 * The rule this table serves. A SYSTEM app (finance, catalogue and life apps,
 * the iOS first-party feel) shows its hue in exactly three places:
 *
 *   1. its launcher icon,
 *   2. the glow pool of its `AppStage` (`hue` prop),
 *   3. the active segment icon.
 *
 * Never a button fill, a card border, a row background, a chip fill or body
 * text: actions use the one global accent, and success / warning / danger
 * keep meaning only that.
 *
 * A BRANDED app (a parody of a real brand: Spark, Pulse, DeepMail, YouVideo,
 * Streaming, Dark Web) keeps its brand colour as its DNA and may fill its ONE
 * primary action and its active tab with it. Those apps keep their own theme
 * files; they are listed here so the table covers the whole catalogue and a
 * new app has to pick a side.
 *
 * Every system hue is drawn from the studio-night art palette: saturation at
 * or under 0.55, and never green, amber, red or the brand text blue, so it
 * cannot be read as a verdict. `__tests__/apps/appIdentity.test.ts` holds the
 * table to that.
 *
 * The values are the auditor's proposal (S3 §8 decision 1), recorded as an
 * owner decision in the Stage 7 report: change a hue here and every app
 * follows.
 */
import { accent } from './theme';

export type AppKind = 'system' | 'branded';

export interface AppIdentity {
  kind: AppKind;
  /**
   * The hue, or `null` for an app whose DNA is monochrome (Stocks) or that
   * colours per category instead (Statistics uses `statIdentity`).
   */
  hue: string | null;
}

/** Keyed by the launcher catalogue id (`components/launcher/appCatalog.ts`). */
export const APP_IDENTITY = {
  // System apps: hue in icon, stage pool and active segment icon only.
  bank: { kind: 'system', hue: accent.brand },
  bitcoin: { kind: 'system', hue: '#C5A363' },      // gold
  realestate: { kind: 'system', hue: '#4F9A90' },   // art teal, lifted
  vehicle: { kind: 'system', hue: '#C9825F' },      // clay
  luxury: { kind: 'system', hue: '#D8C29A' },       // champagne
  travel: { kind: 'system', hue: '#64A6CE' },       // sky (S3's #5BA8D6, desaturated to 0.52)
  education: { kind: 'system', hue: '#8FB39A' },    // sage
  pet: { kind: 'system', hue: '#C99A5B' },          // oak
  company: { kind: 'system', hue: '#8C8FD9' },      // slate violet (Hustle)
  political: { kind: 'system', hue: accent.brand },
  contacts: { kind: 'system', hue: '#A99BD6' },     // lavender
  stocks: { kind: 'system', hue: null },            // monochrome by DNA
  statistics: { kind: 'system', hue: null },        // per category (statIdentity)
  // Branded apps: the brand colour lives in the app's own theme file.
  tinder: { kind: 'branded', hue: null },
  social: { kind: 'branded', hue: null },
  mail: { kind: 'branded', hue: null },
  gaming: { kind: 'branded', hue: null },
  streaming: { kind: 'branded', hue: null },
  onion: { kind: 'branded', hue: null },
} as const satisfies Record<string, AppIdentity>;

export type AppIdentityId = keyof typeof APP_IDENTITY;

/**
 * The hue to pass as `AppStage`'s `hue`. A null hue falls back to the one
 * global accent, so a stage always has a pool colour.
 */
export function appStageHue(id: AppIdentityId): string {
  return APP_IDENTITY[id].hue ?? accent.brand;
}
