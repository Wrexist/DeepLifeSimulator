/**
 * Screen-by-screen capture for the UI polish pass (tasks/ui-polish/AUDIT.md).
 *
 * Static web export served locally, system Chrome, iPhone 15 viewport:
 *
 *   export EXPO_PUBLIC_SAVE_HMAC_KEY=<throwaway> EXPO_PUBLIC_ENABLE_DEVTOOLS=true EXPO_PUBLIC_BORING_BUILD=true
 *   npx expo export --platform web --output-dir /tmp/uipolish-web --clear
 *   node scripts/serve-web-export.mjs /tmp/uipolish-web 8197 &
 *   OUT=tasks/ui-polish/before node tasks/ui-polish/capture.mjs
 *
 * Use a private output dir and port: other sessions export to /tmp/web-* and
 * serve on :8090, and a shared dir gets overwritten mid-run (the tell is a
 * "Build Configuration Error" because the other build has no HMAC key).
 *
 * Two lives: a FRESH one (menu, onboarding, every tab on week 1) and a
 * MID-GAME one seeded through the in-app dev tools (a job, cash, a spouse and
 * kids, a computer, a few played weeks) so the Apps grid and the money screens
 * have something in them.
 */
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

const OUT = process.env.OUT || 'tasks/ui-polish/before';
const BASE = process.env.BASE_URL || 'http://localhost:8197';
const W = 393, H = 852;
const DSF = Number(process.env.DSF) || 3;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const ONLY = process.env.ONLY || ''; // 'fresh' | 'mid'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const allText = (p) => p.evaluate(() => document.body?.textContent || '').catch(() => '');
const innerText = (p) => p.evaluate(() => document.body?.innerText || '').catch(() => '');

async function waitFor(p, needle, timeout = 60000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if ((await allText(p)).includes(needle)) { await sleep(400); return true; }
    await sleep(600);
  }
  console.log('  (timeout waiting for', JSON.stringify(needle) + ')');
  return false;
}
async function aria(p, label, { wait = 1400, exact = true } = {}) {
  const sel = exact ? `[aria-label="${label}"]` : `[aria-label^="${label}"]`;
  const loc = p.locator(sel).locator('visible=true');
  if (!(await loc.count())) { console.log('  x no aria', label); return false; }
  await loc.last().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
  const ok = await loc.last().click({ timeout: 3000 }).then(() => true, () => { console.log('  x aria click failed', label); return false; });
  await sleep(wait);
  return ok;
}
async function clickText(p, t, { exact = true, wait = 1400 } = {}) {
  try {
    const loc = p.getByText(t, { exact }).locator('visible=true').first();
    await loc.scrollIntoViewIfNeeded({ timeout: 2000 });
    await loc.click({ timeout: 2500 });
    await sleep(wait);
    return true;
  } catch { console.log('  x text', t); return false; }
}
async function closeTop(p) {
  const before = (await allText(p)).length;
  for (const sel of ['[aria-label="Close"]', '[aria-label="Dismiss"]', '[aria-label^="Back"]', '[aria-label="Go back"]', '[aria-label^="Close"]', '[aria-label="Done"]']) {
    const loc = p.locator(sel).locator('visible=true');
    if (await loc.count()) {
      await loc.last().click({ timeout: 2000 }).catch(() => {});
      await sleep(1100);
      if ((await allText(p)).length !== before) return true;
    }
  }
  await p.keyboard.press('Escape').catch(() => {});
  await sleep(900);
  return false;
}
async function tab(p, name) {
  const idx = ['Home', 'Work', 'Apps', 'Life', 'Profile'].indexOf(name);
  for (let i = 0; i < 3; i++) {
    await p.mouse.click(Math.round((W * (idx + 0.5)) / 5), H - 40);
    await sleep(2200);
    const sel = await p.evaluate((n) => {
      const el = [...document.querySelectorAll('[role="tab"],[aria-selected]')].find((e) => (e.textContent || '').trim() === n);
      return el ? el.getAttribute('aria-selected') : null;
    }, name);
    if (sel !== 'false') return;
    await closeTop(p);
  }
}
/** Scroll the largest visible vertical scroller under the HUD. */
async function scrollBy(p, dy) {
  await p.evaluate((dy) => {
    const els = [...document.querySelectorAll('div')].filter((e) => {
      const s = getComputedStyle(e);
      if (!(s.overflowY === 'auto' || s.overflowY === 'scroll')) return false;
      if (e.scrollHeight <= e.clientHeight + 10) return false;
      const r = e.getBoundingClientRect();
      return r.width > 250 && r.height > 200 && r.top < 700 && r.bottom > 200 && r.left > -5 && r.left < 50;
    });
    // innermost-largest: prefer the one with the smallest top among the tallest
    els.sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height || b.getBoundingClientRect().top - a.getBoundingClientRect().top);
    const visibleTop = els.filter((e) => {
      const st = getComputedStyle(e); let n = e; while (n) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false; n = n.parentElement; } return true;
    });
    if (visibleTop[0]) visibleTop[visibleTop.length > 1 && visibleTop[1].getBoundingClientRect().height > visibleTop[0].getBoundingClientRect().height * 0.8 ? 1 : 0].scrollBy(0, dy);
  }, dy);
  await sleep(800);
}
async function dismissOverlays(p) {
  for (let i = 0; i < 3; i++) {
    const t = await allText(p);
    let did = false;
    for (const w of ['Got it', "Let's go", 'Start playing', 'Continue', 'Not now', 'Maybe later', 'Later']) {
      const loc = p.getByText(w, { exact: true }).locator('visible=true');
      if (t.includes(w) && (await loc.count())) { await loc.first().click({ timeout: 1500 }).catch(() => {}); await sleep(900); did = true; }
    }
    if (!did) break;
  }
}

