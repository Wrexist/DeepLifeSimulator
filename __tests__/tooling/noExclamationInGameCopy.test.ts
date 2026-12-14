/**
 * Owner copy rule: plain words, no hype, no "!" and no emoji (swarm 3,
 * TXT-4 / TXT-5 / CEM-5 / WLP-11).
 *
 * 1. Exclamation marks. A RATCHET, like the coverage floors: the count of
 *    exclamation marks in string and template literals across the runtime
 *    source may only fall. When you remove some, lower `EXCLAMATION_CEILING`
 *    to the new count in the same change (the test tells you when it can be
 *    lowered). Never raise it to get a build green: rewrite the line as a
 *    plain statement ("Bought the bike.", "Promoted to X. Pay is now $Y a
 *    week.").
 *
 *    In-world voice is exempt: NPC posts, DMs and chat, video titles and
 *    other text a character in the world writes, where "!" is the
 *    character's voice and not the game's. Those files are listed in
 *    `IN_WORLD_VOICE` with the reason. Dev tooling and tests are not player
 *    copy and are skipped.
 *
 * 2. Emoji in native and game alerts. `Alert.alert` and `gameAlert` show
 *    their title and message as-is: the emoji stripping lives only in the
 *    toast and banner channels (`utils/notificationText.ts`). So the guard
 *    here is ZERO, no ceiling.
 *
 * 3. Emoji in notification titles (Immersive 2 W6). Every `title:` string a
 *    notification, toast or tick result carries is plain words in sentence
 *    case. The channel strip in `utils/notificationText.ts` still covers old
 *    saved notifications and concatenated messages, but a title is authored
 *    copy, so a pictograph in one is a breach at the source. ZERO, no ceiling.
 *    It reads every string in the value of every `title:` property in the
 *    runtime source (a plain literal, both arms of a ternary, template text
 *    and literals inside a template's `${...}`), which is a superset of the
 *    notification titles, because a title is never art.
 *
 * The lexer is shared with the em-dash guard (`__tests__/helpers/stringLiterals.ts`).
 */
import fs from 'fs';
import path from 'path';
import { callSpans, stringLiterals } from '../helpers/stringLiterals';

const ROOT = path.resolve(__dirname, '..', '..');
const RUNTIME_DIRS = ['app', 'components', 'contexts', 'hooks', 'lib', 'services', 'src', 'utils'];

/**
 * The measured count. May only go DOWN. Lower it in the commit that removes
 * exclamation marks; the second test fails when it sits above the count.
 *
 * History: 327 when the guard landed (swarm 3, 2026-12-13); 18 after the
 * same pass rewrote the rest; 12 once the six week-result, birth and
 * move-in lines in `GameActionsContext.tsx` were rewritten. What is left: 12
 * lines of quoted dialogue or a character's own words (event choices such as
 * "I could have died!", the default player bio, a changelog quote).
 */
const EXCLAMATION_CEILING = 12;

/** Directories that are dev tooling, not player copy. */
const SKIP_DIRS = [
  // The dev menus, mounted only from DevToolsModal (dev builds).
  'components/debug',
  'lib/simulation',
  'lib/devtools',
  'src/debug',
  'utils/locales/__dev__',
];

/** Text a character in the world writes, where "!" is their voice. */
const IN_WORLD_VOICE: Record<string, string> = {
  'lib/social/npcPosts.ts': 'NPC posts on Pulse',
  'lib/social/pulseFeedCopy.ts': 'Pulse feed posts',
  'lib/social/randomProfiles.ts': 'Spark profile bios',
  'components/mobile/social/DMSystem.tsx': 'NPC direct messages',
  'components/mobile/Pulse/screens/MessagesScreen.tsx': 'NPC direct messages',
  'components/mobile/Spark/modals/JealousyModal.tsx': 'a partner speaking',
  'components/computer/GamingApp.tsx': 'video titles and stream chat',
  'lib/content/videoTitles.ts': 'video titles a creator writes',
  'lib/dating/sparkPulseBridge.ts': 'Pulse posts the couple writes',
  'lib/dating/datingProfiles.ts': 'Spark profile bios',
};

function* walk(dir: string): Generator<string> {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    if (entry.name === '__tests__' || entry.name === '__mocks__') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name)) yield full;
  }
}

function runtimeFiles(): string[] {
  const files: string[] = [];
  for (const dir of RUNTIME_DIRS) {
    for (const file of walk(path.join(ROOT, dir))) {
      const rel = path.relative(ROOT, file).split(path.sep).join('/');
      if (SKIP_DIRS.some((d) => rel.startsWith(`${d}/`))) continue;
      files.push(rel);
    }
  }
  return files;
}

