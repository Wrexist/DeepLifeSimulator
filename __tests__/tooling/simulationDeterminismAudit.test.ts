/**
 * THE SIMULATION MAY NOT READ THE WALL CLOCK OR AN UNSEEDED DIE — Program 14.
 *
 * CLAUDE.md §4.3: "Never add a `Math.random()` to the tick or to an event
 * `generate()`; never key a life-affecting roll on the week alone." Program 13
 * machine-checked the second half of that sentence
 * (`weekOnlyRollAudit.test.ts`). This checks the first half, and it exists
 * because the rule was being broken in five places while everyone believed it
 * held:
 *
 *   `generateNPCGoals`            two `Math.random()` draws, ON THE WEEKLY TICK,
 *                                 written into the save.
 *   `addMemory`'s default id      `mem_${Date.now()}_${Math.random()}`.
 *   `applyChoiceConsequences`     the same, on the event-answer path.
 *   `performHealthActivity`       ten raw draws deciding which disease is cured.
 *   `swipeProfile` / Spark ids    `${prefix}-${Date.now()}-${Math.random()}`.
 *   `createCheckpoint`            `cp_<week>_<Date.now()>`.
 *
 * Every one of them made the SAME LIFE replay differently, and none of them was
 * visible: the simulation harness seeds `Math.random` for its own runs, so a
 * draw that is unreproducible in the app looks perfectly reproducible in a test.
 * That is precisely why this has to be a static check rather than a simulation.
 *
 * Three tiers, strongest first.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(__dirname, '..', '..');

/**
 * Strip comments and string bodies so a mention in prose is not a call, but
 * KEEP the `${...}` expressions inside template literals: they are code.
 *
 * This used to blank whole template literals with a regex, which hid every
 * draw written as an id interpolation (`` `scandal-${week}-${Math.random()}` ``).
 * That is the exact shape of RACE-1 (swarm pass 2), so all three tiers were
 * blind to it. A small scanner is the only way to keep the interpolations.
 */
export function codeOnly(src: string): string {
  let out = '';
  let i = 0;
  const n = src.length;
  // Each frame is code (with a brace depth, and whether it is a `${` body) or a template.
  const stack: Array<{ tpl: boolean; depth: number; interp: boolean }> = [{ tpl: false, depth: 0, interp: false }];
  while (i < n) {
    const top = stack[stack.length - 1];
    const c = src[i];
    const d = src[i + 1];
    if (top.tpl) {
      if (c === '\\') { i += 2; continue; }
      if (c === '`') { out += '`'; stack.pop(); i++; continue; }
      if (c === '$' && d === '{') { out += '${'; stack.push({ tpl: false, depth: 0, interp: true }); i += 2; continue; }
      if (c === '\n') out += '\n';
      i++;
      continue;
    }
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2);
      const end = e < 0 ? n : e + 2;
      out += src.slice(i, end).replace(/[^\n]/g, ' ');
      i = end;
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      out += c + c;
      i = j + 1;
      continue;
    }
    if (c === '`') { out += '`'; stack.push({ tpl: true, depth: 0, interp: false }); i++; continue; }
    if (c === '{') top.depth++;
    if (c === '}') {
      if (top.interp && top.depth === 0) { out += '}'; stack.pop(); i++; continue; }
      top.depth--;
    }
    out += c;
    i++;
  }
  return out;
}

