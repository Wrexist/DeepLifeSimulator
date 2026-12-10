# Swarm audit and fix pass, 9 December 2026

Branch `claude/swarm-audit-2026-12-09`, base `main` at `ebb6c9f` (v2.18.0, STATE_VERSION 58).
Owner request: audit everything, fix everything, bug test after.

## How it ran

1. Baseline on `main`: type-check 0, type-check:tests 0, lint 0 errors, full suite green
   (1,068 suites / 11,908 tests). `check:liveops` failed, which blocks `preflight`.
2. Eleven auditors, each one domain: weekly tick, saves, economy, monetization, life systems,
   social/legacy, UX copy, performance, release/config, a visual pass over screenshots of the
   production web export, and a 200-week playtest of that export. 107 findings, every one
   checked against source with a file:line and a repro. No P0. Six P1.
3. Thirteen fix agents, each owning a disjoint set of files, so no two edited the same file.
   Every behaviour fix ships with a regression test.
4. Full suite after the fixes, then an independent reviewer who had not written any of it.
   The suite caught two real problems (a top-level AsyncStorage import in
   `utils/checkpointSidecar.ts`, which breaks the iOS startup rule, and an em dash in copy).
   The review found one should-fix and six nits. All fixed.

Finding write-ups were kept outside the repo during the run; the IDs below are the ones in
the commit messages.

## What changed for players

**Release blocker.** The compiled live-ops calendar had 0 days left for mid-game players, so
offline mid-game players have had an empty events card since 7 December and every PR has been
red in Quality ratchets. 13 events added (compiled to June 2027, published to April 2027), and
the compiled calendar now needs 60 days of runway, not 14 (REL-1, REL-2).

**Death and heirs.** A render error on the death screen used to cancel the death. A failed heir
handover did too. Both now keep the death (TICK-2, SAVE-4). Adult children finally get an
education and career, so they no longer inherit less than a minor sibling (SOC-1). The death
screen says what the heir actually receives (SOC-4). Prestige no longer jumps the calendar
decades (SOC-2), Generational Wealth no longer pays a family business twice (SOC-3), heir stats
can't be re-rolled by force-quitting (SOC-7), prestige is blocked while a partner is pregnant
instead of erasing the baby (SOC-8).

**Home warns before you die.** A fresh Quick Play life with no home could die of zero happiness
around week 15 without Home ever saying so. Home now leads with the countdown, names the stat,
and points at the $45 room when housing is the cause (PLAY-1). Decay numbers are unchanged.

**Exploits and money.** Passport buy/sell loop closed (ECON-1). R&D competitions are seeded and
fair, and the quarterly one runs every quarter (ECON-2, ECON-3). Financed car sales show the
cash you get (ECON-4). Refinance keeps PMI and offers real terms (ECON-5). Brand-deal breach
penalties are charged as a bill, not as negative income (TICK-1). Catfish "send money" needs the
money (SOC-10).

**Saves.** Backups keep Time Machine checkpoints (SAVE-2). An unreadable checkpoint file is no
longer overwritten with an empty list (SAVE-3). Cloud apply runs the full tail (SAVE-5). Login
stamps survive prestige (SAVE-1).

**Purchases.** Restore failures say they failed instead of "Nothing to restore" (MON-3),
subscribers don't see "Restored 0 purchases" (MON-5), Verified Pro survives a new life (MON-6),
AdMob waits for the ATT answer and UMP never shows over it (MON-4). Pack copy no longer promises
"lifetime" on consumable products (MON-1, interim).

**Honesty in copy.** Achievements that were free or impossible, talent trees that promised +50%
and gave +5%, Help answers that were wrong, perks that said salary but boosted all income, the
share card saying "Age Unknown", "Player" in place of the character's name, "Own 1 properties".

**Look and feel.** One accent: flat primary CTAs, neutral recap chips, neutral segmented
controls, neutral icon chips. The decisions pill no longer covers the last row of every tab.
Breakdown modals stop showing "+35 Energy" next to 100/100. Onboarding uses one button style.
ui-ratchet ceilings lowered (gradients 135 to 126, heavy weights 645 to 639).

**Performance.** Achievements list virtualized (159 cards were mounted at once), the skill tree's
idle JS animation loop removed, the autosave indicator stopped polling, live streaming commits
every 5 s instead of every second, and the four main tabs stopped subscribing to loading flags.

## Waiting on you

These need a decision, a store console, or a native build, so they were not changed here.
(Corrected in pass 2: the jury round inside this PR already closed several items that the first
version of this list still showed as waiting. They are listed under "Closed by the jury" below.)

1. **MON-1, App Review risk.** Mega/Premium/Ultimate packs and Work Pay Boost hold permanent
   unlocks but are consumable products, so a reinstall can't restore them. Needs new
   non-consumable SKUs (or a RevenueCat entitlement) in App Store Connect / Play Console.
   The gold upgrades those consumable packs grant are still per save until the restorable
   successor SKUs exist (jury D1).
