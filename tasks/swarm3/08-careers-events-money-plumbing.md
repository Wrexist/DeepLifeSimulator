# Swarm 3 · 08 · Careers, events, money plumbing (prefix CEM)

## Summary
- One P1: the mail job-offer resolver (`applyCareerOffer`) does not check that the application it answers is still pending. A stale offer letter, answered by the player or lapsed by the tick, re-hires someone who quit, overwrites a different current job (two careers left `accepted`), and can bring a retired player back to work. Reproduced with a probe.
- Two P2s. The same resolver never restamps `startedWeeksLived`, so a rehire keeps the old stint's tenure and skips the experience gate (reproduced). Live-ops `educations_completed` and the weekly "Scholar" challenge pay for granted degrees, which is the class `tasks/lessons.md` closed for Chapter 4 on 2026-10-23.
- Monetization plumbing (IAP grant and restore, DeepLife+ reconcile, daily gem faucets v31/v40/v46, ad orb/bank/daily-doubler/year-end gates, live-ops claim ledger) re-read and found sound. No new purchase or farm bug.
- Events: a probe over all templates at 5 wealth levels found no broken follow-ups, unknown disease ids, missing vehicle ids or "$X" text that disagrees with the money effect.

## Findings

### CEM-1 · P1 · A stale job-offer letter re-hires, overwrites the current job, or un-retires
- **Evidence:** `lib/mail/resolve.ts:78-140` (`applyCareerOffer`). The only guard is `career.accepted || prev.currentJob === careerId` (line 89). It never checks `career.applied`, `prev.currentJob` (another job), `prev.isRetired` or jail. The letter (`lib/mail/offers.ts:62-140`, `lapseChoiceId: 'accept'`, expires `week + 2`) stays open after `applyCareerApplications` auto-accepts the application (`contexts/game/actions/weekly/applyCareerApplications.ts:162-171`), because nothing resolves the letter when the tick hires. The sibling resolver `applyRecruiterLeverage` (`resolve.ts:213`) does check `career.accepted && prev.currentJob === careerId`.
- **Repro (probe, run with jest against the real modules):** apply for `fast_food` → offer letter at week 301 (expires 303) → the tick hires at 302 → the player quits (`resolveQuitJob`) and is hired as `retail` → the tick at 304 runs `applyMailLapse`. Result: `currentJob: 'fast_food'`, and both `fast_food` and `retail` are `accepted: true`. The outcome reads "You started without replying. Signed. You start immediately." `retail`'s `careerHistory` entry is never closed. Variants with the same root cause:
  - Quit with no new job: the lapse forcibly re-hires the player into the job they just left.
  - Quit and tap **Accept** on the still-open letter: re-hired with no application and no hiring roll.
  - Quit, then retire: the lapse breaks the one-way retirement latch (`JobActions.ts:1016-1020`, "no un-retire via a new job").
  - In jail: the lapse hires from a cell.
- **Fix:**
  - In `applyCareerOffer`, for `accept` and `negotiate`, return `prev` with an outcome such as "This offer is no longer open." unless all of these hold: `career.applied && !career.accepted && !prev.currentJob && !prev.isRetired && !(prev.jailWeeks > 0)`.
  - Better still, also match the letter's attempt number (`applicationAttempts`, already in the letter id) so an old letter cannot answer a newer application.
  - When the tick hires, mark the open offer letter resolved (`chosenId: 'accept'`, outcome "You started on <week>").
- **Files:** `lib/mail/resolve.ts`, `contexts/game/actions/weekly/applyCareerApplications.ts` (or `applyMail`).
- **Test:** yes. A pure test on `applyMailLapse` and `applyCareerOffer` with the four variants above.

### CEM-2 · P2 · A hire through the offer letter keeps the old stint's tenure (experience gate skipped)
- **Evidence:** `lib/mail/resolve.ts:117-125` sets `accepted: true` and never stamps `startedWeeksLived`. The other two hire paths both stamp it: `JobActions.applyForJob:1140` and `applyCareerApplications.ts:170`. `resolveQuitJob` (`JobActions.ts:1462-1472`) records the owner call of 2026-10-17: "tenure restarted by the hire (`startedWeeksLived` is re-stamped)". `applyCareerProgress.ts:232` only backfills when the value is undefined.
- **Repro (probe):** work as `legal` from week 100, quit at 400, re-apply at 500, accept the letter. `startedWeeksLived` stays 100, and `getPromotionEligibility` at L2→L3 (Paralegal Manager, `experienceRequired: 40`) returns `eligible: true` on the first day back. Through `applyForJob` the stamp would be 500 and the gate would block.
- **First hire through the letter:** `startedWeeksLived` is undefined for that week. `requestRaise` (`JobActions.ts:1376`) then reads the cooldown baseline as `-Infinity`, which is the exact "one un-cooled raise slipped in" that the comment at `applyForJob:1136-1139` says was fixed.
- **Fix:** add `startedWeeksLived: prev.weeksLived ?? 0` to the accepted career in `applyCareerOffer` (both `accept` and `negotiate`).
- **Files:** `lib/mail/resolve.ts`.
- **Test:** yes. After accept, `startedWeeksLived === prev.weeksLived`, and the probe scenario above is blocked by the experience gate.

