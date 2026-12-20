/**
 * Which sculpted bust stands in for a face.
 *
 * Owner decision (2026-12-20): the avatar is a realistic painted figurine
 * bust, a photoreal resin miniature lit like the studio-night art, used
 * everywhere the avatar appears. The busts are finished pictures, so the game
 * cannot draw every combination of hair, beard, glasses and colour; there is
 * a fixed set (132) and every character shows the closest one. This file is
 * that "closest one": a pure, total, deterministic function from what the save
 * already holds (an `AvatarConfig`, an age, a sex) to a bust key.
 *
 * ── Nothing here touches the save ─────────────────────────────────────────
 * The config is still indices into `./style` and `./palette` (CLAUDE.md §7,
 * v39). The bust is DERIVED at render time, like ageing, so the player's
 * choices are kept underneath and a later, larger bust set will pick a closer
 * match for the same save with no migration. Classification reads catalog
 * VALUES (style ids, hex colours), never bare indices, so appending to a
 * catalog cannot move an existing face to another bust.
 *
 * ── The set ───────────────────────────────────────────────────────────────
 * `<sex>-<age band>-<skin>-<type>`: 2 sexes x 5 bands x 4 skins x 3 types
 * (a, b, c) = 120, plus a hijab (h) for women in the three adult bands = 12.
 *
 * ── The mapping ───────────────────────────────────────────────────────────
 *
 * Age band (from the age at render time, so the bust ages with the life):
 *
 *   | band   | age      |
 *   |--------|----------|
 *   | child  | < 13     |
 *   | teen   | 13 - 19  |
 *   | young  | 20 - 34  |
 *   | adult  | 35 - 54  |
 *   | senior | 55 +     |
 *
 * Skin (`SKIN_TONES`, light to deep; luminance falls monotonically along it,
 * pinned by `__tests__/avatar/bust.test.ts`):
 *
 *   | bin    | SKIN_TONES indices |
 *   |--------|--------------------|
 *   | light  | 0, 1, 2            |
 *   | medium | 3, 4, 5            |
 *   | brown  | 6, 7               |
 *   | deep   | 8, 9               |
 *
 * Type, first matching row wins:
 *
 *   | sex    | band                 | rule                                            | type | the bust                           |
 *   |--------|----------------------|-------------------------------------------------|------|------------------------------------|
 *   | female | young, adult, senior | headwear is the hijab                           | h    | hijab                              |
 *   | female | child .. adult       | brown/deep skin and a braids/dreads style       | c    | long box braids                    |
 *   | female | child .. adult       | light/medium skin and blonde hair               | c    | long wavy blonde                   |
 *   | female | child .. adult       | a curly or afro style                           | b    | long dark curls / full afro        |
 *   | female | child .. adult       | anything else                                   | a    | long straight dark brown           |
 *   | female | senior               | a curly or afro style                           | b    | short grey curls                   |
 *   | female | senior               | a short or bob style                            | c    | short silver bob                   |
 *   | female | senior               | anything else                                   | a    | shoulder-length grey               |
 *   | male   | adult, senior        | bald, or a beard (stubble, beard, full beard)   | c    | shaved + dark beard / bald + grey  |
 *   | male   | adult, senior        | a curly, afro or dreads style                   | b    | short black curls / grey curls     |
 *   | male   | adult, senior        | anything else                                   | a    | short dark brown / short grey      |
 *   | male   | child, teen, young   | brown/deep skin and a dreads style              | c    | black twists                       |
 *   | male   | child, teen, young   | light/medium skin and blonde hair               | c    | short blonde                       |
 *   | male   | child, teen, young   | a curly, afro or dreads style                   | b    | short black curls / short afro     |
 *   | male   | child, teen, young   | anything else                                   | a    | short dark brown                   |
 *
 * Not represented, so the bust ignores them: eyes, brows, mouth, glasses,
 * clothing and its colour, hats and turbans, a moustache without a beard, and
 * dyed or grey hair before the senior band. A hijab on a child or a teen falls
 * through to the hair rows (there is no hijab bust below 20).
 */
import { HAIR_COLORS, SKIN_TONES } from './palette';
import { FACIAL_HAIR, HAIR_STYLES, HEADWEAR } from './style';
import { normalizeAvatar } from './random';
import type { AvatarConfig, AvatarSex } from './types';

export const BUST_SEXES = ['male', 'female'] as const;
export const BUST_AGES = ['child', 'teen', 'young', 'adult', 'senior'] as const;
export const BUST_SKINS = ['light', 'medium', 'brown', 'deep'] as const;
export const BUST_TYPES = ['a', 'b', 'c'] as const;
/** The bands a hijab bust exists for. */
export const HIJAB_AGES = ['young', 'adult', 'senior'] as const;

export type BustSex = (typeof BUST_SEXES)[number];
export type BustAge = (typeof BUST_AGES)[number];
export type BustSkin = (typeof BUST_SKINS)[number];
export type BustType = (typeof BUST_TYPES)[number] | 'h';
export type BustKey = `${BustSex}-${BustAge}-${BustSkin}-${BustType}`;

