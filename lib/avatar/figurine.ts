/**
 * The painted-miniature finish (owner decision, 2026-12-20).
 *
 * The art reset put every scene and object under one photoreal "studio-night"
 * rig (`art/studio-night/rig.mjs`): a warm key light from the upper left, a
 * cool blue rim from the right, matte materials, a contact shadow. The avatar
 * stayed a flat, saturated cartoon in a navy disc, and on the slate plinth it
 * read as a sticker stuck to a photograph. This turns the SAME face into a
 * painted figurine standing in that light.
 *
 * ── What it is allowed to change, and what it is not ─────────────────────
 * Everything here runs at RENDER time, on colours and on the generated SVG.
 * No catalog in `./style` or `./palette` is edited, reordered or extended,
 * and nothing is written to a save: a stored `AvatarConfig` is indices into
 * those catalogs (CLAUDE.md §7, v39), so the same indices give the same
 * person, now painted. Ageing still runs upstream (`./aging`) on the catalog
 * colour; the paint is applied to whatever colour ageing produced.
 *
 * ── The three layers ───────────────────────────────────────────────────────
 *  1. Palette. `paintHex` maps any colour to a matte paint: saturation capped
 *     per material, values pulled off pure white and pure black, neutrals
 *     nudged warm. Total and deterministic over every hex. Glasses take a
 *     real frame material (`GLASSES_MATERIALS`) instead of DiceBear's default
 *     colour list, which is where the mint and pink frames came from.
 *  2. Light. `paintArt` swaps the skin, hair, beard and clothing fills for
 *     radial gradients lit from the upper left (form shading, a lifted
 *     highlight on hair as its specular), adds the cool rim on the right edge
 *     as a shifted copy of the silhouette behind it, a soft occlusion where the
 *     hair overhangs the face (clipped to the skin, so it can never darken the
 *     background), and a catchlight in each open eye. Plain fills, gradients
 *     and a clipPath only: no filters and no blend modes, which react-native-svg
 *     does not render the same on iOS, Android and web.
 *  3. Stand. `standOnPlinth` cuts the bust's base to the curve of the plinth's
 *     top face and lays a contact shadow under it, for the stages where the
 *     character stands on `studioNightArt.plinth` instead of sitting in a disc.
 *
 * `detail: 'lite'` drops the rim, the hair occlusion and the catchlights:
 * below ~56 px they are sub-pixel and only cost nodes. Palette and form
 * gradients stay, so a list avatar is the same painted person, just simpler.
 */

/** What a colour is painted as. Each material has its own saturation and value range. */
export type PaintKind = 'skin' | 'hair' | 'cloth' | 'generic';

interface Range {
  /** Multiplier on the source saturation. */
  sat: number;
  /** Ceiling on the result's saturation. */
  satMax: number;
  /** Value range the source's 0..1 value is compressed into. */
  vMin: number;
  vMax: number;
}

/**
 * Per-material paint ranges.
 *
 * Measured on the contact sheet against the plinth bake, not picked in the
 * abstract: `cloth` caps lowest because the catalog's neon blues and mint are
 * the loudest thing on screen, `hair` keeps the most chroma because auburn and
 * copper ARE saturated in life, and nothing reaches value 1.0 because a matte
 * painted surface under a 2-light rig never clips to white.
 */
const RANGES: Record<PaintKind, Range> = {
  skin: { sat: 0.95, satMax: 0.6, vMin: 0.1, vMax: 0.9 },
  hair: { sat: 0.92, satMax: 0.74, vMin: 0.1, vMax: 0.84 },
  cloth: { sat: 0.7, satMax: 0.44, vMin: 0.18, vMax: 0.74 },
  generic: { sat: 0.7, satMax: 0.48, vMin: 0.14, vMax: 0.86 },
};

/**
 * Hair outside the natural brown/red/blond hue band (the four dyed colours)
 * is painted as a dusty pigment rather than a neon one.
 */
const DYED_HAIR_SAT_MAX = 0.46;
const NATURAL_HAIR_HUE: [number, number] = [0, 50];

/** Below this saturation a colour is a neutral, and neutrals are painted warm. */
const NEUTRAL_SAT = 0.08;
const WARM_HUE = 30;
const WARM_NEUTRAL_SAT = 0.06;

