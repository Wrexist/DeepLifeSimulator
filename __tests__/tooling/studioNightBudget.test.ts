/**
 * The studio-night budget checks (scripts/lib/studioNightBudget.js) on tiny
 * hand-built WebP headers in a temp folder: the header parser, the class
 * match, the per-file byte budgets, mask registration, and the family
 * ceiling. The render test runs the same function on the shipped folder.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  STUDIO_NIGHT_BUDGET_KB,
  classFor,
  evaluateStudioNight,
  webpSize,
} from '../../scripts/lib/studioNightBudget';

const CLASSES = {
  scene: { width: 720, height: 540, maxBytes: 28 * 1024, maskMaxBytes: 2 * 1024 },
  hero: { width: 512, height: 512, maxBytes: 30 * 1024, maskMaxBytes: 2 * 1024 },
};

/** A VP8X WebP header for w x h, padded to `bytes`. */
function vp8x(w: number, h: number, bytes = 64): Buffer {
  const buf = Buffer.alloc(Math.max(bytes, 30));
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8X', 12, 'ascii');
  buf.writeUInt32LE(10, 16);
  buf.writeUIntLE(w - 1, 24, 3);
  buf.writeUIntLE(h - 1, 27, 3);
  return buf;
}
/** A VP8L (lossless) header. */
function vp8l(w: number, h: number): Buffer {
  const buf = Buffer.alloc(40);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8L', 12, 'ascii');
  buf.writeUInt32LE(((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14), 21);
  return buf;
}
/** A VP8 (lossy) header. */
function vp8(w: number, h: number): Buffer {
  const buf = Buffer.alloc(40);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8 ', 12, 'ascii');
  buf.writeUInt16LE(w, 26);
  buf.writeUInt16LE(h, 28);
  return buf;
}

let dir: string;
function put(name: string, buf: Buffer) {
  fs.writeFileSync(path.join(dir, name), buf);
}
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sn-budget-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('webpSize', () => {
  it('reads all three WebP header forms', () => {
    expect(webpSize(vp8x(720, 540))).toEqual({ width: 720, height: 540 });
    expect(webpSize(vp8l(512, 512))).toEqual({ width: 512, height: 512 });
    expect(webpSize(vp8(384, 384))).toEqual({ width: 384, height: 384 });
  });
  it('refuses a non-WebP', () => {
    const png = Buffer.alloc(40);
    png.write('\x89PNG', 0, 'binary');
    expect(webpSize(png)).toBeNull();
  });
});

describe('classFor', () => {
  it('matches exact dimensions only', () => {
    expect(classFor({ width: 720, height: 540 }, CLASSES)).toBe('scene');
    expect(classFor({ width: 512, height: 512 }, CLASSES)).toBe('hero');
    expect(classFor({ width: 1024, height: 1024 }, CLASSES)).toBeNull();
  });

  it('prefers the declared class when two classes share a pixel size', () => {
    const twins = { ...CLASSES, 'hero-r': { ...CLASSES.hero, maxBytes: 50 * 1024 } };
    expect(classFor({ width: 512, height: 512 }, twins)).toBe('hero');
    expect(classFor({ width: 512, height: 512 }, twins, 'hero-r')).toBe('hero-r');
    // A declared class whose size does not match is ignored.
    expect(classFor({ width: 720, height: 540 }, twins, 'hero-r')).toBe('scene');
  });
});

describe('evaluateStudioNight', () => {
  it('passes a base and its mask inside their budgets', () => {
    put('room.webp', vp8x(720, 540, 20 * 1024));
    put('room.mask.window.webp', vp8x(720, 540, 1024));
    const r = evaluateStudioNight(dir, ['room.webp', 'room.mask.window.webp'], CLASSES);
    expect(r.violations).toEqual([]);
    expect(r.totalBytes).toBe(21 * 1024);
  });

  it('flags a base over its class budget', () => {
    put('keys.webp', vp8x(512, 512, 31 * 1024));
    expect(evaluateStudioNight(dir, ['keys.webp'], CLASSES).violations[0]).toMatch(/keys\.webp: 31\.0 KB > 30 KB hero budget/);
  });

  it('flags a master shipped at the wrong size', () => {
    put('big.webp', vp8x(1024, 1024, 10 * 1024));
    expect(evaluateStudioNight(dir, ['big.webp'], CLASSES).violations[0]).toMatch(/1024x1024 is not a size class/);
  });

  it('flags a mask over budget, off its base canvas, or with no base', () => {
    put('room.webp', vp8x(720, 540, 1024));
    put('room.mask.lamp.webp', vp8x(720, 540, 3 * 1024));
    put('room.mask.window.webp', vp8x(512, 512, 1024));
    put('ghost.mask.window.webp', vp8x(720, 540, 1024));
    const v = evaluateStudioNight(
      dir,
      ['room.webp', 'room.mask.lamp.webp', 'room.mask.window.webp', 'ghost.mask.window.webp'],
      CLASSES,
    ).violations;
    expect(v).toEqual([
      expect.stringMatching(/room\.mask\.lamp\.webp: 3\.0 KB > 2 KB mask budget/),
      expect.stringMatching(/room\.mask\.window\.webp: 512x512, base is 720x540/),
      expect.stringMatching(/ghost\.mask\.window\.webp: no base/),
    ]);
  });

  it('judges a file by its declared class', () => {
    const twins = { ...CLASSES, 'hero-r': { ...CLASSES.hero, maxBytes: 50 * 1024 } };
    put('bicycle.webp', vp8x(512, 512, 48 * 1024));
    expect(evaluateStudioNight(dir, ['bicycle.webp'], twins).violations[0]).toMatch(/30 KB hero budget/);
    expect(evaluateStudioNight(dir, ['bicycle.webp'], twins, { bicycle: 'hero-r' }).violations).toEqual([]);
  });

  it('flags a non-WebP file', () => {
    put('old.webp', Buffer.from('not an image at all, just text padding here'));
    expect(evaluateStudioNight(dir, ['old.webp'], CLASSES).violations[0]).toMatch(/not a WebP/);
  });

  it('flags the family past the planned ceiling', () => {
    // Classes with roomy per-file budgets, so only the total can trip.
    const roomy = { scene: { ...CLASSES.scene, maxBytes: (STUDIO_NIGHT_BUDGET_KB + 2) * 1024 } };
    put('huge.webp', vp8x(720, 540, (STUDIO_NIGHT_BUDGET_KB + 1) * 1024));
    const r = evaluateStudioNight(dir, ['huge.webp'], roomy);
    expect(r.violations).toEqual([expect.stringMatching(new RegExp(`family total .* > ${STUDIO_NIGHT_BUDGET_KB} KB ceiling`))]);
  });
});
