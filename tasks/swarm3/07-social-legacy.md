# Swarm 3 — 07 Social, family and legacy logic (prefix SOC-)

## Summary
- Area: relationships, Spark, marriage and children, heirs, prestige, dynasty, legacy contracts, Legacy Pass, achievements, chapters, ambitions, mindsets, statistics.
- Seven findings: 0 P0, 4 P1, 2 P2, 1 P3. Three were confirmed with throwaway jest proofs (deleted afterwards). Every other finding was re-read in the source.
- The worst gaps come from one recurring shape: a ledger missing at a boundary. The new-life carry-over has no record of fulfilled ambitions. Restart Game re-pays chapter gems. A Spark rewind takes back the match but leaves the lifetime counters that feed three achievements.
- A prestige silently removes the Mindset, on both the reset and the heir path. Death to heir keeps it, and there is no in-game way to pick one again.
- Gate-to-grant hygiene is good across the dynasty, contracts, endowment, vault, proposals, promotions and Legacy Pass. I found no same-batch double grants.

## Findings

### SOC-1 · P1 · Life Ambition gems are paid again after Restart Game or a fresh start from the death screen
- **Evidence:** `utils/newLifeCarryOver.ts:146-170` (`extractNewLifeCarryOver`) carries `prestige.claimedAchievementIds`, `claimedMilestoneRewards`, the Live Ops ledger, the login stamps and the Legacy Pass. It does not carry `prestige.claimedAmbitions`. `applyNewLifeCarryOver` (`:251-313`) therefore builds the new life with an empty `claimedAmbitions`. `lib/ambitions/progress.ts:86` treats an empty list as "never claimed". Gems DO cross over (`stats.gems` is copied whole at `:268`).
- **Repro:** pick "Find True Love & Family". Make a friend, find a partner, marry and reach 90 happiness, and the tick pays $60k and 200 gems. Then Settings > Restart Game (or die with no heir and tap "Start a new life"), pick the same ambition and do it again: 200 more gems. Each of the eight ambitions pays 200-260 gems, and the loop repeats forever. Prestige and heirs block this (`prestigeExecution.ts:186`), so only the cheapest exit is open. This breaks the 2026-10-19 lesson: "list every guard that makes it once-only and carry it".
- **Proof:** a scratch test built a carry from a state with `claimedAmbitions: ['true_love']` and applied it to `initialGameState`. `claimedAmbitions` came out empty.
- **Fix:** add `claimedAmbitions?: string[]` to `NewLifeCarryOver.claims`. Extract it next to `claimedAchievementIds` and union it into `newState.prestige.claimedAmbitions` in `applyNewLifeCarryOver`. Only the gem part needs blocking. The cash and prestige points belong to the run, but the gate is all-or-nothing, so carrying the id is the simple fix. If the owner wants the cash and points paid again, split the gem mint onto its own ledger, the way achievements do it.
- **Files:** `utils/newLifeCarryOver.ts`, `__tests__/…/newLifeCarryOver*.test.ts`
- **Test:** yes. extract → apply → `getAmbitionCompletion(...).alreadyClaimed === true` for the carried id.

### SOC-2 · P1 · A Spark rewind leaves the lifetime counters behind, so three achievements can be farmed for ~725 gems
- **Evidence:** `contexts/game/actions/SparkActions.ts:355-404` (`rewindLastSwipe`) removes the swipe and the match and refunds `swipesUsedThisWeek` / `superLikesUsedThisWeek`. It does not take back `lifetimeStats.totalMatches`, `totalSuperLikes` or `totalSwipes`, which `swipeOnProfile` added at `:332-338`. The match roll is deterministic per (life, week, profile) (`lib/dating/sparkLogic.ts:131-146`), so liking the same profile again in the same week always matches again. The deck re-offers a rewound profile (`SwipeScreen.tsx:87-98` filters by `swipes`). Spark Plus makes rewind free and costs $12 a week in in-game cash (`sparkLogic.ts:223`).
- **Repro:** subscribe to Plus. Like a profile that matches, tap Rewind, like it again: `totalMatches` +1 each loop. Super-like + rewind does the same for `totalSuperLikes`. The achievements that pay out: `spark_heartbreaker` (50 matches, 150 gems), `spark_celebrity_dater` (250 matches, 500 gems) and `spark_super_liker` (10 super-likes, 75 gems) (`achievementsData.ts:1619-1676`). It is bounded, since each mints once per account, but the last two cannot be reached any other way (see SOC-3).
- **Proof:** a scratch test ran 10 like+rewind loops on one profile under Plus. Every re-like matched, and `totalMatches` reached 10 with zero matches held.
- **Fix:** inside the same updater in `rewindLastSwipe`, decrement `totalSwipes` by 1. When `head.matched` and the match was actually added, decrement `totalMatches` by 1, clamped at 0. When `head.direction === 'super'`, decrement `totalSuperLikes`. `datingMatches` is deduped by profile and can stay. Alternatively, record `matchCounted` on the swipe so the rewind knows whether `swipeOnProfile` incremented.
- **Files:** `contexts/game/actions/SparkActions.ts`, `__tests__/dating/sparkActions.test.ts`
- **Test:** yes. Loop like/rewind N times and assert the counters are unchanged.

