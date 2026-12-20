/**
 * The painted-figurine contact sheet: the real avatar pipeline, composited on
 * the real plinth bake and the app's navy, before and after.
 *
 *   node scripts/render-avatar-figurine.mjs
 *   -> tasks/art-reset/avatar-figurine/sheet.png
 *
 * `lib/avatar/*.ts` is transpiled and imported directly (the
 * `generate-avatar-preview.mjs` approach), and "after" goes through
 * `renderAvatarSvg`, the function `VectorAvatar` calls, so the sheet cannot
 * drift from what ships. "Before" re-creates the previous pipeline (flat
 * colours, no paint, navy disc) from the same catalog functions.
 *
 * The plinth geometry is ProfileHall's: a 120 pt figure whose bottom edge sits
 * on the plinth's top face, 45% down a 168 pt plinth.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { createAvatar } from '@dicebear/core';
import * as avataaars from '@dicebear/avataaars';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'tasks/art-reset/avatar-figurine');
const TMP = resolve(ROOT, 'node_modules/.cache/avatar-figurine');

mkdirSync(TMP, { recursive: true });
mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(resolve(ROOT, 'lib/avatar')).filter((x) => x.endsWith('.ts'))) {
  const js = ts.transpileModule(readFileSync(resolve(ROOT, 'lib/avatar', f), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
  }).outputText.replace(/from '\.\/([a-zA-Z]+)'/g, "from './$1.mjs'");
  writeFileSync(resolve(TMP, f.replace(/\.ts$/, '.mjs')), js);
}
const load = (n) => import(pathToFileURL(resolve(TMP, n)).href);

const { buildStyleOptions } = await load('style.mjs');
const { ageEffects } = await load('aging.mjs');
const { avatarFromSeed, normalizeAvatar } = await load('random.mjs');
const { frameArt } = await load('depth.mjs');
const { applyChildProportions } = await load('proportions.mjs');
const { renderAvatarSvg } = await load('render.mjs');

const create = (options) => createAvatar(avataaars, options).toString();

/** The shipped-before pipeline: flat catalog colours, DiceBear's default glasses colour. */
function before(config, sex, age, size) {
  const options = buildStyleOptions(normalizeAvatar(config), sex, ageEffects(age, sex));
  return frameArt(applyChildProportions(create({ size, ...options }), age));
}

let n = 0;
const after = (config, sex, age, size, figure) =>
  renderAvatarSvg(create, config, sex, { age, size, figure, uid: `s${n++}` });

const with_ = (seed, sex, patch) => ({ ...avatarFromSeed(seed, sex), ...patch });
// 12 lives chosen to span the catalogs: every skin band, natural, grey and dyed
// hair, glasses of each material, beards, a hat, a child, the very old.
const CASES = [
  // The TestFlight screenshot: deep skin, copper hair and beard, mint frames.
  { label: 'Scott 20 (screenshot)', sex: 'male', age: 20, config: with_('Scott Robinson', 'male', { skinTone: 8, hairStyle: 1, hairColor: 6, facialHair: 2, accessory: 2, clothing: 0, clothingColor: 6 }) },
  { label: 'child 7', sex: 'female', age: 7, config: with_('kid-a', 'female', { skinTone: 2, hairStyle: 19, hairColor: 7, accessory: 0 }) },
  { label: 'child 10', sex: 'male', age: 10, config: with_('kid-b', 'male', { skinTone: 6, hairStyle: 4, hairColor: 0, accessory: 0, clothing: 6, clothingColor: 2 }) },
  { label: 'woman 25', sex: 'female', age: 25, config: with_('w25', 'female', { skinTone: 0, hairStyle: 15, hairColor: 2, accessory: 0, clothing: 4, clothingColor: 9 }) },
  { label: 'man 32 wayfarers', sex: 'male', age: 32, config: with_('m32', 'male', { skinTone: 4, hairStyle: 6, hairColor: 3, facialHair: 1, accessory: 4, clothing: 3, clothingColor: 4 }) },
  { label: 'woman 29 dyed', sex: 'female', age: 29, config: with_('w29', 'female', { skinTone: 9, hairStyle: 22, hairColor: 11, accessory: 0, clothing: 2, clothingColor: 10 }) },
  { label: 'man 45 hat', sex: 'male', age: 45, config: with_('m45', 'male', { skinTone: 3, headwear: 4, hairColor: 1, facialHair: 3, clothing: 6, clothingColor: 7 }) },
  { label: 'woman 48 hijab', sex: 'female', age: 48, config: with_('w48', 'female', { skinTone: 5, headwear: 3, accessory: 1, clothing: 0, clothingColor: 8 }) },
  { label: 'woman 62 round', sex: 'female', age: 62, config: with_('w62', 'female', { skinTone: 1, hairStyle: 18, hairColor: 8, accessory: 3, clothing: 3, clothingColor: 11 }) },
  { label: 'man 70', sex: 'male', age: 70, config: with_('m70', 'male', { skinTone: 7, hairStyle: 2, hairColor: 4, facialHair: 4, accessory: 0, clothing: 5, clothingColor: 1 }) },
  { label: 'man 84', sex: 'male', age: 84, config: with_('m84', 'male', { skinTone: 2, hairStyle: 7, hairColor: 0, facialHair: 2, accessory: 6, clothing: 4, clothingColor: 0 }) },
  { label: 'woman 80 dreads', sex: 'female', age: 80, config: with_('w80', 'female', { skinTone: 8, hairStyle: 26, hairColor: 0, accessory: 2, clothing: 1, clothingColor: 3 }) },
];

