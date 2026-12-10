#!/usr/bin/env node
'use strict';
/**
 * UI complexity ratchet: the counts that made the app read as machine-made
 * may fall, must not rise.
 *
 *   npm run ui:ratchet
 *
 * Same mental model as coverage:ratchet / lint:ratchet / type-check:tests:
 * ratchet (deliberate - four gates, one idea). The 2026-09-01 UI audit
 * (tasks/ui-overhaul-blueprint.md) measured the presentation layer and found
 * the "AI-coded" impression was carried by a handful of countable habits:
 * decorative gradients (262 instances, one literally between two identical
 * colors), raw unscaled font sizes bypassing the type ladder, and 61% of all
 * font-weight declarations at 700+. Each phase of the overhaul lowers these;
 * this gate locks every win in and stops new code from quietly re-adding the
 * noise.
 *
 * Lower a ceiling in the commit that earns it. NEVER raise one to get a build
 * unstuck - that converts an honest debt into a false all-clear. If a metric
 * legitimately must grow (it happens - a new semantic gradient, say), the
 * change is arguing for itself in review, and the ceiling bump belongs in the
 * same commit with the reasoning in its message.
 */
const { readFileSync, readdirSync, statSync } = require('fs');
const { join, extname } = require('path');

const ROOT = join(__dirname, '..');

/** Where UI code lives. lib/ is logic-only (no JSX by layering rules). */
const UI_DIRS = ['app', 'components', 'src', 'contexts', 'hooks'];

/**
 * Ceilings, measured 2026-09-01 after overhaul phases 0-1 over app/,
 * components/, src/, contexts/ and hooks/ (a wider net than the audit's
 * headline numbers, which counted components/ + app/ only). Each entry is
 * { max, goal } - the runner tells you when a metric reaches its goal so the
 * ceiling can be lowered to lock the win in.
 */
