/**
 * Per-loop ambient gating analysis (immersive Stage 1, Codex review on #291).
 *
 * The first version of both gates (the ui-ratchet `unpausedLoops` metric and
 * `__tests__/tooling/ambientLoopGuard.test.ts`) accepted a whole FILE once it
 * imported `useAmbientActive`, so a second, ungated `Animated.loop(` added to a
 * file that already gated one loop passed both. This checks every loop site:
 *
 *   gated  - the innermost enclosing React hook callback (useEffect,
 *            useLayoutEffect, useCallback, useMemo), deps included, references
 *            a "gate name": a binding assigned from `useAmbientActive(...)` or
 *            derived from one (`const animate = alive && ambient`,
 *            `const ambientRef = useRef(ambient)`), followed transitively.
 *   exempt - an `// ambient-exempt: <reason>` comment within EXEMPT_WINDOW
 *            lines above the loop (load-bearing feedback such as a spinner).
 *
 * Static on purpose: the jest RN mock never runs a real loop. It is a source
 * heuristic, not a parser - it ignores loops inside comments and is
 * conservative (an unrecognised shape reads as UNGATED, never as gated).
 */

const LOOP = 'Animated.loop(';
const EXEMPT = /ambient-exempt:\s*\S/;
const EXEMPT_WINDOW = 3;
const HOOKS = /\b(?:React\.)?(?:useEffect|useLayoutEffect|useCallback|useMemo)\s*\(/g;

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Names bound to useAmbientActive(), plus anything derived from them. */
function gateNames(src) {
  const names = new Set();
  const direct = /(?:const|let|var)\s+(\w+)\s*=\s*useAmbientActive\s*\(/g;
  let m;
  while ((m = direct.exec(src))) names.add(m[1]);
  if (names.size === 0) return names;
  // Transitive closure over simple single-line bindings.
  const binding = /(?:const|let|var)\s+(\w+)\s*=\s*([^;\n]+)/g;
  let grew = true;
  while (grew) {
    grew = false;
    binding.lastIndex = 0;
    while ((m = binding.exec(src))) {
      const [, name, rhs] = m;
      if (names.has(name)) continue;
      for (const g of names) {
        if (new RegExp(`\\b${escapeRe(g)}\\b`).test(rhs)) {
          names.add(name);
          grew = true;
          break;
        }
      }
    }
  }
  return names;
}

/** Index of the paren that closes the one opened at `open`, or -1. */
function matchParen(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** The source of the innermost hook call `useX( ... )` that contains `index`. */
function enclosingHook(src, index) {
  let best = null;
  HOOKS.lastIndex = 0;
  let m;
  while ((m = HOOKS.exec(src))) {
    if (m.index > index) break;
    const open = m.index + m[0].length - 1;
    const close = matchParen(src, open);
    if (close !== -1 && close > index && (!best || m.index > best.start)) {
      best = { start: m.index, text: src.slice(m.index, close + 1) };
    }
  }
  return best ? best.text : null;
}

function isCommentLine(line) {
  const t = line.trim();
  return t.startsWith('//') || t.startsWith('*') || t.startsWith('/*');
}

/**
 * Every loop site in one file's source.
 * @returns {{ line: number, gated: boolean, exempt: boolean }[]}
 */
function analyzeLoops(src) {
  if (!src.includes(LOOP)) return [];
  const names = gateNames(src);
  const lines = src.split('\n');
  const sites = [];
  let offset = 0;
  lines.forEach((text, i) => {
    const lineStart = offset;
    offset += text.length + 1;
    const col = text.indexOf(LOOP);
    if (col === -1 || isCommentLine(text)) return;
    const window = lines.slice(Math.max(0, i - EXEMPT_WINDOW), i + 1).join('\n');
    const exempt = EXEMPT.test(window);
    const hook = enclosingHook(src, lineStart + col);
    const gated =
      !!hook && [...names].some((g) => new RegExp(`\\b${escapeRe(g)}\\b`).test(hook));
    sites.push({ line: i + 1, gated, exempt });
  });
  return sites;
}

/** Loop sites that are neither gated nor exempt. */
function ungatedLoops(src) {
  return analyzeLoops(src).filter((s) => !s.gated && !s.exempt);
}

module.exports = { analyzeLoops, ungatedLoops, gateNames, EXEMPT_WINDOW };