### CEM-3 · P2 · Live-ops and weekly-challenge education objectives count granted degrees
- **Evidence:**
  - `lib/liveops/objectives.ts:140-147`: `educations_completed` reads `educations.filter(e => e.completed)`. Its comment says it deliberately matches the weekly challenge.
  - `lib/challenges/weeklyChallenges.ts:117-121` (`wc_scholar`, "Complete 2+ educations", 150 gems) uses the same read.
  - Granted degrees are written `completed: true, weeksRemaining: undefined` by the scenario seed (`src/features/onboarding/gameStateBuilder.ts:341-347`), the Legacy Shop (`lib/legacy/legacyShop.ts:484, 542`) and the prestige bonuses `early_education_access` / `legacy_education`.
  - `tasks/lessons.md` (2026-10-23, "A flag that means true cannot tell you HOW it became true") fixed this for Chapter 4 with `earnedEducationCount` (`lib/progress/lifeChapters.ts:48-51`). These two readers were missed.
- **Impact:** two live events (catalogue lines 231-236, 275 gems; 392-397, 200 gems) and the Scholar challenge start with their education leg already met for any scenario, heir or prestige life seeded with degrees. That leg pays for a grant. It is partial (the other legs still need play), so P2 rather than P1.
- **Fix:** read `earnedEducationCount(s)` in both places. Update the objective label ("Graduate {target}") so it says what is counted.
- **Files:** `lib/liveops/objectives.ts`, `lib/challenges/weeklyChallenges.ts`.
- **Test:** yes. A seeded-degree state must read 0 on both objectives, and a ticked graduation must read 1.

### CEM-4 · P3 · Politics Office: a Citizen is shown "In office" with an approval rating
- **Evidence:** screenshot `apps__political-office__late.png`. The career ladder's first row reads "Citizen · In office", and the stage hero reads "Approval · Divisive 50%" for a player who has never run. In `components/computer/PoliticalApp.tsx:366-372`, rung 0 gets `status: 'current'` when `careerLevel === 0`, and line 586 prints "In office" for any current rung. The stage number (`:540-552`) always shows `approvalRating ?? 50`.
- **Fix:**
  - For `index === 0 && careerLevel === 0`, label the row "Not in office" (or "Private citizen").
  - When `careerLevel === 0`, replace the approval hero with the next-office line, or show "No approval rating yet".
- **Files:** `components/computer/PoliticalApp.tsx`.
- **Test:** yes. A render test on a fresh politics slice should find no "In office" text.

### CEM-5 · P3 · Exclamation marks in player-facing copy (owner's plain-copy rule)
- **Evidence:** about 95 player strings in this area end in "!". Counted with a grep over message, text and title literals:
  - `lib/events/engine.ts` 36, `seasonalEvents.ts` 10, `lifeEvents.ts` 8, `nearMissEvents.ts` 5, `economyEvents.ts` 4, and 1-3 each in eight more packs.
  - `contexts/game/ItemActionsContext.tsx` 7 (for example "Doctor visit successful! Cured: …").
  - `PoliticalActions.ts` 5.
  - `JobActions.ts` 3 ("Congratulations! You've been promoted to X! …", "Raise approved! …", "Congratulations! You've been accepted… You start immediately!").
  - `CrimeActions.ts:288` "Job complete! …".
  - Choice labels include "Accept the scholarship (Free education!)".
- **Fix:** rewrite them as plain statements, for example "Promoted to X. Pay is now $Y a week.". Then add "!" to the `check:content` gate for `lib/events/**` and the action toast strings so the count cannot grow again.
- **Files:** as listed.
- **Test:** yes. Extend the content check.

### CEM-6 · P3 (needs check) · On the "nothing affordable" fallback, an event choice still applies its relationship, pet and karma effects
- **Evidence:** `contexts/game/GameActionsContext.tsx:4420-4444` sets `effectsAffordable = false` when the fallback choice cannot be paid, and skips stats (4442), approval (4885), policy, dirty money and campaign funds. The relationship (4458), pet (4518) and karma (4866) blocks do not read the flag.
- **Impact:** a broke player whose every choice costs money gets the cheapest choice's bond or karma gain for whatever cash they had.
- **Needs check:** whether any template has all choices with negative money. The probe found most events have a free choice, so this may be unreachable.
- **Fix:** gate those three blocks on `effectsAffordable`, the same as stats.
- **Files:** `contexts/game/GameActionsContext.tsx`.
- **Test:** yes.

