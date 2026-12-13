# Swarm 3 / 04: onboarding, store and money UI, life moments (prefix OSM-)

Auditor pass, 13 Dec 2026, branch `claude/swarm3-audit` (release 2.21.0). Read-only. Store shots are
current (`a10c/`). Onboarding and paywall shots are `a9_*` (12 Dec, before the Stage 10 sweep), so a
layout point from them is marked "(a9)".

## Summary
- 1 P1: the Legacy Pass upsell tells a player who has reached a few tiers that subscribing hands over "3 Youth Pills" it does not.
- 8 P2: a paid Youth Pill can be spent for nothing, the death screen prints a config USD price, challenge cards hide half their goals, two pieces of purchase/challenge copy are wrong, the locked-perk detail line is off screen, Offer Center gives no purchase feedback, and the store "Mindset" perk clashes with the life Mindset.
- 15 P3: copy, value words, Reduce Motion on the orbs, unlimited pills shown as 999999, and similar.
- Gate→grant is atomic everywhere I traced: gem upgrades, revive (gems and pack), Legacy Pass claim and rollover, ad orb cash and vitality, daily gems, Youth Pill. I found no P0.

## Findings

### P1

**OSM-1 (P1) Legacy Pass upsell claims rewards that subscribing would not give**
- Evidence: `components/LegacyPassModal.tsx:100-114, 198-200`. `premiumStats.headline` comes from the whole season. The loop keeps the last non-gem reward above tier 12.5, which is always tier 25, "3 Youth Pills". The "already waiting" line uses that season headline even though `getUnclaimedPremiumRewardStats` (`lib/legacyPass/legacyPass.ts:278-297`) already returns the headline of the rewards that are actually waiting. The modal discards it.
- Repro: free player at tier 2 (xp for tier 2, premium not owned). The card reads "2 premium rewards already waiting · +115 gems - incl. 3 Youth Pills". Tiers 1-2 premium are 55 and 60 gems. Nothing waiting is a pill. At tier 4 it says "3 Youth Pills" when 1 is waiting. This is the copy beside "Upgrade to Premium", so it misstates what the purchase delivers.
- Related: the no-progress variant says "Unlock all 25 premium rewards - incl. 3 Youth Pills". Paying unlocks nothing until the tiers are earned, and the premium track holds 11 pills (tiers 3, 6, 9, 12, 15, 18, 21 and 24 give 1 each; tier 25 gives 3).
- Fix: in the waiting branch use `waiting.headline` and drop "incl." when it is null. In the season branch say "25 premium rewards as you level up - incl. 11 Youth Pills" (sum the pills from `PREMIUM_REWARDS`).
- Files: `components/LegacyPassModal.tsx`. Test: yes. Extract `valueCopy(pass)` as a pure function and assert that tier 2 contains no "Youth Pill" and that tier 4 says "1 Youth Pill".

### P2

**OSM-2 (P2) A paid Youth Pill can be spent with no visible effect**
- Evidence: `components/YouthPillModal.tsx:58-77`. Use is disabled only when the count is 0. `lib/progress/youthPill.ts:40-59` always consumes a pill. The entry point `components/IdentityCard.tsx:651-664` shows the pill button at any age.
- Repro: an 18-year-old (or a Long Road character at the target age) taps Use. One pill ($4.99 single) is gone, and the result line says "You were already 18, so your age stays the same." The modal knows this before the tap: `youthPillYearsBack(currentAge, targetAge) === 0`.
- Fix (presentation-only gate, no change to the reducer): disable Use when `youthPillYearsBack(...) === 0` and show "You are already {targetAge}. Keep the pill for later." Optionally hide the IdentityCard pill button in that case.
- Files: `components/YouthPillModal.tsx` (and `IdentityCard.tsx`). Test: yes, a render test at age 18 expects Use disabled.