const RANDOM_CALL = /\bMath\s*\.\s*random\s*\(/;
const CLOCK_CALL = /\bDate\s*\.\s*now\s*\(|\bnew\s+Date\s*\(\s*\)/;

function read(rel: string): string {
  return codeOnly(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

function filesIn(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs)
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
    .map((f) => path.join(dir, f));
}

// ── TIER 1: the week loop itself. Zero tolerance, no allowlist. ─────────────
const WEEK_LOOP = [
  ...filesIn('contexts/game/actions/weekly'),
  'contexts/game/GameActionsContext.tsx',
];

// ── TIER 2: everything the week loop imports, transitively. ────────────────
/**
 * Resolve an import spec to a repo-relative file, or null for a package.
 *
 * Relative specs (`./scandals`, `../legacy/dynasty`) resolve against the
 * importing file. The walk used to follow `@/` specs only, so a draw one
 * relative import away was invisible: that is how RACE-1
 * (`lib/politics/operations.ts` -> `./scandals`) and RACE-2
 * (`lib/legacy/inheritance.ts` -> `./dynasty`) got past it (swarm pass 2, RACE-4).
 */
function resolveImport(spec: string, fromRel: string): string | null {
  let base: string;
  if (spec.startsWith('@/')) base = spec.slice(2);
  else if (spec.startsWith('./') || spec.startsWith('../')) {
    base = path.relative(ROOT, path.resolve(ROOT, path.dirname(fromRel), spec));
  } else return null;
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    const abs = path.join(ROOT, cand);
    if (/\.tsx?$/.test(cand) && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      return cand.split(path.sep).join('/');
    }
  }
  return null;
}

/** VALUE imports and re-exports only: `import type` / `export type` are erased by tsc. */
const IMPORT_FROM = /^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+['"]([^'"]+)['"]/gm;

/**
 * Every module the week loop pulls in, walked to a FIXED POINT through every
 * directory (it used to stop after 3 hops and only enter `lib/`). The walk
 * passes through `contexts/`, `utils/` and `services/` so a `lib/` module
 * reached THROUGH one of them is still found.
 */
export function tickReachableModules(): string[] {
  const seen = new Set<string>(WEEK_LOOP);
  const queue = [...WEEK_LOOP];
  while (queue.length) {
    const file = queue.shift() as string;
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs)) continue;
    const src = fs.readFileSync(abs, 'utf8');
    for (const m of src.matchAll(IMPORT_FROM)) {
      const rel = resolveImport(m[1], file);
      if (!rel || seen.has(rel)) continue;
      seen.add(rel);
      queue.push(rel);
    }
  }
  WEEK_LOOP.forEach((f) => seen.delete(f));
  return [...seen].sort();
}

/**
 * The part of the reachable set that is SIMULATION: game logic and the action
 * modules the tick imports. `utils/` and `services/` (save pipeline, storage,
 * analytics, IAP, cloud) and the React providers read the clock because they
 * do I/O in real time; they stay under the TIER 3 ratchet instead.
 */
function isSimulationModule(rel: string): boolean {
  return rel.startsWith('lib/') || rel.startsWith('contexts/game/actions/');
}

function tickReachableSimulationModules(): string[] {
  return tickReachableModules().filter(isSimulationModule);
}

/**
 * Simulation modules (`lib/`, `contexts/game/actions/`) on the tick path that still contain an unseeded draw or a
 * clock read, each with the reason it is not a determinism bug. A NEW entry
 * here needs a real reason; the default answer is to thread the seeded roll.
 */
