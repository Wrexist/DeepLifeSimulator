/**
 * The painted-figurine finish (`lib/avatar/figurine.ts`).
 *
 * Three things must hold for it to be safe to ship on top of every save:
 *   (a) the paint is TOTAL and DETERMINISTIC over every catalog colour, so no
 *       character can render with an unmapped or flickering colour;
 *   (b) no catalog moved: a stored AvatarConfig is indices (CLAUDE.md §7 v39),
 *       so the same indices must still name the same parts;
 *   (c) VectorAvatar renders at every size the game uses, in a disc and as a
 *       figure on the plinth.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';
import VectorAvatar from '@/components/avatar/VectorAvatar';
import { CLOTHING_COLORS, HAIR_COLORS, NATURAL_HAIR_COUNT, SKIN_TONES } from '@/lib/avatar/palette';
import {
  ACCESSORIES, BROW_SHAPES, CLOTHING, EYE_SHAPES, FACIAL_HAIR, HAIR_STYLES, HEADWEAR, MOUTH_SHAPES,
  greyedHairHex,
} from '@/lib/avatar/style';
import {
  GLASSES_MATERIALS, PAINT_IVORY, detailForSize, paintArt, paintHex, paintStyleOptions, parseHex, rgbToHsv,
  standOnPlinth, type PaintKind,
} from '@/lib/avatar/figurine';
import { renderAvatarSvg } from '@/lib/avatar/render';
import { avatarFromSeed } from '@/lib/avatar/random';
import { PORTRAIT_PRESETS } from '@/lib/avatar/portraitPresets';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: jest.fn(() => false) }));

const HEX = /^#[0-9a-f]{6}$/;
const sat = (hex: string) => rgbToHsv(parseHex(hex)!)[1];
const create = (options: Record<string, unknown>) => createAvatar(avataaars, options).toString();

describe('(a) the paint is total and deterministic over every catalog colour', () => {
  const cases: Array<[string, string[], PaintKind, number]> = [
    ['skin', SKIN_TONES, 'skin', 0.6],
    ['hair', HAIR_COLORS, 'hair', 0.74],
    ['clothing', CLOTHING_COLORS, 'cloth', 0.44],
  ];

  test.each(cases)('every %s colour maps to a valid, muted, stable paint', (_name, list, kind, cap) => {
    for (const hex of list) {
      const once = paintHex(hex, kind);
      expect(once).toMatch(HEX);
      expect(paintHex(hex, kind)).toBe(once);
      expect(sat(once)).toBeLessThanOrEqual(cap + 0.01);
    }
  });

  it('is total over garbage too', () => {
    for (const bad of ['', 'nope', '#12', '#GGGGGG', undefined as unknown as string]) {
      expect(paintHex(bad, 'generic')).toMatch(HEX);
    }
  });

  it('keeps every greyed hair colour (each index, every greying step) paintable', () => {
    for (let i = 0; i < HAIR_COLORS.length; i++) {
      for (const g of [0, 0.25, 0.5, 0.75, 1]) expect(paintHex(greyedHairHex(i, g), 'hair')).toMatch(HEX);
    }
  });

  it('preserves the order of the skin ramp, so light skin stays lighter than deep skin', () => {
    const value = (hex: string) => rgbToHsv(parseHex(hex)!)[2];
    const painted = SKIN_TONES.map((h) => value(paintHex(h, 'skin')));
    for (let i = 1; i < painted.length; i++) expect(painted[i]).toBeLessThanOrEqual(painted[i - 1] + 1e-9);
  });

  it('dyed hair is painted as a dusty pigment, natural hair keeps more chroma', () => {
    const dyed = HAIR_COLORS.slice(NATURAL_HAIR_COUNT + 2);
    expect(dyed.length).toBeGreaterThan(0);
    for (const hex of dyed) expect(sat(paintHex(hex, 'hair'))).toBeLessThanOrEqual(0.47);
  });

  it('gives every glasses style a real frame material (no neon from the art package default)', () => {
    for (const entry of ACCESSORIES) {
      if (!entry.value) continue;
      const frame = GLASSES_MATERIALS[entry.value];
      expect(frame).toMatch(HEX);
      expect(sat(frame)).toBeLessThan(0.6);
    }
    expect(GLASSES_MATERIALS.reading).toMatch(HEX);
  });

  it('only changes COLOURS in the options: components and probabilities pass through', () => {
    const before = { top: ['bob'], topProbability: 85, eyes: ['wink'], accessories: ['round'], skinColor: ['ffdbb4'] };
    const { options, roles } = paintStyleOptions(before);
    expect(options.top).toEqual(['bob']);
    expect(options.topProbability).toBe(85);
    expect(options.eyes).toEqual(['wink']);
    expect(options.accessoriesColor).toEqual([GLASSES_MATERIALS.round.slice(1)]);
    expect(Object.values(roles)).toEqual(['skin']);
    expect(before.skinColor).toEqual(['ffdbb4']);
  });
});

/**
 * The value of every catalog, in order, as it stood on main when the paint
 * landed. If this fails, a catalog was reordered, extended in the middle or
 * trimmed, and every save holding an index past that point now shows a
 * different face. Appending is the only safe edit: extend the snapshot at the
 * END in the same commit.
 */