let n = 0;
async function shot(p, name) {
  n += 1;
  const file = join(OUT, `${String(n).padStart(3, '0')}-${name}.png`);
  await sleep(500);
  await p.screenshot({ path: file });
  await writeFile(file.replace(/\.png$/, '.txt'), (await innerText(p)) + '\n');
  console.log('  [shot]', file);
}

async function newLife(browser) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('  [pageerror]', String(e).slice(0, 160)));
  for (let i = 0; i < 4; i++) {
    await p.goto(BASE, { waitUntil: 'domcontentloaded' });
    if (await waitFor(p, 'Custom life', 90000)) break;
  }
  await sleep(1500);
  return { ctx, p };
}
async function enterGame(p) {
  for (let i = 0; i < 8; i++) {
    const t = await allText(p);
    if (t.includes('Build Configuration Error')) throw new Error('export has no EXPO_PUBLIC_SAVE_HMAC_KEY');
    if (t.includes('Save Failed')) await clickText(p, 'OK');
    if (t.includes('Next week') && !t.includes('Start a life right now')) { await sleep(2500); await dismissOverlays(p); return; }
    if (t.includes('Start a life right now')) await clickText(p, 'Play', { wait: 7000 });
    else await sleep(2500);
  }
  throw new Error('never reached the game');
}
async function onAppsGrid(p) {
  return (await p.locator('[aria-label="Open Bank"]').locator('visible=true').count()) > 0;
}
/** Reload and continue the autosaved life: the escape hatch when a screen will not close. */
async function resume(p) {
  console.log('  (reloading to escape a stuck screen)');
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  const cont = p.locator('[data-testid="menu-continue"]');
  for (let i = 0; i < 60 && !(await cont.count()); i++) await sleep(1000);
  await cont.first().click({ timeout: 5000 }).catch(() => {});
  await waitFor(p, 'Next week', 60000);
  await sleep(2500);
  await dismissOverlays(p);
}
async function devtools(p, actions) {
  await aria(p, 'Open Settings', { wait: 2200 });
  if (!(await clickText(p, 'Game Dev Tools', { wait: 2200 }))) { console.log('  x no devtools'); await closeTop(p); return; }
  for (const a of actions) await clickText(p, a, { wait: a.startsWith('+') && a.includes('Week') ? 9000 : 1300 });
  await closeTop(p); await closeTop(p); await sleep(1200);
  await dismissOverlays(p);
}
async function shootTabScrolled(p, base, pages = 2) {
  await shot(p, base);
  for (let i = 1; i <= pages; i++) {
    const before = await innerText(p);
    await scrollBy(p, 620);
    if ((await innerText(p)) === before && i > 1) break;
    await shot(p, `${base}-s${i}`);
  }
  await scrollBy(p, -20000);
}
async function subtab(p, label) {
  const loc = p.locator(`[aria-label="${label}"],[role="tab"]`).filter({ hasText: label }).locator('visible=true');
  if (await loc.count()) { await loc.first().click({ timeout: 2000 }).catch(() => {}); await sleep(1600); return true; }
  return clickText(p, label, { wait: 1600 });
}

