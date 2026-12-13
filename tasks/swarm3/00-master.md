# Swarm 3: master list and fix plan - 13 December 2026

Owner: "Make a massive swarm with agents to audit what we can do better and make the app perfected in the smallest detail ... fix all ... always bug test after". Branch `claude/swarm3-audit` from main (release 2.21.0, the redesign).

Ten read-only auditors wrote `01`-`10` in this folder. Every finding has file:line evidence; P1s and most P2s were confirmed by probe tests or computation.

## Totals

| Report | P0 | P1 | P2 | P3 |
|---|---|---|---|---|
| 01 Home, HUD, Next Week | 0 | 2 | 6 | 10 |
| 02 Work, Life, Profile, Settings | 0 | 1 | 6 | 10 |
| 03 Apps | 0 | 0 | 9 | 13 |
| 04 Onboarding, store, moments | 0 | 1 | 8 | 15 |
| 05 Economy | 0 | 1 | 2 | 5 |
| 06 Save, loop, stability | 0 | 0 | 2 | 3 |
| 07 Social, legacy | 0 | 4 | 2 | 1 |
| 08 Careers, events, money plumbing | 0 | 1 | 2 | 4 |
| 09 Accessibility, performance | 0 | 0 | 9 | 7 |
| 10 Copy | 0 | 1 | 5 | 9 |
| **Total** | **0** | **11** | **51** | **77** |

## P1 list
- HOME-1 HUD date sticks on "wk 4" for two weeks four times a year (months with a fifth week).
- HOME-2 Welcome-back bonus still farmable with the device clock (amount grows with the clock gap).
- WLP-1 Delivery gigs show "Need Bike" to scooter/moped/car owners the reducer accepts.
- OSM-1 Legacy Pass upsell names "3 Youth Pills" waiting when only gems are.
- ECO-1 Death-screen rewind leaves the stock board on the abandoned timeline (buy on one, sell on the other).
- SOC-1 Life Ambition gems pay again after Restart / new life.
- SOC-2 Spark Rewind + re-like farms ~725 gems of achievements.
- SOC-4 Prestige drops the Mindset for the whole next life.
- SOC-5 Chapter and first-prestige scenario gems pay again on every Restart.
- CEM-1 A stale job-offer letter hires the player after quitting, while retired, or in jail.
- TXT-1 Phone/computer purchase dialogs promise apps that stay chapter-locked.

## Owner decisions (13 Dec, AskUserQuestion)
1. Chapter/scenario gems: **pay once**. Implemented as a paid-record that travels wherever gems travel (Restart, new life, prestige, heirs), so no reward pays twice.
2. Spark: **fix the farm and lower the dating achievement targets** to what a life's 52 profiles can reach.
3. Dark Web: **made-up names** instead of Netflix/Spotify.
4. Bank Pro: **add the weekly ad cash bonus** (same gate as the phone Bank).

## Fix waves (disjoint file ownership)

Wave A, logic (one save-format owner: F2 alone may add a STATE_VERSION bump):
- **F1a** save/rewind: ECO-1, SAV-1..5, OSM-3 (death-screen price). `GameActionsContext` save/rewind paths, `DeathPopup`, checkpoint/auto-checkpoint, save backup/restore, sidecar.
- **F1b** banking/economy: ECO-2..8, APP-3 (Bank Pro ad bonus), APP-1's Bank CD line. `lib/banking`, `BankApp`, `AdvancedBankApp`, family business, vehicles weekly.
- **F2** social/legacy: SOC-1..5, SOC-7, owner decisions 1 and 2. `newLifeCarryOver`, Spark actions/achievements, `prestigeExecution`, chapters, ambitions; save field + migration if needed.
- **F3** careers/events/plumbing: CEM-1..3, CEM-6, WLP-1, WLP-3, WLP-6, WLP-8..10/16, HOME-2. `lib/mail/resolve`, `JobActions`, `work.tsx`, liveops objectives, challenges, crime talents, `welcomeBackBonus`.

