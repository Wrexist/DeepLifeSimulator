/**
 * Swarm 3 A11Y-4 / A11Y-5: coloured TEXT uses the text tokens.
 *
 * `accent.danger` / `accent.info` / `accent.brand` / `accent.purple` are icon
 * and fill colours: as small text they measure 3.3-4.4:1 on the card fills.
 * The theme ships `dangerText` / `brandText` / `premiumText` for text, and
 * `accent.fill` is the only fill white text passes on.
 *
 * Two halves: the token pairs the fixes rely on really do pass AA (computed),
 * and the source does not drift back (static, ratcheted).
 */
import fs from 'fs';
import path from 'path';
import { accent, colors } from '@/lib/config/theme';
import { elevation } from '@/lib/config/depth';

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}
function parseColor(c: string): { rgb: [number, number, number]; a: number } {
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const [r, g, b, a = '1'] = m[1].split(',').map((x) => x.trim());
    return { rgb: [Number(r), Number(g), Number(b)], a: Number(a) };
  }
  return { rgb: hexToRgb(c), a: 1 };
}
function over(top: string, bottom: [number, number, number]): [number, number, number] {
  const { rgb, a } = parseColor(top);
  return rgb.map((v, i) => v * a + bottom[i] * (1 - a)) as [number, number, number];
}
function lum([r, g, b]: [number, number, number]): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(fg: [number, number, number], bg: [number, number, number]): number {
  const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
  return (a + 0.05) / (b + 0.05);
}

const E1 = hexToRgb(elevation.e1.fill as string);
const E2 = hexToRgb(elevation.e2.fill as string);
const WHITE: [number, number, number] = [255, 255, 255];

describe('text token contrast (computed)', () => {
  it.each([
    ['dangerText', accent.dangerText],
    ['brandText', accent.brandText],
    ['premiumText', accent.premiumText],
  ])('%s passes 4.5:1 on e1 and e2', (_name, token) => {
    expect(ratio(hexToRgb(token), E1)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(hexToRgb(token), E2)).toBeGreaterThanOrEqual(4.5);
  });

  it('brandText passes on a tonal (accent.tint) button over e1', () => {
    expect(ratio(hexToRgb(accent.brandText), over(accent.tint, E1))).toBeGreaterThanOrEqual(4.5);
  });

  it('white passes on accent.fill and fails on the mid-tone fills it replaced', () => {
    expect(ratio(WHITE, hexToRgb(accent.fill))).toBeGreaterThanOrEqual(4.5);
    for (const fill of [accent.info, accent.success, accent.warning]) {
      expect(ratio(WHITE, hexToRgb(fill))).toBeLessThan(4.5);
    }
    // The dark theme's text colour on the old portrait button, for the record.
    expect(ratio(hexToRgb(colors.dark.text), hexToRgb(accent.info))).toBeLessThan(4.5);
  });
});

const ROOT = path.resolve(__dirname, '..', '..');
function walk(dir: string, out: string[]): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}
const sources = ['app', 'components']
  .flatMap((d) => walk(path.join(ROOT, d), []))
  .map((f) => ({ rel: path.relative(ROOT, f), lines: fs.readFileSync(f, 'utf8').split('\n') }));

const BASE = /color: *accent\.(danger|info|brand|purple)\b(?![A-Za-z])/;

describe('text token usage (static)', () => {
  it('no inline <Text> style is coloured with a base accent token', () => {
    const offenders = sources.flatMap((s) =>
      s.lines
        .map((l, i) => ({ l, i }))
        .filter(({ l }) => /<Text\b/.test(l) && BASE.test(l))
        .map(({ i }) => `${s.rel}:${i + 1}`),
    );
    expect(offenders).toEqual([]);
  });

  it('style-level base-token colours only go down (icon tables and dev tools remain)', () => {
    // Ratchet. 35 after swarm 3 C1: the remainder are icon-colour tables
    // (StatisticsApp, Journal, breakdown drains), glow colours and dev tools.
    // A new text style must use dangerText / brandText / premiumText instead.
    const count = sources.reduce(
      (n, s) => n + s.lines.filter((l) => /^\s*color: *accent\.(danger|info|brand|purple),/.test(l) || / color: *accent\.(danger|info|brand|purple),/.test(l)).length,
      0,
    );
    expect(count).toBeLessThanOrEqual(35);
  });
});
