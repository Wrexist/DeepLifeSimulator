/**
 * Builds assets/images/AppIcons/luxury.webp, the Luxury app's launcher tile.
 *
 *   node scripts/generate-luxury-icon.mjs
 *
 * Luxury was the one launcher app with no painted icon (VIS2-20) and drew a
 * flat fallback tint instead. This tile matches its siblings in AppIcons/:
 * 256x256 RGB WebP, full bleed (the launcher clips the corners), a diagonal
 * gradient from the top-left corner to the bottom-right, and a white glyph
 * at ~55% of the tile with a soft drop shadow.
 *
 * The glyph is Lucide's `Crown`, read from the installed lucide-react-native
 * package rather than copied here, so the tile uses the same icon the
 * launcher shows elsewhere. No network, no generated art: rsvg-convert
 * rasterises the SVG and ImageMagick encodes the WebP.
 *
 * Colours: a bright three-stop gold (yellow-400 -> yellow-500 -> yellow-600)
 * in the siblings' saturated family. It stays in the yellow hues on purpose:
 * pets.webp is orange and crypto.webp runs yellow into orange, so an amber
 * ramp read as a third copy of them. Style match with the set wins over a 4.5:1
 * glyph contrast here, as it does for pets and crypto.
 *
 * Glyph size and centre are MEASURED from the siblings, not guessed: the
 * white-pixel bounding box (all channels > 235) of bank, pets, education,
 * statistics, stocks, realestate and spark has a median longest side of 133px
 * and a median centre of (127.5, 125). GLYPH_LONGEST_PX / GLYPH_CENTRE below
 * are those numbers; the crown's own box (stroke included) is computed from
 * its Lucide extent.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'assets/images/AppIcons/luxury.webp');
const LUCIDE_CROWN = resolve(ROOT, 'node_modules/lucide-react-native/dist/esm/icons/crown.js');

const SIZE = 256;
const GRADIENT = [
  ['0', '#FACC15'], // yellow-400, top-left
  ['0.5', '#EAB308'], // yellow-500
  ['1', '#CA8A04'], // yellow-600, bottom-right
];
const GLYPH = '#FAFAFA'; // the siblings' glyphs are off-white, not pure white
const GLYPH_LONGEST_PX = 133; // median longest side of the siblings' glyphs
const GLYPH_CENTRE = { x: 127.5, y: 125 }; // median centre of the siblings' glyphs
// Crown's box in Lucide units as the same >235 threshold sees it: the path
// spans x 2..22 / y 3.27..21 plus most of the 2-unit stroke (its outer
// anti-aliased third falls below the threshold, as it does for the siblings).
const CROWN_BOX = { x0: 1.33, x1: 22.67, y0: 2.6, y1: 21.67 };

/** Every `d:` path string in the Lucide icon module, in order. */
function readLucidePaths(file) {
  const src = readFileSync(file, 'utf8');
  const paths = [...src.matchAll(/d:\s*"([^"]+)"/g)].map((m) => m[1]);
  if (paths.length === 0) throw new Error(`No path data found in ${file}`);
  return paths;
}

function buildSvg(paths) {
  const w = CROWN_BOX.x1 - CROWN_BOX.x0;
  const h = CROWN_BOX.y1 - CROWN_BOX.y0;
  const scale = GLYPH_LONGEST_PX / Math.max(w, h);
  const tx = GLYPH_CENTRE.x - ((CROWN_BOX.x0 + CROWN_BOX.x1) / 2) * scale;
  const ty = GLYPH_CENTRE.y - ((CROWN_BOX.y0 + CROWN_BOX.y1) / 2) * scale;
  const shapes = paths
    .map(
      (d) =>
        `<path d="${d}" fill="${GLYPH}" stroke="${GLYPH}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      ${GRADIENT.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}
    </linearGradient>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="0.5"/>
      <feOffset dx="0" dy="0.45" result="blur"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.28"/></feComponentTransfer>
      <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  <g transform="translate(${tx} ${ty}) scale(${scale})" filter="url(#shadow)">${shapes}</g>
</svg>`;
}

const dir = mkdtempSync(join(tmpdir(), 'luxury-icon-'));
try {
  const svgFile = join(dir, 'luxury.svg');
  const pngFile = join(dir, 'luxury.png');
  writeFileSync(svgFile, buildSvg(readLucidePaths(LUCIDE_CROWN)));
  execFileSync('rsvg-convert', ['-w', String(SIZE), '-h', String(SIZE), '-o', pngFile, svgFile]);
  execFileSync('convert', [
    pngFile,
    '-alpha', 'off',
    '-type', 'TrueColor',
    '-strip',
    '-define', 'webp:method=6',
    '-quality', '82',
    OUT,
  ]);
  console.log(`Wrote ${OUT} (${statSync(OUT).size} bytes)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
