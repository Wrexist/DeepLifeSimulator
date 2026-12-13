# Swarm 3 · 10 · Player-facing copy

## Summary
- Swept every string literal, template and JSX text node in `app components contexts hooks lib services src utils` (70,876 literals, 18,229 prose strings after removing imports, types, ids and logger calls) with the TypeScript AST, then ran regex sweeps and `codespell`, and checked the important hits against source and screenshots.
- The main-path defects are copy that promises an effect the code does not deliver. The phone and computer purchase dialogs promise apps that stay chapter-locked (TXT-1). The Help screen describes street jobs, an age gate and diseases that do not exist (TXT-6).
- Grammar bugs come from interpolation: "A Engineering Manager role worth a look", "Ava owes you a influence" (TXT-3).
- The owner's plain-copy rules are not enforced in code. There are 281 exclamation marks in system copy, including every milestone toast ("Millionaire!", "Dirty Thirty!"). A native alert carries an emoji. ALL CAPS shows on the boot screen and the Dynasty board. The em-dash guard misses `app.config.js` (iOS ATT prompt) and the store metadata.
- Smaller issues: naming and casing drift ("Deep Life Simulator" / "DeepLife Simulator" / "DeepLife" / "DeepLifeSim"), duplicate achievement titles, a misnamed prestige bonus, and a "$10,…" truncation on the onboarding challenge card.

## Findings

### TXT-1 · P1 · Phone and computer purchase dialogs promise apps that are chapter-locked
- **Evidence:** `app/(tabs)/market.tsx:646-650`: "This unlocks the phone apps: Bank, Spark and Pulse." and "This unlocks the computer apps: Crypto, Real Estate and YouVideo." The gates in `lib/progress/featureUnlocks.ts:129-146` disagree: `app:bank` is tier 1, `app:tinder` (Spark) and `app:social` (Pulse) are tier 2, `app:realestate` is tier 2, `app:bitcoin` is tier 3, and `app:streaming`/`app:gaming` are tier 4. `unlockTier` (`:194`) returns 0 for a fresh first life until Chapter 1 completes, and returns 5 only after a prestige or 120 weeks. The item descriptions repeat the claim: `contexts/game/initialState.ts:765` "Unlocks mobile apps and new ways to earn money" and `:772` "Unlocks desktop apps like Real Estate, Stocks, Crypto Mining, and more". So does `components/HelpModal.tsx:82` ("Buy a phone to unlock mobile apps (Bank, Pulse, Spark)").
- **Repro:** New life, Food Courier or any first-life path. Buy the Smartphone ($600, the recommended first buy) and read the dialog. Open Apps: Bank, Spark and Pulse show padlocks ("Finish Chapter 1 / 2").
- **Fix:** Build the line from the registry. List the device's apps with `isFeatureUnlocked(state, id)`. Name the open ones, and for locked ones say "Bank opens after Chapter 1: Fresh Start", using `unlockRequirement`. Rewrite the two item descriptions to "Opens the phone apps as you reach each chapter" (or similar), and fix HelpModal :82 and :420 the same way.
- **Files:** `app/(tabs)/market.tsx`, `contexts/game/initialState.ts`. Note that `items[]` is stored by value and Market reads `item.description` from the save (`market.tsx:256`), while v54's `adoptStoredCatalogueValues` adopts only `price`. Changing the default reaches new lives only. Existing saves need the adopter extended to `description` for known ids, which is a version bump under §7, or the Market can read the description from the code catalogue by id., `components/HelpModal.tsx`.
- **Test:** yes. Render the confirm with a tier-0 state and assert that no app named in the message is locked.