### SOC-3 · P2 · Five dating achievements are out of reach (or nearly) because a life only ever sees 52 profiles once each
- **Evidence:** `lib/dating/datingProfiles.ts` has 52 profiles (25 female, 27 male). The deck drops every profile already swiped (`SwipeScreen.tsx:92-97`). Swipes never reset (`SWIPE_HISTORY_CAP = 200` > 52, and `sparkTick.ts` resets only the quotas). `sparkApp` and `datingMatches` start empty every life: prestige and heirs rebuild from `initialGameState` and carry neither. So one life can reach at most 52 swipes and at most 25 or 27 matches for a single-gender seeker (52 for a bisexual one). Match odds are capped at 0.95 (`sparkLogic.ts:123`).
  - `spark_serial_swiper` (100 swipes, 50 gems): impossible without rewinds.
  - `spark_celebrity_dater` (250 matches, 500 gems): impossible without the SOC-2 exploit.
  - `spark_heartbreaker` (50 matches, 150 gems) and `relationship_serial_dater` (50 unique `datingMatches`, 100 gems): need a bisexual seeker whose likes match on at least 50 of 52 profiles.
  - `social_dating_casanova` (25 matches, 75 gems): a straight male seeker has 25 female profiles and needs all of them to match, about 0.95^25 ≈ 28% at best stats with Ultra and a Boost.
- **Fix (owner call):** either scale the goals to the pool (for example 20, 40 and 50 matches, and 50 swipes), or carry `sparkApp.lifetimeStats` and `datingMatches` across lives (account-level, like `claimedAchievementIds`) so the counts add up over a dynasty. Do this together with SOC-2, or fixing SOC-2 leaves these permanently unreachable.
- **Files:** `src/features/onboarding/achievementsData.ts` (goals), or `lib/prestige/prestigeExecution.ts` plus `utils/newLifeCarryOver.ts` (carry)
- **Test:** yes. Simulate one life swiping right on the whole deck at p = 0.95 and assert every Spark/dating counter goal is reachable.

### SOC-4 · P1 · Prestige removes the Mindset for the whole next life, with no way to pick one again
- **Evidence:** `createResetGameState` and `createChildGameState` (`lib/prestige/prestigeExecution.ts:374-593, 731-1168`) start from `freshInitialState()`, whose `mindset.activeTraitId` is `undefined` (`initialState.ts:100-103`), and never copy `mindset`. The only writers of `activeTraitId` are onboarding (`gameStateBuilder.ts:395`) and the death-to-heir handler (`GameStateContext.tsx:206`), which copies the parent's Mindset. `executePrestigeAction` (`GameActionsContext.tsx:5995-6016`) passes nothing. After a prestige, every Mindset seam in `MINDSET_EFFECTS` (pay, decay, prices, bonds…) is neutral for the whole life. The reset path deliberately keeps the "SAME character" (name, ambition, scenario) and still drops it. The heir picker in `PrestigeModal` shows heirs but no Mindset line, while the death screen's picker says "Inherits your X mindset". CLAUDE.md §4.9: "A Mindset (picked at onboarding, inherited by an heir)".
- **Proof:** a scratch test ran `executePrestige` with `mindset.activeTraitId = 'frugal'` and $20M on both the `'reset'` and `'child'` paths. `out.mindset.activeTraitId` was `undefined` both times.
- **Fix:** in both builders, copy `oldState.mindset` (deep copy) onto `newState`. On the reset path that matches the ambition-carry reasoning. On the child path it matches the death-to-heir rule. If the owner wants the heir to choose, add the `mindsetLine` / Mindset pick to the `PrestigeModal` heir step and pass it through `executePrestige`.
- **Files:** `lib/prestige/prestigeExecution.ts`, optionally `components/PrestigeModal.tsx`, plus a test in `__tests__/prestige/`
- **Test:** yes (the assertion above, flipped).