**OSM-3 (P2) Death screen prints the config USD price for the cash revive when the store has no price**
- Evidence: `components/DeathPopup.tsx:345-350` `priceOf` falls back to `getProductConfig(id)?.price`. `showCashRevive` (`:393-396`) requires only a truthy price, and with the fallback it is always truthy.
- Repro: start the app on a non-US storefront with the catalog not loaded (offline, slow load, or a Revival Pack SKU missing from the catalog). The death screen shows "Revival Pack $2.99". Tapping opens the store, which shows "Store unavailable" and no price. This breaks the rule the paywall states (`SubscriptionModal.tsx:166-182`: outside a store-disabled build "a stale USD figure would be a false price") and the Stage 10 store rule (owner item 4).
- Fix: use the store price only. If no store product exists, hide the row, or show it without a price and route it to the store notice. Keep `priceLabelFor`-style parity with `GemShopModal`.
- Files: `components/DeathPopup.tsx`. Test: yes. With an empty `iapProducts`, assert that no `$` row is rendered.

**OSM-4 (P2) Challenge cards show one goal; the challenge needs all of them**
- Evidence: `app/(onboarding)/Scenarios.tsx:163-187` takes `firstCondition` only. `components/onboarding/ScenarioOptionCard.tsx:82` renders `Goal: ${lifeGoal}`. The info sheet says "Meet them all".
- Repro: Academic Excellence shows "Goal: Complete PhD" (`a9_onboarding__scenarios__challenges.png`). It also requires "Become a Research Scientist" (`lib/scenarios/scenarioDefinitions.ts:122-135`). The same applies to Entrepreneur (CEO + $5M cash, whose description mentions neither), Political Dynasty (President + 90 rep), Tech Mogul, Family Focused, Criminal Empire and Single Parent (3 goals).
- Fix: build `lifeGoal` from every `winConditions[].description` ("Goals: Complete PhD · Become a Research Scientist"), or list them in the expanded part of the card.
- Files: `app/(onboarding)/Scenarios.tsx`, `ScenarioOptionCard.tsx`. Test: yes, a unit test on the mapping.

**OSM-5 (P2) Real Estate Tycoon's goal copy does not match its check**
- Evidence: `lib/scenarios/scenarioDefinitions.ts:427-433`. The type is `netWorth >= 5,000,000` but the description reads "Build $5M real estate portfolio". A player who reaches $5M through stocks completes it, and one who builds $5M of property while holding debt may not.
- Fix (copy, recommended): "Reach $5M net worth". The alternative is a real-estate-value condition, but that is a logic change.
- Files: `scenarioDefinitions.ts`. Test: yes, pin the description to the type.

**OSM-6 (P2) Immortality (50,000 gems) describes a death rule that no longer exists**
- Evidence: `lib/config/gemUpgrades.ts:83` says "Never die of old age (skips age-80+ death rolls)". The old-age roll now starts at a per-life longevity pivot of 72-96 (`contexts/game/GameActionsContext.tsx:1716-1733`, jury E1).
- Fix: "Never die of old age". Drop the stale age.
- Files: `gemUpgrades.ts`. Test: possible; no store copy should state a fixed age.

**OSM-7 (P2) Tapping a locked perk shows its name and requirement off screen**
- Evidence: `components/onboarding/LockedPerkGrid.tsx:25-57` draws the detail line under all 20 tiles. In `a9_onboarding__perks__locked-list.png` the grid fills the screen and the footer covers row 4. The detail ("Collector Spirit / Requires: Collector Supreme") is visible only after scrolling (`a9_onboarding__perks__locked-list-scrolled.png`). On SE it is further away (`_se`). A tap on a row-1 tile only moves a faint frame.
- Fix: put the detail line above the grid (under the "Locked (20)" header), or show it inline under the tapped row.
- Files: `LockedPerkGrid.tsx`. Test: layout only; capture after the change.

**OSM-8 (P2) Offer Center: no confirmation after a purchase, and a cancel raises an alert**
- Evidence: `components/OfferCenterModal.tsx:150-170`. Success shows nothing. Failure calls `gameAlert('Purchase', result.message)` with no cancel filter, so a user cancel produces "Purchase / Purchase was cancelled" (`services/IAPService.ts:640, 1373`). `GemShopModal.handlePurchase` (`:386-408`) shows "Purchase complete" and suppresses cancels.
- Fix: copy the gem shop's handling: "Purchase complete" plus the item, no alert when `result.cancelled`.
- Files: `OfferCenterModal.tsx`. Test: yes, mock `iapService.purchaseProduct`.

