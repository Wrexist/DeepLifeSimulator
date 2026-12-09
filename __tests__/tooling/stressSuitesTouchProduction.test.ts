/**
 * EVERY STRESS SUITE MUST RUN PRODUCTION CODE (swarm pass 2, STAB-6).
 *
 * Seven files in `__tests__/stress/` (aging, career, company, economy, health,
 * integration, relationships: 106 tests) imported nothing but the `GameState`
 * type, `createTestGameState` and the stress helpers. They wrote a value and
 * asserted the value they had written, or asserted `Math.max(0, 100 + n * -5)`.
 * Their names read as coverage of death, decay and the economy over decades,
 * and they could not fail when any of those systems changed.
 *
 * The rule this pins: a stress suite must make at least one VALUE import of a
 * module outside `__tests__/` (an `import type`, or a binding used only in type
 * positions, erases at compile time and runs nothing). Helpers under
 * `__tests__/` do not count, even when they reach production themselves: that
 * is exactly how the hollow suites looked busy.
 *
 * A suite that checks source text instead of running it (a static scanner that
 * reads production files with `fs`) has no production import by design. Those
 * go in STATIC_SCANNERS with the reason.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const ROOT = path.resolve(__dirname, '..', '..');
const STRESS_DIR = path.join(ROOT, '__tests__', 'stress');

/** Suites that read production source as text rather than importing it. */
const STATIC_SCANNERS: Record<string, string> = {};

/** Repo-relative path a spec points at, or null for a package import. */
function resolveSpec(spec: string, fromAbs: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith('./') || spec.startsWith('../')) base = path.resolve(path.dirname(fromAbs), spec);
  else return null;
  return path.relative(ROOT, base).split(path.sep).join('/');
}

function isProductionPath(rel: string | null): boolean {
  if (!rel || rel.startsWith('..')) return false;
  return !rel.startsWith('__tests__/') && !rel.startsWith('node_modules/');
}

function insideTypeNode(node: ts.Node): boolean {
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    if (ts.isTypeNode(p)) return true;
    if (ts.isImportDeclaration(p)) return true;
  }
  return false;
}

/**
 * The production modules a test file imports AND uses as a value. Exported for
 * the self-test below; `fileAbs` only anchors relative specs.
 */
export function productionValueImports(source: string, fileAbs: string): string[] {
  const sf = ts.createSourceFile(fileAbs, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bindingToModule = new Map<string, string>();
  const used = new Set<string>();

  const noteCall = (spec: string) => {
    const rel = resolveSpec(spec, fileAbs);
    if (isProductionPath(rel)) used.add(rel as string);
  };

  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
    const rel = resolveSpec(stmt.moduleSpecifier.text, fileAbs);
    if (!isProductionPath(rel)) continue;
    const clause = stmt.importClause;
    // `import '@/x'` runs the module for its side effects.
    if (!clause) { used.add(rel as string); continue; }
    if (clause.isTypeOnly) continue;
    if (clause.name) bindingToModule.set(clause.name.text, rel as string);
    const nb = clause.namedBindings;
    if (nb && ts.isNamespaceImport(nb)) bindingToModule.set(nb.name.text, rel as string);
    if (nb && ts.isNamedImports(nb)) {
      for (const el of nb.elements) if (!el.isTypeOnly) bindingToModule.set(el.name.text, rel as string);
    }
  }

  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node) && bindingToModule.has(node.text) && !insideTypeNode(node)) {
      used.add(bindingToModule.get(node.text) as string);
    }
    // require('@/x'), jest.requireActual('@/x'), import('@/x')
    if (ts.isCallExpression(node) && node.arguments.length > 0 && ts.isStringLiteral(node.arguments[0])) {
      const callee = node.expression;
      const name = callee.kind === ts.SyntaxKind.ImportKeyword
        ? 'import'
        : ts.isIdentifier(callee)
          ? callee.text
          : ts.isPropertyAccessExpression(callee)
            ? callee.name.text
            : '';
      if (name === 'require' || name === 'requireActual' || name === 'import') noteCall(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return [...used].sort();
}

function stressSuites(): string[] {
  return fs.readdirSync(STRESS_DIR)
    .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.d.ts'))
    .filter((f) => fs.statSync(path.join(STRESS_DIR, f)).isFile())
    .sort();
}

describe('stress suites run production code (STAB-6)', () => {
  it('the analyser tells a hollow suite from a real one', () => {
    const at = path.join(STRESS_DIR, 'fixture.stress.test.ts');
    const hollow = [
      "import { GameState } from '@/contexts/GameContext';",
      "import type { Company } from '@/contexts/game/types';",
      "import { advanceWeeks } from './helpers/timeHelpers';",
      'const s: GameState = createTestGameState(); const c: Company[] = [];',
      'advanceWeeks(s, 10); expect(s).toBeTruthy();',
    ].join('\n');
    expect(productionValueImports(hollow, at)).toEqual([]);

    const real = [
      "import { GameState } from '@/contexts/GameContext';",
      "import { runWeeks } from '../../lib/sim/whatever';",
      'const s: GameState = createTestGameState(); runWeeks(s, 5);',
    ].join('\n');
    expect(productionValueImports(real, at)).toEqual(['lib/sim/whatever']);

    const viaRequire = "const m = jest.requireActual('@/utils/saveValidation');";
    expect(productionValueImports(viaRequire, at)).toEqual(['utils/saveValidation']);
  });

  it('every suite in __tests__/stress makes a value import of a non-test module', () => {
    const hollow: string[] = [];
    for (const f of stressSuites()) {
      if (STATIC_SCANNERS[f]) continue;
      const abs = path.join(STRESS_DIR, f);
      if (productionValueImports(fs.readFileSync(abs, 'utf8'), abs).length === 0) hollow.push(f);
    }
    expect(hollow).toEqual([]);
  });

  it('every STATIC_SCANNERS entry still exists and still has no production import', () => {
    for (const f of Object.keys(STATIC_SCANNERS)) {
      const abs = path.join(STRESS_DIR, f);
      expect(fs.existsSync(abs)).toBe(true);
      expect(productionValueImports(fs.readFileSync(abs, 'utf8'), abs)).toEqual([]);
    }
  });
});