### SOC-5 · P1 · Chapter rewards (money and gems) are paid again on every Restart Game, a fast gem loop
- **Evidence:** `applyChapterProgress` (`contexts/game/actions/weekly/applyChapterProgress.ts:80-122`) pays on completion, and its only ledger is `completedChapters`. That list resets to `[]` in every new life, and the new-life carry-over (`utils/newLifeCarryOver.ts`) does not carry it, while gems do cross over. Chapter 1 ("Earn $500", "Get Hired", "Survive 4 weeks") completes in about 5-6 weeks on the $110 entry wage and pays $800 and 35 gems. Chapter 2 pays $2,800 and 90 gems. Restart Game is one confirm dialog and needs no net-worth gate, unlike prestige's $10M. `tasks/lessons.md` (2026-08-14, item 5) left prestige re-pays as an owner call. Restart is the same re-pay at near-zero cost and was not considered there.
- **Repro:** start a life, play to Chapter 1's completion toast (+35 gems), Settings > Restart Game, New Game, repeat. The gem balance grows by 35 every ~6 taps of Next Week plus onboarding, more than the 20-a-day login faucet.
- **Fix (owner call, two options):** (a) carry an account-level `chapterGemsMinted: string[]` in `NewLifeCarryOver.claims` (and through prestige), and pay only the cash part when the chapter id is already listed. That keeps the per-life progression and money and closes the premium-currency loop. (b) Carry `completedChapters` itself through the carry-over. That is simpler, but a fresh start would then skip the unlock spine, which `featureUnlocks.ts` reads.
- **Files:** `utils/newLifeCarryOver.ts`, `contexts/game/actions/weekly/applyChapterProgress.ts`, `contexts/game/GameActionsContext.tsx` (around 3368-3392), plus a test
- **Test:** yes. Extract/apply the carry, run `applyChapterProgress` on a completed Chapter 1 and assert `gemReward === 0`.
- **Related, same fix site:** the first-prestige scenario gems (`prestigeExecution.ts:190-218`, `isFirstPrestige = totalPrestiges === 0`) are paid again after a Restart, since `prestige` starts fresh. That loop costs $10M per cycle, so it is lower priority, but it belongs in the same ledger list.

### SOC-6 · P2 · A child has two "bond" numbers that drift apart: Family says 80, Contacts says "close"
- **Evidence:** the Family tab row reads `family.children[].relationshipScore` (`components/FamilyTab.tsx:810-817`). Contacts reads `relationships[].relationshipScore` (`lib/contacts/aggregator.ts:99`). The weekly merge keeps the family copy and drops the relationship's score on purpose (`GameActionsContext.tsx:3842-3855`, R3-F5). So the weekly social passes change only the Contacts copy, and nothing mirrors the tick's changes back. Mirrors exist only for player actions: parenting → contact (`syncChildContactAfterParenting`) and contact → family (`withChildBondMirrored`). Shots: `life__family-sheet__late.png` shows Baby Sam and Kid Jordan at "bond 80%", the child profile shows Bond 80, and `apps__contacts__late.png` shows both rings labelled "close". Bond 80 is "trusted" on the ladder (`lib/social/closeness.ts:82-89`), and Contacts' "Avg bond 68" over five people implies the children sit near 76.
- **Failure:** the player sees two different bonds for the same child on two screens. Whichever one heir stats and nurture read, the other screen is wrong.
- **Fix:** pick one source of truth. The smallest fix is to mirror at the end of the tick: after `processedRelationships` is built, write each child relationship's score from the family record (`relationshipScore: existing.relationshipScore`) so Contacts shows the parenting Bond. Alternatively, make the aggregator read `family.children` for type `child`. Exclude children from the weekly relationship decay if the Bond is meant to move only through parenting.
- **Files:** `contexts/game/GameActionsContext.tsx` (children merge, around 3831-3870), or `lib/contacts/aggregator.ts`
- **Test:** yes. Tick 10 weeks with a child and assert the two scores are equal.

