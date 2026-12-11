/**
 * The Primitive Gallery (Stage 4 dev screen) must be unreachable in a
 * production build.
 *
 * The chain that guarantees it, each link pinned here:
 *   1. `components/dev/PrimitiveGallery` is imported by `DevToolsModal` and by
 *      nothing else in the app (no screen, no route, no provider).
 *   2. `DevToolsModal` is reached only through `SettingsModal`'s conditional
 *      `DEV_TOOLS_ENABLED ? require('./DevToolsModal')` (pinned in
 *      `devToolsNotInProduction.test.ts`), so Metro drops the whole graph,
 *      the gallery included, when `__DEV__` is false and the flag is unset.
 *   3. Nothing under `app/` names it: expo-router turns every file there into
 *      a route that ships to players (CLAUDE.md §5).
 *   4. The gallery repeats the gate itself (`primitiveGalleryEnabled`), so a
 *      future import that slipped past 1-3 still renders nothing.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const SOURCE_DIRS = ['app', 'components', 'contexts', 'hooks', 'lib', 'services', 'src', 'utils'];

function walk(dir: string, out: string[]): void {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.(test|spec)\./.test(name)) out.push(full);
  }
}

function sourceFiles(): string[] {
  const out: string[] = [];
  SOURCE_DIRS.forEach((d) => walk(path.join(ROOT, d), out));
  return out.map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
}

/** Files that import or require a module whose path ends in `/<name>`. */
function importersOf(name: string): string[] {
  const re = new RegExp(`(?:from\\s+|require\\(\\s*|import\\(\\s*)['"][^'"]*/${name}['"]`);
  return sourceFiles().filter((f) => re.test(read(f)));
}

describe('the Primitive Gallery is only reachable from dev tools', () => {
  it('only DevToolsModal imports it', () => {
    expect(importersOf('PrimitiveGallery')).toEqual(['components/DevToolsModal.tsx']);
  });

  it('DevToolsModal is only reached through SettingsModal (whose require is dev-gated)', () => {
    expect(importersOf('DevToolsModal')).toEqual(['components/SettingsModal.tsx']);
    expect(read('components/SettingsModal.tsx')).toMatch(
      /const DEV_TOOLS_ENABLED\s*=\s*\n?\s*__DEV__ \|\| process\.env\.EXPO_PUBLIC_ENABLE_DEVTOOLS === 'true';/,
    );
    expect(read('components/SettingsModal.tsx')).toMatch(
      /DEV_TOOLS_ENABLED \? require\('\.\/DevToolsModal'\)\.default : null/,
    );
  });

  it('no file under app/ (every one is a shipped route) names it', () => {
    const offenders = sourceFiles()
      .filter((f) => f.startsWith('app/'))
      .filter((f) => /PrimitiveGallery|components\/dev\//.test(read(f)));
    expect(offenders).toEqual([]);
  });

  it('the gallery repeats the gate and returns null without it', () => {
    const src = read('components/dev/PrimitiveGallery.tsx');
    expect(src).toMatch(/dev: boolean = __DEV__/);
    expect(src).toMatch(/flag: string \| undefined = process\.env\.EXPO_PUBLIC_ENABLE_DEVTOOLS/);
    expect(src).toMatch(/return dev \|\| flag === 'true';/);
    expect(src).toMatch(/if \(!primitiveGalleryEnabled\(\)\) return null;/);
  });
});