/** Every key the full set has, in a stable order: the 120, then the 12 hijab busts. */
export const ALL_BUST_KEYS: readonly BustKey[] = (() => {
  const keys: BustKey[] = [];
  for (const sex of BUST_SEXES)
    for (const age of BUST_AGES)
      for (const skin of BUST_SKINS) for (const type of BUST_TYPES) keys.push(`${sex}-${age}-${skin}-${type}`);
  for (const age of HIJAB_AGES) for (const skin of BUST_SKINS) keys.push(`female-${age}-${skin}-h`);
  return keys;
})();

const KEY_SET = new Set<string>(ALL_BUST_KEYS);
export function isBustKey(value: unknown): value is BustKey {
  return typeof value === 'string' && KEY_SET.has(value);
}

/** The band for an age in years. Non-finite or negative reads as a newborn. */
export function bustAgeFor(age: number): BustAge {
  const a = Number.isFinite(age) ? age : 0;
  if (a < 13) return 'child';
  if (a < 20) return 'teen';
  if (a < 35) return 'young';
  if (a < 55) return 'adult';
  return 'senior';
}

/** Index boundaries of the four skin bins in `SKIN_TONES` (10 entries). */
const SKIN_BINS: { bin: BustSkin; from: number }[] = [
  { bin: 'deep', from: 8 },
  { bin: 'brown', from: 6 },
  { bin: 'medium', from: 3 },
  { bin: 'light', from: 0 },
];

export function bustSkinFor(skinTone: number): BustSkin {
  const i = Number.isFinite(skinTone) ? Math.max(0, Math.min(SKIN_TONES.length - 1, Math.floor(skinTone))) : 0;
  return (SKIN_BINS.find((b) => i >= b.from) ?? SKIN_BINS[SKIN_BINS.length - 1]).bin;
}

/** Style ids read as curly or afro. */
const CURLY_STYLES = new Set(['shortCurly', 'frizzle', 'curly', 'curvy', 'bigHair', 'fro', 'froBand']);
/** Style ids read as dreads, twists or braids. */
const LOCS_STYLES = new Set(['dreads', 'dreads01', 'dreads02']);
/** Style ids short enough to read as a crop or a bob on an older woman. */
const SHORT_STYLES = new Set([
  'shortFlat', 'shortRound', 'shortWaved', 'theCaesar', 'theCaesarAndSidePart', 'sides', 'shavedSides',
  'miaWallace', 'bob', 'bun',
]);
/** Hair colours read as blonde (avataaars' blonde, golden and the pale gold). */
const BLONDE_HEX = new Set(['#B58143', '#D6B370', '#E0C088']);
/** Facial hair read as a beard (a moustache alone is not). */
const BEARDS = new Set(['beardLight', 'beardMedium', 'beardMajestic']);

const darkSkin = (skin: BustSkin) => skin === 'brown' || skin === 'deep';

/**
 * The closest bust for a face at an age. Total: any config (including a
 * partial or out-of-range one from an old save), any age, any sex string.
 */
export function bustKeyFor(config: Partial<AvatarConfig> | null | undefined, age: number, sex: AvatarSex | string | null | undefined): BustKey {
  const c = normalizeAvatar(config);
  const bustSex: BustSex = sex === 'female' ? 'female' : 'male';
  const band = bustAgeFor(age);
  const skin = bustSkinFor(c.skinTone);
  const style = HAIR_STYLES[c.hairStyle]?.value ?? null;
  const blonde = BLONDE_HEX.has(HAIR_COLORS[c.hairColor] ?? '');
  const curly = style !== null && CURLY_STYLES.has(style);
  const locs = style !== null && LOCS_STYLES.has(style);
  const key = (type: BustType): BustKey => `${bustSex}-${band}-${skin}-${type}`;

  if (bustSex === 'female') {
    const hijab = HEADWEAR[c.headwear]?.value === 'hijab';
    if (hijab && (HIJAB_AGES as readonly string[]).includes(band)) return key('h');
    if (band === 'senior') {
      if (curly || locs) return key('b');
      if (style === null || SHORT_STYLES.has(style)) return key('c');
      return key('a');
    }
    if (darkSkin(skin) && locs) return key('c');
    if (!darkSkin(skin) && blonde) return key('c');
    if (curly || locs) return key('b');
    return key('a');
  }

  if (band === 'adult' || band === 'senior') {
    const beard = BEARDS.has(FACIAL_HAIR[c.facialHair]?.value ?? '');
    if (style === null || beard) return key('c');
    if (curly || locs) return key('b');
    return key('a');
  }
  if (darkSkin(skin) && locs) return key('c');
  if (!darkSkin(skin) && blonde) return key('c');
  if (curly || locs) return key('b');
  return key('a');
}

/** A head-crop circle in fractions of the bust's square canvas. */
export interface BustHead {
  cx: number;
  cy: number;
  r: number;
}

/**
 * The framing every imported bust is normalised to
 * (`scripts/art/import-busts.mjs`), in fractions of the square canvas. The
 * plinth stages put the avatar box's bottom on the plinth's top face, so the
 * base sits just above the box's bottom edge and is centred on it.
 */
export const BUST_FRAME = {
  /** Canvas side in px (the `bust` size class in `scripts/lib/artQa.mjs`). */
  canvas: 384,
  /** Where the base's lowest pixel sits. */
  bottom: 0.975,
  /** Width the base (the shoulders' cut) is fitted to... */
  baseWidth: 0.8,
  /** ...unless that would push the top of the head above this line. */
  top: 0.03,
} as const;