/**
 * Real frame materials, keyed by the DiceBear accessory value.
 *
 * DiceBear colours glasses from its own default list when none is given,
 * which is where the mint and pink frames came from. Keyed by STYLE rather
 * than per character so a pair of glasses is the same material on everyone
 * who wears it. `reading` is the pair ageing adds when the player chose none
 * (`buildStyleOptions` offers two styles there and DiceBear picks).
 */
export const GLASSES_MATERIALS: Record<string, string> = {
  prescription01: '#5c6064', // gunmetal wire
  prescription02: '#5a3a27', // tortoiseshell
  round: '#8a7146', // brushed brass
  wayfarers: '#1e1a18', // black acetate
  sunglasses: '#2a2522', // black acetate
  kurt: '#3b2c22', // dark tortoiseshell
  reading: '#5c6064',
};

/** The art's own black (shading marks, pupils, mouth) re-mixed as a warm umber. */
export const PAINT_SHADOW = '#140C08';
/** The art's pure white (teeth, eye whites) as an ivory paint. */
export const PAINT_IVORY = '#E9E1D2';

/** The cool rim colour, read off the plinth bake's right-hand edge light. */
export const RIM_LIGHT = '#9DBCE0';

export function parseHex(hex: string): [number, number, number] | null {
  const raw = String(hex ?? '').trim().replace(/^#/, '');
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  const h = (v: number) => Math.min(255, Math.max(0, Math.round(v))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

/** RGB 0..255 -> HSV with h in degrees, s and v in 0..1. */
export function rgbToHsv([r, g, b]: [number, number, number]): [number, number, number] {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === R) h = 60 * (((G - B) / d) % 6);
    else if (max === G) h = 60 * ((B - R) / d + 2);
    else h = 60 * ((R - G) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, max === 0 ? 0 : d / max, max];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

/**
 * A colour as a matte miniature paint.
 *
 * Total: any input, including garbage, returns a valid `#rrggbb` (an
 * unparseable colour is treated as the art's black). Deterministic: no
 * randomness, no state. Lower-case output.
 */
export function paintHex(hex: string, kind: PaintKind = 'generic'): string {
  const rgb = parseHex(hex) ?? [0, 0, 0];
  const [h0, s0, v0] = rgbToHsv(rgb);
  const range = RANGES[kind] ?? RANGES.generic;

  let h = h0;
  let s = Math.min(s0 * range.sat, range.satMax);
  if (kind === 'hair' && s0 >= NEUTRAL_SAT && (h0 < NATURAL_HAIR_HUE[0] || h0 > NATURAL_HAIR_HUE[1])) {
    s = Math.min(s, DYED_HAIR_SAT_MAX);
  }
  if (s0 < NEUTRAL_SAT) {
    // Greys and whites, which are mostly grey hair: a cold digital grey is the
    // most "rendered" colour there is. Paint it as a warm off-grey instead.
    h = WARM_HUE;
    s = WARM_NEUTRAL_SAT;
  }
  const v = range.vMin + v0 * (range.vMax - range.vMin);
  return toHex(hsvToRgb(h, s, v));
}

/** Mix two hex colours, t = 0 is `a`. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseHex(a) ?? [0, 0, 0];
  const pb = parseHex(b) ?? [0, 0, 0];
  const k = Math.min(1, Math.max(0, t));
  return toHex([0, 1, 2].map((i) => pa[i] + (pb[i] - pa[i]) * k) as [number, number, number]);
}

/** The warm key light and the cool shade the form gradients mix toward. */
const KEY_LIGHT = '#FFE9CC';
const SHADE = '#1B1020';

/** The four stops of a material's form gradient: highlight, lit, base, core shadow. */
export function formRamp(base: string, kind: PaintKind): [string, string, string, string] {
  const hi = kind === 'hair' ? 0.3 : kind === 'skin' ? 0.2 : 0.14;
  const dark = kind === 'cloth' ? 0.42 : kind === 'hair' ? 0.46 : 0.34;
  return [mixHex(base, KEY_LIGHT, hi), mixHex(base, KEY_LIGHT, hi * 0.35), base, mixHex(base, SHADE, dark)];
}

/** The colour roles DiceBear is given, by option name. */
const ROLE_OPTIONS: Array<[string, PaintKind]> = [
  ['skinColor', 'skin'],
  ['hairColor', 'hair'],
  ['facialHairColor', 'hair'],
  ['clothesColor', 'cloth'],
  ['hatColor', 'cloth'],
];

/** Which painted hex (lower case, with `#`) plays which material in the art. */
export type PaintRoles = Record<string, PaintKind>;

const bare = (hex: string) => hex.replace('#', '').toLowerCase();

/**
 * Paints the colour options `buildStyleOptions` produced, and pins the glasses
 * to a real frame material.
 *
 * Returns new options (the input is not mutated) and the role of each painted
 * colour, which `paintArt` uses to find the fills to light. Only COLOURS
 * change: every component choice and probability passes through untouched,
 * and DiceBear draws components before colours, so the face itself is drawn
 * exactly as before.
 */
export function paintStyleOptions(options: Record<string, unknown>): {
  options: Record<string, unknown>;
  roles: PaintRoles;
} {
  const out: Record<string, unknown> = { ...options };
  const roles: PaintRoles = {};
  for (const [key, kind] of ROLE_OPTIONS) {
    const list = options[key];
    if (!Array.isArray(list)) continue;
    out[key] = list.map((c) => {
      const painted = bare(paintHex(`#${String(c)}`, kind));
      // First role wins: hat and clothing share a colour on purpose, and a
      // collision between, say, hair and cloth only means one gradient lights
      // both, which is what they would look like anyway.
      if (!roles[`#${painted}`]) roles[`#${painted}`] = kind;
      return painted;
    });
  }
  const accessories = Array.isArray(options.accessories) ? (options.accessories as string[]) : [];
  const frame = accessories.length === 1 ? GLASSES_MATERIALS[accessories[0]] : undefined;
  out.accessoriesColor = [bare(frame ?? GLASSES_MATERIALS.reading)];
  return { options: out, roles };
}

/**
 * Where each open eye shape's pupils sit, in the eye group's own space, so a
 * catchlight lands on the upper-left of the pupil (toward the key light).
 * Shapes not listed (happy, closed) have no visible pupil and get none.
 */
const CATCHLIGHTS: Record<string, Array<[number, number]>> = {
  default: [[28, 19.6], [80, 19.6]],
  surprised: [[28, 19.6], [80, 19.6]],
  squint: [[28.4, 22.6], [80.4, 22.6]],
  side: [[31, 20.2], [89, 20.2]],
  wink: [[28, 19.6]],
};

/** DiceBear's group transforms. Pinned by `childProportions.test.ts` already. */
const GROUP = {
  top: 'translate(-1)',
  eyes: 'translate(76 90)',
} as const;

export type PaintDetail = 'full' | 'lite';

/** The size below which the rim, hair occlusion and catchlights are dropped. */
export const LITE_DETAIL_BELOW_PX = 56;

export function detailForSize(size: number): PaintDetail {
  return size < LITE_DETAIL_BELOW_PX ? 'lite' : 'full';
}

export interface PaintArtOptions {
  roles: PaintRoles;
  /** Namespaces every id this adds or that DiceBear emitted. Must be unique per instance. */
  uid: string;
  /** The eye shape drawn, for the catchlights. */
  eyes?: string;
  detail?: PaintDetail;
}

/** Index of the end of the group whose opening tag starts at `start`, nesting-aware. */
function groupEnd(svg: string, start: number, openLength: number): number {
  const tag = /<(\/?)g\b[^>]*?(\/?)>/g;
  tag.lastIndex = start + openLength;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(svg))) {
    if (m[2] === '/') continue;
    depth += m[1] === '/' ? -1 : 1;
    if (depth === 0) return m.index;
  }
  return -1;
}

/** The inner markup of the first `<g transform="…">` group, with its span. */
function findGroup(svg: string, transform: string): { start: number; innerStart: number; innerEnd: number } | null {
  const open = `<g transform="${transform}">`;
  const start = svg.indexOf(open);
  if (start < 0) return null;
  const innerEnd = groupEnd(svg, start, open.length);
  if (innerEnd < 0) return null;
  return { start, innerStart: start + open.length, innerEnd };
}

/** Every `fill="…"` in a fragment set to one paint, with any opacity removed. */
function recolor(fragment: string, fill: string, opacity: number): string {
  return `<g fill="${fill}" fill-opacity="${opacity}">${fragment
    .replace(/\sfill-opacity="[^"]*"/g, '')
    .replace(/\sfill="([^"]*)"/g, (whole, value: string) => (value === 'none' ? whole : ` fill="${fill}"`))}</g>`;
}

/**
 * Lights and paints a generated avatar SVG. See the file header.
 *
 * Returns the input unchanged if it is not an SVG. Runs on the RAW art (after
 * `applyChildProportions`, before `frameArt`): it finds DiceBear's own groups
 * by their transforms, as `proportions.ts` does.
 */
export function paintArt(svg: string, { roles, uid, eyes, detail = 'full' }: PaintArtOptions): string {
  if (typeof svg !== 'string' || !svg.includes('</svg>')) return svg;
  const id = (name: string) => `${name}${uid}`;

  // 1. Namespace DiceBear's own ids (`viewboxMask`, the lens gradients): on the
  //    web target every SvgXml lands in one document, and a list of avatars
  //    sharing `viewboxMask` resolves every mask to the first one.
  let out = svg;
  const ids = new Set<string>();
  out.replace(/\sid="([^"]+)"/g, (_m, name: string) => {
    ids.add(name);
    return _m;
  });
  for (const name of ids) {
    out = out.split(`id="${name}"`).join(`id="${name}-${uid}"`).split(`url(#${name})`).join(`url(#${name}-${uid})`);
  }

  // Masks are luminance: their white must stay white, so they are set aside
  // while colours are repainted.
  const masks: string[] = [];
  out = out.replace(/<mask[\s\S]*?<\/mask>/g, (m) => {
    masks.push(m);
    return `\u0000${masks.length - 1}\u0000`;
  });

  // 2. Fills. Role colours become form gradients; the art's black and white
  //    become umber and ivory; anything else hard-coded (collars, the flower
  //    crown, the tongue) is painted generically.
  const used = new Map<string, PaintKind>();
  out = out.replace(/\sfill="(#[0-9a-fA-F]{3,6})"/g, (_m, hex: string) => {
    const key = hex.toLowerCase();
    const kind = roles[key];
    if (kind) {
      used.set(key, kind);
      return ` fill="url(#${id(`avP${key.slice(1)}`)})"`;
    }
    if (key === '#000' || key === '#000000') return ` fill="${PAINT_SHADOW}"`;
    if (key === '#fff' || key === '#ffffff') return ` fill="${PAINT_IVORY}"`;
    return ` fill="${paintHex(key, 'generic')}"`;
  });
  // The art's faint shading marks (neck, collar folds) were authored for flat
  // colour; under form shading they vanish, so the faintest are lifted a touch.
  out = out.replace(/fill-opacity="\.1"/g, 'fill-opacity=".16"');

  const defs: string[] = [];
  for (const [key, kind] of used) {
    const [hi, lit, base, dark] = formRamp(key, kind);
    // objectBoundingBox: each shape is lit across its own extent, which is what
    // a painter does part by part, and it needs no knowledge of which group
    // transform a shape sits under.
    defs.push(
      `<radialGradient id="${id(`avP${key.slice(1)}`)}" cx="0.36" cy="0.3" fx="0.3" fy="0.2" r="0.82">` +
        `<stop offset="0" stop-color="${hi}"/>` +
        `<stop offset="0.3" stop-color="${lit}"/>` +
        `<stop offset="0.62" stop-color="${base}"/>` +
        `<stop offset="1" stop-color="${dark}"/>` +
        `</radialGradient>`,
    );
  }

  if (detail === 'full') {
    const skinKey = [...used].find(([, k]) => k === 'skin')?.[0];
    const skinFill = skinKey ? `fill="url(#${id(`avP${skinKey.slice(1)}`)})"` : null;
    const skinPath = skinFill ? new RegExp(`<path d="([^"]+)" ${skinFill.replace(/[()#]/g, '\\$&')}/>`).exec(out) : null;
    const top = findGroup(out, GROUP.top);
    const hair = top ? out.slice(top.innerStart, top.innerEnd) : '';

    // 3. Occlusion where hair overhangs the face: the hair's own shape, pushed
    //    down and right (away from the key) and clipped to the skin, so it
    //    darkens forehead and temples and never the background.
    if (skinPath && top && hair.includes('<path')) {
      defs.push(`<clipPath id="${id('avSk')}"><path d="${skinPath[1]}"/></clipPath>`);
      const shadow = `<g clip-path="url(#${id('avSk')})"><g transform="translate(1.2 4)">${recolor(hair, PAINT_SHADOW, 0.24)}</g></g>`;
      out = out.slice(0, top.start) + shadow + out.slice(top.start);
    }

    // 4. Cool rim on the right edge: the silhouette (skin and hair) shifted
    //    right, behind everything, so it only shows past the figure's own
    //    right-hand edge.
    if (skinPath) {
      const anchor = out.indexOf(skinPath[0]);
      const rimHair = hair.includes('<path') ? `<g transform="translate(0.8 -0.4)">${recolor(hair, RIM_LIGHT, 0.45)}</g>` : '';
      const rim =
        `<g transform="translate(1.5 -0.5)">${rimHair}` +
        `<path d="${skinPath[1]}" fill="${RIM_LIGHT}" fill-opacity="0.42"/></g>`;
      out = out.slice(0, anchor) + rim + out.slice(anchor);
    }

    // 5. A catchlight on each open pupil, inside the eye group so the child
    //    proportions' scaling carries it.
    const spots = eyes ? CATCHLIGHTS[eyes] : undefined;
    const eyeGroup = spots ? findGroup(out, GROUP.eyes) : null;
    if (spots && eyeGroup) {
      const dots = spots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7" fill="${PAINT_IVORY}" fill-opacity="0.85"/>`).join('');
      out = out.slice(0, eyeGroup.innerEnd) + dots + out.slice(eyeGroup.innerEnd);
    }
  }

  out = out.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => masks[Number(i)]);
  if (defs.length === 0) return out;
  return out.replace(/(<svg[^>]*>)/, `$1<defs>${defs.join('')}</defs>`);
}