### TXT-2 · P2 · Onboarding challenge card truncates "$10,000" to "$10,…"
- **Evidence:** `a9_onboarding__scenarios__challenges-scrolled.png`, Entrepreneur card: Cash reads "$10,…". `components/onboarding/ScenarioOptionCard.tsx:100` uses `formatMoney`, whose K suffix starts above 10,000 (`utils/moneyFormatting.ts:51`, `min: 10_000, inclusive: false`). Exactly $10,000 therefore prints as 7 characters in a 4-column StatStrip, where "$50K" and "$15K" fit. This breaks "numbers never truncate" on the first screen a new player sees.
- **Fix:** use `formatMoneyCompact` for the Cash tile (or a compact formatter that switches at ≥ 10,000).
- **Files:** `components/onboarding/ScenarioOptionCard.tsx`.
- **Test:** yes. Unit-test the tile value for 10,000 → "$10K".

### TXT-3 · P2 · Interpolated nouns break "a/an"
- **Evidence and failure:**
  - `lib/mail/templates.ts:666, 669` recruiter mail: `` `A ${job.title} role worth a look` `` and `` `a ${job.title} opening` ``. The title is the current level name, and many start with a vowel: Accountant, Analyst, Architect, Apprentice, Associate Lawyer, Editor, Electrician, **Engineering Manager** (the late capture save's job). That save gets "A Engineering Manager role worth a look" in the inbox.
  - `contexts/game/actions/ContactsActions.ts:1089` (stored `note`, shown in the Favors tab by `ContactsApp.tsx:1180`) and `:1099` (toast): `` `${contact.name} owes you a ${kind}` `` with kind from `FAVOR_KIND_BY_CONTACT` = `influence | discount | intro | safety`. This produces "owes you a influence", "a intro" and "a safety". The same screen already has the correct phrasing in `favorPhrase()` (`ContactsApp.tsx:1781`: "a political favor", "an introduction", "a cover-up").
  - `contexts/game/actions/LoanActions.ts:508` "to refinance a auto loan" (auto loans exist via vehicle financing; min score 600). `lib/banking/operations.ts:1010` has the same pattern.
  - `contexts/game/actions/DatingActions.ts:318` NPC memory "You took them on a adventure date".
- **Fix:** use `withArticle()` from `utils/grammar.ts` for the job title and date type. Move `favorPhrase` into `lib/contexts/favors.ts` and use it for the note and the message. Map loan types to words ("an auto loan").
- **Files:** as listed.
- **Test:** yes. Add `withArticle` cases, and an `askNetworkFavor` message assertion for each kind.

### TXT-4 · P2 · Exclamation marks and hype across system copy (owner rule: no exclamation marks, no hype); no guard
- **Evidence:** 281 system strings (NPC posts, DMs, dating chatter and video titles excluded as in-world voice). Per file: `lib/events/engine.ts` 39, `utils/smartNotifications.ts` 34, `contexts/game/actions/VehicleActions.ts` 19, `lib/events/seasonalEvents.ts` 15, `components/HelpModal.tsx` 13, `DatingActions.ts` 11, `lifeEvents.ts` 8, `ItemActionsContext.tsx` 7, `PoliticalActions.ts` 7, `GameActionsContext.tsx` 6, `SocialActionsContext.tsx` 6, `PulseActions.ts` 6, `TravelActions.ts` 6, `educationSystem.ts` 6, `cliffhangerEvents.ts` 6, `fameEvents.ts` 6, `RDActions.ts` 5, and 1-4 each in about 40 more. The highest-traffic ones:
  - `utils/smartNotifications.ts:179-490`: every milestone toast, live via `SmartNotificationTicker` (`app/(tabs)/_layout.tsx:540`). Examples: "First Earnings!" / "Congratulations! You earned your first money. Keep working to build your wealth!", "Millionaire!", "First Job!", "Dirty Thirty!", "Centenarian!", "Perfect Week!", "📈 Wealth Growth!" (emoji stripped at the channel), and "URGENT: Your condition is life-threatening! Seek treatment immediately!".
  - `app/(tabs)/market.tsx:137` "Purchased X!" and `:359` "Ate X! +N health…", shown on every Market purchase.
  - `utils/saveQueue.ts:322, 588, 784, 795` "Save Failed! Please try again." and "Storage full! …".
  - `DatingActions.ts:629` "X said YES! You're engaged!", `:1384` "DIVORCE FINALIZED!".
  - `components/FamilyTab.tsx:531` "Expecting a Boy!".
  - `GameActionsContext.tsx:2443-2453` "Incredible luck! A rare opportunity paid off big!".
- **Overlap:** `08-careers-events-money-plumbing.md` CEM-5 covers the events/careers subset (about 95). This finding is the whole-app count and the guard.
- **Fix:** rewrite as plain statements ("Bought X.", "Promoted to X. Pay is now $Y a week.", "Couldn't save. Try again."). Add `__tests__/tooling/noExclamationInGameCopy.test.ts`, reusing the string-aware lexer in `noEmDashInGameCopy.test.ts`, as a ratchet starting at today's count with an allowlist for in-world NPC voice (`lib/social/npcPosts.ts`, `DMSystem`, `jealousyFlavor`, `videoTitles`, quoted dialogue in event choices).
- **Test:** yes (the ratchet).

### TXT-5 · P2 · Native "Try for a baby" alert ships an emoji and hype
- **Evidence:** `contexts/game/SocialActionsContext.tsx:239-242`: `Alert.alert('🎉 Wonderful News!', 'You and X are expecting a baby! …')`. Emoji stripping lives only in the toast and banner channels (`utils/notificationText.ts`, `ToastContext`, `UIUXContext`), so a native `Alert` shows the emoji. Of the 423 alert and `gameAlert` call sites in the app, this is the only one with an emoji. Reached from `FamilyTab.tsx:511` (Life › Family › "Try for a baby", a main path). The confirm before it also mixes casings: title "Have a Child", button "Try for Baby", while the card button says "Try for a baby" (`FamilyTab.tsx:504-509` vs `:559, :605`).
- **Fix:** `gameAlert('Baby on the way', 'You and X are expecting a girl. She is due in about 10 weeks.')`. Use `PREGNANCY_DURATION_WEEKS` in that string and in `FamilyTab.tsx:535` ("Week N of 10" is hardcoded). Make the confirm "Have a child?" / "Try for a baby".
- **Files:** `contexts/game/SocialActionsContext.tsx`, `components/FamilyTab.tsx`.
- **Test:** yes. Extend the ratchet in TXT-4 with an `\p{Extended_Pictographic}` check over `Alert.alert` and `gameAlert` arguments.

### TXT-6 · P2 · Help screen states facts the game does not have
- **Evidence:** `components/HelpModal.tsx`:
  - `:191` "Some careers unlock at certain ages (e.g., CEO at age 40+)". No career has an age requirement (`lib/careers/careerData.ts` has no `minAge`/`age` gate; `JobActions` checks none). The same line says "Street jobs are available from age 18 with no requirements", but Delivery Cycle requires a bike (`initialState.ts:171`).
  - `:195` "Legal jobs: Delivery, Construction, Retail". There is no Construction or Retail street job. The real list (`initialState.ts:140-230`) is Beg for Money, Dumpster Dive, Delivery Cycle, Panhandle, and the illegal ones.
  - `:82, :420` "Buy a phone to unlock mobile apps (Bank, Pulse, Spark)" and "Buy phone immediately (unlocks apps)". See TXT-1.
  - `:132` "Examples: Common Cold, Minor Infection, Fatigue … Chronic: … Diabetes, Chronic Pain". There is no "Fatigue" (only Chronic Fatigue) and no "Chronic Pain" in `lib/diseases/diseaseDefinitions.ts`.
  - `:153` "Life Moments appear randomly (typically 1-2 per year)". `LIFE_MOMENT_WEEKLY_CHANCE = 0.05` (`lib/lifeMoments/lifeMomentGenerator.ts:568`) gives about 2.6 a year before the 30-week pity.
  - `:74` calls the game "DeepLife" (see TXT-9).
- **Fix:** correct each line. Where a number has a constant, interpolate it (the file already does this for `REVIVE_GEM_COST` and `PITY_SENTENCE`).
- **Test:** partly. A test can assert that every street job named in the help text exists in `initialState.streetJobs`.

### TXT-7 · P3 · ALL CAPS in player UI (owner rule: no caps labels)
- **Evidence:**
  - `app/index.tsx:290` boot footer "YOUR LIFE. EVERY CHOICE." (every launch).
  - `components/CommunityRewardPopup.tsx:141` "WELCOME BONUS".
  - `components/PrestigeShopModal.tsx:335` "CONTRACTS · Long-haul goals that pay legacy points".
  - `components/prestige/DynastyBoard.tsx:177, 231, 261, 305` "THE VAULT · Prestige 2", "THE ENDOWMENT · Prestige 3", "DYNASTY TRIALS · Prestige 4", "THE DYNASTY SEAT · Prestige 5".
  - `DatingActions.ts:1384` "DIVORCE FINALIZED!" and `:629` "said YES!".
  - `components/SicknessModal.tsx:274` and `utils/smartNotifications.ts:330` "URGENT: …".
  - `contexts/game/companyUpgradeCatalog.ts:96` (×5) "Reduces the overhead on ALL your passive income".
  - `lib/progress/featureUnlocks.ts:490` "Any ONE of these unlocks it:".
  - `lib/events/wealthEvents.ts:514` "talk the number DOWN".
  - (`utils/lastPlayed.ts` returns caps but MainMenu lowercases them: fine.)
- **Fix:** sentence case ("Welcome bonus", "The Vault · Prestige 2", "Divorce finalized."). Remove the caps emphasis words.
- **Test:** yes. The TXT-4 ratchet can also count `\b[A-Z]{4,}\b` words outside an acronym allowlist.

### TXT-8 · P3 · The em-dash guard does not cover all player-visible text
- **Evidence:** `__tests__/tooling/noEmDashInGameCopy.test.ts` walks only `.ts/.tsx` in eight runtime dirs plus RELEASE_NOTES/WHATS_NEW. Em dashes it misses:
  - `app.config.js:315` (`NSUserTrackingUsageDescription`, the iOS ATT system prompt every iOS player sees): "…in-game rewards relevant — for example…".
  - `app.config.js:96` `description`.
  - `marketing/aso/metadata.mjs:163, 174, 533, 542, 556` (store description bullets: "Plays offline — your save lives on your device").
  - Nothing in the runtime dirs uses a `—` escape today, but the `.ts` lexer would not catch one.
- **Fix:** add `app.config.js` (string literals) and the player-facing fields of `marketing/aso/metadata.mjs` to the guard. Make the lexer also flag the `—` escape. Reword the two config strings with a colon or a full stop (preflight §5c still needs use plus example).
- **Test:** yes (extend the guard).

### TXT-9 · P3 · The product name has five spellings
- **Evidence:**
  - `lib/config/brand.ts:17` `PRODUCT_NAME = 'Deep Life Simulator'` (matches the store title; also `lib/legacy/obituaryGenerator.ts:187`).
  - The home-screen name `app.config.js:64` and the ATT/Photos prompts say "DeepLife Simulator", as do `components/HelpModal.tsx:73, 744-746`, `components/ShareLifeCard.tsx:169, 231`, `lib/lifeMoments/storyGenerator.ts:290`, `components/share/ShareCardFrame.tsx:337` and `utils/diagnosticReport.ts:206`.
  - `HelpModal.tsx:74` says "DeepLife".
  - `ErrorBoundary.tsx:654` says "DeepLifeSim Crash Report", and the share hashtag is `#DeepLifeSim`.
  - The two share texts (obituary vs life story) differ in spacing.
- **Fix:** owner call on one spelling (brand.ts says "Deep Life Simulator"). Read `PRODUCT_NAME` everywhere in copy. Leave the bundle display name to the owner.
- **Test:** yes. Grep that no runtime string contains `DeepLife Simulator` once decided.

### TXT-10 · P3 · Duplicate achievement titles and inconsistent punctuation
- **Evidence:** `src/features/onboarding/achievementsData.ts`: "Survivor" at :167 (survive 4 weeks) and :1659 (Spark jealousy event); "Brand Ambassador" at :893 (10 brand partnerships) and :1556 (10 brand deals). Several goals are duplicated under different names: First Match (:845) / It's a Match (:1603); Social Media Influencer (:869) / Popular (:1508), both at 10,000 followers; Social Media Celebrity (:877) / Influencer (:1516), both at 100,000. Descriptions :794-:943 (prestige, Spark/Pulse and crime group) have no closing period, unlike the rest.
- **Fix:** rename the second Survivor ("Kept the peace") and the second Brand Ambassador. Owner call on folding the duplicate goals. Add periods.
- **Test:** yes. Assert achievement titles are unique.

### TXT-11 · P3 · Prestige bonus "Reputation Builder" does not touch reputation
- **Evidence:** `lib/prestige/prestigeBonuses.ts:416-423`. The name is "Reputation Builder", but the description (correct per the comment) is "+30% relationship gains from social interactions", and the effect feeds `getRelationshipGainMultiplier` (`applyBonuses.ts:435`). A player shopping for reputation buys the wrong thing.
- **Fix:** rename it (for example "Warm Presence"). The id stays, so there is no save impact.
- **Test:** no (copy).

### TXT-12 · P3 · Casing and naming drift for the same thing
- **Evidence (counts in player strings):**
  - "Net Worth" 19 / "Net worth" 25 / "net worth" 92.
  - "Remove Ads" 9 (`GemShopModal.tsx:697, 810`, `SettingsModal.tsx:662`) / "Remove ads" 6 (`BannerAd.tsx:153`, `DeepLifePlusUpsell.tsx:118`).
  - "Legacy Points" (`PrestigeShopModal.tsx:209`) / "Legacy points" (`PrestigeModal.tsx:391`) / "legacy points" 12.
  - "Dark Web" 10 / "Dark web" 4 / "dark web" 8.
  - "Next Week" survives in `lib/config/changelog.ts:68, 662, 680, 1445` (the button says "Next week"). `components/health/HealthIssuesCard.tsx:139` says "after Next week".
  - Main-path Title Case labels against the sentence-case majority (458 Title Case vs 1,087 sentence case UI labels): Work "Your Job", "Ask for a Raise", "Quit Job" (`app/(tabs)/work.tsx:1529-1549`); the Work segment labels "Street Hustle" / "Crime Jobs" (`utils/locales/en.ts` work.street/crimeJobs); onboarding headers "Choose Scenario" (`Scenarios.tsx:264`), "Create Character" (`Customize.tsx:353`), "Choose Perks" (`Perks.tsx:193`); `components/IdentityCard.tsx` (about 30 labels, "Total Expenses:", "No Active Perks"); `utils/smartNotifications.ts` titles ("Debt Warning", "Investment Tip"); `ActivityCommitmentModal.tsx:323-410`. (The breakdown-modal headers are already in acceptance-gaps.)
- **Fix:** one sentence-case pass per file. Product SKUs (Starter Pack, Youth Pill) stay as names.
- **Test:** no. Mechanical.

### TXT-13 · P3 · Smaller copy vs code mismatches
- `contexts/game/initialState.ts:1108` Flu Vaccination: "Annual flu shot to prevent influenza". The vaccination never expires (`ItemActionsContext.tsx:585-595` adds it to `vaccinations` permanently; `diseaseGenerator.ts:214` blocks flu for life). Drop "Annual".
- `lib/scenarios/scenarioDefinitions.ts:178`: Entrepreneur says "Build a business empire with multiple companies". Its goals are "Reach CEO on the corporate career ladder" and "$5M in cash" (`:197, :203`); nothing counts companies. Reword the description or swap a goal to companies owned.
- `lib/subscription/deepLifePlus.ts:93-94` and `utils/iapConfig.ts:363` hardcode "250 gems" and "+25%". They match `DEEP_LIFE_PLUS_DAILY_GEMS` and the multiplier today. Interpolate them as `DeepLifePlusUpsell.tsx:29` already does, so they cannot drift.

### TXT-14 · P3 · Copy truncation (beyond the acceptance-gaps list)
- `a9_onboarding__scenarios__lifepaths-scrolled.png`: "Start with $1,000, a smartphone, and a computer for …" (Aspiring Streamer) and "…Can you gro…" (Trust Fund Baby). `ScenarioOptionCard.tsx:139` `numberOfLines={2}`. Shorten the `oneLiner` copy to fit two lines at 375 pt.
- `apps__deepmail__finance-folder.png`: subject "Payslip - period ending Jan …" loses the date, which is the only distinguishing part. Shorten it to "Payslip · Jan 28" (`lib/mail/templates.ts:140`).

### TXT-15 · P3 · UK spellings in a US-English app
- The app spells color, favorite, traveling, organize, neighbor, jewelry, license and practice the US way. The outliers are: `components/AmbitionCard.tsx:144` "fulfilment"; `lib/config/changelog.ts:109, 1021` "colour(s)" and `:1148` "behaviour"; `lib/events/cliffhangerEvents.ts:87` "jewellery"; `lib/events/inboxEvents.ts:73` "organising" and `:247` "apologising"; `lib/events/wealthEvents.ts:167` "defence", `:367` "honoured" and `:472` "Apologise"; `lib/legacy/contracts.ts:67` "A Practised Hand"; `lib/mail/templates.ts:579, 595` "labour". (`codespell` found no true typos elsewhere in the 18k strings.)

## Capture requests
1. Ambition picker open. Home (late save) › Ambition row › "Choose what this life is for". `AmbitionPickerCard.tsx:121` and `AmbitionCard.tsx:54` render `ambition.emoji` (`lib/ambitions/catalog.ts`, e.g. '🏢', '🌟') as UI glyphs. Needs a check against the no-emoji rule.
2. Prestige shop › Contracts and Dynasty board, with a prestige-2+ save. Profile › Prestige shop. This confirms TXT-7's caps headers and `DynastyBoard.tsx:186, 213` `${item.emoji} ${item.name}` row titles.
3. Retirement / Elder card (`ElderCard.tsx:249` `a.emoji`), Live Events card (`LiveEventsCard.tsx:197`, falls back to '✨') and Luxury app sets (`LuxuryApp.tsx:627`). These are the same emoji-as-icon question.
4. Market › Smartphone › Buy, fresh save. This shows the TXT-1 dialog.

## Checked and fine
- Em dashes: zero in runtime `.ts/.tsx` strings (guard holds). En dashes appear only in numeric ranges.
- Doubled words, double spaces, space before punctuation, missing space after a period, and a/an errors in static strings: none.
- Validator and NaN strings (`saveValidation`, `stateInvariants`, `gameEntryValidation`) reach only logs and the crash report, never player UI (`MainMenu.tsx:569-573`).
- "(Development Mode)" purchase text is behind `__DEV__` (`services/IAPService.ts:1432`).
- Toast and banner emoji are stripped at the channel (`utils/notificationText.ts`), which covers the emoji in all weekly-tick notification titles (banking, crypto, dark web, politics, real estate, stocks).
- Numbers checked against constants and found consistent: stat decay 2.4/3.2 and the half-speed point at $200K (`lib/economy/statDecay.ts`); energy regen 40 (`energyRegen.ts:27`); 4 weeks at zero (`ZERO_STAT_DEATH_WEEKS`); doctor $500 / 50%, hospital $2,000; Cancer at 20 weeks; pregnancy 10 weeks and the $5,000 birth cost; homeless −4 happiness; Shared Room $45; heir +25% prestige points (`prestigePoints.ts:169`); children +20 each; Youth Pill resets to 18; Mega Pack unlimited pills; 8 shop items, 17 destinations; DeepLife+ 250 gems / 20 base; gem upgrade happiness and fitness ×0.5.
- Event choice text vs effects: an AST cross-check of every static `text`+`effects` pair in `lib/events/*` and life moments found no money or stat mismatch (5 flags, all `marketBet`/`campaignFunds` where the number is correct).
- Locale file `utils/locales/en.ts`: all keys used resolve.
- Perk copy honesty is already pinned by `perkCopyHonesty.test.ts`. Inert automation bonuses are out of the shop (`PURCHASABLE_PRESTIGE_BONUSES`).