async function freshLife(browser) {
  console.log('== fresh life');
  const { ctx, p } = await newLife(browser);
  await shot(p, 'onboarding-main-menu');
  if (await clickText(p, 'Save Slots', { wait: 2500 })) { await shot(p, 'onboarding-save-slots'); await closeTop(p); }
  await p.goto(BASE); await waitFor(p, 'Custom life', 90000); await sleep(1200);
  if (await clickText(p, 'Settings', { wait: 2500 })) { await shot(p, 'onboarding-settings'); await closeTop(p); }
  await p.goto(BASE); await waitFor(p, 'Custom life', 90000); await sleep(1200);
  if (await clickText(p, 'Custom life', { wait: 3000 })) {
    for (let step = 0; step < 9; step++) {
      await shot(p, `onboarding-step${step + 1}`);
      // pick something on choice screens, then advance
      const advanced = await (async () => {
        for (const w of [/^Continue/, /^See your life/, /^Next/, /^Start/, /^Begin/]) {
          const loc = p.getByText(w).locator('visible=true');
          if (await loc.count()) {
            const before = await innerText(p);
            await loc.last().click({ timeout: 2000 }).catch(() => {});
            await sleep(2200);
            if ((await innerText(p)) !== before) return true;
          }
        }
        // choice screens: tap the first card with a role=button inside the scroll area
        const cards = p.locator('[role="button"]').locator('visible=true');
        const c = await cards.count();
        if (c > 3) { await cards.nth(2).click({ timeout: 1500 }).catch(() => {}); await sleep(1200); }
        return false;
      })();
      if ((await allText(p)).includes('Next week')) break;
      if (!advanced && step > 6) break;
    }
  }
  await ctx.close();

  const life = await newLife(browser);
  await enterGame(life.p);
  const q = life.p;
  await tab(q, 'Home');
  await shootTabScrolled(q, 'fresh-home', 1);
  await tab(q, 'Work');
  await shootTabScrolled(q, 'fresh-work-career', 1);
  await tab(q, 'Apps');
  await shot(q, 'fresh-apps');
  await tab(q, 'Life');
  await shootTabScrolled(q, 'fresh-life-health', 3);
  await subtab(q, 'Market');
  await shootTabScrolled(q, 'fresh-life-market', 2);
  await subtab(q, 'Family');
  await shootTabScrolled(q, 'fresh-life-family', 1);
  await tab(q, 'Profile');
  await shootTabScrolled(q, 'fresh-profile', 2);
  await life.ctx.close();
}

