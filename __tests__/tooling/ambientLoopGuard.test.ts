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
const LOOP = 'Animated.loop(';
const EXEMPT = /ambient-exempt:\s*\S/;
/** How many lines above a loop an exemption comment may sit. */
const EXEMPT_WINDOW = 3;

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

function isCommentLine(line: string): boolean {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}

interface LoopSite { file: string; line: number; exempt: boolean }

function scan(): { sites: LoopSite[]; gatedFiles: Set<string> } {
  const sites: LoopSite[] = [];
  const gatedFiles = new Set<string>();
  const files = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), []));
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (!src.includes(LOOP)) continue;
    const rel = path.relative(ROOT, file);
    if (/import\s*\{[^}]*\buseAmbientActive\b[^}]*\}\s*from\s*['"]@\/hooks\/useAmbientActive['"]/.test(src)) {
      gatedFiles.add(rel);
    }
    const lines = src.split('\n');
    lines.forEach((text, i) => {
      if (!text.includes(LOOP) || isCommentLine(text)) return;
      const window = lines.slice(Math.max(0, i - EXEMPT_WINDOW), i + 1).join('\n');
      sites.push({ file: rel, line: i + 1, exempt: EXEMPT.test(window) });
    });
  }
  return { sites, gatedFiles };
}

describe('ambient loop guard', () => {
  const { sites, gatedFiles } = scan();

  it('finds the loops it is meant to police', () => {
    // A scan that silently matches nothing would pass forever.
    expect(sites.length).toBeGreaterThan(10);
  });

  it('every Animated.loop is gated on useAmbientActive or marked ambient-exempt', () => {
    const offenders = sites
      .filter((s) => !gatedFiles.has(s.file) && !s.exempt)
      .map((s) => `${s.file}:${s.line}`);
    expect(offenders).toEqual([]);
  });

  it('exemptions stay rare and deliberate', () => {
    // Raising this needs a reason in the comment AND a look at whether the loop
    // really is load-bearing feedback rather than decoration.
    const exempt = sites.filter((s) => s.exempt).map((s) => `${s.file}:${s.line}`);
    expect(exempt.length).toBeLessThanOrEqual(4);
  });
});
