/**
 * Stage 7D, audit/S3.md §L1: one icon template for every launcher app.
 *
 * Every catalogue app resolves to a generated 256 px WebP tile, the generator's
 * colour table covers the whole catalogue, system apps take their APP_IDENTITY
 * hue, and the two creator platforms point at the right brands again (YouVideo
 * red, Streaming purple; they were reversed).
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

import { APP_CATALOG } from '@/components/launcher/appCatalog';
import { getAppIconAsset } from '@/components/ui/appIconAssets';
import { APP_IDENTITY } from '@/lib/config/appIdentity';
import { accent, creatorBrand } from '@/lib/config/theme';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

interface Row {
  id: string;
  file: string;
  glyph: string;
  colour: string;
  source: string;
  hue: number;
  saturation: number;
  top: string;
  bottom: string;
}

const TABLE: Row[] = JSON.parse(
  execFileSync(process.execPath, ['scripts/generate-app-icons.mjs', '--table'], { cwd: ROOT }).toString(),
);
const row = (id: string) => TABLE.find((r) => r.id === id) as Row;

function hsl(hex: string): { h: number; s: number; l: number } {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: (h + 360) % 360, s, l };
}
const hueGap = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));

/** The `require()` path behind each id in appIconAssets.ts. */
function assetRequires(): Record<string, string> {
  const code = read('components/ui/appIconAssets.ts');
  const out: Record<string, string> = {};
  for (const m of code.matchAll(/^\s*(\w+):\s*require\('@\/(assets\/images\/AppIcons\/[\w-]+\.webp)'\)/gm)) {
    out[m[1]] = m[2];
  }
  return out;
}

/** Width x height of a lossy (VP8) or lossless (VP8L) WebP. */
function webpSize(buf: Buffer): { w: number; h: number } {
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`unexpected WebP chunk ${chunk}`);
}

describe('launcher icons (Stage 7D, one template)', () => {
  it('every catalogue app resolves to an icon file that exists', () => {
    const requires = assetRequires();
    for (const app of APP_CATALOG) {
      expect(`${app.id}:${getAppIconAsset(app.id) !== undefined}`).toBe(`${app.id}:true`);
      const rel = requires[app.id];
      expect(`${app.id}:${rel !== undefined && fs.existsSync(path.join(ROOT, rel))}`).toBe(`${app.id}:true`);
    }
  });

  it('DeepMail has its own tile and no longer leans on a fallback tint', () => {
    expect(assetRequires().mail).toBe('assets/images/AppIcons/mail.webp');
    const mail = APP_CATALOG.find((a) => a.id === 'mail');
    expect(mail?.tint).toBeUndefined();
  });

  it('carries no `paw` alias (the pet app is `pet` everywhere)', () => {
    expect(assetRequires().paw).toBeUndefined();
    expect(getAppIconAsset('paw')).toBeUndefined();
  });

  it('every tile is a 256x256 WebP, and the set stays small', () => {
    let total = 0;
    for (const rel of Object.values(assetRequires())) {
      const buf = fs.readFileSync(path.join(ROOT, rel));
      expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
      expect(`${rel}:${JSON.stringify(webpSize(buf))}`).toBe(`${rel}:${JSON.stringify({ w: 256, h: 256 })}`);
      total += buf.length;
    }
    // The old painted set of 18 was ~71 KB; the template must not cost more.
    expect(total).toBeLessThan(72 * 1024);
  });

  it("the generator's table covers exactly the catalogue, one tile file each", () => {
    expect(TABLE.map((r) => r.id).sort()).toEqual(APP_CATALOG.map((a) => a.id).sort());
    const requires = assetRequires();
    for (const r of TABLE) {
      expect(`${r.id}:${requires[r.id]}`).toBe(`${r.id}:assets/images/AppIcons/${r.file}`);
    }
    expect(new Set(TABLE.map((r) => r.file)).size).toBe(TABLE.length);
  });

  it('each tile is ONE hue family: both stops share the hue, top-left lighter', () => {
    for (const r of TABLE) {
      const top = hsl(r.top);
      const bottom = hsl(r.bottom);
      expect(`${r.id}:light-to-dark=${top.l > bottom.l}`).toBe(`${r.id}:light-to-dark=true`);
      if (r.saturation > 0.02) {
        expect(`${r.id}:${hueGap(top.h, bottom.h) <= 3}`).toBe(`${r.id}:true`);
        expect(`${r.id}:${hueGap(top.h, r.hue) <= 3}`).toBe(`${r.id}:true`);
      }
    }
  });

  it('system apps with a hue take it from APP_IDENTITY', () => {
    for (const [id, identity] of Object.entries(APP_IDENTITY)) {
      if (identity.kind !== 'system' || identity.hue === null) continue;
      const r = row(id);
      expect(`${id}:${r.colour.toUpperCase()}`).toBe(`${id}:${identity.hue.toUpperCase()}`);
      expect(`${id}:${hueGap(r.hue, hsl(identity.hue).h) <= 1}`).toBe(`${id}:true`);
    }
    expect(row('bank').colour.toUpperCase()).toBe(accent.brand.toUpperCase());
  });

  it('null-hue system apps are neutral: Stocks black, Statistics slate', () => {
    expect(row('stocks').saturation).toBe(0);
    expect(hsl(row('stocks').top).l).toBeLessThan(0.25);
    expect(row('statistics').saturation).toBeLessThan(0.3);
  });

  it('YouVideo is red and Streaming is purple (no longer reversed)', () => {
    const video = row('gaming');
    const stream = row('streaming');
    expect(video.colour.toUpperCase()).toBe(creatorBrand.video.action.toUpperCase());
    expect(stream.colour.toUpperCase()).toBe(creatorBrand.stream.action.toUpperCase());
    // Red family: within 15 degrees of 0/360. Purple family: 255-290.
    expect(hueGap(hsl(video.top).h, 0)).toBeLessThanOrEqual(15);
    expect(hueGap(hsl(video.bottom).h, 0)).toBeLessThanOrEqual(15);
    for (const stop of [stream.top, stream.bottom]) {
      const h = hsl(stop).h;
      expect(h >= 255 && h <= 290).toBe(true);
    }
  });

  it('the branded apps keep their brand hues', () => {
    expect(hueGap(row('tinder').hue, hsl('#F43F5E').h)).toBeLessThanOrEqual(2); // Spark rose
    expect(hueGap(row('social').hue, hsl('#EC4899').h)).toBeLessThanOrEqual(2); // Pulse pink
    expect(hueGap(row('mail').hue, hsl('#1A73E8').h)).toBeLessThanOrEqual(2); // DeepMail blue
    expect(row('onion').saturation).toBeLessThan(0.15); // Dark Web graphite
  });

  it("the catalogue's fallback glyph is the tile's glyph", () => {
    // Lucide exports PascalCase names for the kebab-case file names.
    const pascal = (kebab: string) =>
      kebab
        .split('-')
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join('');
    const catalog = read('components/launcher/appCatalog.ts');
    for (const r of TABLE) {
      expect(`${r.id}:${new RegExp(`id: '${r.id}'[^}]*icon: ${pascal(r.glyph)},`).test(catalog)}`).toBe(`${r.id}:true`);
    }
  });
});
