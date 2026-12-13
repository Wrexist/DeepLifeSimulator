# Swarm 3 audit: Work, Life, Profile, Settings (WLP)

Auditor pass, 13 December 2026, branch `claude/swarm3-audit` (= main, 2.21.0). Shots: `swarm/design/shots/a10c/work__*`, `life__*`, `profile__*`, `settings__*` (118 PNGs, all opened). Read-only; one throwaway render test lived in `/tmp/wlpt/` (outside the repo).

## Summary
- 1 P1: a player who rents a scooter (or owns a moped or car but no $450 bike) sees both delivery gigs locked with "Need Bike". The reducer accepts them. The rental, which costs money, unlocks nothing on screen. I confirmed this with a render test.
- 6 P2: "Your next step" shows pay cuts to an employed player; the crime record card sits on the legal tab; the trophy shelf gives no sign that achievements are ready to claim; the child sheet prints raw enum values ("highSchool"); crime talent Unlock fails silently when the player is short of cash; the pregnancy announcement and the family-planning refusal use the native OS alert, with emoji, and the guard test never scans `contexts/`.
- 10 P3: copy, labels and one missing Reduce Motion path.
- The known gaps (`acceptance-gaps.md`, `stage-10-report.md` §5) are not repeated. Of those still visible in a10c: "Disc…" in Report a Problem, the two stages on Crime, the store rows in Settings, and the Profile sub-sheets.

## Findings

