/**
 * Reduce Motion guard (swarm 3 A11Y-2).
 *
 * Owner rule: every animation has a Reduce Motion path. The ambient loop guard
 * (`ambientLoopGuard.test.ts`) covers `Animated.loop`; this one covers the rest:
 *
 *  1. No unconditional `animationType="slide"` on a Modal. The repo pattern is
 *     `animationType={reducedMotion ? 'fade' : 'slide'}`.
 *  2. Every file that starts an `Animated.spring` / `Animated.timing` /
 *     `Animated.decay` reads Reduce Motion (`useReducedMotion`, `useAmbientActive`,
 *     the cached store, or a `reduced` prop handed down by a parent that does),
 *     or says why it does not need to with a `motion-exempt: <reason>` comment
 *     (an opacity-only fade, a dev tool).
 *
 * Static on purpose, like the loop guard: the jest RN mock runs no real motion,
 * and most suites mock `useReducedMotion` with a constant.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SCAN_DIRS = ['components', 'app', 'hooks'];

/**
 * Files another agent owns in the swarm 3 pass, handed off rather than edited.
 * A RATCHET: this list may only shrink. Remove an entry when its file is fixed.
 */
const KNOWN_UNGATED_SLIDE = new Set<string>([]);

/** Developer tools players never open; named here rather than exempted by a comment. */
const DEV_TOOL_FILES = new Set<string>([
  'components/DevToolsModal.tsx',
  'components/debug/AIDebugMenu.tsx',
  'components/dev/LogViewer.tsx',
]);

const READS_MOTION =
  /useReducedMotion|useAmbientActive|isReduceMotionCached|reduceMotionChannel|\breduced\b|\breducedMotion\b/;
const EXEMPT = /motion-exempt:\s*\S/;
const STARTS_MOTION = /Animated\.(spring|timing|decay)\(/;
// Also the braced forms `animationType={'slide'}` / `{"slide"}` / {`slide`}.
const LITERAL_SLIDE = /animationType=\{?\s*["'`]slide["'`]\s*\}?/;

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

/** Source without block and line comments, so a doc comment cannot satisfy the scan. */
function code(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const files = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), [])).map((file) => {
  const src = fs.readFileSync(file, 'utf8');
  return { rel: path.relative(ROOT, file), src, code: code(src) };
});

describe('reduce motion guard', () => {
  it('finds the animations it is meant to police', () => {
    expect(files.filter((f) => STARTS_MOTION.test(f.code)).length).toBeGreaterThan(30);
  });

  it('the slide pattern catches every spelling', () => {
    for (const src of [`animationType="slide"`, `animationType={'slide'}`, `animationType={"slide"}`, 'animationType={`slide`}']) {
      expect(LITERAL_SLIDE.test(src)).toBe(true);
    }
    expect(LITERAL_SLIDE.test(`animationType={reducedMotion ? 'fade' : 'slide'}`)).toBe(false);
  });

  it('no Modal slides unconditionally', () => {
    const offenders = files
      // No exemption here: `motion-exempt:` is for opacity-only fades, and a
      // comment elsewhere in the file must not let an ungated slide through.
      .filter((f) => LITERAL_SLIDE.test(f.code) && !KNOWN_UNGATED_SLIDE.has(f.rel) && !DEV_TOOL_FILES.has(f.rel))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('every animated file reads Reduce Motion or says why not', () => {
    const offenders = files
      .filter((f) => STARTS_MOTION.test(f.code) && !READS_MOTION.test(f.code) && !EXEMPT.test(f.src))
      .map((f) => f.rel);
    expect(offenders).toEqual([]);
  });

  it('the handed-off list only shrinks', () => {
    // An entry whose file no longer slides unconditionally must be removed.
    const stale = [...KNOWN_UNGATED_SLIDE].filter((rel) => {
      const f = files.find((x) => x.rel === rel);
      return !f || !LITERAL_SLIDE.test(f.code);
    });
    expect(stale).toEqual([]);
    expect(KNOWN_UNGATED_SLIDE.size).toBeLessThanOrEqual(0);
  });

  it('exemptions stay rare', () => {
    const exempt = files.filter((f) => EXEMPT.test(f.src)).map((f) => f.rel);
    expect(exempt.length).toBeLessThanOrEqual(8);
  });
});
