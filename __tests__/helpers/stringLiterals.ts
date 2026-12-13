/**
 * The string-aware lexer the copy guards share (`noEmDashInGameCopy`,
 * `noExclamationInGameCopy`). It returns the text of every string and
 * template literal in a source file, with the offset where each piece
 * starts. Comments are skipped, and template text AFTER a `${...}` is still
 * template text (the v1 em-dash lexer lost state there).
 *
 * Deliberately textual: no TS program is available in the test environment,
 * and every shape that matters here (quotes, backticks, interpolations,
 * comments) is visible to a small state machine. Regex literals are not
 * modelled, which is the same trade the em-dash guard has always made.
 */

export interface StringPiece {
  text: string;
  /** Offset in the source of the first character of this piece. */
  start: number;
  /** True when the piece is template text that follows a `${...}`. */
  afterExpr: boolean;
}

export function stringLiterals(src: string): StringPiece[] {
  const out: StringPiece[] = [];
  let state: 'code' | 'line' | 'block' | 'single' | 'double' = 'code';
  // 'tpl' = template text; a number = brace depth inside an interpolation.
  const stack: ('tpl' | number)[] = [];
  const inTemplate = () => stack.length > 0 && stack[stack.length - 1] === 'tpl';
  let buf = '';
  let bufStart = -1;
  let bufAfterExpr = false;
  const open = (at: number, afterExpr = false) => { buf = ''; bufStart = at; bufAfterExpr = afterExpr; };
  const close = () => {
    if (bufStart >= 0) out.push({ text: buf, start: bufStart, afterExpr: bufAfterExpr });
    buf = '';
    bufStart = -1;
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1] ?? '';
    if (inTemplate() && state === 'code') {
      if (c === '\\') { buf += c + n; i++; }
      else if (c === '$' && n === '{') { close(); i++; stack.push(0); }
      else if (c === '`') { close(); stack.pop(); }
      else buf += c;
      continue;
    }
    switch (state) {
      case 'code': {
        const top = stack[stack.length - 1];
        if (c === '/' && n === '/') state = 'line';
        else if (c === '/' && n === '*') state = 'block';
        else if (c === "'") { state = 'single'; open(i + 1); }
        else if (c === '"') { state = 'double'; open(i + 1); }
        else if (c === '`') { stack.push('tpl'); open(i + 1); }
        else if (c === '{' && typeof top === 'number') stack[stack.length - 1] = top + 1;
        else if (c === '}' && typeof top === 'number') {
          if (top === 0) { stack.pop(); open(i + 1, true); }
          else stack[stack.length - 1] = top - 1;
        }
        break;
      }
      case 'line':
        if (c === '\n') state = 'code';
        break;
      case 'block':
        if (c === '*' && n === '/') { i++; state = 'code'; }
        break;
      case 'single':
      case 'double': {
        const q = state === 'single' ? "'" : '"';
        if (c === '\\') { buf += c + n; i++; }
        else if (c === q || c === '\n') { close(); state = 'code'; }
        else buf += c;
        break;
      }
    }
  }
  return out;
}

/**
 * The source span of each call to one of `callees`, from the callee name to
 * its balanced closing parenthesis. Parentheses inside strings and comments
 * are not special-cased; an unbalanced one only shortens or lengthens the
 * span, which for a copy guard over-reports rather than under-reports.
 */
export function callSpans(src: string, callees: RegExp): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  const re = new RegExp(`(?:${callees.source})\\s*\\(`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let depth = 0;
    let end = src.length;
    for (let i = m.index + m[0].length - 1; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    spans.push({ start: m.index, end });
  }
  return spans;
}
