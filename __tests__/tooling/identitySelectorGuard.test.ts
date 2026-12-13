/**
 * Identity selector guard (swarm 3 PERF-1).
 *
 * `useGameSelector((s) => s)` re-renders on every state change, exactly like
 * `useGameState()`, while its name suggests it narrows (CLAUDE.md §4.1). The
 * audit found 16 of them, including two always-mounted Home rows. Each one
 * left must say why with a `// whole-state: <reason>` comment in the five
 * lines above it; new code should select a slice, derive inside the selector
 * with `deepEqual`, or read through `useGameStateGetter`.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SCAN_DIRS = ['app', 'components', 'hooks', 'src'];
const IDENTITY = /useGameSelector\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\1\s*,?\s*\)/;

/**
 * Handed off rather than edited in the swarm 3 pass (owned by another agent).
 * A RATCHET: this list may only shrink.
 */
const HANDED_OFF = new Set<string>([]);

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

const sites = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), [])).flatMap((file) => {
  const rel = path.relative(ROOT, file);
  const src = fs.readFileSync(file, 'utf8');
  const lines = src.split('\n');
  // Scan the whole file, not line by line, so a selector split across lines
  // (`useGameSelector(\n  (s) => s,\n)`) is still caught.
  const found: { rel: string; line: number; reasoned: boolean }[] = [];
  const re = new RegExp(IDENTITY.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    const i = src.slice(0, m.index).split('\n').length - 1;
    found.push({
      rel,
      line: i + 1,
      reasoned: lines.slice(Math.max(0, i - 5), i).some((x) => /whole-state:\s*\S/.test(x)),
    });
  }
  return found;
});

describe('identity selector guard', () => {
  it('the pattern matches the shapes it polices', () => {
    expect(IDENTITY.test('const g = useGameSelector((s) => s);')).toBe(true);
    expect(IDENTITY.test('const g = useGameSelector(s => s) as GameState;')).toBe(true);
    expect(IDENTITY.test('const m = useGameSelector((s) => s.stats);')).toBe(false);
    expect(IDENTITY.test('const g = useGameSelector(\n  (s) => s,\n);')).toBe(true);
  });

  it('every identity selector carries a whole-state reason', () => {
    const offenders = sites.filter((s) => !s.reasoned && !HANDED_OFF.has(s.rel)).map((s) => `${s.rel}:${s.line}`);
    expect(offenders).toEqual([]);
  });

  it('identity selectors only go down', () => {
    // 16 at the audit; 3 after swarm 3 C1 (Work and Profile, reasoned; Market,
    // handed off); 2 once Market selected its slices (swarm 3 cleanup).
    // Pinned to the measured count, like the other ratchets: lower it in the
    // change that removes one.
    expect(sites.length).toBe(2);
  });

  it('the handed-off list only shrinks', () => {
    const stale = [...HANDED_OFF].filter((rel) => !sites.some((s) => s.rel === rel && !s.reasoned));
    expect(stale).toEqual([]);
  });
});
