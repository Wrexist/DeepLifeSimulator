/**
 * Builds EVERY launcher icon in assets/images/AppIcons/ from one template
 * (audit/S3.md §L1, "One icon template for all 19").
 *
 *   node scripts/generate-app-icons.mjs            # write all icons
 *   node scripts/generate-app-icons.mjs bank mail  # write a subset
 *   node scripts/generate-app-icons.mjs --table    # print the table as JSON, write nothing
 *
 * Why one script. The 18 painted tiles came from at least two generators and
 * shared no rule: Bank ran pink into orange, Hustle violet into cyan, four
 * green-teal tiles read alike, and YouVideo was purple while Streaming was red
 * (the reverse of the brands they parody). DeepMail had no tile at all.
 *
 * The template, for every app:
 *   - 256x256 RGB WebP, full bleed (the launcher clips the squircle corners);
 *   - a diagonal gradient, top-left LIGHT to bottom-right DARK, of ONE hue
 *     family: both stops share the hue and saturation of the app's colour and
 *     differ only in lightness;
 *   - a white Lucide glyph at Lucide's own 2-unit stroke, longest side 133 px,
 *     centred (133 px is the measured median of the old painted set, see
 *     generate-luxury-icon.mjs), with the same soft drop shadow;
 *   - a baked 1 px top highlight.
 *
 * Where the colour comes from (read from the source, never retyped here):
 *   - SYSTEM apps: their `APP_IDENTITY` hue (lib/config/appIdentity.ts);
 *     `accent.brand` resolves through lib/config/depth.ts. A null hue is a
 *     neutral by DNA: Stocks is black like Apple Stocks, Statistics is the
 *     theme's slate (`uiPalette.slate`).
 *   - BRANDED apps keep the brand: Spark rose (SPARK_GRADIENT[0]), Pulse its
 *     pink (PULSE_GRADIENT[0]), DeepMail the Gmail blue (MAIL_PALETTE
 *     linkStrong), YouVideo red and Streaming purple (`creatorBrand` in
 *     lib/config/theme.ts), Dark Web graphite with the faintest cast of its
 *     terminal's phosphor green (the hue of OnionApp `TERM.bg`).
 *
 * The lightness ramp is per app only where the contact sheet needed it (a
 * pale hue such as champagne must still carry a white glyph; Bank and
 * Politics share a hue, so Politics sits a step deeper; Spark sits lighter and
 * YouVideo deeper so two reds do not read as one). The hue is never changed,
 * so each tile stays inside its app's hue family. Saturation is changed once:
 * Crypto's gold (0.45) is lifted to 0.62, because at icon lightness the
 * identity value read olive and sat beside Luxury's champagne (same hue, 39
 * degrees) as a second copy of it.
 *
 * Glyphs are read from the installed lucide-react-native package and measured
 * (rendered, alpha-thresholded, bounding box) rather than assumed, so every
 * glyph lands at the same optical size whatever its Lucide extent. No network:
 * rsvg-convert rasterises, ImageMagick measures and encodes.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = resolve(ROOT, 'assets/images/AppIcons');
const LUCIDE_DIR = resolve(ROOT, 'node_modules/lucide-react-native/dist/esm/icons');

const SIZE = 256;
const GLYPH = '#FAFAFA';
const GLYPH_LONGEST_PX = 133;
const GLYPH_CENTRE = { x: 128, y: 128 };
const HIGHLIGHT_OPACITY = 0.32;
/** Default lightness of the two stops (top-left, bottom-right). */
const RAMP = { top: 0.58, bottom: 0.34 };

// ── Colours, read from the source files ─────────────────────────────────────

const src = (rel) => readFileSync(resolve(ROOT, rel), 'utf8');
function match(rel, re, what) {
  const m = src(rel).match(re);
  if (!m) throw new Error(`Could not read ${what} from ${rel}`);
  return m[1];
}

const BRAND = match('lib/config/depth.ts', /const BRAND = '(#[0-9A-Fa-f]{6})'/, 'BRAND');