Wave B, UI (after or alongside A where files do not overlap):
- **U1** Home/HUD: HOME-1, HOME-3..8 and P3s, A11Y-8, PERF-2.
- **U2** Life/Profile/Settings: WLP-4, WLP-5, WLP-7/TXT-5, WLP-11..15, SOC-6.
- **U3** Apps: APP-1 (except Bank), APP-2, APP-4..22, CEM-4, CEM-7, owner decision 3, A11Y-3, A11Y-6/7 in app sheets.
- **U4** Onboarding/store/moments: OSM-1, OSM-2, OSM-4..24 (not OSM-3), TXT-2.

Wave C, cross-cutting (after A and B, because they touch many files):
- **C1** accessibility/performance: A11Y-1, A11Y-2 (+ guard), A11Y-4/5, A11Y-9..13 remaining, PERF-1, PERF-3.
- **C2** copy: TXT-1, TXT-3, TXT-4 (+ ratchet), TXT-6, TXT-7..15, CEM-5.

Then: independent jury on the whole diff, full suite in-band, all gates, full-app before/after capture with popups closed (sample checked by eye), report, PR.

## Handoffs collected (for the integration step)
- U2-1: wire `reconcileChildBondsAfterTick` into the weekly children merge in `GameActionsContext.tsx` (~3831-3870) and keep the reconciled score; add a 10-week tick test (finishes SOC-6). Do after F1a and F3 release that file.
- U2-2 -> C2: emoji check over `Alert.alert` / `gameAlert` arguments in the copy ratchet.
- U2-3 -> C2: WLP-11 exclamation marks in `market.tsx`, `JobActions.ts`, `PursuitActions.ts`.
- U2 owner -> C1: `ClaimableBadge` pulses (Legacy Pass row) against the no-pulse rule.
- F1a-1: `services/cloudBackup.ts` cloud restore to a slot: call `saveQueue.discardSlot(slot)` after its `forceSave` (SAV-4 second half). Integration step.
- F1a owner: rewind keeps market prices live (save, board and holdings agree; matches crypto). Alternative: rewind prices and re-point the board.
- F1b-1: ECO-3 tick side in `contexts/game/actions/weekly/applySavingsGoals.ts`: use `goalCompletionReward` / `goalOldEnoughForReward`. To close the remaining farm without a format change: pay the completion reward only on the tick where `currentWeek - completedWeek === GOAL_REWARD_HOLD_WEEKS` (e.g. 4) and the goal still holds its target; withdrawing earlier forfeits it. Integration step.
- F1b-2: `components/mobile/Hustle/screens/CompanyDetailScreen.tsx` ~768: disable Manage rows when `familyBusinessManageWouldChange` is false (U3 file; integration).
- F1b-3: ECO-6 company valuation from the paid figure (`lib/economy/passiveIncome.ts`, `lib/progress/achievements.ts`). Integration.
- F1b-4: ECO-7 `payDownCard` in `BankingActions.ts`: route savings through `bankSavings` + death guard. Integration.
- F1b-5: `components/banking/AccountRow.tsx:251,352` life-week CD line (U3 owns AccountRow; message sent or integration).
- F1b owner: loan APR floor now 5.75% (savings cap + 0.25 pt), so no loan prices under the best savings rate.
- F3-1: `applyMailLapse` prefixes "You started without replying." even when the hire was refused; skip the prefix on refusal. Integration.
- F3-2: optional: close the open offer letter when `applyCareerApplications` hires on the tick (cosmetic now). Integration.
- F3 owner: welcome-back $100 floor still pays once per played week for unemployed players (bounded by game weeks now).
- F3 process: briefly `git checkout` of the shared GameActionsContext during a parallel run; verify F1a's SAV-1 and U2/F3 blocks are intact at integration.
- U3-1: register `useAppBack(subView != null, () => setSubView(null))` in `BankApp.tsx` and `AdvancedBankApp.tsx` sub-views (APP-2 for the banks); APP-11 in Bank Pro. Integration (F1b is done).
- U3 owner: avatar seed prefers the "Player" handle (changing it re-rolls faces on saves without a stored avatar); APP-17 plinth height device check; old saves keep the real-brand listings until the market rotates (~5 weeks).
- F2-1: `components/LifeChapterCard.tsx` must use `chapterRewardFor(gameState, chapter)` and hide gems when `gemsAlreadyPaid`. Integration.
- F2-2: Legacy Pass XP sources line -> sent to U4 (owns LegacyPassModal).
- F2-3 -> C2: chapter-complete notification title starts with an emoji ("📖") in `applyChapterProgress.ts`.
- F2-4: `art/achievement-illustrations-v2/catalogue.json` lists old dating targets (metadata; update at integration).
- F2 owner: chapter cash still pays every life (gems once per account); scenario gems pay on the account's first prestige only; ambition carry blocks cash and points too, like prestige.
- F2-2 (U4 ended before reading it): render `legacyPassXpSourcesLine()` in `LegacyPassModal.tsx` near "XP to next tier". Integration.
- U4-1: move the `components/store/storeCopy.ts` display overrides into their sources (`utils/iapConfig.ts` names/descriptions only, `lib/offers/catalogue.ts`), then delete the overrides; `services/IAPService.ts` "Purchase successful!" strings -> "{name} added." Display text only, never ids/prices/SKUs. Integration.
- U4 owner: OSM-17 the 500 and 1,000 gem packs give fewer gems per dollar than the 100 pack.
- U1-1: HOME-13 event chips promise gains a full vital cannot take: cap in `eventChoiceChips` (lib/events/eventStage.ts), not in `previewEventStatDelta` (a test pins it). Integration.
- U1-2: WelcomeBackPopup six icon colours and unused glow/pulse anims. Integration.
- U1-3 -> C2: "N day streak" vs "Play streak" wording (i18n `game.dayStreak`).
- U1-4 -> C1: `hooks/useLiveOps.ts` selects the whole state; IdentityCard recomputes while closed once opened.
- U1-5: `lib/simulation/ComprehensiveGameSimulator.ts:2384` treats week > 4 as invalid (dev tooling). Integration.
- U1 owner: HOME-18 the Decisions inbox locks you into every queued decision; a "Later" after each answered event would match the pill's "Review".
- Lint ratchet: 589 vs ceiling 578 after waves A/B (new warnings from agents' changes) -> must be back under 578 before the PR.
- I2 done (F1b-2, U3-1+APP-11 via lib/economy/lifeTaxYear.ts, F2-1, F2-2, F2-4, U4-1 storeCopy deleted + lib/shop/purchaseCopy.ts, U1-2). Handoffs:
  - I2-1 -> C2: `components/banking/TaxStatement.tsx:187-188` "Nothing to file" still prints the absolute tax year; switch to `lifeTaxYear` with a `lifeStartWeek` prop from both banks.
  - I2-2 -> C2: "Purchase Failed" (GemShopModal) vs "Purchase failed" (OfferCenterModal).
  - I2 owner: Bank Pro tabs are not in the back stack; back from a non-overview tab closes the app.
  - Optional: old dating numbers in art/achievement-illustrations-v2/*-review.html (historical).
- I1 done (U2-1, F1a-1, F1b-1 incl. manual path, F1b-4, F3-1, U1-1, U1-5, integrity confirmed). Handoffs:
  - I1-1 ECO-6 NOT applied: the agent's edit to `utils/netWorthItemisation.ts` was blocked by auto mode (outside its scope). Prepared diffs in /tmp/eco6_*. Surfaced to the owner; not applied by the orchestrator.
  - I1-2 F3-2: close the offer letter when `applyCareerApplications` hires.
  - I1 owner: several goals finishing the 4-week hold in one week -> only one pays; goal money earns ~1%/cycle, capped ~$26k/yr.
- Orchestrator (owner approved "Ja fortsätt", 16:14): ECO-6 applied from I1's prepared diffs. `lib/economy/companyIncome.ts` leaf (re-exported from passiveIncome), `netWorth` and `utils/netWorthItemisation.ts` both value a company on `companyWeeklyIncomeFor` x 52 (soft cap left out on purpose). Knock-ons updated: netWorthOwnershipAndStaking (1.025 default overlay), netWorthItemisation VIS2-2, prestigeChainGate fixture (employees 200), two source-grep tests -> companyIncome.ts. New test companyValuePaidFigure.
- Orchestrator: savings goals - every goal whose 4-week hold ends pays its cash; happiness once a week; one notification for the week. The old one-a-week cap guarded the fill/withdraw farm, which the hold + minimum age now close.
- C1 done (A11Y-1 cached motion store lib/a11y/motionPrefs.ts, A11Y-2 + reduceMotionGuard, A11Y-4/5 + textContrastTokens, A11Y-9..13 (11 partial), PERF-1 incl. useLiveOps/IdentityCard + identitySelectorGuard, PERF-3; new ui metric tinyFontSizes 28). prestigeGateAgreement fixture fixed by orchestrator (ECO-6 cap, employees 200). Handoffs:
  - C1-1: OfferCenterModal slide -> fade under reduce motion; remove from KNOWN_UNGATED_SLIDE.
  - C1-2: market.tsx `useGameSelector((s) => s)` narrow or reason; remove from HANDED_OFF.
  - C1-3: GemShopModal "${label} tab" read twice; drop " tab".
  - C1-4: A11Y-3 AccountRow 44pt buttons, labels naming the account, larger label font. A11Y-7 open.
  - C1-5: PERF-2 TopStatsBar dead glow loops (U1 said deleted - verify). PERF-1 follow-up useAchievements/Profile/Work (later).
  - C1-6: JailScreen 2 import/no-duplicates warnings (utils/grammar) from C2.
  - C1 owner: Pulse live ring (semantic or decorative?); ClaimableBadge white 11pt on accent.danger ~3.8:1.
- C2 done (TXT-1 deviceAppsLine, TXT-3 withArticle numbers, TXT-4 noExclamationInGameCopy 327 -> 18, TXT-6 Help facts, TXT-7/8/10/11/13/14/15, TXT-12 partial, U1-3, I2-1, I2-2, Bank Pro back to overview). Handoffs:
  - C2-1: GameActionsContext 6 "!" (baby born, lucky week x3, living together); lower EXCLAMATION_CEILING by 6.
  - C2-2: a/an in lib/banking/operations.ts:1103 and BankingActions.ts:316 -> withArticle.
  - C2 owner: TXT-9 product-name spelling; TXT-10 duplicate-goal achievements; ambition/luxury emoji icons. TXT-12 rest (IdentityCard ~30 labels, ActivityCommitmentModal) open.
- Cleanup done: C2-1 (ceiling 12), C2-2, C1-1, C1-2 (market narrowed), C1-3, C1-4 (already fixed, test added), I1-2 (closeOfferLetterOnHire), TXT-12 mostly, lint 587 -> 565 (MAX_WARNINGS 565), ui ceilings lowered (hex 314, rgba 105, gradients 3, durations 13).
- Jury B (UI/copy/a11y/perf): 0 P0, 0 P1, 7 P2: (1) exclamation guard blind to JSX text + whole-file IN_WORLD_VOICE; (2) reduceMotionGuard whole-file exempt, misses braced 'slide'; (3) identitySelectorGuard single-line, ceiling not pinned; (4) useAppBack same-commit ordering (latent, document); (5) "proud owner" + emoji in LuxuryActions:131, VehicleActions:285; (6) "Tax · Year N" vs "Tax year N"; (7) StockRow blank owned meta line.
- Jury A (logic/save/economy): 0 P0, 0 P1. P2-1 savings goal completed in the 4 weeks before update can pay twice (one-time, <= ~$500 x 4); stale SPENT_GOAL_RETENTION_WEEKS comment. P2-2 pre-v60 chapter gems can pay once more (by design, owner note).
- Jury fixes (orchestrator): B5 'Bought a/an X.' (no emoji), B6 'Tax year N' both banks, B7 StockRow owned meta only when it has content, B1 exclamation guard scans JSX text, B2 slide guard: braced forms + no comment exemption (3 dev tools named), B3 identity guard multi-line + pinned count, B4 useAppBack constraint documented, A stale retention comment. A P2-1 accepted and documented (one-time double savings bonus for goals completed in the 4 weeks before the update). Full suite before jury fixes: 1334 suites, 14,597 passed, 0 failed.