async function midGame(browser) {
  console.log('== mid-game life');
  const { ctx, p } = await newLife(browser);
  await enterGame(p);
  // a job through the real Apply button
  await tab(p, 'Work');
  await aria(p, 'Apply', { exact: false, wait: 2000 });
  await dismissOverlays(p);
  await devtools(p, ['+$1M', 'Give Spouse + Kids']);
  // a computer unlocks the desktop apps; buy it in Life > Market
  await tab(p, 'Life');
  await subtab(p, 'Market');
  for (const item of ['Computer', 'Business Suit', 'Gym Membership']) {
    if (!(await clickText(p, item, { wait: 1500 }))) continue;
    if (await aria(p, `Buy ${item}`, { exact: false, wait: 1800 })) {
      for (const c of ['Confirm', 'Buy', 'Acquire']) { const l = p.getByText(c, { exact: true }).locator('visible=true'); if (await l.count()) { await l.last().click().catch(() => {}); await sleep(1200); break; } }
    }
    await dismissOverlays(p);
    await closeTop(p);
  }

  await tab(p, 'Home');
  await shootTabScrolled(p, 'mid-home', 2);
  // HUD modals
  for (const [label, name] of [['Health', 'hud-health'], ['Happiness', 'hud-happiness'], ['Energy', 'hud-energy'], ['Net worth,', 'home-networth']]) {
    if (await aria(p, label, { exact: false, wait: 1800 })) { await shot(p, `mid-${name}`); await closeTop(p); }
  }
  if (await aria(p, 'More: goals', { exact: false, wait: 1800 })) { await shot(p, 'mid-goals-more'); await closeTop(p); }
  if (await aria(p, 'Open housing', { wait: 1800 })) { await shot(p, 'mid-housing'); await closeTop(p); }
  if (await aria(p, 'Open Shop', { wait: 2200 })) { await shootTabScrolled(p, 'mid-shop', 1); await closeTop(p); }
  if (await aria(p, 'Open Settings', { wait: 2200 })) { await shootTabScrolled(p, 'mid-settings', 1); await closeTop(p); }

  await tab(p, 'Work');
  await shootTabScrolled(p, 'mid-work-career', 1);
  await subtab(p, 'Street hustle');
  await shootTabScrolled(p, 'mid-work-street', 1);
  await subtab(p, 'Crime jobs');
  await shootTabScrolled(p, 'mid-work-crime', 1);

  await tab(p, 'Apps');
  await shootTabScrolled(p, 'mid-apps', 1);
  const apps = await p.evaluate(() => [...new Set([...document.querySelectorAll('[aria-label^="Open "]')]
    .filter((e) => e.getClientRects().length)
    .map((e) => e.getAttribute('aria-label'))
    .filter((l) => !/Settings|Shop|housing/.test(l)))]);
  console.log('  apps:', apps.join(', '));
  for (const a of apps) {
    await tab(p, 'Apps');
    if (!(await aria(p, a, { wait: 2600 }))) {
      await resume(p);
      await tab(p, 'Apps');
      if (!(await aria(p, a, { wait: 2600 }))) continue;
    }
    await dismissOverlays(p);
    const slug = a.replace(/^Open /, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    await shootTabScrolled(p, `mid-app-${slug}`, 1);
    for (let i = 0; i < 3; i++) { await closeTop(p); if (await onAppsGrid(p)) break; }
    if (!(await onAppsGrid(p))) await resume(p);
  }

  await tab(p, 'Life');
  await subtab(p, 'Health');
  await shootTabScrolled(p, 'mid-life-health', 3);
  await subtab(p, 'Market');
  await shootTabScrolled(p, 'mid-life-market', 3);
  await subtab(p, 'Family');
  await shootTabScrolled(p, 'mid-life-family', 2);
  await tab(p, 'Profile');
  await shootTabScrolled(p, 'mid-profile', 3);
  await ctx.close();
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
try {
  if (ONLY !== 'mid') await freshLife(browser).catch((e) => console.log('fresh failed:', e.message));
  if (ONLY !== 'fresh') await midGame(browser).catch((e) => console.log('mid failed:', e.message));
} finally {
  await browser.close();
}
