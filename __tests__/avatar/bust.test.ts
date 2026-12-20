/**
 * The bust mapping (lib/avatar/bust.ts) and the shipped bust set
 * (assets/images/avatar-bust, components/avatar/bustArt.ts).
 */
import fs from 'fs';
import path from 'path';
import {
  ALL_BUST_KEYS,
  BUST_AGES,
  BUST_FRAME,
  bustAgeFor,
  bustKeyFor,
  bustSkinFor,
  isBustKey,
} from '@/lib/avatar/bust';
import { CATALOG_SIZES, FACIAL_HAIR, HAIR_STYLES, HEADWEAR } from '@/lib/avatar/style';
import { HAIR_COLORS, SKIN_TONES } from '@/lib/avatar/palette';
import type { AvatarConfig } from '@/lib/avatar/types';

const root = path.join(__dirname, '..', '..');
const base: AvatarConfig = {
  skinTone: 0, hairStyle: 1, hairColor: 0, facialHair: 0, eyeShape: 0, browShape: 0,
  mouthShape: 0, clothing: 0, clothingColor: 0, accessory: 0, headwear: 0,
};
const style = (id: string | null) => HAIR_STYLES.findIndex((h) => h.value === id);
const colour = (hex: string) => HAIR_COLORS.indexOf(hex);
const beard = (id: string) => FACIAL_HAIR.findIndex((f) => f.value === id);
const hat = (id: string) => HEADWEAR.findIndex((h) => h.value === id);
const AGES = [-5, 0, 1, 7, 12, 12.9, 13, 16, 19, 19.99, 20, 25, 34, 35, 48, 54, 55, 70, 99, 130, NaN, Infinity];

describe('the set', () => {
  it('has 132 unique keys: 120 + 12 hijab busts for women of 20 and over', () => {
    expect(ALL_BUST_KEYS).toHaveLength(132);
    expect(new Set(ALL_BUST_KEYS).size).toBe(132);
    const hijab = ALL_BUST_KEYS.filter((k) => k.endsWith('-h'));
    expect(hijab).toHaveLength(12);
    hijab.forEach((k) => expect(k).toMatch(/^female-(young|adult|senior)-/));
  });

  it('bins the ten skin tones light -> deep, and luminance falls along the palette', () => {
    expect(SKIN_TONES.map((_, i) => bustSkinFor(i))).toEqual([
      'light', 'light', 'light', 'medium', 'medium', 'medium', 'brown', 'brown', 'deep', 'deep',
    ]);
    const lum = SKIN_TONES.map((h) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    });
    // Monotonic except the two near-identical lightest tones.
    for (let i = 2; i < lum.length; i++) expect(lum[i]).toBeLessThan(lum[i - 1]);
  });

  it('bands ages at 13 / 20 / 35 / 55', () => {
    expect([0, 12, 13, 19, 20, 34, 35, 54, 55, 90].map(bustAgeFor)).toEqual([
      'child', 'child', 'teen', 'teen', 'young', 'young', 'adult', 'adult', 'senior', 'senior',
    ]);
    expect(bustAgeFor(NaN)).toBe('child');
  });
});