/** APP_IDENTITY as `{ id: { kind, hue } }`, hue resolved to a hex or null. */
function readAppIdentity() {
  const body = match('lib/config/appIdentity.ts', /export const APP_IDENTITY = \{([\s\S]*?)\n\}/, 'APP_IDENTITY');
  const out = {};
  for (const m of body.matchAll(/^\s*(\w+):\s*\{\s*kind:\s*'(system|branded)',\s*hue:\s*([^}]+?)\s*\}/gm)) {
    const raw = m[3].trim();
    let hue;
    if (raw === 'null') hue = null;
    else if (raw === 'accent.brand') hue = BRAND;
    else if (/^'#[0-9A-Fa-f]{6}'$/.test(raw)) hue = raw.slice(1, -1);
    else throw new Error(`Unrecognised APP_IDENTITY hue for ${m[1]}: ${raw}`);
    out[m[1]] = { kind: m[2], hue };
  }
  return out;
}

const IDENTITY = readAppIdentity();
const BRANDS = {
  spark: match('components/mobile/Spark/styles/sparkTheme.ts', /SPARK_GRADIENT = \['(#[0-9A-Fa-f]{6})'/, 'Spark rose'),
  pulse: match('components/mobile/Pulse/styles/pulseTheme.ts', /PULSE_GRADIENT = \['(#[0-9A-Fa-f]{6})'/, 'Pulse pink'),
  mail: match('components/mobile/Mail/mailPalette.ts', /linkStrong: '(#[0-9A-Fa-f]{6})'/, 'DeepMail blue'),
  video: match('lib/config/theme.ts', /video: \{ accent: '#[0-9A-Fa-f]{6}', action: '(#[0-9A-Fa-f]{6})'/, 'YouVideo red'),
  stream: match('lib/config/theme.ts', /stream: \{ accent: '#[0-9A-Fa-f]{6}', action: '(#[0-9A-Fa-f]{6})'/, 'Streaming purple'),
  onion: match('components/computer/OnionApp.tsx', /TERM = \{\s*bg: '(#[0-9A-Fa-f]{6})'/, 'Dark Web TERM.bg'),
  slate: match('lib/config/theme.ts', /slate: '(#[0-9A-Fa-f]{6})'/, 'uiPalette.slate'),
};

/**
 * One row per launcher catalogue id. `colour` is the hex whose hue and
 * saturation the tile uses; `source` says where it was read from. `sat` is an
 * explicit saturation for the neutrals (0 = pure grey), `ramp` overrides the
 * default lightness stops.
 */
const sys = (id) => {
  const entry = IDENTITY[id];
  if (!entry || entry.kind !== 'system') throw new Error(`${id} is not a system app in APP_IDENTITY`);
  return entry.hue;
};
export const ICONS = [
  // Phone
  { id: 'tinder', file: 'spark', glyph: 'flame', colour: BRANDS.spark, source: 'SPARK_GRADIENT[0]', ramp: { top: 0.64, bottom: 0.42 } },
  { id: 'contacts', file: 'contacts', glyph: 'book-user', colour: sys('contacts'), source: 'APP_IDENTITY', ramp: { top: 0.72, bottom: 0.46 } },
  { id: 'mail', file: 'mail', glyph: 'mail', colour: BRANDS.mail, source: 'MAIL_PALETTE.linkStrong', ramp: { top: 0.66, bottom: 0.44 } },
  { id: 'social', file: 'pulse', glyph: 'activity', colour: BRANDS.pulse, source: 'PULSE_GRADIENT[0]' },
  { id: 'stocks', file: 'stocks', glyph: 'trending-up', colour: '#000000', sat: 0, source: 'neutral black (Stocks DNA)', ramp: { top: 0.2, bottom: 0.03 } },
  { id: 'bank', file: 'bank', glyph: 'landmark', colour: sys('bank'), source: 'APP_IDENTITY', ramp: { top: 0.6, bottom: 0.36 } },
  { id: 'education', file: 'education', glyph: 'graduation-cap', colour: sys('education'), source: 'APP_IDENTITY', ramp: { top: 0.56, bottom: 0.3 } },
  { id: 'company', file: 'hustle', glyph: 'rocket', colour: sys('company'), source: 'APP_IDENTITY', ramp: { top: 0.6, bottom: 0.3 } },
  { id: 'pet', file: 'pets', glyph: 'paw-print', colour: sys('pet'), source: 'APP_IDENTITY', ramp: { top: 0.44, bottom: 0.2 } },
  // Computer
  { id: 'bitcoin', file: 'crypto', glyph: 'bitcoin', colour: sys('bitcoin'), sat: 0.62, source: 'APP_IDENTITY', ramp: { top: 0.56, bottom: 0.32 } },
  { id: 'realestate', file: 'realestate', glyph: 'house', colour: sys('realestate'), source: 'APP_IDENTITY', ramp: { top: 0.5, bottom: 0.26 } },
  { id: 'onion', file: 'darkweb', glyph: 'globe-lock', colour: BRANDS.onion, sat: 0.05, source: 'graphite with the OnionApp TERM.bg phosphor cast', ramp: { top: 0.36, bottom: 0.13 } },
  { id: 'gaming', file: 'youvideo', glyph: 'tv-minimal-play', colour: BRANDS.video, source: 'creatorBrand.video.action', ramp: { top: 0.48, bottom: 0.26 } },
  { id: 'streaming', file: 'streaming', glyph: 'radio', colour: BRANDS.stream, source: 'creatorBrand.stream.action', ramp: { top: 0.6, bottom: 0.32 } },
  { id: 'travel', file: 'travel', glyph: 'plane', colour: sys('travel'), source: 'APP_IDENTITY', ramp: { top: 0.58, bottom: 0.32 } },
  { id: 'political', file: 'politics', glyph: 'vote', colour: sys('political'), source: 'APP_IDENTITY', ramp: { top: 0.46, bottom: 0.22 } },
  { id: 'statistics', file: 'statistics', glyph: 'chart-no-axes-column-increasing', colour: BRANDS.slate, source: 'uiPalette.slate (neutral)', ramp: { top: 0.5, bottom: 0.24 } },
  { id: 'vehicle', file: 'garage', glyph: 'car', colour: sys('vehicle'), source: 'APP_IDENTITY', ramp: { top: 0.56, bottom: 0.3 } },
  { id: 'luxury', file: 'luxury', glyph: 'crown', colour: sys('luxury'), source: 'APP_IDENTITY', ramp: { top: 0.74, bottom: 0.5 } },
];

// ── Colour maths (HSL, same hue + saturation, two lightnesses) ──────────────

function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function hslToHex({ h, s, l }) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`.toUpperCase();
}

/** The two gradient stops for a row: one hue, one saturation, two lightnesses. */
export function stopsFor(row) {
  const { h, s } = hexToHsl(row.colour);
  const sat = row.sat ?? s;
  const ramp = row.ramp ?? RAMP;
  return {
    hue: Math.round(h),
    saturation: Number(sat.toFixed(3)),
    top: hslToHex({ h, s: sat, l: ramp.top }),
    bottom: hslToHex({ h, s: sat, l: ramp.bottom }),
  };
}

// ── Glyphs ──────────────────────────────────────────────────────────────────

/** The Lucide icon's SVG children (path, circle, rect, line, ...) as markup. */
function readLucideGlyph(name) {
  const code = readFileSync(join(LUCIDE_DIR, `${name}.js`), 'utf8');
  const nodes = [...code.matchAll(/\[\s*"(\w+)",\s*\{([^}]*)\}\s*\]/g)];
  if (nodes.length === 0) throw new Error(`No SVG nodes found for Lucide icon ${name}`);
  return nodes
    .map(([, tag, attrs]) => {
      const pairs = [...attrs.matchAll(/(\w+):\s*"([^"]*)"/g)].filter(([, k]) => k !== 'key');
      return `<${tag} ${pairs.map(([, k, v]) => `${k}="${v}"`).join(' ')}/>`;
    })
    .join('');
}

const strokeAttrs = `fill="none" stroke="${GLYPH}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

/** The glyph's visible box in Lucide units, measured from a 100 px/unit render. */
function measureGlyph(markup, dir) {
  const PX = 100;
  const PAD = 2;
  const span = 24 + PAD * 2;
  const svgFile = join(dir, 'measure.svg');
  const pngFile = join(dir, 'measure.png');
  writeFileSync(
    svgFile,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${span * PX}" height="${span * PX}" viewBox="${-PAD} ${-PAD} ${span} ${span}"><g ${strokeAttrs}>${markup}</g></svg>`,
  );
  execFileSync('rsvg-convert', ['-o', pngFile, svgFile]);
  const box = execFileSync('convert', [pngFile, '-alpha', 'extract', '-threshold', '50%', '-format', '%@', 'info:'])
    .toString()
    .trim();
  const m = box.match(/^(\d+)x(\d+)\+(\d+)\+(\d+)$/);
  if (!m) throw new Error(`Could not measure glyph box: ${box}`);
  const [w, h, x, y] = m.slice(1).map(Number);
  return { x0: x / PX - PAD, y0: y / PX - PAD, x1: (x + w) / PX - PAD, y1: (y + h) / PX - PAD };
}

function buildSvg(row, markup, box) {
  const { top, bottom } = stopsFor(row);
  const w = box.x1 - box.x0;
  const h = box.y1 - box.y0;
  const k = GLYPH_LONGEST_PX / Math.max(w, h);
  const tx = GLYPH_CENTRE.x - ((box.x0 + box.x1) / 2) * k;
  const ty = GLYPH_CENTRE.y - ((box.y0 + box.y1) / 2) * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="0.5"/>
      <feOffset dx="0" dy="0.45" result="blur"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.28"/></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  <rect width="${SIZE}" height="1" fill="#FFFFFF" fill-opacity="${HIGHLIGHT_OPACITY}"/>
  <g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(4)})" filter="url(#shadow)"><g ${strokeAttrs}>${markup}</g></g>
</svg>`;
}

function main(argv) {
  if (argv.includes('--table')) {
    const table = ICONS.map((row) => ({
      id: row.id,
      file: `${row.file}.webp`,
      glyph: row.glyph,
      colour: row.colour,
      source: row.source,
      ...stopsFor(row),
    }));
    process.stdout.write(`${JSON.stringify(table, null, 2)}\n`);
    return;
  }
  const only = argv.filter((a) => !a.startsWith('--'));
  const rows = only.length ? ICONS.filter((r) => only.includes(r.id) || only.includes(r.file)) : ICONS;
  if (rows.length === 0) throw new Error(`No icon matches ${only.join(', ')}`);
  const dir = mkdtempSync(join(tmpdir(), 'app-icons-'));
  let total = 0;
  try {
    for (const row of rows) {
      const markup = readLucideGlyph(row.glyph);
      const box = measureGlyph(markup, dir);
      const svgFile = join(dir, `${row.file}.svg`);
      const pngFile = join(dir, `${row.file}.png`);
      const out = join(OUT_DIR, `${row.file}.webp`);
      writeFileSync(svgFile, buildSvg(row, markup, box));
      execFileSync('rsvg-convert', ['-w', String(SIZE), '-h', String(SIZE), '-o', pngFile, svgFile]);
      execFileSync('convert', [
        pngFile,
        '-alpha', 'off',
        '-type', 'TrueColor',
        '-strip',
        '-define', 'webp:method=6',
        '-quality', '82',
        out,
      ]);
      const bytes = statSync(out).size;
      total += bytes;
      console.log(`${row.file}.webp  ${bytes} B  ${row.glyph}  ${stopsFor(row).top} -> ${stopsFor(row).bottom}`);
    }
    console.log(`Wrote ${rows.length} icons, ${total} bytes`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

main(process.argv.slice(2));