const DECLARED_TICK_REACHABLE: Record<string, string> = {
  'lib/social/npcDepth.ts':
    'three `rng ? rng(k) : Math.random()` fallbacks (life-event gate, life-event pick, mood decay). ' +
    'The tick passes the seeded stream at every one of those call sites; the fallback serves live ' +
    'UI callers. `generateNPCGoals` deliberately has NO fallback (Program 14) because that is the ' +
    'one the tick was reaching.',
  'lib/economy/stockMarket.ts':
    'a `rng ? ... : Math.random()` fallback in the Box-Muller draw. The weekly tick always passes ' +
    'the seeded generator; the fallback is for offline price-model exploration.',
  'lib/education/educationSystem.ts':
    '`runExam` and `shouldTriggerCampusEvent` take an optional seeded roll and the tick passes it. ' +
    '`getAvailableClasses` and `getRandomCampusEvent` are UI-driven and are NOT reached from the ' +
    'tick - see the UI-surface note in the Program 14 report.',
  'lib/lifeMoments/lifeMomentGenerator.ts':
    'the word appears only in a comment recording that this path was moved OFF `Math.random()`.',
  'lib/lifeMoments/consequenceTracker.ts':
    'clock reads only, and only into `timestamp` / `createdAt`, which are a display log: nothing ' +
    'sorts, gates or compares them. The id on this path was made deterministic in Program 14.',
  'lib/events/seededPayload.ts':
    'the seeded payload helper itself; its fallback is the documented non-tick path.',
  'lib/vehicles/vehicles.ts':
    'the vehicle tick reads only the pure `calculateRepairCostAfterInsurance` (the accident repair ' +
    'quote). The draw is `calculateAccidentDamage`, which the tick does NOT call (it uses the fixed ' +
    '`ACCIDENT_CONDITION_DAMAGE` table), and the clock read is the display model year in ' +
    '`createVehicleFromTemplate`, a purchase-time action.',
  'lib/progress/cloud.ts': 'cloud sync scheduling, not simulation.',
  'lib/analytics/context.ts': 'analytics envelope timestamps.',
  'lib/liveops/session.ts': 'Live Ops windows are REAL UTC time by design (docs/LIVEOPS.md).',
  'lib/liveops/content.ts': 'Live Ops remote-content cache freshness, real time by design.',
  'lib/liveops/state.ts': 'Live Ops event windows are real UTC time by design (docs/LIVEOPS.md).',
  'lib/liveops/claim.ts': 'Live Ops claim ledger keys on the parsed window start, real time by design.',
  'lib/utils/bootBreadcrumbs.ts': 'startup diagnostics.',
  'lib/timeMachine/checkpointSystem.ts':
    'a `timestamp` field for display. The checkpoint ID was made deterministic in Program 14.',
  'lib/subscription/deepLifePlus.ts': 'entitlement expiry is real subscription time.',
  'lib/config/appConfig.ts': 'build/config metadata.',

  // ── Clock reads that land in DISPLAY METADATA only ────────────────────────
  // Each of these writes a real timestamp into a field nothing sorts, gates or
  // compares: it is there so a screen can say "3 days ago". They were checked
  // one by one for Program 14, not waved through as a group — the same sweep
  // found and fixed two that were NOT metadata (the prestige family-tree node
  // id and the Time Machine checkpoint id, both clock-derived keys inside
  // saved state).
  'lib/challenges/weeklyChallenges.ts':
    'one `Date.now()`, and it feeds only `startedAt`. Rotation itself is gated on ' +
    '`weeksLived` - the anti-exploit note at the top of the function is accurate.',
  'lib/depth/discoverySystem.ts': '`discoveredAt` / `lastUsed`, display only.',
  'lib/legacy/inheritance.ts': '`date` on inheritance log entries, display only.',
  'lib/legacy/lifeRecord.ts': '`timestamp` on a life record, display only.',
  'lib/legacy/ribbonSystem.ts': '`earnedTimestamp` on a ribbon, display only.',
  'lib/lifeMoments/memoryIntegration.ts': '`date` on a memory entry, display only.',
  'lib/skillTrees/lifeSkillEffects.ts': '`updatedAt`, display only.',
  'lib/prestige/prestigeExecution.ts':
    'a `timestamp` on the prestige record, display only. The family-tree node ID on ' +
    'this path WAS clock-derived and is deterministic as of Program 14.',
  'lib/legacyPass/legacyPass.ts':
    'the Legacy Pass season is REAL calendar time by design, like Live Ops windows: ' +
    'which season is running is a property of the world, not of the life.',
  'lib/social/socialMedia.ts':
    'the remaining draws are in `calculateFollowerGrowth` / `calculateFollowerGrowthFull`, ' +
    'which have no callers outside this file, and in the seeded helpers\' own ' +
    '`() => Math.random()` default parameters. Everything the Pulse app actually reaches - ' +
    'the viral check, post engagement, follower gain and ad revenue - takes a seeded roll as ' +
    'of Program 14. The viral check is the one to read: it carried an "ANTI-EXPLOIT: ' +
    'deterministic hash instead of Math.random()" comment over a hash of `Date.now()`.',

  // ── Found when the walk learned relative imports and template ids (RACE-4) ──
  // Each traced to its function on 2026-12-09. They are player-action or
  // display paths: none of these functions runs inside the weekly updater.
  'lib/stocks/operations.ts':
    'order ids (`stk-ord-`/`stk-mkt-`) in `placeOrder` / `executeMarket`, both player actions. ' +
    'The tick reaches this module for `processOpenOrders` / `tickSectors`, which mint no ids.',
  'lib/crypto/operations.ts':
    '`newId` for order and DCA-rule ids in `placeOrder` / `executeMarketOrder` / `addDCARule`, all ' +
    'player actions. The tick calls `processOpenOrders` / `recordPriceTick` / `recordDCAExecution`, ' +
    'which mint no ids.',
  'lib/banking/operations.ts':
    'account, card, bill-pay rule and savings-goal ids in `openAccount` / `applyForCreditCard` / ' +
    '`addBillPayRule` / `addSavingsGoal`, all player actions. No roll is keyed on them.',
  'lib/education/operations.ts':
    '`newId` for enrolment ids in `enroll` (player action), re-exported for loan ids. ' +
    'No roll is keyed on them.',
  'lib/darkweb/laundering.ts':
    'the mix id in `buildLaunderingTx`, built when the player starts a laundering run. ' +
    'Nothing rolls on it.',
  'lib/legacy/memories.ts':
    '`generateMemoryId` (`Date.now()` base36). Called on the event-answer path ' +
    '(`createMemoryFromChoice`) and at inheritance, never inside the weekly updater, and no roll ' +
    'is keyed on a memory id.',
  'lib/events/fameEvents.ts': '`timestamp` on a Pulse post written by `applyFameEventToPulse`, display only.',
  'lib/prestige/childStats.ts': '`date` on the heir\'s inherited memories (`generateChildMemories`), display only.',
  'lib/social/randomProfiles.ts':
    'filler NPC posts for the Pulse feed UI (names, text, like counts). Nothing in the life reads them.',
  'lib/social/brandPartnerships.ts':
    '`Date.now()` offer ids in the legacy `generateBrandOffers`, which has no production caller. ' +
    'The tick uses `generateBrandOffersExtended`, which has no draw or clock read.',
  'lib/analytics/AnalyticsService.ts':
    'the analytics session id, retention-cohort dates and event timestamps. Real time by design ' +
    '(docs/ANALYTICS.md); nothing in the save reads them.',
  'lib/analytics/storage.ts': 'analytics queue housekeeping timestamps.',
  'contexts/game/actions/LoanActions.ts':
    'the loan id in `acceptLoan`, a player action. Nothing rolls on it.',
  'contexts/game/actions/PulseActions.ts':
    '`timestamp` fields on posts (display) and the follow-back draw in `followNpc`, a player tap. ' +
    'The tick imports this module but runs none of those functions.',
  'contexts/game/actions/VehicleActions.ts':
    'draws in `processAccident` and the legacy `processVehicleWeekly`. Neither has a production tick ' +
    'caller: the tick runs `applyVehicles`, which uses the fixed `ACCIDENT_CONDITION_DAMAGE` table.',
  'contexts/game/actions/LegacyPassActions.ts':
    '`nowMs = Date.now()` default parameters: the Legacy Pass season is real calendar time by ' +
    'design (see `lib/legacyPass/legacyPass.ts`).',

  'lib/legacy/dynasty.ts':
    'one clock read, the display `dynastyFoundedYear` in `DEFAULT_DYNASTY_STATS`. `generateHeirloom` ' +
    'draws from a seeded roll as of RACE-2 (swarm pass 2), so the death-screen preview and the ' +
    'heir handover compute the same heirloom.',
};