describe('bustKeyFor', () => {
  it('is total and deterministic over every catalog index of every field, at every age', () => {
    const fields = Object.keys(CATALOG_SIZES) as (keyof typeof CATALOG_SIZES)[];
    for (const sex of ['male', 'female', 'other', null] as const) {
      for (const field of fields) {
        for (let i = -1; i <= CATALOG_SIZES[field]; i++) {
          for (const age of AGES) {
            const config = { ...base, [field]: i };
            const key = bustKeyFor(config, age, sex);
            expect(isBustKey(key)).toBe(true);
            expect(bustKeyFor({ ...config }, age, sex)).toBe(key);
          }
        }
      }
    }
    expect(isBustKey(bustKeyFor(null, 30, 'female'))).toBe(true);
    expect(isBustKey(bustKeyFor({ skinTone: 99, hairStyle: -3 }, 30, undefined))).toBe(true);
  });

  it('reaches every one of the 132 keys, so none of the set is dead art', () => {
    const reached = new Set<string>();
    for (const sex of ['male', 'female'] as const)
      for (let skin = 0; skin < CATALOG_SIZES.skinTone; skin++)
        for (let hs = 0; hs < CATALOG_SIZES.hairStyle; hs++)
          for (const hc of [0, colour('#D6B370')])
            for (const fh of [0, beard('beardMedium')])
              for (const hw of [0, hat('hijab')])
                for (const age of [8, 16, 25, 45, 70])
                  reached.add(bustKeyFor({ ...base, skinTone: skin, hairStyle: hs, hairColor: hc, facialHair: fh, headwear: hw }, age, sex));
    expect([...reached].sort()).toEqual([...ALL_BUST_KEYS].sort());
  });

  it('follows the mapping table', () => {
    const k = (c: Partial<AvatarConfig>, age: number, sex: 'male' | 'female') => bustKeyFor({ ...base, ...c }, age, sex);
    // Women.
    expect(k({ headwear: hat('hijab'), skinTone: 4 }, 48, 'female')).toBe('female-adult-medium-h');
    expect(k({ headwear: hat('hijab'), hairStyle: style('fro') }, 15, 'female')).toBe('female-teen-light-b');
    expect(k({ hairStyle: style('straight01') }, 25, 'female')).toBe('female-young-light-a');
    expect(k({ hairStyle: style('curly'), skinTone: 7 }, 29, 'female')).toBe('female-young-brown-b');
    expect(k({ hairStyle: style('dreads02'), skinTone: 9 }, 29, 'female')).toBe('female-young-deep-c');
    expect(k({ hairStyle: style('dreads02'), skinTone: 1 }, 29, 'female')).toBe('female-young-light-b');
    expect(k({ hairStyle: style('longButNotTooLong'), hairColor: colour('#E0C088') }, 7, 'female')).toBe('female-child-light-c');
    expect(k({ hairStyle: style('bob') }, 70, 'female')).toBe('female-senior-light-c');
    expect(k({ hairStyle: style('curly') }, 70, 'female')).toBe('female-senior-light-b');
    expect(k({ hairStyle: style('straight02') }, 70, 'female')).toBe('female-senior-light-a');
    // Men.
    expect(k({ hairStyle: style(null) }, 45, 'male')).toBe('male-adult-light-c');
    expect(k({ facialHair: beard('beardLight') }, 45, 'male')).toBe('male-adult-light-c');
    expect(k({ facialHair: beard('moustacheFancy') }, 45, 'male')).toBe('male-adult-light-a');
    expect(k({ facialHair: beard('beardMajestic'), skinTone: 6 }, 72, 'male')).toBe('male-senior-brown-c');
    expect(k({ hairStyle: style('shortCurly') }, 60, 'male')).toBe('male-senior-light-b');
    expect(k({ hairColor: colour('#D6B370') }, 20, 'male')).toBe('male-young-light-c');
    expect(k({ hairColor: colour('#D6B370'), skinTone: 8 }, 20, 'male')).toBe('male-young-deep-a');
    expect(k({ hairStyle: style('dreads01'), skinTone: 8 }, 16, 'male')).toBe('male-teen-deep-c');
    expect(k({ hairStyle: style('fro') }, 10, 'male')).toBe('male-child-light-b');
    expect(k({ facialHair: beard('beardMedium') }, 25, 'male')).toBe('male-young-light-a');
    expect(k({ headwear: hat('hijab') }, 30, 'male')).toBe('male-young-light-a');
  });

  it('ages: the same config moves through the bands as the character ages', () => {
    const keys = [5, 15, 25, 45, 65].map((age) => bustKeyFor(base, age, 'male'));
    expect(keys.map((key) => key.split('-')[1])).toEqual([...BUST_AGES]);
  });
});

describe('the shipped busts', () => {
  const registry = fs.readFileSync(path.join(root, 'components/avatar/bustArt.ts'), 'utf8');
  const entries = [...registry.matchAll(/'([a-z-]+)': \{ source: require\('@\/assets\/images\/avatar-bust\/([^']+)'\), head: \{ cx: ([\d.]+), cy: ([\d.]+), r: ([\d.]+) \} \}/g)];
  const dir = path.join(root, 'assets/images/avatar-bust');

  it('every registered key is a bust key, named for its file, and every shipped file is registered', () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const [, key, file] of entries) {
      expect(isBustKey(key)).toBe(true);
      expect(file).toBe(`${key}.webp`);
    }
    expect(entries.map((e) => e[2]).sort()).toEqual(fs.readdirSync(dir).sort());
  });

  it('every head crop sits inside the canvas', () => {
    for (const [, , , cx, cy, r] of entries) {
      const [x, y, rr] = [cx, cy, r].map(Number);
      expect(rr).toBeGreaterThan(0.1);
      expect(x - rr).toBeGreaterThan(-0.05);
      expect(x + rr).toBeLessThan(1.05);
      expect(y - rr).toBeGreaterThan(-0.05);
    }
  });

  it('the importer frames busts the way the app expects (BUST_FRAME)', () => {
    const importer = fs.readFileSync(path.join(root, 'scripts/art/import-busts.mjs'), 'utf8');
    const frame = /export const FRAME = (\{[^}]+\})/.exec(importer)?.[1];
    expect(frame).toBeDefined();
    const parsed = Function(`return ${frame}`)() as Record<string, number>;
    expect(parsed).toEqual({ canvas: BUST_FRAME.canvas, bottom: BUST_FRAME.bottom, baseWidth: BUST_FRAME.baseWidth, top: BUST_FRAME.top });
  });

  it('every file fits the bust class and the family fits its ceiling', async () => {
    const { SIZE_CLASSES } = await import('../../scripts/lib/artQa.mjs');
    const { evaluateBusts } = await import('../../scripts/lib/bustBudget');
    const { webpSize } = await import('../../scripts/lib/studioNightBudget');
    const result = evaluateBusts(dir, fs.readdirSync(dir), SIZE_CLASSES.bust, webpSize);
    expect(result.violations).toEqual([]);
  });
});