describe('(b) no catalog moved', () => {
  const ids = (list: Array<{ value: string | null }>) => list.map((e) => e.value);

  it('every catalog keeps its order and length', () => {
    expect({
      hair: ids(HAIR_STYLES),
      headwear: ids(HEADWEAR),
      facialHair: ids(FACIAL_HAIR),
      eyes: ids(EYE_SHAPES),
      brows: ids(BROW_SHAPES),
      mouth: ids(MOUTH_SHAPES),
      accessories: ids(ACCESSORIES),
      clothing: ids(CLOTHING),
      skin: SKIN_TONES,
      hairColors: HAIR_COLORS,
      clothingColors: CLOTHING_COLORS,
    }).toEqual({
      hair: [null, 'shortFlat', 'shortRound', 'shortWaved', 'shortCurly', 'theCaesar', 'theCaesarAndSidePart', 'sides',
        'shavedSides', 'frizzle', 'shaggy', 'shaggyMullet', 'curly', 'curvy', 'straight01', 'straight02',
        'straightAndStrand', 'longButNotTooLong', 'miaWallace', 'bob', 'bun', 'bigHair', 'fro', 'froBand', 'dreads',
        'dreads01', 'dreads02', 'frida'],
      headwear: [null, 'hat', 'turban', 'hijab', 'winterHat1', 'winterHat02', 'winterHat03', 'winterHat04'],
      facialHair: [null, 'beardLight', 'beardMedium', 'beardMajestic', 'moustacheFancy', 'moustacheMagnum'],
      eyes: ['default', 'happy', 'squint', 'side', 'wink', 'closed', 'surprised'],
      brows: ['default', 'defaultNatural', 'flatNatural', 'raisedExcited', 'raisedExcitedNatural', 'upDown',
        'upDownNatural', 'angry', 'angryNatural'],
      mouth: ['default', 'smile', 'serious', 'twinkle'],
      accessories: [null, 'prescription01', 'prescription02', 'round', 'wayfarers', 'sunglasses', 'kurt'],
      clothing: ['shirtCrewNeck', 'shirtVNeck', 'shirtScoopNeck', 'collarAndSweater', 'blazerAndShirt',
        'blazerAndSweater', 'hoodie', 'overall'],
      skin: ['#FFDBB4', '#F8D9C0', '#EDB98A', '#E0A272', '#D08B5B', '#C07A4A', '#AE5D29', '#8D5524', '#71401B', '#4A2B15'],
      hairColors: ['#2C1B18', '#4A312C', '#724133', '#8D5524', '#A55728', '#B58143', '#C93305', '#D6B370', '#E0C088',
        '#B7B7B7', '#E8E1E1', '#E56AA6', '#4A7FD4', '#3E9C6E', '#7A4FBF'],
      clothingColors: ['#262E33', '#3C4F5C', '#65C9FF', '#5199E4', '#25557C', '#929598', '#A7FFC4', '#249B6B',
        '#B1E2FF', '#FF5C5C', '#FFAFB9', '#FFDEB5'],
    });
  });
});