2. **SOC-5, decision.** The genetics system is not wired in. The two "Genetic Traits" panels are
   hidden for now (jury D3). Decide: wire it, or remove the panels and the dead code.
3. **SOC-3 follow-up.** Should `legacy_*` bonuses apply on a same-character reset? They do today,
   and the copy says "future generations".
4. **Early-game balance.** Rough sleeping still costs about 10 happiness a week. Now visible,
   not changed.
5. **Native-build items:** PERF-2, PERF-7, REL-3 and REL-6 are deferred; the plan for each is
   under "Deferred native items" below. REL-7 (the add-only Photos purpose string that lets the
   life-card share sheet offer Save Image) is in this PR, but only a device build can show
   whether iOS now offers Save Image. Check it on TestFlight (release checklist step 6).
6. **REL-4.** Check the Play Console Data safety form against the new privacy policy, and confirm
   data deletion requests go through the support email.

### Closed by the jury (in code, in the changelog)

- **MON-2, banking half.** Paid banking unlocks are recorded account-wide and apply to a new life
  in any slot (jury D2). The gold-upgrade half rides on MON-1 above.
- **SOC-6.** The heir keeps the family: a surviving spouse and grown-up siblings come along
  (jury D4). Pass 2 gap: an unmarried or divorced co-parent still does not (SOC-6b).
- **ECON-6.** Buying a mining rig follows one set of rules, warehouse cost and cap included
  (jury D8).
- **The Bank's watch-ad bonus** is 2% of net worth with a $300 minimum, down from a flat $2,000.
- **Jail risk text** is read from the code catalogue by id, so existing saves show the current
  wording without a migration (jury D10-L4).
- **VIS-8** (Work/Profile header icon colours), **VIS-12** (the green "Rent" link is a tonal
  button) and **ECON-7** (the legacy company helpers and the module `performHack` are deleted,
  jury D10-L3). Pass 2 leftover: the callerless context `performHack` / `buyHack` (ECON-7b).
- **Cloud save edge cases (preview-only flag).** Pass 2: SAVE-7 (a pending auto-backup could
  upload into the wrong slot) binds the slot at schedule time in the service; `saveGame` still
  has to pass its slot. SAVE-6 (the cloud conflict alert can never fire) is documented as
  unreachable; removing its handler in `GameActionsContext` is still open.

## Verification

See the PR for the final numbers. Every jest and tsc run during the swarm went through one shared
lock so the 2-CPU box never ran two at once.

## Deferred native items (jury D9)

The jury deferred these four 3-0. Each one changes native code, the lockfile, or the bundle
graph, so CI can't prove it. It needs a device build and a before/after measurement, and none
of them blocks 2.19.0. Do them in this order, one PR each, so a regression points at one change.

1. **REL-3: scope the `brace-expansion` override** (smallest, and unblocks EAS fingerprinting).
   - Replace the blanket `"overrides": { "brace-expansion": "^2.0.2" }` with a range-scoped
     override (`"brace-expansion@<3": "^2.1.8"`, or nest it under `minimatch@3`). That way
     minimatch@10 resolves its declared `^5` and every 2.x copy is patched (>= 2.1.7).
   - Re-lock, then run `npm ls brace-expansion`.
     `node -e "require('<@expo/fingerprint's minimatch>').minimatch('ab','a{b,c}')"` must return
     `true` and must not throw.
   - Remove `EAS_SKIP_AUTO_FINGERPRINT` from `eas-build.yml` and both `eas update` steps in
     `eas-update.yml`, along with the comments that blame upstream.
   - Test: new `__tests__/tooling/minimatchBraceExpansion.test.ts` (resolve each minimatch copy,
     assert brace expansion works and installed versions are >= 2.1.7 / >= 5).
   - Verify: a full CI pass plus one `eas build --profile preview` that fingerprints without
     the skip flag.
2. **REL-6: real build number on the crash screen and in diagnostic reports.**
   - Add `expo-application`, an SDK 54 native module, so it needs a store build.
   - Read `Application.nativeBuildVersion` in `utils/diagnosticReport.ts` and `app/_layout.tsx`.
     Keep `expoConfig.ios.buildNumber` / `android.versionCode` only as the Expo Go/web fallback.
   - Fix the self-contradicting comment in `lib/config/buildTag.ts`.
   - Hard Rule #4: if the package ships a config plugin, register it.
   - Load the module lazily in a try/catch (§4.6).
   - Test: `__tests__/utils/diagnosticReport.test.ts` with the native value mocked to '198' and
     expoConfig to '99', asserting "build 198".
   - Verify on TestFlight: Settings → Report a problem shows the TestFlight build number.