### WLP-1 · P1 · Delivery gigs stay locked ("Need Bike") for scooter renters and for moped or car owners without a bike
- **Evidence.** `app/(tabs)/work.tsx:347-361` `getMissingRequirements` counts an item requirement as met only when the item is owned. `streetJobLocked` (`:407`) and the card's lock reason (`:535-552`) both use it. The reducer (`contexts/game/actions/JobActions.ts:477-498`) treats `bike` as met by any transport tier for `TRANSPORT_GOVERNED_JOB_IDS` (`delivery`, `food_delivery`). The UI never applies that rule. `initialState` ships `bike` with `owned: false` (`initialState.ts:757`), and both delivery jobs require `['bike']` (`:171`, `:289`).
- **Confirmed.** I rendered `Work` with `vehicles: [scooter_rental_basic]` and the bike not owned, then opened Street Hustle. `street-job-delivery` came back as `{"locked":true,"lockReason":"Need Bike","line":"Need Bike","reward":"$61"}`. The $61 is the scooter-tier pay, so the card even quotes rental pay while refusing the job.
- **Repro.** Start a fresh life (no bike). Go to Work › Street Hustle and tap Rent on City Scooter Pass, which charges $5 now and $18 a week. TransportCard then says "Rented scooter · delivery pays 70%", but Delivery Cycle and Food Delivery still show "Need Bike" with disabled buttons. A Leased Moped ($75/wk) or a bought car without a bike fails the same way. The whole reason for the rental (TransportCard's header comment: "the way in" for a $200 wallet) is unreachable from the screen.
- **Why a10c hides it.** Both fixtures own a bike (`work__street-hustle__fresh.png` shows "Your own bike").
- **Fix.** Export one predicate from `JobActions.ts`, for example `streetJobMissingItems(state, job)`, built from the reducer's `satisfiedByTransport`. Call it in the reducer and in `getMissingRequirements` / `streetJobLocked`, so the gate, the label and the charge cannot disagree. The same change should take `MAX_STREET_JOB_RUNS_PER_WEEK` (still hardcoded `3` at `work.tsx:470, 538`) from the export.
- **Files.** `contexts/game/actions/JobActions.ts`, `app/(tabs)/work.tsx`.
- **Test.** Yes. Add to `__tests__/work/workStage.render.test.tsx`: no bike plus a scooter rental means `street-job-delivery` is not locked. No transport at all means it is locked.

### WLP-2 · P2 · "Your next step" offers an employed player a pay cut, and hides the ceiling that justifies it
- **Evidence.** `lib/work/nextStep.ts:166-168`: the `oneGate` rows are selected on `ceiling > currentPay` and say nothing about start pay. Every row prints `startPay` as its number. When the row is gated, its line is the gate (`work.tsx:959-963`, `:853-855`), so "Tops out" is never shown. In `work__career__late.png` / `-scroll1`, an Engineering Manager on $3,750/wk gets "Your next step": Research Assistant $1,438/wk, Analyst $2,406/wk, Resident $1,438/wk.
- **Scenario.** The research ladder (`advancedCareers.ts:93-125`) needs 520 weeks to reach Principal Investigator at $3,450 base. "Next step" is offering roughly ten years of lower pay, and the reason (the ceiling) is not on the row.
- **Fix.** On a gated row, show the gate and the ceiling together ("Scholar achievement · tops out $X/wk"). For an employed player, either keep only rows with `startPay >= currentPay` in `next`, or retitle the section "Longer paths" when every row starts below current pay.
- **Files.** `lib/work/nextStep.ts`, `app/(tabs)/work.tsx`.
- **Test.** Yes, in `lib/work` / `__tests__/economy`: an employed state's `next` contains no row with `startPay < currentPay`, or the rendered line contains "Tops out".

### WLP-3 · P2 · The criminal-record card is on the legal Street Hustle tab; Crime Jobs shows no wanted level, XP or arrest penalty
- **Evidence.** `work.tsx:1248-1288`. The one card that shows criminal XP to the next level, `wanted N`, "+X% chance of being caught" and the "−X% on job applications" background check renders only under `activeTab === 'street'`. The Crime segment (`:1391-1476`) shows only "Criminal level N · jobs · 0/8". The card's own comment says it is "shown whenever the player has done any illegal work". Crime jobs moved to their own segment, and the card stayed behind.
- **Repro.** Do one crime job that raises wanted. On Crime Jobs, the wanted level and arrest bonus appear nowhere. Switch to Street Hustle (legal gigs) and they appear there.
- **Fix.** Move the record block into the Crime segment, under the Underworld stage. Keep a one-line "Wanted N: −X% on job applications" note on Career if the hiring penalty should stay visible where it bites.
- **Files.** `app/(tabs)/work.tsx`.
- **Test.** Yes. Render with `criminalXp > 0, wantedLevel 2`, open the Crime tab, and expect the "chance of being caught" text.

### WLP-4 · P2 · The trophy shelf never says achievements are ready to claim (needs a count on the late fixture)
- **Evidence.** `components/profile/TrophyShelf.tsx` renders the claimed shelf and `claimed / total` only. Achievements must be claimed by hand (`AchievementsProgress.tsx:277` computes `readyToClaim`, `:477` `onClaim`), but Profile shows no count, badge or line for them. The Legacy Pass row on the same screen does show `ClaimableBadge`. In `profile__profile-tab__late*.png`, a $13.73M, married, top-of-ladder life shows "Your first trophy will stand here. 0 / 159".
- **Scenario.** The player earns trophies and never learns they are waiting, because the only path is Profile › trophy card › the full list. Needs check: I did not count `readyToClaim` on `st_late2`. The UI gap is real whatever the fixture count.
- **Fix.** Pass `readyToClaim` into `TrophyShelf`. Show "N ready to claim" in place of the empty-shelf line, and the same `ClaimableBadge` the Legacy Pass row uses.
- **Files.** `app/(tabs)/progression.tsx`, `components/profile/TrophyShelf.tsx` (share the predicate with `AchievementsProgress`).
- **Test.** Yes. Render with one achievement at progress 1 and unclaimed, and expect "1 ready to claim".

### WLP-5 · P2 · The child sheet prints the raw education enum ("highSchool", "specialized", "none")
- **Evidence.** `components/FamilyTab.tsx:990` reads `{child.educationLevel || 'None'}`. The stored values are `'none' | 'highSchool' | 'university' | 'specialized'` (`contexts/game/types.ts:82`), written at 18 by `settleAdultOutcome` (`lib/legacy/childSimulation.ts:84-91`) through `applyChildAging`. So every adult child's sheet reads "highSchool" or "specialized", and a settled child with no schooling reads lowercase "none". A minor, like Kid Jordan at 8 in `life__family-sheet__child-profile.png`, reads "None" while of school age.
- **Fix.** Add a label map (`none` "No degree", `highSchool` "High school", `university` "University", `specialized` "Specialist training"). For minors, derive "School" or "Not yet in school" from age.
- **Files.** `components/FamilyTab.tsx`.
- **Test.** Yes. Render the child sheet with `educationLevel: 'highSchool'` and expect "High school".

### WLP-6 · P2 · Crime talent Unlock does nothing when cash is short: no gate, no message, no save
- **Evidence.** `components/SkillTalentTree.tsx:164-170`. `canUnlockNode` checks points, level and prerequisites, not money. The sticky CTA shows "N pt • $N00" (`:391-398`). `handleUnlock` (`:232-239`) calls `unlockCrimeSkillUpgrade`, and its updater returns `prev` when `money < cost` (`JobActionsContext.tsx:152-154`). The selection then clears with no toast. A successful unlock spends money but never calls `saveGame()` (CLAUDE.md §4.1). The node `requires` chain is also not re-checked inside the updater; only the UI checks it.
- **Repro.** Hold $50, reach stealth Lv 3 with a point free, select a "3 pt" node and tap "Unlock … $300". The sheet deselects and nothing else happens.
- **Fix.** Add `money >= pointsCost*100` to `canUnlockNode` and show "Need $X more" as the locked reason. Have `unlockCrimeSkillUpgrade` return `{success, message}` and toast it. Re-check `requires` in the updater. Call `saveGame()` on success.
- **Files.** `components/SkillTalentTree.tsx`, `contexts/game/JobActionsContext.tsx`.
- **Test.** Yes, a render test of the tree at low cash: the CTA is absent and the reason names the cash.

### WLP-7 · P2 · The pregnancy announcement and the family-planning refusal are native OS alerts with emoji, outside the guard test's reach
- **Evidence.** `contexts/game/SocialActionsContext.tsx:182` calls `Alert.alert('Family Planning', blocked)`, and `:239` calls `Alert.alert('🎉 Wonderful News!', 'You and … are expecting a baby! …')`. `__tests__/tooling/noNativeAlertInGameUI.test.ts` scans only `app`, `components` and `src`, so `contexts/` is invisible to it.
- **Impact.** This is the only confirmation of "Try for Baby" (`FamilyTab.tsx:509-511` ignores the return value). It breaks the plain rules (emoji, exclamation marks). It fires from inside a gameAlert button's `onPress`, while the in-game alert Modal is closing: on iOS that is the nested-presentation shape `nestedAlertHosts.test.ts` exists for (needs device check). On the web preview, `Alert.alert` does nothing, so the tap shows no result.
- **Fix.** Have `haveChild` return its result (the context type says `=> void` while the implementation returns an object). Show the outcome in `FamilyTab` with `gameAlert` or a toast, in plain copy ("Alex is expecting. The baby is due in about 10 weeks."). Add `contexts` to `SCAN_DIRS` in the guard test.
- **Files.** `contexts/game/SocialActionsContext.tsx`, `components/FamilyTab.tsx`, `__tests__/tooling/noNativeAlertInGameUI.test.ts`.
- **Test.** Yes. Widen the guard: it fails today on `SocialActionsContext.tsx (2)`.

### WLP-8 · P3 · A crime job is named "Street Hustle", the same as the segment beside it
- **Evidence.** `initialState.ts:189` (`pickpocket_basic`). The Crime Jobs tab lists "Street Hustle · Need Stealth Gloves" next to a segment labelled "Street Hustle" (`work__crime-jobs__fresh-scroll1.png`).
- **Fix.** Rename it to "Pickpocket". The catalogue is stored by value, so the rename needs the v54-style adopt-name step for this known id, or a display-name map keyed on id.
- **Files.** `contexts/game/initialState.ts`, `utils/saveMigrations.ts` (or a label map in `work.tsx`).
- **Test.** Yes.

### WLP-9 · P3 · Parenting quota reads "3/3 this week" when all three are still left
- **Evidence.** `FamilyTab.tsx:863-871` shows `remaining/MAX`. `life__family-sheet__child-profile.png` shows "3/3 this week" with every activity still enabled. Elsewhere in the app, "N/M this week" means used (street pips "0/8 this week", hobbies "0/3").
- **Fix.** Write "3 left this week", or show used/max like the rest of the app.
- **Files.** `components/FamilyTab.tsx`.
- **Test.** Yes, a text assertion.

### WLP-10 · P3 · The Crime Jobs fold says "19 available" and counts locked jobs
- **Evidence.** `work.tsx:1462` builds `${criminalStreetJobs.length} available`, but most rows are locked (`work__crime-jobs__late-scroll2.png`: "Requires Criminal Lv 2/3", "Need …").
- **Fix.** Count `!streetJobLocked(j)` for "available", or say "19 jobs".
- **Files.** `app/(tabs)/work.tsx`.

### WLP-11 · P3 · Exclamation marks in this area's copy (plain rules)
- **Evidence.** `market.tsx:137` "Purchased X!" and `:359` "Ate X! +…". `JobActions.ts:1182` "Congratulations! … start immediately!", `:1341` "Congratulations! You've been promoted to …!" and `:1439` "Raise approved!". `PursuitActions.ts:180-183` "mastered!" / "- Lv N!" / "leveled up to N!". `FamilyTab.tsx:531` "Expecting a Boy!", in a hardcoded pink `#EC4899`. Also, Smart Notifications' "Perfect Week! Amazing!" text is already listed under P2 in the known gaps.
- **Fix.** Use sentence statements ("Bought the Bike.", "Promoted to Senior Engineer: $X/wk.").
- **Test.** A content lint over these files is possible.

### WLP-12 · P3 · The crime talent sheet slides in with no Reduce Motion path
- **Evidence.** `components/SkillTalentTree.tsx:186-219` animates `translateY` in and out, with no `useReducedMotion` check. It is the only animated sheet in this area without one; `SkillTreeModal` and `LegacyPassModal` have them.
- **Fix.** Under Reduce Motion, set the values directly (a fade only), or move the sheet onto `Sheet`.
- **Test.** Yes, with mocked reduced motion.

### WLP-13 · P3 · Restart Game's buttons read "No / Yes"
- **Evidence.** `components/settings/DangerZone.tsx:178-186` and `settings__restart-game__confirm.png`. A destructive, irreversible action should name itself.
- **Fix.** Use "Cancel" and "Restart and delete this life". `confirmRestart` also has no in-flight guard, so a double tap runs the stash/delete sequence twice. Add a `busy` ref.
- **Files.** `components/settings/DangerZone.tsx`.

### WLP-14 · P3 · The chapter card repeats its goal ("Earn $500" / "Earn $500 of your own")
- **Evidence.** `profile__profile-tab__fresh.png`. `ProfileChapterCard.tsx:96-101` prints the goal title and the goal description, and for this goal they say the same thing. No progress toward the amount is shown, while the fresh life holds $1,500 that does not count, which reads as a bug.
- **Fix.** Keep the title and use the goal's progress as the line ("$0 of $500 earned. Starting cash does not count.").
- **Files.** `components/profile/ProfileChapterCard.tsx`, `lib/progress/lifeChapters.ts`.

### WLP-15 · P3 · The Legacy Pass deep link opens only once
- **Evidence.** `progression.tsx:136-139` depends on `params.openPass`. After the first `?openPass=1` (`PremiumPassPromo.tsx:121`), a second push with the same value changes nothing, so the effect does not re-run. Life solved the same problem with a `ts` nonce (`life.tsx`).
- **Fix.** Add `&ts=${Date.now()}` to the push and key the effect on it.
- **Files.** `components/PremiumPassPromo.tsx`, `app/(tabs)/progression.tsx`.

### WLP-16 · P3 · Rent reads "$45 /wk" and every other weekly price reads "$140/wk"
- **Evidence.** `lib/market/possessions.ts:119-121` inserts the space. Diet plans, careers and transport use "/wk" with no space (`life__market__fresh-scroll3.png` against `life__health__fresh-scroll2.png`).
- **Fix.** Drop the space, or apply one spacing everywhere.
- **Files.** `lib/market/possessions.ts`, its test.

### WLP-17 · P3 · The street-job feedback timer is returned from an event handler and never cleared
- **Evidence.** `work.tsx:315-322`: `return () => clearTimeout(timeoutId)` inside `handleStreetJob`. The return value is discarded, so the 3 s `setWorkFeedback` fires after the tab unmounts, for example on jail redirect. Health uses `useTimerManager` for the same job.
- **Fix.** Use `useTimerManager().setTimeout`.
- **Files.** `app/(tabs)/work.tsx`.

## Capture requests
1. **No bike, scooter rented (WLP-1).** Fresh fixture with `items.bike.owned=false`. Work › Street Hustle › tap Rent on City Scooter Pass, then screenshot the Delivery Cycle and Food Delivery rows.
2. **Achievements browse.** Profile › tap the Trophies card. `profile__achievements*` and `achievements-card*` show the Profile tab, so the tap missed.
3. **Settings › Life Goals.** `settings__life-goals-tab__*` shows Settings unchanged.
4. **Work › Manage** (the job action sheet) on the late fixture. Also **Work › Crime Jobs › tap the Stealth ring** (talent tree), with cash under $300 and a point free, then tap a node.
5. **Job row expanded.** Tap the chevron on a Career row. `work__job-details__expanded.png` and `work__apply-job__sheet.png` show the plain Career page.
6. **Adult child sheet.** Late fixture with a child aged 18 or over: Life › Family › tap the child, for the WLP-5 label.
7. **Health activity feedback.** Life › Health › tap Walk in Park and screenshot within 1 s. `life__health-activity__done.png` shows no feedback.
8. **Market possession sheet.** Life › Market › tap the Bike tile. Also the **new-home AcquireSheet**: fresh fixture, tap Shared Room.
9. **Profile › Prestige row** when prestige is not available (the prestige shop), on a life with prestige level 1 or higher.
10. **Profile › Your Story › Journal and Share.** None captured.

## Checked and fine
- **Work.** Promote, Ask for a raise, Quit and advanced-career Apply all re-check against `prev` (§4.4). Raise rolls are seeded. Street pay and odds come from `getStreetJobTerms`, so card and charge agree; the 0.8x fresh-to-late street pay difference is the jobless 1.25x bonus, not a bug. The weekly caps (8 total, 3 per job) are enforced in the reducer and shown as pips. The odd-jobs fold works above $50k (designed for beg, dumpster and panhandle only). The requirement truncation "Master's Degree and …" now wraps.
- **Health.** Price and energy go through `policyAdjustedActivityPrice` and the commitment modifier, the same helpers the action charges with. Treatment leads when sick. Diet plan pricing matches v53 ($20/day = $140/wk).
- **Market.** Buy, sell and food prices come from `getItemPurchasePrice` / `getFoodPurchasePrice`. No buy-sell arbitrage: the most favourable buy is 0.85 × 0.9 = 0.765, against a sell rate of 0.5. Satiety-scaled food chips. Move-out and switch-tier confirmations. The AcquireSheet opens only on a successful rent.
- **Family.** Parenting is atomic and saves. Household mood is computed as documented. The partner contribution ($364/yr from a $1,500/yr spouse = 25% / 52 × 52) is correct. The `bond 8…` truncation is fixed.
- **Profile.** One modal mounted at a time. The chapter kicker uses the subtitle ("Chapter 1 · Fresh Start"). Hobby practice is atomic and charges the commitment-adjusted energy the button quotes. Commitment changes are gated on `weeksLived`. Life skill purchases happen in one updater. Legacy Pass claims run through pure helpers, and the season window is real time by design.
- **Settings.** The Discord reward is exactly once (device marker plus in-state flag, idempotent grant), and shown equals granted ($137.3K = 1% of $13.73M, capped at $250K). Restart deletes the slot under the save lock. Dev tools are gated on `__DEV__` or the env flag. The redeem and help flows open. What's New shows 2.20.0 only because the capture (06:05) predates the release commit (12:17) that added 2.21.0.
- **Prison.** Every tab except Work is blocked, so Profile and Life actions cannot run while jailed.
- **Known and still visible, not re-graded.** The two stages on Crime, Report a Problem's "Disc…", Life Skills and Commitments and Notifications in their audit-time state, the store rows and Life Goals duplicated in Settings, and the prestige row repeating the card on Profile.
