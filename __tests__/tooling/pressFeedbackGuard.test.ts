/**
 * Press feedback guard (Immersive 2, IM1).
 *
 * Every raw `<Pressable` in app/ and components/ answers a tap visually: a
 * pressed-state style (`({ pressed }) => [..., pressed && { opacity:
 * PRESSED_OPACITY }]`), an `android_ripple`, or a `press-exempt: <reason>`
 * comment. The audit counted 131 pressables with no pressed state at all, so a
 * tap on them gave no answer until something else changed on screen.
 *
 * The exemption may sit inside the tag's props (`<Pressable /* press-exempt:
 * backdrop dismiss *\/`) or in a comment within the 3 lines above the tag.
 * Exemptions are a ratchet: scrim/backdrop dismiss areas and world objects
 * that answer with their own reaction are the accepted reasons.
 *
 * Static on purpose: the jest RN mock never renders a pressed frame, so a
 * render test cannot see a press that looks like nothing.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');
const SCAN_DIRS = ['app', 'components'];

/**
 * The exemptions left after the IM1 sweep: 15 backdrop/scrim dismiss areas
 * and PetStage's tap target (the pet reacts to the tap). Lower this when one
 * goes; never raise it to get a build through - give the new Pressable a
 * pressed state instead.
 */
const MAX_EXEMPTIONS = 16;

const EXEMPT = /press-exempt:\s*[A-Za-z]/;

interface PressableSite {
  line: number;
  props: string;
  hasFeedback: boolean;
  exempt: boolean;
}

/** The opening tag's props, from just after `<Pressable` to its closing `>` or `/>`. */
function openingTagProps(src: string, from: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{' || c === '(' || c === '[') depth++;
    else if (c === '}' || c === ')' || c === ']') depth--;
    else if (c === '>' && depth === 0) return src.slice(from, i);
  }
  return src.slice(from);
}

function analyzePressables(src: string): PressableSite[] {
  const lines = src.split('\n');
  const sites: PressableSite[] = [];
  const re = /<Pressable(?=[\s>/])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const props = openingTagProps(src, m.index + '<Pressable'.length);
    const line = src.slice(0, m.index).split('\n').length;
    const above = lines.slice(Math.max(0, line - 4), line - 1).join('\n');
    sites.push({
      line,
      props,
      hasFeedback: /\bpressed\b/.test(props) || /\bandroid_ripple\b/.test(props),
      exempt: EXEMPT.test(props) || EXEMPT.test(above),
    });
  }
  return sites;
}

function walk(dir: string, out: string[]): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('analyzePressables (the pattern itself)', () => {
  it('sees a single-line Pressable with no pressed state', () => {
    const [site] = analyzePressables('<Pressable onPress={go} style={styles.btn}>\n<Text>Go</Text></Pressable>');
    expect(site.hasFeedback).toBe(false);
    expect(site.exempt).toBe(false);
  });

  it('reads multi-line props through to the closing >, past arrow functions', () => {
    const src = [
      '<Pressable',
      '  onPress={() => setOpen((v) => !v)}',
      '  accessibilityLabel={open ? "Hide" : "Show"}',
      '  style={({ pressed }) => [',
      '    styles.row,',
      '    pressed && { opacity: PRESSED_OPACITY },',
      '  ]}',
      '>',
    ].join('\n');
    const [site] = analyzePressables(src);
    expect(site.hasFeedback).toBe(true);
    expect(site.props).toContain('styles.row');
  });

  it('does not borrow a pressed state from the children', () => {
    const src = [
      '<Pressable',
      '  onPress={go}',
      '  style={styles.row}',
      '>',
      '  {({ pressed }) => <Text>{pressed ? "a" : "b"}</Text>}',
      '</Pressable>',
    ].join('\n');
    expect(analyzePressables(src)[0].hasFeedback).toBe(false);
  });

  it('counts android_ripple as feedback', () => {
    expect(analyzePressables('<Pressable android_ripple={{ color: c }} onPress={go} />')[0].hasFeedback).toBe(true);
  });

  it('accepts an exemption inside the props or within 3 lines above, not further', () => {
    expect(analyzePressables('<Pressable /* press-exempt: backdrop dismiss */ onPress={close} />')[0].exempt).toBe(true);
    const near = ['{/* press-exempt: backdrop dismiss */}', '', '<Pressable onPress={close} />'].join('\n');
    expect(analyzePressables(near)[0].exempt).toBe(true);
    const far = ['// press-exempt: backdrop dismiss', '', '', '', '<Pressable onPress={close} />'].join('\n');
    expect(analyzePressables(far)[0].exempt).toBe(false);
  });

  it('rejects an exemption with no reason', () => {
    expect(analyzePressables('<Pressable /* press-exempt: */ onPress={close} />')[0].exempt).toBe(false);
  });

  it('ignores other components whose names start with Pressable', () => {
    expect(analyzePressables('<PressableScale onPress={go} />')).toEqual([]);
  });

  it('finds each Pressable when they nest', () => {
    const src = '<Pressable onPress={a} style={({ pressed }) => [pressed && x]}>\n  <Pressable onPress={b}>\n  </Pressable>\n</Pressable>';
    expect(analyzePressables(src).map((s) => [s.line, s.hasFeedback])).toEqual([[1, true], [2, false]]);
  });
});

describe('press feedback guard', () => {
  const sites = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d), [])).flatMap((file) =>
    analyzePressables(fs.readFileSync(file, 'utf8')).map((s) => ({ file: path.relative(ROOT, file), ...s }))
  );

  it('finds the pressables it is meant to police', () => {
    // A scan that silently matches nothing would pass forever.
    expect(sites.length).toBeGreaterThan(400);
  });

  it('every Pressable has a pressed state, a ripple, or a press-exempt reason', () => {
    const offenders = sites.filter((s) => !s.hasFeedback && !s.exempt).map((s) => `${s.file}:${s.line}`);
    expect(offenders).toEqual([]);
  });

  it('exemptions stay at the measured count', () => {
    const exempt = sites.filter((s) => !s.hasFeedback && s.exempt).map((s) => `${s.file}:${s.line}`);
    // Above the ceiling: a new exemption needs a pressed state instead.
    expect(exempt.length).toBeLessThanOrEqual(MAX_EXEMPTIONS);
    // Below it: lower MAX_EXEMPTIONS to lock the win in.
    expect(exempt.length).toBe(MAX_EXEMPTIONS);
  });
});