### CEM-7 · P3 (needs device check) · Mixer rate table reads as a reversed range
- **Evidence:** `apps__dark-web__tab-wallet.png` shows "cheap fee 2%-1.5% delay 1w-1w". `components/computer/OnionApp.tsx:1324-1331` renders `base → effective` with a "→" glyph. In the capture the arrow appears as a short dash, so "2%-1.5%" reads as a range with its ends swapped, and "1w-1w" looks like a typo.
- **Fix:**
  - If the glyph renders on device, no change is needed.
  - Otherwise show only the effective figure, with the base struck or in brackets: "fee 1.5% (base 2%)".
  - When base equals effective, print one value.
- **Files:** `components/computer/OnionApp.tsx`.
- **Test:** a render-text test is possible.

## Capture requests
1. **Offer letter after quitting (CEM-1).** Fresh life → Work → apply for an entry job that does not hire instantly → Next Week until "Hired" → Work → Quit → Apps → Mail → open "Offer of employment" → screenshot (the Accept button should no longer be offered). Then press Next Week twice and capture Work (expected: still unemployed).
2. **Politics app on a fresh life**, Office tab, to confirm the CEM-4 fix on a 375 pt (SE) frame.

## Checked and fine
- **IAP:**
  - `applyProductBenefitsToState`: the entitlementsOnly restore skips quantities; the revive charge is not re-banked; the Mega Pack's mixed restore uses a synthetic ledger id (`nativeRestoreLedgerId`).
  - Subscriptions are non-idempotent and kept out of restore re-application. Verified Pro welcome followers are gated by a sticky flag.
  - Permanent perks are cross-slot via IAP only, so gem farming in another slot cannot buy anything account-wide.
- **DeepLife+:**
  - `reconcileSubscriptionBenefits`: a non-authoritative answer never revokes a bought Remove Ads, and the v52 hold ends on the first authoritative pass.
  - `claimDailyGems`: the v40 free gate and v46 member grace match the truth table; the stamp and the grant are in one updater.
- **Daily login gems** (`app/(tabs)/home.tsx:309-366`): day key, epoch and v31 week gate re-checked against `prev`. The daily ad doubler closes the popup in the same updater, so it inherits that gate.
- **Ads:** bank ad bonus (`BankingActions.claimAdCashBonus`, week gate inside the updater), orb gates (`lib/ads/orbGates.ts`), year-end break (claim latch plus updater), Pulse follower boost (weeksLived cap).
- **Live ops:**
  - `applyLiveEventClaim` is pure, and the ledger, budget and window are all read from `prev`.
  - `liveOps` carries across prestige, heir and new life (`lib/dynasty/transition.ts:44`, `utils/newLifeCarryOver.ts:158, 291`) and through a Time Machine restore, so a claimed instance cannot be re-claimed.
- **Events:**
  - Probe over `eventTemplates` and `starterEventTemplates` for 5 wealth tiers: no throws, no unknown `followUpEventId`, no bad `diseaseId`, no vehicle special without `vehicleId`, no pet effect without `relationId`, no "$X" choice text that disagrees with `money`, `campaignFunds` or `stake`. The no-effect "Continue" choices it listed are generator fallbacks for unmet state, not live choices.
  - Unaffordable choices are refused in the resolver (`isChoiceSelectable` against `prev`).
- **Careers:** `promoteCareer` and `requestRaise` re-check eligibility and cooldown inside the updater; political promotion uses the office gate on both paths; `applyForJob` re-checks pending, current job and hiring bar inside the updater; `resolveQuitJob` is idempotent.
- **Street crime:** energy, cap and jail are re-checked in the updater; an arrest seizes the take; sentences accumulate.
- **Dark web:** stage rolls are seeded per attempt; mixer double-submit is deduplicated; clean BTC cash-out is atomic.
- **Education:**
  - `enrollInProgram` re-quotes inside the updater and spends the tuition waiver once.
  - Study sessions are capped per week; jailed programs are frozen in the tick, and the Education app is unreachable in jail (the tabs redirect).
  - The study group charge goes through `applyMoneyDelta`.
- **Politics:** the embezzlement plan is week-gated, heat-scaled and skims only campaign plus clean PAC money (both come from the player's own cash or party funding, so there is no laundering loop); appointments that bar office are enforced in `runForOffice` and the promotion paths.
- **Health:** doctor and hospital cure rolls are seeded per life, week and disease; a repeat doctor visit still pays its +25 health, so it is not a dead charge.
