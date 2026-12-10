/**
 * Ambient loop guard (Stage 1, S1B).
 *
 * Every `Animated.loop(` in components/, app/ and hooks/ must either live in a
 * file that gates its loops on `useAmbientActive()` (focused screen, foreground
 * app, Reduce Motion off) or carry an `// ambient-exempt: <reason>` comment on
 * the loop, for load-bearing feedback such as a busy spinner. Before this guard
 * 22 of 24 looping files kept animating behind other tabs and in background.
 *
 * Static on purpose: the jest RN mock never runs a real loop, so a runtime test
 * cannot see a loop that keeps going off-screen.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SCAN_DIRS = ['components', 'app', 'hooks'];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { analyzeLoops } = require('../../scripts/lib/ambientLoops') as {
  analyzeLoops: (src: string) => { line: number; gated: boolean; exempt: boolean }[];
};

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

interface LoopSite { file: string; line: number; gated: boolean; exempt: boolean }

function scan(): LoopSite[] {
  const files = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), []));
  return files.flatMap((file) =>
    analyzeLoops(fs.readFileSync(file, 'utf8')).map((s) => ({ file: path.relative(ROOT, file), ...s }))
  );
}

describe('ambient loop guard', () => {
  const sites = scan();

  it('finds the loops it is meant to police', () => {
    // A scan that silently matches nothing would pass forever.
    expect(sites.length).toBeGreaterThan(10);
  });

  it('every Animated.loop is gated in its own effect or marked ambient-exempt', () => {
    // Per LOOP, not per file (Codex review, PR #291): importing the hook for one
    // loop used to wave every other loop in the same file through.
    const offenders = sites
      .filter((s) => !s.gated && !s.exempt)
      .map((s) => `${s.file}:${s.line}`);
    expect(offenders).toEqual([]);
  });

  it('exemptions stay rare and deliberate', () => {
    // Raising this needs a reason in the comment AND a look at whether the loop
    // really is load-bearing feedback rather than decoration.
    const exempt = sites.filter((s) => s.exempt && !s.gated).map((s) => `${s.file}:${s.line}`);
    expect(exempt.length).toBeLessThanOrEqual(4);
  });
});

describe('per-loop analysis catches what the file-level check missed', () => {
  const gatedLoop = `
    const ambient = useAmbientActive();
    useEffect(() => {
      if (!ambient) return;
      const a = Animated.loop(Animated.timing(v, { toValue: 1 }));
      a.start();
      return () => a.stop();
    }, [ambient]);`;

  it('accepts a loop whose effect reads the gate', () => {
    expect(analyzeLoops(gatedLoop)).toEqual([{ line: 5, gated: true, exempt: false }]);
  });

  it('flags a second, ungated loop in a file that already gates one', () => {
    const src = `${gatedLoop}
    useEffect(() => {
      const b = Animated.loop(Animated.timing(w, { toValue: 1 }));
      b.start();
    }, []);`;
    const sites = analyzeLoops(src);
    expect(sites).toHaveLength(2);
    expect(sites[1]).toMatchObject({ gated: false, exempt: false });
  });

  it('follows derived names and refs', () => {
    const src = `
    const ambient = useAmbientActive();
    const animate = alive && ambient;
    const ref = useRef(animate);
    useEffect(() => {
      if (!ref.current) return;
      Animated.loop(Animated.timing(v, { toValue: 1 })).start();
    }, [pulse]);`;
    expect(analyzeLoops(src)[0].gated).toBe(true);
  });

  it('honours an exemption and ignores loops in comments', () => {
    const src = `
    // Animated.loop( in a comment is not a loop
    useEffect(() => {
      // ambient-exempt: busy spinner while the week resolves
      Animated.loop(Animated.timing(v, { toValue: 1 })).start();
    }, []);`;
    expect(analyzeLoops(src)).toEqual([{ line: 5, gated: false, exempt: true }]);
  });
});