describe('the painted SVG', () => {
  const config = avatarFromSeed('figurine-test', 'male');
  const svg = (opts: Partial<Parameters<typeof renderAvatarSvg>[3]> = {}) =>
    renderAvatarSvg(create, { ...config, hairStyle: 1, accessory: 2 }, 'male', { age: 30, size: 120, uid: 'U1', ...opts });

  it('is deterministic for the same inputs', () => {
    expect(svg()).toBe(svg());
  });

  it('namespaces every id with the instance uid, including the art package\'s own', () => {
    const out = svg({ figure: true });
    const declared = [...out.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    expect(declared.length).toBeGreaterThan(3);
    for (const name of declared) expect(name.endsWith('U1')).toBe(true);
    for (const [, ref] of out.matchAll(/url\(#([^)]+)\)/g)) expect(declared).toContain(ref);
  });

  it('leaves no raw art-package colour behind: no pure black, no pure white outside masks', () => {
    const withoutMasks = svg().replace(/<mask[\s\S]*?<\/mask>/g, '');
    expect(withoutMasks).not.toMatch(/fill="#(000|000000|fff|ffffff)"/i);
    expect(withoutMasks).toContain(PAINT_IVORY);
  });

  it('keeps luminance masks white, so the art is not faded through its own mask', () => {
    const masks = svg().match(/<mask[\s\S]*?<\/mask>/g) ?? [];
    expect(masks.length).toBeGreaterThan(0);
    for (const m of masks) expect(m).toContain('fill="#fff"');
  });

  it('lights the materials with gradients and stands the figure on the plinth', () => {
    const out = svg({ figure: true });
    expect(out).toMatch(/<radialGradient id="avP[0-9a-f]{6}U1"/);
    expect(out).toContain('clip-path="url(#avBaseU1)"');
    expect(out).toContain('clip-path="url(#avSkU1)"');
    expect(svg()).not.toContain('avBase');
  });

  it('drops the sub-pixel detail (rim, occlusion, catchlights) at list sizes', () => {
    expect(detailForSize(46)).toBe('lite');
    expect(detailForSize(120)).toBe('full');
    const lite = svg({ size: 46 });
    expect(lite).not.toContain('avSkU1');
    expect(lite).not.toContain('<circle');
  });

  it('degrades a non-SVG to itself', () => {
    expect(paintArt('nope', { roles: {}, uid: 'x' })).toBe('nope');
    expect(standOnPlinth('nope', 'x')).toBe('nope');
  });
});

describe('(c) VectorAvatar renders at every size the game uses', () => {
  // Every literal or scale()d size passed by a call site (lists 24-68, stages 72-260).
  const SIZES = [24, 36, 38, 40, 46, 48, 50, 64, 68, 72, 96, 108, 120, 160, 260];
  const xmlOf = (tree: TestRenderer.ReactTestRenderer) =>
    tree.root.findAll((n) => typeof n.props.xml === 'string')[0].props.xml as string;

  test.each(SIZES)('size %i, in a disc and as a figure', (size) => {
    for (const figure of [false, true]) {
      let tree!: TestRenderer.ReactTestRenderer;
      act(() => {
        tree = TestRenderer.create(
          <VectorAvatar config={PORTRAIT_PRESETS['portrait-v1:ember']} sex="male" age={40} size={size} figure={figure} />,
        );
      });
      const xml = xmlOf(tree);
      expect(xml.startsWith('<svg')).toBe(true);
      expect(xml.trim().endsWith('</svg>')).toBe(true);
      expect(xml.includes('avBase')).toBe(figure);
      act(() => tree.unmount());
    }
  });

  it('gives two avatars on one screen different id namespaces', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    const cfg = PORTRAIT_PRESETS['portrait-v1:ember'];
    act(() => {
      tree = TestRenderer.create(
        <>
          <VectorAvatar config={cfg} sex="male" />
          <VectorAvatar config={cfg} sex="male" />
        </>,
      );
    });
    const xmls = [...new Set(tree.root.findAll((n) => typeof n.props?.xml === 'string').map((n) => n.props.xml as string))];
    expect(xmls).toHaveLength(2);
    const [a, b] = xmls;
    const ids = (x: string) => new Set([...x.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const id of ids(a)) expect(ids(b).has(id)).toBe(false);
    act(() => tree.unmount());
  });

  it('a figure has no disc behind it', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<VectorAvatar config={PORTRAIT_PRESETS['portrait-v1:ember']} sex="male" figure />);
    });
    const root = tree.root.findAll((n) => n.props.style && Array.isArray(n.props.style))[0];
    const flat = Object.assign({}, ...root.props.style.flat().filter(Boolean));
    expect(flat.backgroundColor).toBe('transparent');
    expect(flat.borderRadius).toBe(0);
    act(() => tree.unmount());
  });
});