const METRICS = {
  /**
   * JSX gradient instances (<Gradient .../<LinearGradient ...). The audit's
   * rule: gradients are for MEANING (a season, a state), never decoration.
   * Goal reflects the blueprint's "< 20, semantic only" target.
   */
  gradientElements: {
    // 155 -> 153 on 2026-09-02 (Program 4): the seasonal indicator's disc and
    // its modal header went flat - one more filled circle competing with the
    // HUD's primary action for information the player cannot act on.
    // 153 -> 152 on 2026-09-02 (Program 5): Streaming's dashboard link became a
    // GradientButton (no JSX gradient) and its old hero link went.
    // 141 -> 136 on 2026-10-10: locked in at the measured count after the
    // Life Skills / shared-control layout pass.
    // 136 -> 135 on 2026-10-21: the weekly event's pre-selected green first
    // choice went flat, so every choice reads as an equal option.
    // 135 -> 126 on 2026-12-09 (swarm audit VIS-6/7/8/12/17/18): flat primary
    // CTAs, neutral recap chips and Family actions, flat onboarding button.
    // 126 -> 113 on 2026-12-09 (swarm pass 2, VIS2-8/10/24): Settings toggle
    // rows and reward button, the onboarding tab pills (Scenarios, Perks),
    // Legacy & Lineage, the Store balance chip and the Prestige shop went flat.
    // 113 -> 105 on 2026-12-09 (swarm pass 2, fixer V3): the Settings Discord
    // reward card lost its indigo film, top stripe and gem disc gradients;
    // locked at the measured count with the other pass-2 fixers' edits.
    // 105 -> 104 on 2026-12-10 (immersive Stage 0, task D): Politics "Run for"
    // CTA went flat (S3 B8).
    // 104 -> 102 on 2026-12-10 (immersive Stage 0, integration): one more
    // flat surface from the Stage 0 fixers and the dead ProgressOverview was
    // deleted; locked at the measured count.
    max: 102,
    goal: 20,
    pattern: /<(?:LinearGradient|Gradient)[\s/>]/g,
  },
  /**
   * Raw numeric fontSize literals (fontSize: 14) - type that bypasses BOTH
   * fontScale() and the responsiveFontSize ladder, so it neither scales with
   * the device nor sits on the type scale.
   */
  rawFontSizes: {
    // 368 -> 243 on 2026-09-02 (Program 4): 567 dead keys deleted from
    // components/work/workScreenStyles.ts, 122 of them raw sizes.
    // 243 -> 94 on 2026-09-02 (Program 5): modal and screen titles moved to the
    // tier tokens, bodies to fontScale(); the splash, the crash screens and
    // the tab-bar label keep their raw values on purpose (documented there).
    // 94 -> 93 on 2026-10-10: locked in at the measured count.
    // 93 -> 91 on 2026-12-09 (swarm pass 2): Perks tab badge and Legacy rank title.
    max: 91,
    goal: 0,
    pattern: /fontSize:\s*\d/g,
  },
  /**
   * Heavy font weights (700/800/900/bold). 61% of all weight declarations at
   * the time of the audit - when everything is bold, nothing is. The goal is
   * the blueprint's "< 25% of declarations", frozen here as an absolute count
   * against the audit-time total (~2,168 declarations).
   */
  heavyWeights: {
    // 755 -> 693 on 2026-09-02 (Program 4): the same dead sheet, plus the
    // tier scale (lib/config/hierarchy.ts) putting 600 where 700/800 stood.
    // 693 -> 652 on 2026-09-02 (Program 5): the tier tokens put 600/700 where
    // 800 stood on the prestige, legacy and jail surfaces.
    // 645 -> 639 on 2026-12-09 (swarm audit): sentence-case buttons, lighter kickers.
    // 639 -> 638 on 2026-12-09 (jury round: tonal Rent button, lighter onboarding).
    // 638 -> 634 on 2026-12-09 (swarm pass 2, one accent): Legacy Pass, Legacy
    // & Lineage, Hobbies and the Perks tab badge dropped seven 700-900 labels;
    // locked at the measured count while other pass-2 edits were in flight.
    // 634 -> 633 on 2026-12-10 (immersive Stage 0, task D): the Stocks row's
    // sector label became muted 500 text instead of a 700 coloured chip.
    // 633 -> 632 on 2026-12-10 (immersive Stage 0, integration): the dead
    // ProgressOverview was deleted.
    max: 632,
    goal: 540,
    pattern: /fontWeight:\s*'(?:700|800|900|bold)'/g,
  },
};

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (['.tsx', '.ts'].includes(extname(name)) && !/\.(test|spec)\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
}

function measure() {
  const files = [];
  for (const dir of UI_DIRS) {
    try {
      walk(join(ROOT, dir), files);
    } catch {
      /* missing dir - fine */
    }
  }
  const counts = Object.fromEntries(Object.keys(METRICS).map((k) => [k, 0]));
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const [key, { pattern }] of Object.entries(METRICS)) {
      const m = src.match(pattern);
      if (m) counts[key] += m.length;
    }
  }
  return counts;
}

function main() {
  const counts = measure();
  let failed = false;
  for (const [key, { max, goal }] of Object.entries(METRICS)) {
    const n = counts[key];
    if (n > max) {
      failed = true;
      console.error(
        `[ui-ratchet] FAIL - ${key} rose to ${n} (ceiling ${max}). ` +
          'New UI code must not add to this count; see tasks/ui-overhaul-blueprint.md.'
      );
    } else if (n <= goal) {
      console.log(
        `[ui-ratchet] ${key}: ${n} - GOAL REACHED (${goal}). Consider lowering the ceiling to ${n}.`
      );
    } else if (n < max) {
      console.log(
        `[ui-ratchet] ${key}: ${n} (ceiling ${max}) - improved; lower the ceiling in the commit that earned it.`
      );
    } else {
      console.log(`[ui-ratchet] ${key}: ${n} (at ceiling ${max}).`);
    }
  }
  if (failed) process.exit(1);
  console.log('[ui-ratchet] OK');
}

main();