/** The art's frame, matching `ART_VIEWBOX` in `./depth`. */
const BOX = 280;

/**
 * The bust's base: where the cut runs, in the framed art's space. The sides
 * sit higher than the middle, so the cut follows the near edge of the
 * plinth's elliptical top face instead of a flat line, which is what makes the
 * bust read as standing ON it rather than in front of it.
 */
export const BUST_BASE = { sideY: 256, centreY: 272, halfWidth: 124 } as const;

/**
 * Cuts the framed art into a bust standing on a plinth and lays a contact
 * shadow under it. Runs on the output of `frameArt`. Returns the input
 * unchanged if it is not an SVG.
 */
export function standOnPlinth(svg: string, uid: string): string {
  if (typeof svg !== 'string' || !svg.includes('</svg>')) return svg;
  const id = (name: string) => `${name}${uid}`;
  const { sideY, centreY, halfWidth } = BUST_BASE;
  const left = BOX / 2 - halfWidth;
  const right = BOX / 2 + halfWidth;
  // Quadratic through the two side points with its control placed so the
  // curve passes through `centreY` at the middle.
  const ctrlY = 2 * centreY - sideY;
  const base = `M0 0H${BOX}V${sideY}H${right}Q${BOX / 2} ${ctrlY} ${left} ${sideY}H0Z`;
  const defs =
    `<defs>` +
    `<clipPath id="${id('avBase')}"><path d="${base}"/></clipPath>` +
    `<radialGradient id="${id('avCs')}" cx="0.5" cy="0.5" r="0.5">` +
    `<stop offset="0" stop-color="#07040A" stop-opacity="0.62"/>` +
    `<stop offset="0.55" stop-color="#07040A" stop-opacity="0.34"/>` +
    `<stop offset="1" stop-color="#07040A" stop-opacity="0"/>` +
    `</radialGradient>` +
    `</defs>`;
  const shadow = `<ellipse cx="${BOX / 2 + 6}" cy="${centreY - 4}" rx="${halfWidth + 12}" ry="14" fill="url(#${id('avCs')})"/>`;
  // Occlusion where the bust meets the stone: the same soft shadow laid OVER
  // the base of the figure (inside the cut), so the shoulders darken into the
  // plinth instead of ending in a lit edge.
  const occlusion = `<ellipse cx="${BOX / 2 + 8}" cy="${centreY + 4}" rx="${halfWidth + 6}" ry="30" fill="url(#${id('avCs')})" fill-opacity="0.75"/>`;
  return svg
    .replace(/(<svg[^>]*>)/, `$1${defs}${shadow}<g clip-path="url(#${id('avBase')})">`)
    .replace(/<\/svg>\s*$/, `${occlusion}</g></svg>`);
}
