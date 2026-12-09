/**
 * REL-7: the life-card share hands a PNG to the iOS share sheet, which offers
 * "Save Image" only when the app declares NSPhotoLibraryAddUsageDescription.
 * The key has to exist, and it has to pass the same App Review heuristics
 * preflight §5c applies (no boilerplate, >= 60 chars, a verb of use). The rules
 * are read out of scripts/preflight-check.js so this test cannot drift from the
 * gate it mirrors.
 *
 * Whether iOS actually shows "Save Image" can only be confirmed on a device
 * build (TestFlight); this pins the config half.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '../..');
const preflight = fs.readFileSync(path.join(ROOT, 'scripts/preflight-check.js'), 'utf8');

// eslint-disable-next-line @typescript-eslint/no-require-imports
const loaded = require(path.join(ROOT, 'app.config.js'));
const expoConfig = loaded?.expo ?? loaded?.default?.expo;
const infoPlist: Record<string, unknown> = expoConfig?.ios?.infoPlist ?? {};

function preflightUseVerbs(): RegExp {
  const m = preflight.match(/const USE_VERBS = \/(.+)\/i;/);
  if (!m) throw new Error('USE_VERBS not found in preflight-check.js');
  return new RegExp(m[1], 'i');
}

function preflightBoilerplate(): string[] {
  const block = preflight.match(/const BOILERPLATE = \[([\s\S]*?)\];/);
  if (!block) throw new Error('BOILERPLATE not found in preflight-check.js');
  return Array.from(block[1].matchAll(/'([^']+)'/g), (x) => x[1]);
}

describe('NSPhotoLibraryAddUsageDescription (REL-7)', () => {
  const value = infoPlist.NSPhotoLibraryAddUsageDescription;

  it('is declared under ios.infoPlist, where preflight §5c reads it', () => {
    expect(typeof value).toBe('string');
  });

  it('passes the preflight §5c rules', () => {
    const text = String(value).trim();
    const normalized = text.toLowerCase().replace(/\s+/g, ' ');
    expect(preflightBoilerplate()).not.toContain(normalized);
    expect(text.length).toBeGreaterThanOrEqual(60);
    expect(preflightUseVerbs().test(text)).toBe(true);
    // §5c only warns without an example; hold this string to the stricter bar.
    expect(text).toMatch(/(for example|such as|e\.g\.|instead of|like )/i);
  });

  it('asks for add-only access, never the read key', () => {
    expect(infoPlist.NSPhotoLibraryUsageDescription).toBeUndefined();
  });

  it('every infoPlist purpose string passes the same rules', () => {
    const verbs = preflightUseVerbs();
    const keys = Object.keys(infoPlist).filter((k) => /UsageDescription$/.test(k));
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      const text = String(infoPlist[key]).trim();
      expect({ key, long: text.length >= 60, verb: verbs.test(text) }).toEqual({ key, long: true, verb: true });
    }
  });
});