const plinth = `data:image/webp;base64,${readFileSync(resolve(ROOT, 'assets/images/studio-night/plinth.webp')).toString('base64')}`;
const NAVY = '#071321';
const DISC = '#243B53';
const AV = 120;
const PL = 168;
const PL_TOP = AV - PL * 0.45;
const STAGE_H = PL_TOP + PL * 0.7;

const svgUri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

function stage(svg, { disc }) {
  const face = disc
    ? `<div style="position:absolute;top:0;left:${(PL - AV) / 2}px;width:${AV}px;height:${AV}px;border-radius:${AV / 2}px;overflow:hidden;background:${DISC}"><img src="${svgUri(svg)}" width="${AV}" height="${AV}"/></div>`
    : `<img style="position:absolute;top:0;left:${(PL - AV) / 2}px" src="${svgUri(svg)}" width="${AV}" height="${AV}"/>`;
  return `<div style="position:relative;width:${PL}px;height:${STAGE_H}px"><img src="${plinth}" style="position:absolute;left:0;top:${PL_TOP}px;width:${PL}px;height:${PL}px"/>${face}</div>`;
}

function chip(svg, size) {
  return `<div style="width:${size}px;height:${size}px;border-radius:${size / 2}px;overflow:hidden;background:${DISC}"><img src="${svgUri(svg)}" width="${size}" height="${size}"/></div>`;
}

const cell = (inner, label, wide = false) =>
  `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;width:${wide ? 268 : 176}px">${inner}<div style="color:#9FB3C8;font:600 11px -apple-system,Helvetica,sans-serif;text-align:center">${label}</div></div>`;

const row = (title, cells) =>
  `<div style="margin:18px 0 0"><div style="color:#E6EDF5;font:700 15px -apple-system,Helvetica,sans-serif;margin:0 0 10px 6px">${title}</div><div style="display:flex;flex-wrap:wrap;gap:10px 4px">${cells.join('')}</div></div>`;

const nodeCount = (svg) => (svg.match(/<(?!\/)[a-zA-Z]/g) || []).length;
const counts = { before: [], after: [], afterFigure: [], afterLite: [] };

const half = (list) => [list.slice(0, 6), list.slice(6)];
const blocks = [];
for (const [i, group] of half(CASES).entries()) {
  const b = [];
  const a = [];
  const lists = [];
  for (const c of group) {
    const bs = before(c.config, c.sex, c.age, AV);
    const as = after(c.config, c.sex, c.age, AV, true);
    counts.before.push(nodeCount(bs));
    counts.afterFigure.push(nodeCount(as));
    counts.after.push(nodeCount(after(c.config, c.sex, c.age, AV, false)));
    const lite = after(c.config, c.sex, c.age, 46, false);
    counts.afterLite.push(nodeCount(lite));
    b.push(cell(stage(bs, { disc: true }), c.label));
    a.push(cell(stage(as, { disc: false }), c.label));
    lists.push(
      cell(
        `<div style="display:flex;gap:8px;align-items:center;height:84px">${chip(before(c.config, c.sex, c.age, 46), 46)}${chip(lite, 46)}${chip(after(c.config, c.sex, c.age, 24, false), 24)}${chip(after(c.config, c.sex, c.age, 72, false), 72)}</div>`,
        'list: before 46 · after 46 / 24 / 72',
        true,
      ),
    );
  }
  blocks.push(row(`Before ${i + 1}/2: flat avatar in the navy disc on the plinth (as shipped)`, b));
  blocks.push(row(`After ${i + 1}/2: painted figurine standing on the plinth (figure mode)`, a));
  blocks.push(row(`After ${i + 1}/2: list sizes in the disc`, lists));
}

const html = `<!doctype html><html><body style="margin:0;background:${NAVY};padding:22px 26px 30px;width:${6 * 180 + 40}px">
<div style="color:#fff;font:800 22px -apple-system,Helvetica,sans-serif">Avatar: painted figurine under the studio-night light</div>
<div style="color:#9FB3C8;font:500 13px -apple-system,Helvetica,sans-serif;margin-top:4px">Same configs, same faces. Real plinth bake (assets/images/studio-night/plinth.webp), ProfileHall geometry, app navy ${NAVY}.</div>
${blocks.join('')}</body></html>`;

const exe = process.env.CHROME_PATH || (existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined);
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 6 * 180 + 92, height: 800 } });
await page.setContent(html, { waitUntil: 'load' });
await page.screenshot({ path: resolve(OUT, 'sheet.png'), fullPage: true });
// A close-up of the first three, at the size a 3x phone draws the Profile hero.
const zoom = CASES.slice(0, 3).map((c) => cell(stage(after(c.config, c.sex, c.age, AV, true), { disc: false }), c.label)).join('');
await page.setContent(`<!doctype html><html><body style="margin:0;background:${NAVY};padding:16px;display:flex;gap:8px;width:560px">${zoom}</body></html>`);
await page.setViewportSize({ width: 580, height: 300 });
const closeUp = await browser.newPage({ deviceScaleFactor: 3, viewport: { width: 580, height: 280 } });
await closeUp.setContent(await page.content(), { waitUntil: 'load' });
await closeUp.screenshot({ path: resolve(OUT, 'closeup.png'), fullPage: true });
await browser.close();

const avg = (xs) => Math.round(xs.reduce((s, x) => s + x, 0) / xs.length);
const report = {
  nodesBefore: avg(counts.before),
  nodesAfterDisc120: avg(counts.after),
  nodesAfterFigure120: avg(counts.afterFigure),
  nodesAfterLite46: avg(counts.afterLite),
  max: { before: Math.max(...counts.before), afterFigure: Math.max(...counts.afterFigure) },
};
writeFileSync(resolve(OUT, 'node-counts.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log('wrote tasks/art-reset/avatar-figurine/sheet.png', report);
