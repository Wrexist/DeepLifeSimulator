# Swarm 3 / 01: Home, HUD, Next Week, tab bar

## Summary
- Area: `app/(tabs)/home.tsx` (stage, lead card, Now rows, More), the HUD (`TopStatsBar`, breakdown sheets, gem entry), Next Week (button, reaction, toast, year-end break), the return/reward popups, the tab bar and the Decisions pill. Read against a10c shots and source; known items from `acceptance-gaps.md` / `stage-10-report.md` are not repeated unless there is new evidence.
- 1 P1 that is new: the HUD date freezes on "wk 4" for two weeks, four times a year. A second P1: the welcome-back bonus can still be farmed with the device clock, once per played week, for up to 3.5 weeks of salary each time (proved with a jest run).
- The P2s are wrong or clashing numbers: the happiness breakdown projects gains the tick then shrinks; the return summary counts letters the Decisions pill leaves out; the week toast sits under the docked pill. Also three surfaces that never got the redesign: the year-end break's purple fill, the eight cards behind "More", and the Net Worth sheet.
- None of Home's sheets or popups showed up in a10c (Details, Net Worth, More expanded, daily reward, welcome back, year-end break). Capture requests are at the end.

## Findings

### HOME-1 · P1 · The HUD date sticks on "wk 4" for two weeks, 4 times a year
- **Evidence:** `contexts/game/GameActionsContext.tsx:928-931` stores `date.week = resolveCalendar(...).weekOfMonth`. `utils/weekCounters.ts:67-69` returns weeks 1 to **5**, because a month is 52/12 = 4.33 weeks. `components/TopStatsBar.tsx:881` clamps it: `const week = Math.min(4, ...)`. When I simulated `resolveCalendar` for weeksLived 104 to 133, I got `108:1/5`, `121:4/5`, and 4 fifth weeks in every 52. Months 1, 4, 7 and 10 (relative to the life's start month) each have one.
- **Repro:** age-20 start. Press Next Week four times and the HUD reads "Jan · wk 4". Press once more and it still reads "Jan · wk 4" (stored week 5). VoiceOver also says "week 4 of 4" twice (`:886`). A player reads it as the week not advancing. The hardcoded "of 4" is wrong in those months too. (CLAUDE.md §4.2 still says `week` cycles 1-4, which no longer matches the code.)
- **Fix:** don't clamp. Show `wk ${week}`, and drop "of 4" from the spoken form, or say "week 5". Update CLAUDE.md §4.2 ("cycles 1-4 or 5"). Check any other reader that assumes 4.
- **Files:** `components/TopStatsBar.tsx` (`describeHudDate`), `__tests__/render/hudQuietRows.render.test.tsx`, CLAUDE.md §4.2.
- **Test:** yes. `describeHudDate({month:'January', week:5})` should not equal week 4's line. Add a sweep over `resolveCalendar(0..51)` asserting that consecutive weeks give different HUD lines.

### HOME-2 · P1 (could be argued P0) · The welcome-back cash bonus can still be farmed with the clock: one scrub per played week pays 3.5 weeks of salary
- **Evidence:** `utils/welcomeBackBonus.ts:88-101`. `applyWelcomeBackBonus` refuses only when `lastWelcomeBackWeek === weeksLived` (v44). The amount still scales with the device-clock gap: `min(daysAway, 7) × 0.5 × salary`, floor $100. The spawner effect in `home.tsx:454-488` re-runs whenever `weeksLived` changes, so the app doesn't even need a restart.
- **Proof:** a throwaway jest test outside the repo (`/tmp/h3t/__tests__/wbfarm.test.ts`, run with `--roots`/`--testMatch` against the repo config) passed: 4 played weeks, each with the clock moved forward 7 days, paid `[3500, 3500, 3500, 3500]` on a $1,000/wk salary. That is +350% income per played week, outside the tick, the tax brackets and the net-worth soft cap. An unemployed life gets the $100 floor every week, which is more than double the $45 room rent.
- **Why not P0:** each grant needs a real played week plus a manual clock change, and v44 deliberately settled on "one per game week". The cash, though, still scales with the clock, which is the part v44 was meant to close.
- **Fix:** make the size depend on game time as well. Either pay a flat amount (for example 0.5 × salary, no day scaling), or require a minimum gap in game weeks since the last grant (`weeksLived - lastWelcomeBackWeek >= 4`) and cap `rewardWeeks` at that gap. Keep the popup copy and the amount in step (`computeWelcomeBackBonus` is shared, so one change covers both).
- **Files:** `utils/welcomeBackBonus.ts`, its tests, and possibly `components/WelcomeBackPopup.tsx` copy.
- **Test:** yes. The proof above, with the assertion flipped.

### HOME-3 · P2 · The happiness breakdown ignores the happiness taper, so above 55 its projection is too high
- **Evidence:** `components/HappinessBreakdownModal.tsx:174-178`: `projected = current + (income − drain)`. The tick scales the week's net positive move with `scaledHappinessGain` (`GameActionsContext.tsx:3140-3146`, full value up to 55, down to 0.2 at 100). The sheet and the chips never apply it.
- **Numbers:** at happiness 80, with +13 housing, +2 bond, −1 decay and −1 job, the sheet says "Projected 93". The tick gives 79 + 14 × 0.773 = 89.8. At 90 the sheet says "100 (at max), +10"; the tick gives ≈96.7. The rows ("Your housing +13") are raw too, with nothing saying they shrink. The modal's own comment says the number on screen comes from the code that charges it.
- **Fix:** project with the tick's rule: decay first, then `happinessAfterDecay + scaledHappinessGain(happinessAfterDecay, netPositive)`. Add a line under the income rows: "Gains count for less the happier you are". Put the projection in `vitalDrift.ts` so the recap can share it.
- **Files:** `components/HappinessBreakdownModal.tsx`, `lib/economy/vitalDrift.ts`.
- **Test:** yes. Pin the projected value at happiness 80 against a one-week run of the real tick.

### HOME-4 · P2 · The welcome-back summary counts mail letters as waiting decisions
- **Evidence:** `components/WelcomeBackPopup.tsx:316`: `(gameState.pendingEvents || []).length`. Home's Decisions row, the tab pill, the recap and Mail all use `modalEventCount` (`lib/events/routing.ts:130`, "mail-routed letters must not inflate it"). The popup is the last place that still counts them (the grep found only this line).
- **Repro:** 1 modal event plus 2 inbox letters. The popup says "3 events are waiting for your decision", Home says "A decision is waiting", and the inbox opens one.
- **Fix:** use `modalEventCount(gameState)`. Letters could get their own line ("2 letters in DeepMail").
- **Files:** `components/WelcomeBackPopup.tsx`.
- **Test:** yes. Render with mixed channels and assert the count.

### HOME-5 · P2 · The week toast lands under the docked Decisions pill off Home
- **Evidence:** `components/feedback/WeekChangeToast.tsx:81` sits at `bottom: insets.bottom + scale(76)`. The pill (`app/(tabs)/_layout.tsx:117`, `utils/scaling.ts:188`) docks at `tabBarHeight + scale(6)` and is 44 pt tall, opaque, and rendered after the toast, so it draws on top. Computed: on a 393 pt phone with a 34 pt inset, pill 88-132 vs toast 114-184 (18 pt overlap). On SE, pill 70-114 vs toast 76-145 (38 pt). The toast's stat row ("Health +0 · Happiness ... · Energy ...") is hidden.
- **Repro:** decisions waiting, on Work, Life, Apps or Profile, press Next Week. The summary shows for 2.6 s with its lower half under the pill. That happens on most late-game weeks.
- **Fix:** put the toast above the pill when the pill shows. Export `eventPillPlacement(...).bottom + EVENT_PILL_MIN_HEIGHT + gap`, or read it from the same hook as the layout. Otherwise use `getTabBarSafePadding`, which already reserves the pill.
- **Files:** `components/feedback/WeekChangeToast.tsx`, `utils/scaling.ts`.
- **Test:** yes (geometry). Assert toast bottom ≥ pill top for insets 0 and 34. Capture request C6 to confirm.

### HOME-6 · P2 · The year-end break card still uses a purple fill and hand-built buttons
- **Evidence:** `components/YearEndBreak.tsx:174-219`: the icon disc and the "Watch now" fill are `colors.palette.fitness` = `#8B5CF6` (`lib/config/theme.ts:75`), the same purple Stage 10 took off the daily reward (P1-3). The buttons are raw `Pressable`s, not `Button`. Radii are raw `scale(20)`/`scale(12)`. The title is weight '600'. The card has never been captured.
- **Fix:** `Button` primary (`accent.fill`) for Watch now and secondary for No thanks, the gem object (`studioNightArt.gem`) in place of the purple disc, and radius tokens.
- **Files:** `components/YearEndBreak.tsx`.
- **Test:** a render test asserting no `#8B5CF6` and a `Button` with emphasis primary. Capture request C5.

### HOME-7 · P2 · Everything behind Home's "More" is pre-redesign: 8 cards, 8 hues, 10 pt labels
- **Evidence:** `home.tsx:748-777` mounts NextGoalsCard, WeekAheadCard, LifeChapterCard, AmbitionCard, LiveEventsCard, WeeklyChallengeCard, PrestigeStatsCard and AchievementsSummaryCard. Raw hues by file: NextGoals `#34D399 #38BDF8`, LifeChapter `#A855F7 #FBBF24`, WeekAhead `#A78BFA` plus an `IconBubble` and a 10 pt `investment`-coloured kicker "Weeks ahead" (`WeekAheadCard.tsx:105-112, 133`), AchievementsSummary `#818CF8` ×4, WeeklyChallenge `#F472B6 #FBBF24`, LiveEvents 8 different hexes, Ambition `#A855F7 #FBBF24`, PrestigeStats `#10B981 #3B82F6 #8B5CF6 #F59E0B`. Eleven `fontScale(10)`/`fontSize: 10` labels across them. This breaks the "one accent, no tiny labels" rule on the main screen, one tap down. It isn't in the gap list because no capture opened More.
- **Fix:** restyle as `DepthCard` e1 rows with `kicker`/`tier3` text and neutral icons, keeping colour only for state. WeekAheadCard's tone colours may stay on the "when" text only.
- **Files:** the 8 components above.
- **Test:** a source-scan ratchet over these files for raw hex and `fontScale(10)`, or a render test of `home-more`. Capture request C1.

### HOME-8 · P2 · The Net Worth sheet (tap on the stage number) is still the old green card with nine category hues
- **Evidence:** `components/NetWorthBreakdownModal.tsx:51-63, 72-95`: a `BaseModal` (not `Sheet`), a total card on `#064E3B`/`#6EE7B7` green, nine `GROUP_PRESENTATION` hues (`#0EA5E9`, `#EC4899` and the rest), every asset value in green. The gap list mentions it only as "not reached" (U4). This is the source evidence that it misses the same targets as the Money sheet (white NumberHero, neutral rows).
- **Fix:** `Sheet`, a white `NumberHero` for the total, neutral rows with an icon and value pair, liabilities as a red value only.
- **Files:** `components/NetWorthBreakdownModal.tsx`.
- **Test:** a render test (no green on the hero). Capture request C2.

### HOME-9 · P3 · Two "streak" counters with different rules, and the login streak's 48 h grace does nothing
- **Evidence:** `home.tsx:327-333` measures `hoursSinceLast` from `new Date(lastLoginDate)`, and `lastLoginDate` is a `YYYY-MM-DD` string, so it counts from UTC midnight of the claim day. A claim on day D+2 at any hour is ≥ 48 h, so missing one day always resets the streak. `LOGIN_STREAK_GRACE_HOURS = 48 // Forgiving: miss 1 day, keep streak` (`lib/config/gameConstants.ts:220`) never forgives. `playStreak` (`lib/economy/playStreak.ts`) uses a real 48 h window from a timestamp and does forgive. Players see both: "Login streak: N days in a row" (DailyRewardPopup), "N day streak" (Details sheet, `IdentityCard.tsx:1690`, from `loginStreak`), and "N-day streak +$X" in the recap plus "Play streak: N days" in Welcome Back (from `playStreak`). These can disagree in the same session.
- **Fix:** store the claim time (`lastLoginRewardAt` already exists) and measure the grace from it, or compare day keys (`dayKey(today) - dayKey(last) <= 2`). Name the two differently ("Login days", "Play days"), or retire one.
- **Files:** `app/(tabs)/home.tsx`, `components/DailyRewardPopup.tsx`, `components/IdentityCard.tsx`.
- **Test:** yes. A pure streak helper with D+1 and D+2 cases.

### HOME-10 · P3 · Season sheet: "Spring in N weeks" is one short, except at the last week
- **Evidence:** `components/SeasonalIndicator.tsx:55, 222-224`: `weeksUntilNext = 13 − 1 − weekInSeason`, printed "in N weeks", while 0 prints "next week". Week 1/13 says "Spring in 12 weeks", but spring is 13 presses away. Week 12/13 says "in 1 week" (2 presses), and 13/13 says "next week" (1 press). The 2026-09-04 "fix" turned a correct "in N" count into "weeks left after this one".
- **Fix:** `weeksUntilNext = 13 − weekInSeason`, and print "next week" when it is 1.
- **Files:** `components/SeasonalIndicator.tsx` and its test.
- **Test:** yes.

### HOME-11 · P3 · The "Leave a dynasty" goal never retires once reached, and holds the DREAM spotlight (new root cause for the known "$13M / $10M")
- **Evidence:** `lib/goals/catalogue.ts:392`: `isEligible: prestigeNetWorth ≥ $1M`, with no `< target`. At progress 1.0 it scores 90 and `spotlight` holds any goal ≥ 0.6 (`lib/goals/engine.ts:146-147`). So while prestige is available, Home's Next goal row repeats the Prestige lead card ("Leave a dynasty · $13M / $10M", `home__home-tab__late-scroll1.png`) and routes to Profile, not the prestige flow. Every other dream goal is hidden. Stage 10 fixed only Welcome Back (`goalProgressText`).
- **Fix:** `isEligible: (s) => prestigeNetWorth(s) >= 1e6 && prestigeNetWorth(s) < getPrestigeThreshold(level)`. Prestige readiness is the lead card's job.
- **Files:** `lib/goals/catalogue.ts` and the goals tests.
- **Test:** yes.

### HOME-12 · P3 · Two different "net worth" figures on Home for a dynasty life
- **Evidence:** the stage caption uses `netWorth()` (`HomeStage.tsx:110`) and the Prestige lead uses `prestigeNetWorth()` (`HomeLeadCard.tsx:216, 224`), which leaves out inherited family businesses. With a carried family business, Home reads "Net worth $62M" and right under it "$12M net worth. Begin a new life…".
- **Fix:** have the lead say what it measures: "$12M earned this life (family business not counted)". Or show the threshold: "$12M of $10M needed".
- **Files:** `components/home/HomeLeadCard.tsx`.
- **Test:** yes.

### HOME-13 · P3 · Event choice chips promise gains that a full vital can't take
- **Evidence:** `lib/events/eventStage.ts:218-226` → `previewEventStatDelta` (`lib/events/statEffects.ts:83`) applies the happiness taper but not the 100 ceiling. `events__weekly-event-modal__decision.png` shows "Happiness +2" and "Energy +20" with both vitals at 100, and both apply 0. HUD quick actions already show headroom (`TopStatsBar.tsx:283`, `room()`).
- **Fix:** clamp the preview to `100 − current` for health, happiness and energy, and show "(at max)" when it is 0.
- **Files:** `lib/events/statEffects.ts` and its test.
- **Test:** yes.

### HOME-14 · P3 · HUD quick actions skip jail and the money helper
- **Evidence:** `TopStatsBar.tsx:179-300`. Eat, Socialize, Exercise and Rest have no `isPlayerJailed` check (`contexts/game/actions/_guards.ts`), and the tabs hide in jail but the HUD stays up. So "Good company, +10 happiness" works from a cell. `eat` writes `money: Math.max(0, money − 12)` by hand, not through `applyMoneyDelta` (§4.4: no `dailySummary` row, no ceiling clamp).
- **Fix:** refuse with "Not while you're inside" when `jailWeeks > 0` (check inside the updater too). Charge through `applyMoneyDelta`.
- **Files:** `components/TopStatsBar.tsx`.
- **Test:** yes.

### HOME-15 · P3 · Gem count floors to whole thousands from 10,001
- **Evidence:** `TopStatsBar.tsx:461-480` `formatGems`: `> 10_000` gives `Math.floor(a/1000)K`, so 14,999 shows "14K". Cash keeps two decimals (`formatHudMoney`, "$9.28M"). A player saving for the 15,000 Skill Mastery reads "14K" one gem short, and "14K" when 999 short.
- **Fix:** one decimal ("14.9K") or the full number up to 99,999 (fits the chip at 375 pt; check it).
- **Files:** `components/TopStatsBar.tsx`.
- **Test:** yes.

### HOME-16 · P3 · Wasted work on every state change while Home is open
- **Evidence:**
  - `IdentityCard` is always mounted in `sheets` mode (`home.tsx:789`), subscribes to about 60 slices including `stats`/`settings`, and on each change runs `canonicalNetWorth`, `calcWeeklyPassiveIncome` ×2, `computeWeeklyIncome` and `calcWeeklyExpenses` (`IdentityCard.tsx:~335-470`), even with both sheets closed.
  - `NextGoalRow` and `GoalsLead` select the whole state (`home.tsx:985`, `HomeLeadCard.tsx:314`) and rebuild `buildGoalRows` (the full catalogue, several `netWorth` calls) on every mutation.
  - `WeekChangeToast` (always mounted) computes `netWorth(s)` in its selector on every mutation (`WeekChangeToast.tsx:24-26`).
  - TopStatsBar runs three 3-iteration native glow loops on every vital change at ≥90 or ≤20. By its own comment (`:353`) nothing reads `glowAnimations`, and there is no Reduce Motion path.
- **Fix:** mount the `IdentityCard` sheets only while open, as the prestige modals already are. Select `buildGoalRows` output as a primitive key, the way `rankHomeRows` is joined. Compute the toast's net worth only when `weeksLived` changes. Delete the dead glow block.
- **Files:** `app/(tabs)/home.tsx`, `components/home/HomeLeadCard.tsx`, `components/feedback/WeekChangeToast.tsx`, `components/TopStatsBar.tsx`.
- **Test:** render-count tests exist for Pulse. Add one for Home: a money change does not re-render the Now rows.

### HOME-17 · P3 · Copy and colour leftovers on the popups and goal rows
- **WelcomeBackPopup:** six raw icon hues (`#10B981`, `#EF4444`, `#F59E0B`, `#0EA5E9`, `#3B82F6`, `#A855F7`) in the info rows (`:276-410`), plus unused `glowAnim`/`pulseAnim` refs. Use neutral icons and keep green only on the bonus amount.
- **Fresh "Your goals":** "Earn $500 · 0/3 goals" (`home__home-tab__fresh.png`), shown to a player holding $1,500. The fraction is the chapter count but reads as this goal's progress (`components/GoalsCard.tsx:162-168`). Show the goal's own progress ("$0 of $500 earned") or label the count ("Chapter 1 · 0 of 3").
- **DailyRewardPopup "Tomorrow: +N gems":** a claim also needs a played week (`canClaimDailyGemsFor` week gate), so a player who opens the app tomorrow without playing gets nothing. Say "Next claim (after you play a week): +N gems".

### HOME-18 · P3 · Owner call: opening the Decisions inbox commits the player to every queued decision
- **Evidence:** the pill reads "Review" and the code calls it "on your own time" (`_layout.tsx:503`). The sheet is `dismissible={canEscape}`, `dismissOnScrim={false}`, `hideCloseButton`, and Android back does nothing (`WeeklyEventModal.tsx:262-276`, CMP-1). `eventInboxOpen` stays true until the count is 0, so tapping Review to look at 3 decisions means answering all 3 in a row. A "Later" after each resolved event (close the inbox, keep the queue) would match the pill's promise. CMP-1 forbids skipping an event, not stopping between events.

## Capture requests
Late fixture unless noted. Close the daily reward and welcome back first.
- **C1** Home › scroll down › tap "More" › screenshot each scroll position (the 8 cards of HOME-7). Do it fresh too.
- **C2** Home › tap the "$13.73M" caption (testID `home-stage-networth`) › Net Worth sheet and its scrolls (HOME-8).
- **C3** Home › tap the avatar (testID `home-stage-avatar`) › Details sheet, then each info panel. This is S1 H3, never captured.
- **C4** Home › tap "Your week" › the full recap expanded. Also tap "Ambition" › the picker inline.
- **C5** Year-end break: a fixture with weeksThisLife ≥ 104, one week before a `weeksLived % 52 == 0` boundary, ads not removed, the session older than 2 minutes and a rewarded ad ready (the web build may need `adReady` forced) › press Next Week (HOME-6).
- **C6** Late fixture on the Work tab with 3 decisions waiting › press Next Week › screenshot about 300 ms after the commit (toast plus pill, HOME-5). Do the same on SE.
- **C7** The daily reward popup (a fixture with `lastLoginRewardWeek < weeksLived` and a past `lastLoginRewardDate`) and the welcome back popup (`lastLogin` 3 days old). Both have been invisible to every capture since the runner learned to close them.
- **C8** A fixture with `date.week: 4`, `month: 'January'` and weeksLived 107 › Next Week › the HUD should change but still reads "Jan · wk 4" (HOME-1).
- **C9** Long-press each HUD vital ring › the quick-action popover (fresh and SE).

## Checked and fine
- **Daily login gem grant:** the gate in `home.tsx:286-390` (device-day key, epoch high-water mark, `weeksLived` week gate) is re-checked inside the updater and persisted after commit. The analytics event fires only on a real grant. The ad doubler (`applyDailyAdBonus`) closes the popup in the same updater, so it pays once.
- **Discord reward:** the reconciler and claim (begin → grant → save → finalize, with a frozen amount) hold up at every kill point.
- **Welcome back flow:** Continue is the primary, the goal row is secondary, the close latch has a fallback timer, the shown amount equals the granted amount (shared `computeWelcomeBackBonus`), and the v44 one-per-week gate holds. HOME-2 is about the amount, not the gate.
- **Next Week button:** synchronous claim against double taps, no timeout release, ads only after a committed week and never over a decision, death, jail or a life moment. The progress sweep is a single pass and has a Reduce Motion end state. HUD cash counts up only for a ≥1% week change, with Reduce Motion jumping straight to the value.
- **Quick actions:** the once-per-week gate and the cost re-check happen against `prev`, NaN-safe. The toast states the clamped, tapered gain. Saved inline.
- **Home lead choice (`pickHomeLead`):** a lethal tip outranks prestige, which outranks a tip, which outranks goals. Prestige reads the full-state `isPrestigeAvailable`. A tip that loses the lead still renders in the Now list. A lethal tip can't be dismissed, and the lead card keeps the $45 room line (PLAY-1).
- **Now rows:** the Decisions row and the pill both use `modalEventCount`. The pill hides while Home's stage is focused, docks to the tab bar at every size (owner decision 6 covers the at-rest overlap), is opaque, and has a 44 pt target. The Arrears copy matches the tick ("taken from next week's income first").
- **HomeStage:** net worth is the canonical `netWorth()`, the same as Welcome Back (`calculateNetWorth` → `netWorth`) and the recap. The week pulse fires once, is skipped off-focus and under Reduce Motion, and the scene crossfade has a Reduce Motion path. Age and identity read `date.age`, which the Youth Pill keeps in step with `getAge`.
- **Season sheet:** `weekInSeason` agrees with the calendar's months (5-week Jan/Apr/Jul/Oct start at week 0 of each season).
- **Breakdowns:** decay, job toll and housing come from `projectWeeklyVitalDrift`. I checked decay at fresh (−1/−1, grace ramp 0.25) and late ($13.7M → wealth multiplier 0.5), and both match the shots. Energy rows match the tick's composition. Only the happiness projection is wrong (HOME-3).
- **Year-end break:** offered only on a committed boundary week. The reward is re-checked against the boundary inside the updater and de-duplicated against a doubled SDK callback. Skipping costs nothing. Nothing is stored in the save.
- **Tabs:** jail hides the tabs and the pill and forces Work. The template-state guard waits for navigation to be ready. Overlays sit in quiet error boundaries, and a broken event or moment is dropped by identity.