**OSM-9 (P2) Two different things are both called "Mindset"**
- Evidence: the store perk `IAP_PRODUCTS.MINDSET` is named "Mindset" ("50% faster promotions", $1.99, `utils/iapConfig.ts:388`, `GemShopModal.tsx:794`, and inside "Unlock All Perks"). It has no link to the onboarding Mindset (CLAUDE.md §4.9, one upside and one downside, picked on the Perks screen's "Mindset" tab). A player can read the $1.99 row as buying Mindsets.
- Fix: rename the store perk's display name to "Fast Promotions" (name only; same SKU and grant). Update the "Unlock All Perks" contents.
- Files: `utils/iapConfig.ts` (name and contents), `GemShopModal.tsx:795`. Test: yes, a copy test that no store row is titled "Mindset".

### P3

**OSM-10 (P3) Disabled onboarding CTA lets the card text show through it** (a9)
- Evidence: `a9_onboarding__scenarios__challenges.png`, bottom: "Social Butterfly / Goal: Have 10+ relationships" can be read through "Continue to identity". `Button` disabled is `opacity: 0.5` (`components/ui/Button.tsx:138`) on top of the translucent `glass.bar` (0.88). This is the same class as the Bank "$0eposit" Stage 10 fix.
- Fix: make the disabled primary opaque (a muted fill colour, not opacity) or the footer bar opaque.
- Files: `components/ui/Button.tsx` or `OnboardingFooterBar.tsx`.

**OSM-11 (P3) "Unlimited Youth Pills" shows as 999999**
- Evidence: `services/IAPService.ts:282-285` sets `youthPills = 999999`. Both `components/YouthPillModal.tsx:129` and `IdentityCard.tsx:661` print the raw count.
- Fix: when `settings.unlimitedYouthPills`, show "Unlimited" instead of the number.

**OSM-12 (P3) "Best value" claim shown while the store is offline**
- Evidence: `GemShopModal.tsx:574-589` `renderHero` always passes `kicker`. The featured hero's description says "the best gem value in the store." (`:690`) even with no prices (`a10c/hud__shop-modal__fresh.png`). Gem-pack rows hide their value word when unavailable (`:544`), the Stage 10 rule.
- Fix: in `renderHero`, gate `kicker` and the value sentence on `available`, the same way `valueLine` is gated.

**OSM-13 (P3) Daily gem strip uses saturated green and red fills**
- Evidence: `components/DailyGemClaim.tsx:60-61, 471-483` (`#22C55E` claimed, `accent.danger` missed). The file header (`:16-22`) says "The chips and the strip are neutral." That is the Stage 10 P1-8 rule and the one-accent rule. A week with gaps shows red discs on the store sheet.
- Fix: claimed = accent fill or text-secondary check on a neutral disc; missed = a muted outline, not red.

**OSM-14 (P3) Ad orbs: entrance and exit ignore Reduce Motion; the reward orb pulses**
- Evidence: `components/AdRewardOrb.tsx:302, 403` and `components/RemoveAdsOrb.tsx:91, 126` spring or slide with no reduced path (no `useReducedMotion` in either file). `AdRewardOrb.tsx:413-428` loops a 1.08 scale pulse. It is gated on `useAmbientActive`, but the owner rules ban decorative pulse outright.
- Fix: under Reduce Motion, `setValue(0)` and fade only. Remove the pulse.

**OSM-15 (P3) Paywall hero "0 / Ad-Free Play" reads as "no ad-free play"**
- Evidence: `components/store/plusBenefits.ts:38` value `'0'` with the title "Ad-Free Play" (`a9_paywall__a.png`).
- Fix: label it "Ads shown", or use the value "No" with the label "Ads".

**OSM-16 (P3) The purchase receipt alert body is "Purchase successful!"**
- Evidence: `services/IAPService.ts:662, 1412` messages, shown as the body under the title "Purchase complete" (`GemShopModal.tsx:398-401`). The text is redundant, uses an exclamation mark, and does not say what arrived.
- Fix: return `${config.name} added.` (or the contents list), with no exclamation mark.

**OSM-17 (P3, owner) The 500 and 1,000 gem packs are worse value than the 100 pack**
- Evidence: config prices `utils/iapConfig.ts:209-261`. 100/$0.99 = 101 gems per dollar, 500/$4.99 = 100.2 and 1,000/$9.99 = 100.1. The 1,000 pack carries `popular: true` and shows "Most popular". The ratio line rounds all three to "≈ 100 gems / $1", so the price is not misstated, but a buyer of the 1,000 pack gets less than ten 100-packs.
- Fix (owner): reprice or resize the middle tiers (for example 550 / 1,200).

**OSM-18 (P3) Value words with nothing behind them**
- Evidence: "Most popular" comes from static `popular` config flags (Money Multiplier `GemShopModal.tsx:50`, Premium Pack, 1,000 Gems, Unlock All Perks). There is "5 Youth Pills - Great value" (`iapConfig.ts:328`). The Starter Pack is "Best first buy" (`:935`) and is shown even after the player has bought it (consumable; `showStarterOffer` checks only ads/lifetime/Plus).
- Fix: drop "Most popular" and "Great value" (plain-copy rule). Say "20% less than 5 singles" if a value line is wanted. Hide the starter offer after any real-money purchase.

**OSM-19 (P3, needs check) A failed Continue leaves the stale Continue card in place**
- Evidence: `app/(onboarding)/MainMenu.tsx:548-553`. When `loadGame` returns null the menu alerts "No Save Found" but keeps the summary from `save_slot_meta` (`:418-440`), so every tap repeats the alert. `a9_paywall__a_se.png` shows exactly this: a Continue card for "Natalie Harris · $9.28M" over a "No Save Found" alert. That frame may be a fixture artifact; I did not establish how meta can outlive the blob in production.
- Fix: on null, `deleteSaveSlotMeta(slot)` and call `clearSave()` (or `refreshHasSaveState()`).

**OSM-20 (P3) Save Slots CTA says "Start New Game", disabled, when nothing is selected**
- Evidence: `app/(onboarding)/SaveSlots.tsx:577-592`, `a10c/onboarding__saveslots__with-save.png`. Nothing tells the player to pick a slot first. The labels are title case ("Start New Game", "Continue Game", "Delete Slot to Continue", "View Ending"). Known gaps cover only "Start a new game".
- Fix: with no selection the label reads "Pick a slot". Sentence-case all four labels.

**OSM-21 (P3) Single-service store rows also state their contents twice** (new evidence for the known bundle item)
- Evidence: `a10c/hud__shop-modal__late-perks-scroll2.png`. Financial Planning: "High-yield savings: 5% APR instead of 3%" then "5% savings APR (base rate 3%)". Private Banking: "Loan rates capped at 6% APR" then "Loan rates capped at 6% APR (base ~8%)". Business Banking: "15% off all company upgrades" then "15% off every company upgrade". Unlock All Perks lists its four perks twice. The cause is `renderMoneyCard` printing `config.description` and `getProductDisplayMeta().contents` (`GemShopModal.tsx:612-613`).
- Fix: with `contents`, omit `description`. This is the same fix as the known bundle P2.

**OSM-22 (P3) Unclear copy on the ad orb sheets and the Private Banking offer**
- "nothing was charged" on a free orb claim (`AdRewardOrb.tsx:640-642`): say "Live another week to collect again."
- "the accounts the high street will not give you" in the Private Banking offer (`a10c/hud__offer-center__late.png`): this is hype; state the 6% cap only.

**OSM-23 (P3) Intro chapters 1 and 2 use the same room art** (a9)
- Evidence: `a9_onboarding__intro__ch1.png` and `ch2.png` show the same bedroom, so the second "page" reads as not advancing. Fix: a second scene, or the room with one changed light (`components/onboarding/IntroStage.tsx`).

**OSM-24 (P3) The store "Good Credit Score" row is vague**
- `iapConfig.ts:407` "Higher bank interest rates". The code multiplies savings interest by 1.5 (`applySavingsInterest.ts:69`). Fix: "Savings interest ×1.5".

## Capture requests
1. Paywall (current build). Store › Featured › tap the DeepLife+ row. `a10c/paywall__*` shows the store, so the tap missed. Also Settings › Remove Ads (it lands on the store; confirm that is intended).
2. Prestige shop. Profile › Prestige › "Prestige shop" or "Spend points". `a10c/prestige__prestige-shop__*` show the review.
3. Death screen and heir picker on the current build. Fixture: `showDeathPopup: true`, two children, `revivalPack: false`, the catalog unloaded. Capture the keep-rows (to see OSM-3's price) and the heir step.
4. Moments: promotion, wedding, birth, new home, achievement unlock, GenerationHandover after "Continue as heir". Each with Reduce Motion on and off.
5. Youth Pill sheet at age 18 and at age 40 (OSM-2), and with Mega `unlimitedYouthPills` (OSM-11).
6. Legacy Pass at tier 2 and tier 4 without premium (OSM-1).
7. Ad orb sheets: cash, vitality, "Already collected", and the ad-free variant.
8. Onboarding on the current build (393 and SE): main menu, intro ch1-3, Scenarios both tabs with the disabled CTA, Perks locked grid after tapping a row-1 tile.
9. Offer Center after a sandbox purchase and after a cancel (OSM-8).

## Checked and fine
- Gem upgrade buy: `buyGoldUpgrade` re-decides inside the updater (owned, member cost, gems). The UI reports success only when the reducer applied the change. "Need N more" = cost − gems is correct (5,000 − 1,175 = 3,825).
- Revive with gems and with a banked pack (`GameStateContext.tsx:238-345`): both gates (still dead, can afford or has a charge) sit inside one updater. A double tap cannot double-charge or double-consume.
- Revival Pack and Revive Now ownership: a banked charge hides repurchase on both rows. Revive Now is buyable again once spent.
- Ad orb cash and vitality: game-week stamp and grant in one updater (`applyAdCashGrant`, `applyAdVitalityGrant`). The outer guard reads the live snapshot. The no-fill courtesy is stamped inside its updater.
- Daily gems: the CTA and the reducer share `canClaimDailyGemsFor` with the week gate. The claim is a pure reducer in one updater. "12× your 20/day · 83,950 more a year" matches (250/20 floored; 230×365).
- Legacy Pass claim, claim-all and season rollover are pure reducers. Rollover honours `premiumOwned` (`getClaimableTiers`).
- Store availability: buttons hidden while offline, per-SKU `isProductAvailable` before `purchaseProduct`, no config prices on rows (Stage 10). Gem-pack ratio lines use the real currency or are omitted.
- Paywall: config prices only in a store-disabled build (`SubscriptionModal.tsx:166-182`). Savings and per-week figures appear only from real same-currency prices.
- Store copy checked against code: Money Multiplier ×1.5 and Tycoon ×2 (`applyIncome.ts:233`), Energy Boost 1.5× regen, Happiness and Fitness decay 0.5, Skill Mastery ×1.5 XP, Time Machine and Chronomaster read in checkpointSystem, Work Pay Boost, Mindset perk ×1.5 promotion, Fast Learner, Good Credit ×1.5 interest, Lifetime and Mega grant `lifetimePremium` = DeepLife+ and Legacy Pass premium, Money Boost +$1,000,000, Skill Boost +3 levels.
- Prestige review: points breakdown sums (11,717 + 2 + 25 + 5 + 50 + 40 = 11,839). The heir +25% is applied in `calculatePrestigePoints` and displayed as a percentage correctly.
- Scenario selection: life path and challenge selections clear each other in the draft. Challenge `startingConditions` are carried in full. Scenario emoji icons are not rendered.
- What's New: neutral tags, digest of 3, 2.21.0 entry present. Copy in the area: no emoji and no exclamation marks in UI strings apart from OSM-16.
- Known and not re-reported: bundle contents duplicated (P2), DeepLife+ banner and daily-claim fills (fixed), Welcome Back (fixed), prestige gem-for-crown, Legacy Pass empty space, Offer Center as sheet-on-sheet, centred Customize and Mindset stacks, the "S I M U L A T O R" wordmark, consumable packs carrying permanent unlocks (MON-1, owner).