3. **PERF-2: move the save HMAC off the JS thread.**
   - Compute HMAC-SHA256 as two native digests,
     `H(k xor opad || H(k xor ipad || utf8(data)))`, via `expo-crypto`'s
     `digest(SHA256, Uint8Array)`. The output is byte-identical, so the save format doesn't
     change and old saves still verify.
   - Make `createSaveEnvelope` async and await it in `utils/saveQueue.ts`.
   - Separately, reuse the tick's `validateGameState` result when `saveGame` gets the same
     post-tick object. It is validated twice per week today.
   - Leave the read-back and the JSON-in-JSON envelope alone unless the owner wants a v3
     envelope.
   - Tests: `__tests__/utils/saveHmacNative.test.ts` (native path equals current `hmacWith`
     on BMP and non-BMP vectors), plus extend `tickTiming.bench` with the real save stack at
     ~300 KB.
   - Verify: a Hermes release build on a mid-range Android. Measure JS-thread time per Next Week
     before and after, and check that a save written by 2.18.0 still loads.
4. **PERF-7: stop evaluating the whole root-layout import closure before the first frame.**
   - Turn on `inlineRequires: true` through `transformer.getTransformOptions` in
     `metro.config.js`.
   - Before merging, audit every module with import-time side effects. Startup-order
     assumptions are what the `entry.ts` and `React.lazy` rules in CLAUDE.md §5/§6 exist for.
   - If that audit is too broad, the fallback is narrower: move `IAPService` and
     `saveMigrations` behind the existing typed lazy-getter pattern.
   - Test: add a static-closure check from `app/_layout.tsx` (module count and bytes) to
     `scripts/audit/audit-perf.cjs` that fails on a >10% regression.
   - Verify: TTI on a release Hermes build before and after, and a TestFlight smoke test
     (cold start, load save, Next Week, open every tab). This is the riskiest of the four.
     The 2.5.0 launch crash and the reverted `React.lazy` sub-app map both came from module
     evaluation order.

## Release checklist (2.19.0)

The jury decided not to build from this branch (D12). This is the path once the owner decides
to ship. Follow `docs/RELEASE_RUNBOOK.md` for the store steps; this list only adds what this PR
changes.

1. **Merge gate (D11).** CI green on the merge commit. Final jury evaluation passed.
   `npm run -s check:liveops` passes. The privacy policy has been re-read against the build
   players are on (it goes live on merge).
2. **Preflight.** `npm install`, then `npm run preflight` (all seven gates, no `--force`). Then
   `npx expo export` for both platforms, since preflight §4 only checks syntax.
3. **Version.** `package.json` is already 2.19.0 (binary version). Pick the App Store Connect
   version record separately (1.10.0, or whatever beats 1.9.0) and don't make it match the
   binary (CLAUDE.md §9). Update `storeVersion` and `whatsNew` in
   `marketing/aso/metadata.mjs` and run `npm run check:aso`.
4. **Release notes.** The in-app entry is in `lib/config/changelog.ts`, and the summary is in
   `WHATS_NEW.md`. Both cover the jury round (heir family, hidden genetics panels, the $300 ad
   bonus floor, account-wide banking unlocks, one miner rule). Before you build, add anything
   that lands after that. Leave the new non-consumable pack SKUs out until the store returns
   them; until then they change nothing for players.
5. **Build.** Owner-triggered TestFlight/EAS build (iOS) and Play internal track (Android).
   `BUILD_NUMBER` is minted per run.
6. **TestFlight checks specific to this PR.**
   - End a life, tap Share. The share sheet should now offer **Save Image**. Saving should show
     the add-only Photos prompt once, and the picture should land in Photos (REL-7). If it
     doesn't appear, leave the key in (it is harmless) and record it.
   - ATT prompt answered before any ad loads, and UMP never shows on top of it.
   - Death screen: kill a character and confirm the death sticks. Hand over to an heir, then
     check the estate copy against what arrives.
   - Fresh Quick Play with no home: Home shows the countdown and points at the $45 room.
   - Restore Purchases with no network: it says it failed, not "Nothing to restore".
   - Load a save made on 2.18.0 (v58): it loads, checkpoints survive a backup/restore, and Time
     Machine still works.
   - Live ops: the events card shows an event for a new, a mid and a late character.
7. **Store review.** App Review sees a new purpose string
   (`NSPhotoLibraryAddUsageDescription`). If App Store Connect asks, confirm the Photos answer in
   the App Privacy questionnaire is "not collected" (add-only, nothing leaves the device).
   Check the Play Console Data safety form against `support-site/privacy.html`.
8. **Release day.** Once the build is live in both stores:
   - Delete `pendingRelease` from the 2.19.0 entry in `lib/config/changelog.ts`.
   - In the same change, move LATEST on `support-site/whats-new.html` to
     "App Store <new> · App version 2.19.0", with the 2.18.0 entry under "Earlier".
     `__tests__/support/whatsNewFresh.test.ts` fails until both halves are done.
   - Fill the store version and build numbers into the `WHATS_NEW.md` heading.
   - Post the release with `npm run discord:sync` (plan first).
9. **Live ops after release.** Run `npm run check:liveops` weekly. The published calendar ends in
   April 2027. Extend `support-site/liveops.json` before the 14-day floor trips, and keep any
   rolling 7-day window per stage at or under the 900-gem budget
   (`__tests__/liveops/claimBudgetRollingWeek.test.ts`).