describe('the guard can see what it is looking for (RACE-4)', () => {
  it('a draw inside a template-literal id interpolation is code, prose in a string is not', () => {
    const src = [
      'const id = `scandal-${week}-${Math.floor(Math.random() * 1e6).toString(36)}`;',
      "const note = 'Math.random() is banned';",
      '// Math.random() in a comment',
      'const t = `literal Math.random() text`;',
    ].join('\n');
    const code = codeOnly(src);
    expect(code.match(/Math\s*\.\s*random\s*\(/g)).toHaveLength(1);
    // Nested template and object braces inside an interpolation do not end it early.
    expect(RANDOM_CALL.test(codeOnly('`a${f({ k: `b${x}` })}c${Date.now()}d${Math.random()}`'))).toBe(true);
  });

  it('the walk follows relative imports and does not stop at a hop limit', () => {
    const reachable = tickReachableModules();
    // `lib/politics/operations.ts` reaches `./scandals` only relatively (RACE-1).
    expect(reachable).toContain('lib/politics/scandals.ts');
    // `lib/legacy/inheritance.ts` reaches `./dynasty` only relatively (RACE-2).
    expect(reachable).toContain('lib/legacy/dynasty.ts');
    // Action modules the tick imports are in scope, not just `lib/`.
    expect(reachable).toContain('contexts/game/actions/LoanActions.ts');
  });
});

describe('the simulation does not read the wall clock or an unseeded die', () => {
  it('TIER 1: no Math.random() anywhere in the week loop', () => {
    const offenders = WEEK_LOOP.filter((f) => RANDOM_CALL.test(read(f)));
    // No allowlist by design. The week loop is where a stray draw costs a
    // player a reproducible life, and there has never been a good reason for
    // one here: every subsystem already receives a seeded roll stream.
    expect(offenders).toEqual([]);
  });

  it('TIER 2: every tick-reachable simulation module with a draw or a clock read is declared', () => {
    const reachable = tickReachableSimulationModules();
    const flagged = reachable.filter((f) => {
      const src = read(f);
      return RANDOM_CALL.test(src) || CLOCK_CALL.test(src);
    });
    const undeclared = flagged.filter((f) => !DECLARED_TICK_REACHABLE[f]);
    expect(undeclared).toEqual([]);
  });

  it('TIER 2: no declaration outlives the module it describes', () => {
    const stale = Object.keys(DECLARED_TICK_REACHABLE).filter(
      (f) => !fs.existsSync(path.join(ROOT, f)),
    );
    expect(stale).toEqual([]);
  });

  it('TIER 3: the repo-wide count of files drawing unseeded randomness only goes DOWN', () => {
    // A ratchet, in the shape this repo already uses for lint warnings, test
    // types and coverage. Most of the remaining files are UI flavour (a toast
    // wobble, a fake social feed) where a seeded draw would buy nothing, so the
    // goal is not zero - the goal is that the number never grows unnoticed.
    // Lower it in the commit that earns it; never raise it to get unstuck.
    // Measured at 37 on 2026-10-17 (it had sat at a stale 55), after the pet
    // show and street-work mindsets moved their draws onto seeded rolls.
    //
    // Re-measured at 46 on 2026-12-09 (RACE-4). Nothing new draws: the count
    // was 31 under the old stripper, which blanked template literals whole and
    // so could not see a `Math.random()` inside an id interpolation. The 15
    // files it now sees were always there (order/loan/account ids, toast ids,
    // the save-queue id). This is a correction of the measurement, not a raise.
    // 45 after RACE-2 moved `lib/legacy/dynasty.ts` (`generateHeirloom`) onto a
    // seeded roll. 44 after SOC-5 rewrote `lib/legacy/genetics.ts` onto seeded
    // rolls (births run on the tick) and deleted the callerless `heirGeneration.ts`.
    // 43 after immersive Stage 0 moved `components/WeddingPopup.tsx`'s backdrop
    // scatter (drawn in render, so it jumped on every re-render) onto a fixed seed.
    const CEILING = 43;
    const dirs = ['lib', 'contexts', 'utils', 'components', 'services', 'hooks', 'src'];
    const hits: string[] = [];
    const walk = (dir: string) => {
      const abs = path.join(ROOT, dir);
      if (!fs.existsSync(abs)) return;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === '__tests__') continue;
        const rel = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(rel);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          if (RANDOM_CALL.test(read(rel))) hits.push(rel);
        }
      }
    };
    dirs.forEach(walk);
    expect(hits.length).toBeLessThanOrEqual(CEILING);
  });
});