/**
 * A "!" used as punctuation: after a letter, digit or closing mark. That
 * skips code-shaped strings such as '!==' or a bare '!' operator label.
 */
const EXCLAMATION = /[\p{L}\p{N})'"’.?]!/gu;

/**
 * JSX text children (`<Text>Nice work!</Text>`) are not string literals, so
 * the lexer cannot see them. Count text between a tag's `>` and the next `<`
 * that holds no braces or code-shaped characters (jury B, swarm 3).
 */
const JSX_TEXT = />([^<>{}=;()]*)</g;

function jsxTextExclamations(src: string): number {
  const noComments = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  let count = 0;
  for (const m of noComments.matchAll(JSX_TEXT)) {
    const hits = m[1].match(EXCLAMATION);
    if (hits) count += hits.length;
  }
  return count;
}

function exclamationsIn(src: string, isTsx = false): number {
  let count = isTsx ? jsxTextExclamations(src) : 0;
  for (const piece of stringLiterals(src)) {
    const hits = piece.text.match(EXCLAMATION);
    if (hits) count += hits.length;
    // `${name}!`: the mark follows an interpolation, so nothing precedes it
    // inside this piece.
    if (piece.afterExpr && piece.text.startsWith('!') && piece.text[1] !== '=') count++;
  }
  return count;
}

function measure(): { total: number; perFile: [string, number][] } {
  const perFile: [string, number][] = [];
  let total = 0;
  for (const rel of runtimeFiles()) {
    if (IN_WORLD_VOICE[rel]) continue;
    const n = exclamationsIn(fs.readFileSync(path.join(ROOT, rel), 'utf-8'), rel.endsWith('.tsx'));
    if (n > 0) {
      perFile.push([rel, n]);
      total += n;
    }
  }
  perFile.sort((a, b) => b[1] - a[1]);
  return { total, perFile };
}

const PICTOGRAPH = /\p{Extended_Pictographic}/u;

describe('no exclamation marks in game copy (owner rule, ratchet)', () => {
  const { total, perFile } = measure();

  if (process.env.DUMP_EXCLAMATIONS) {
    fs.writeFileSync(process.env.DUMP_EXCLAMATIONS, JSON.stringify({ total, perFile }, null, 2));
  }

  it('the count does not rise above the ceiling', () => {
    const top = perFile.slice(0, 15).map(([f, n]) => `${f} (${n})`).join('\n  ');
    expect(`${total} exclamation marks; worst files:\n  ${top}`).toBe(
      total <= EXCLAMATION_CEILING
        ? `${total} exclamation marks; worst files:\n  ${top}`
        : `at most ${EXCLAMATION_CEILING}: rewrite the new line as a plain statement`,
    );
  });

  it('the ceiling sits on the measured count (lower it when you remove some)', () => {
    expect(EXCLAMATION_CEILING).toBe(total);
  });

  it('the exempt in-world files still exist (an allowlist entry for a deleted file hides nothing)', () => {
    for (const rel of Object.keys(IN_WORLD_VOICE)) {
      expect(`${rel}: ${fs.existsSync(path.join(ROOT, rel)) ? 'exists' : 'missing'}`).toBe(`${rel}: exists`);
    }
  });

  it('the lexer counts what it should', () => {
    expect(exclamationsIn("const a = 'Millionaire!'; // not this!")).toBe(1);
    expect(exclamationsIn('const b = `Ate ${x}! +5 health`;')).toBe(1);
    expect(exclamationsIn("const c = a !== b ? '!' : 'ok';")).toBe(0);
    expect(exclamationsIn('const d = <Text style={s}>Nice work!</Text>;', true)).toBe(1);
    expect(exclamationsIn('const e = <View>{a !== b && <Text>Done</Text>}</View>;', true)).toBe(0);
  });
});