### SOC-7 · P3 · Small copy and dead-constant issues
- `components/mobile/Spark/SparkApp.tsx:369` renders "1 swipes · Free" and `SwipeScreen.tsx:350` renders "1 swipes left" (see `apps__spark__tab-profile.png`). Pluralise on `=== 1`.
- `LEGACY_PASS_XP.milestone = 25` (`lib/legacyPass/legacyPass.ts`) has no caller, although the file header lists milestones as an XP source. The Legacy Pass screen never says how XP is earned (`profile__legacy-pass__late.png`: "80 XP to next tier", nothing more). Either wire milestone claims (`claimedMilestoneRewards`) to award it or delete the constant. Add one line naming the sources (daily login, weekly challenge, first-time achievements, prestige).
- `prestige.lifetimeStats.totalMoneyEarned` adds the cash on hand at the end of a life (`lib/prestige/prestigePoints.ts:246`), not money earned. No screen reads it today. Rename it or compute it from `lifetimeStatistics.totalMoneyEarned` before any screen does.

## Capture requests
- Spark: Swipe tab → like a profile that matches → back → Rewind (Plus active) → the same profile reappears → like again. Capture the Profile tab's "All stats" sheet showing Matches above the matches held.
- Prestige (reset) from a life with a Mindset → after-prestige Home → open IdentityCard details. Expect no Mindset line, to confirm SOC-4 in the UI.
- Contacts → tap Kid Jordan (expanded profile) next to Life > Family > Kid Jordan, to put the two bond numbers side by side (SOC-6).

## Checked and fine
- Dynasty: endowment, vault store/remove, trials swear/withdraw and seat wings each re-run a pure reducer against `prev` and debit in the same updater (`MoneyActionsContext.tsx:606-725`). Trials settle only after the minimum played weeks. The vault carries only items still owned.
- Legacy contracts: claims are idempotent on `claimedIds` and the Archive is re-gated in the reducer. `weeksLivedTotal` uses weeks played in this life. `companiesFounded` excludes inherited family businesses.
- Legacy Pass: seasons never roll backward, unclaimed rewards are auto-collected on rollover, an unknown entitlement holds the premium flag, and the pass is carried through prestige, heirs and the new-life carry.
- Achievement claims: same-batch guard on `prev`, cross-life gem mint ledger, and Legacy Pass XP only on the first mint.
- Chapters: every timing check uses `weeksInThisLife`, and the money goals use the ratcheted `wealthMark` net of loans. Education counts only programmes graduated this life.
- Ambition payout runs only on the tick, and `claimedAmbitions` survives prestige (`prestigeExecution.ts:186`). Only the new-life carry misses it (SOC-1).
- Legacy points accrue on weeks played in this life, and spendable = earned − spent. Elder activities have cooldowns keyed on `weeksLived` and charge through `applyMoneyDelta`.
- Heirs: kin are built fresh, own children are re-dated onto the heir's counter (`heirKin.ts:99-116`, so family-planning spacing is correct), `metRelationshipIds = []`, `weeksLived` / `lifeStartWeek` / `lastEventWeeksLived` are seeded from the heir's age, entitlements are carried, and Dynasty Tree bonuses apply after the stat and money overwrite.
- Spark: promotion guards (match id plus "same person" by name), the anti-bigamy re-check in the updater, a single updater for go_steady, catfish exposure limited to real catfish in the UI with a dedupe on `prev`, and premium re-subscribe guarded.
- Dating: proposals re-check engagement, bigamy, affordability and the committed roll inside the updater. Conception goes through `familyPlanningBlock` both outside and inside the updater. Birth ids and names are seeded on the week and the life.
- Grandchildren: 1/68 a week, salted by life, cooldown and cap in place.
- Life moments: the drought is measured from the start of the life, and the fire/pick rolls are salted.
- NPC depth: the weekly stream is salted. The unsalted `interact:` roll picks only message text (declared in `weekOnlyRollAudit`).
- Meet-people door: one person per 6-week window of this life, cap 8, and the met-record stops recounting.
- Borrow/lend: one open debt per lender, debts fall due and are collected, no minors.
- Genetic traits: the card copy (for example "Starting health +20% · energy +10%") matches `applyGeneticStartingStats`, and `calculateChildStats` returns every stat it scales.
