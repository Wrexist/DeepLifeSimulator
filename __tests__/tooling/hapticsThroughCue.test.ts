/**
 * Every haptic and sound goes through `cue()` (Immersive 2, IM1-03).
 *
 * The cue map (`cues` in lib/config/motion.ts, run by utils/cue.ts) is the one
 * place a haptic or sound is paired with an event. A direct `haptic.light()`,
 * `Haptics.impactAsync(...)`, `useFeedback().haptic('x')`, `buttonPress()` or
 * `playSound('x')` skips the de-dupe window, the money thresholds and the
 * "routine taps are silent" rule, which is how Next Week came to buzz three
 * times and click twice per tap.
 *
 * Static, like the other tooling guards. The device modules themselves
 * (utils/haptics.ts, utils/soundManager.ts) and the runner (utils/cue.ts) are
 * the only places allowed to call them; `utils/feedbackSystem.ts` defines
 * `buttonPress()` as the silent `press` cue.
 *
 * A RATCHET: `KNOWN_DIRECT` may only shrink. Measured 13 Dec 2026 at 1 (down
 * from about 300 direct calls across 77 files).
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SCAN_DIRS = ['app', 'components', 'contexts', 'hooks', 'lib', 'services', 'src', 'utils'];

const ALLOWED = new Set<string>([
  'utils/haptics.ts',
  'utils/soundManager.ts',
  'utils/cue.ts',
  'utils/feedbackSystem.ts',
]);

/**
 * Files still calling a haptic directly, with their count. Owned by another
 * agent in the Immersive 2 Stage A pass and handed off rather than edited.
 * Remove an entry (or lower its count) when the file is fixed; never add one.
 */
const KNOWN_DIRECT: Record<string, number> = {};

const DIRECT_CALL = [
  /\bhaptic\.(light|medium|heavy|success|warning|error|selection)\s*\(/g,
  /\bhaptic\[[^\]]+\]\s*\(/g,
  /\bHaptics\.[A-Za-z]+Async\s*\(/g,
  /\bhaptic\(\s*['"`]/g,
  /\bbuttonPress\s*\(\s*\)/g,
  /\bplaySound\s*\(/g,
  /\bsoundManager\.play[A-Za-z]*\s*\(/g,
];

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

/** Source without comments, so a doc comment naming a call cannot count. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function measure(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), []))) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (ALLOWED.has(rel)) continue;
    const src = code(fs.readFileSync(file, 'utf8'));
    const n = DIRECT_CALL.reduce((sum, re) => sum + (src.match(re)?.length ?? 0), 0);
    if (n > 0) counts[rel] = n;
  }
  return counts;
}

describe('haptics and sounds go through cue()', () => {
  const measured = measure();

  it('no file outside the known list calls a haptic or sound directly', () => {
    const unexpected = Object.keys(measured).filter((f) => !(f in KNOWN_DIRECT));
    expect(unexpected).toEqual([]);
  });

  it('known files only go down (the ratchet)', () => {
    for (const [file, ceiling] of Object.entries(KNOWN_DIRECT)) {
      expect({ file, count: measured[file] ?? 0 }).toEqual({ file, count: expect.any(Number) });
      expect(measured[file] ?? 0).toBeLessThanOrEqual(ceiling);
    }
  });

  it('the pinned total matches the measurement (lower the pin when you earn it)', () => {
    const total = Object.values(measured).reduce((a, b) => a + b, 0);
    const pinned = Object.values(KNOWN_DIRECT).reduce((a, b) => a + b, 0);
    expect(total).toBe(pinned);
  });

  it('the scan sees a direct call when one exists (the guard is not blind)', () => {
    const sample = "onPress={() => { haptic.light(); buttonPress(); playSound('x'); }}";
    const n = DIRECT_CALL.reduce((sum, re) => sum + (code(sample).match(re)?.length ?? 0), 0);
    expect(n).toBe(3);
  });
});