describe('no emoji in Alert.alert / gameAlert arguments', () => {
  it('every alert title and message is emoji-free', () => {
    const offenders: string[] = [];
    for (const rel of runtimeFiles()) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      if (!/Alert\.alert|gameAlert/.test(src)) continue;
      const pieces = stringLiterals(src);
      for (const span of callSpans(src, /\bAlert\.alert|\bgameAlert/)) {
        for (const p of pieces) {
          if (p.start > span.start && p.start < span.end && PICTOGRAPH.test(p.text)) {
            offenders.push(`${rel}: ${p.text.slice(0, 60)}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});

/**
 * Every string piece inside the VALUE of a `title:` property: from the colon
 * to the end of the expression (a `,` or `;` at bracket depth 0, or the
 * bracket that closes the enclosing object or call). So a plain literal, a
 * ternary (`title: cond ? 'a' : 'b'`), template text and a literal inside a
 * template's `${...}` are all title copy. Comments and string contents never
 * count as code for the bracket walk, and a `title:` inside a string or a
 * comment is not a property.
 */
function titleLiteralPieces(src: string): { text: string; start: number }[] {
  const pieces = stringLiterals(src);
  // What is code: not string text and not a comment. Pieces cover string
  // text; comments are found by the same walk, skipping the pieces.
  const isCode = new Uint8Array(src.length).fill(1);
  for (const p of pieces) isCode.fill(0, p.start, p.start + p.text.length);
  for (let i = 0; i < src.length; i++) {
    if (!isCode[i]) continue;
    if (src[i] === '/' && src[i + 1] === '/') {
      const nl = src.indexOf('\n', i);
      const stop = nl < 0 ? src.length : nl;
      isCode.fill(0, i, stop);
      i = stop;
    } else if (src[i] === '/' && src[i + 1] === '*') {
      const close = src.indexOf('*/', i + 2);
      const stop = close < 0 ? src.length : close + 2;
      isCode.fill(0, i, stop);
      i = stop - 1;
    }
  }
  const out: { text: string; start: number }[] = [];
  const re = /\btitle\s*:/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    if (!isCode[m.index]) continue;
    const from = m.index + m[0].length;
    let depth = 0;
    let to = src.length;
    for (let i = from; i < src.length; i++) {
      if (!isCode[i]) continue;
      const c = src[i];
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') {
        if (depth === 0) { to = i; break; }
        depth--;
      } else if ((c === ',' || c === ';') && depth === 0) { to = i; break; }
    }
    for (const p of pieces) {
      if (p.start >= from && p.start < to) out.push({ text: p.text, start: p.start });
    }
  }
  return out;
}

describe('no emoji in notification titles (Immersive 2 W6)', () => {
  it('every title: literal in the runtime source is emoji-free', () => {
    const offenders: string[] = [];
    for (const rel of runtimeFiles()) {
      const src = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
      if (!/\btitle\s*:/.test(src)) continue;
      for (const p of titleLiteralPieces(src)) {
        if (PICTOGRAPH.test(p.text)) offenders.push(`${rel}: ${p.text.slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the title scan sees what it should', () => {
    expect(titleLiteralPieces("push({ id: 'a', title: '\u{1F4B5} Dividends paid' })").map((p) => p.text)).toEqual(['\u{1F4B5} Dividends paid']);
    const tpl = 'x = { title: `Exam in ${edu.name} \u{1F4DD}`, message: \'ok\' }';
    expect(titleLiteralPieces(tpl).map((p) => p.text)).toEqual(['Exam in ', ' \u{1F4DD}']);
    expect(titleLiteralPieces("x = { message: '\u{1F4B5} paid' }")).toEqual([]);
    // A ternary title: both branches are title copy.
    const ternary = "push({ title: won ? '\u{1F389} You won' : 'You lost', message: '\u{1F4B5}' })";
    expect(titleLiteralPieces(ternary).map((p) => p.text)).toEqual(['\u{1F389} You won', 'You lost']);
    // A multi-line ternary that ends the object.
    const multi = 'x = {\n  title: ok\n    ? `Paid ${n}`\n    : "Missed \u{1F622}"\n}';
    expect(titleLiteralPieces(multi).map((p) => p.text)).toEqual(['Paid ', '', 'Missed \u{1F622}']);
    // A literal inside a template's interpolation is title copy too.
    const nested = "x = { title: `Week ${big ? '\u{1F525} big' : 'small'} done`, body: '\u{1F4B5}' }";
    expect(titleLiteralPieces(nested).map((p) => p.text)).toEqual(['Week ', '\u{1F525} big', 'small', ' done']);
    // Not a property: inside a string or a comment.
    expect(titleLiteralPieces("x = { body: 'title: \u{1F4B5}' } // title: '\u{1F4B5}'")).toEqual([]);
    // A call argument ends the value: the next argument is not title copy.
    expect(titleLiteralPieces("f({ title: fmt('a', 'b') }, '\u{1F4B5}')").map((p) => p.text)).toEqual(['a', 'b']);
    expect(PICTOGRAPH.test('\u{1F4B5} Dividends paid')).toBe(true);
  });
});
