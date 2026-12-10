# Screenshot index - DeepLife Simulator 2.20.0 (design audit capture, 2026-12-10)

472 PNGs: 396 at 393x852 (iPhone 15, dark) and 76 at 375x667 (iPhone SE, suffix `_se`). Contact sheets (6 per row, labelled) are in `/home/claude/swarm/design/sheets/`.

## How they were made

- Web export of the repo HEAD (`claude/design-immersive-program`, 3e1e215, binary 2.20.0): `npx expo export --platform web --clear` into `/home/claude/swarm/design/web-dist`, with two env vars set for the export only: a throwaway local `EXPO_PUBLIC_SAVE_HMAC_KEY` (so the production web build can save) and `EXPO_PUBLIC_ENABLE_DEVTOOLS=true` (to reach late states). Nothing was patched in the bundle and the repo was not edited.
- Served with `python3 -m http.server 8790`, driven by Playwright (repo copy) + system Chrome, `colorScheme: dark`, deviceScaleFactor 1. Scripts and saved browser states: `/home/claude/swarm/design/pw/` (`lib.js`, `jobs.js`, job lists `*.json`, states `st_fresh.json`, `st_late.json`, `st_late2.json`, `st_dead.json`).
- **Fresh life**: Custom life -> Food Courier -> default portrait -> no perks/mindset (Natalie Harris, 20, $1,500).
- **Late life** (`st_late2`): Dev Tools (+$2M, Net Worth +$10M, gems, max stats, all education, top career, a company, spouse + 2 kids, life skills, achievements, prestige pts, R&D lab), then real UI purchases: computer, gym, passport, guitar, suit, bed, Penthouse lease, Studio + City apartment, AAPL stock, BTC, Golden Retriever, Compact Hatchback, Rare Watch Collection, Spark likes + a match; then 5 weeks played. Net worth ~$13.7M, prestige available, Chapter 2.
- **Death**: (a) a life that died of happiness 0 with no children (`st_dead`), (b) Dev Tools "Trigger Death" on the late life (2 heirs) -> heir picked -> Gen 2.
- **Prestige**: Prestige from the late life -> path choice -> confirm -> celebration -> post-prestige Home, Prestige Shop with 35,896 pts, Prestige Info.
- Naming: `<area>__<screen>__<state>.png`; `-scrollN` = the same screen scrolled N steps (~650 px). Exact duplicate scroll frames (content shorter than the viewport) were deleted.
- Web caveats that affect what you see: store prices read "Unavailable"/"Store unavailable" (no StoreKit/Play Billing on web), no ads render, fonts are web fallbacks of the same families, no haptics/motion. Light mode cannot be reached (toggle removed; saves are forced dark).


## Onboarding / main menu

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `onboarding__customize__custom-editor-scrolled.png` | customize (custom editor scrolled) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__custom-editor-scrolled_se.png` | customize (custom editor scrolled) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__custom-editor.png` | customize (custom editor) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__custom-editor_se.png` | customize (custom editor) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__identity-fields.png` | customize (identity fields) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__identity-fields_se.png` | customize (identity fields) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__portraits.png` | customize (portraits) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__customize__portraits_se.png` | customize (portraits) | `app/(onboarding)/Customize.tsx, components/onboarding/PortraitPicker.tsx, AppearanceEditor.tsx` |  |
| `onboarding__intro__ch1-scrolled.png` | intro (ch1 scrolled) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch1.png` | intro (ch1) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch1_se.png` | intro (ch1) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch2.png` | intro (ch2) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch2_se.png` | intro (ch2) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch3-scrolled.png` | intro (ch3 scrolled) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch3.png` | intro (ch3) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__intro__ch3_se.png` | intro (ch3) | `app/(onboarding)/Intro.tsx` |  |
| `onboarding__mainmenu__default.png` | mainmenu (default) | `app/(onboarding)/MainMenu.tsx` |  |
| `onboarding__mainmenu__default_se.png` | mainmenu (default) | `app/(onboarding)/MainMenu.tsx` |  |
| `onboarding__mindset__list-scrolled.png` | mindset (list scrolled) | `app/(onboarding)/Perks.tsx (Mindset segment)` |  |
| `onboarding__mindset__list-scrolled2.png` | mindset (list scrolled2) | `app/(onboarding)/Perks.tsx (Mindset segment)` |  |
| `onboarding__mindset__list-scrolled_se.png` | mindset (list scrolled) | `app/(onboarding)/Perks.tsx (Mindset segment)` |  |
| `onboarding__mindset__list.png` | mindset (list) | `app/(onboarding)/Perks.tsx (Mindset segment)` |  |
| `onboarding__mindset__list_se.png` | mindset (list) | `app/(onboarding)/Perks.tsx (Mindset segment)` |  |
| `onboarding__perks__empty.png` | perks (empty) | `app/(onboarding)/Perks.tsx` |  |
| `onboarding__perks__empty_se.png` | perks (empty) | `app/(onboarding)/Perks.tsx` |  |
| `onboarding__perks__locked-list-scrolled.png` | perks (locked list scrolled) | `app/(onboarding)/Perks.tsx` |  |
| `onboarding__perks__locked-list.png` | perks (locked list) | `app/(onboarding)/Perks.tsx` |  |
| `onboarding__perks__locked-list_se.png` | perks (locked list) | `app/(onboarding)/Perks.tsx` |  |
| `onboarding__saveslots__empty.png` | saveslots (empty) | `app/(onboarding)/SaveSlots.tsx` |  |
| `onboarding__saveslots__empty_se.png` | saveslots (empty) | `app/(onboarding)/SaveSlots.tsx` |  |
| `onboarding__saveslots__with-save.png` | saveslots (with save) | `app/(onboarding)/SaveSlots.tsx` |  |
| `onboarding__scenarios__challenges-scrolled.png` | scenarios (challenges scrolled) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__challenges.png` | scenarios (challenges) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__challenges_se.png` | scenarios (challenges) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__info-sheet.png` | scenarios (info sheet) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__info-sheet_se.png` | scenarios (info sheet) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__lifepaths-scrolled.png` | scenarios (lifepaths scrolled) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__lifepaths-scrolled2.png` | scenarios (lifepaths scrolled2) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__lifepaths-scrolled_se.png` | scenarios (lifepaths scrolled) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__lifepaths-top.png` | scenarios (lifepaths top) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__scenarios__lifepaths-top_se.png` | scenarios (lifepaths top) | `app/(onboarding)/Scenarios.tsx (+ components/ScenarioChallengeCard.tsx)` |  |
| `onboarding__settings-from-menu__scrolled1.png` | settings from menu (scrolled1) | `components/SettingsModal.tsx` |  |
| `onboarding__settings-from-menu__scrolled2.png` | settings from menu (scrolled2) | `components/SettingsModal.tsx` |  |
| `onboarding__settings-from-menu__top.png` | settings from menu (top) | `components/SettingsModal.tsx` |  |
| `onboarding__settings-from-menu__top_se.png` | settings from menu (top) | `components/SettingsModal.tsx` |  |
| `onboarding__whatsnew__modal.png` | whatsnew (modal) | `components/WhatsNewModal.tsx` |  |
| `onboarding__whatsnew__scrolled.png` | whatsnew (scrolled) | `components/WhatsNewModal.tsx` |  |

## Home tab

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `home__ambition-picker__late-scroll1.png` | ambition picker (late scroll1) | `components/AmbitionPickerCard.tsx` |  |
| `home__ambition-picker__late-scroll2.png` | ambition picker (late scroll2) | `components/AmbitionPickerCard.tsx` |  |
| `home__ambition-picker__late.png` | ambition picker (late) | `components/AmbitionPickerCard.tsx` |  |
| `home__details-sheet__fresh-scroll1.png` | details sheet (fresh scroll1) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__fresh.png` | details sheet (fresh) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late-scroll1.png` | details sheet (late scroll1) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late-scroll1_se.png` | details sheet (late scroll1) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late-scroll2.png` | details sheet (late scroll2) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late-scroll2_se.png` | details sheet (late scroll2) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late.png` | details sheet (late) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__details-sheet__late_se.png` | details sheet (late) | `components/IdentityCard.tsx (Details expander)` |  |
| `home__first-load__fresh.png` | first load (fresh) | `app/(tabs)/home.tsx + components/FirstSessionCoach.tsx` |  |
| `home__first-load__fresh_se.png` | first load (fresh) | `app/(tabs)/home.tsx + components/FirstSessionCoach.tsx` |  |
| `home__goals-sheet__fresh-scroll1.png` | goals sheet (fresh scroll1) | `components/GoalsCard.tsx / NextGoalsCard.tsx` |  |
| `home__goals-sheet__fresh.png` | goals sheet (fresh) | `components/GoalsCard.tsx / NextGoalsCard.tsx` |  |
| `home__goals-sheet__late-scroll1.png` | goals sheet (late scroll1) | `components/GoalsCard.tsx / NextGoalsCard.tsx` |  |
| `home__goals-sheet__late.png` | goals sheet (late) | `components/GoalsCard.tsx / NextGoalsCard.tsx` |  |
| `home__home-tab__fresh-scroll1.png` | home tab (fresh scroll1) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__fresh-scroll1_se.png` | home tab (fresh scroll1) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__fresh.png` | home tab (fresh) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__fresh_se.png` | home tab (fresh) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late-scroll1.png` | home tab (late scroll1) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late-scroll1_se.png` | home tab (late scroll1) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late-scroll2.png` | home tab (late scroll2) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late-scroll2_se.png` | home tab (late scroll2) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late.png` | home tab (late) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__home-tab__late_se.png` | home tab (late) | `app/(tabs)/home.tsx, components/TopStatsBar.tsx, IdentityCard.tsx, LastWeekRecap.tsx, NextGoalsCard.tsx` |  |
| `home__working-toward__fresh.png` | working toward (fresh) | `app/(tabs)/home.tsx (What you're working toward / LifeChapterCard.tsx)` |  |
| `home__working-toward__late-scroll1.png` | working toward (late scroll1) | `app/(tabs)/home.tsx (What you're working toward / LifeChapterCard.tsx)` |  |
| `home__working-toward__late.png` | working toward (late) | `app/(tabs)/home.tsx (What you're working toward / LifeChapterCard.tsx)` |  |

## HUD (top stats bar) and its modals

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `hud__date-calendar__fresh.png` | date calendar (fresh) | `components/TopStatsBar.tsx (date block)` | Tapping the date block opened nothing visible; the shot is the plain Home HUD. |
| `hud__energy-breakdown__fresh-scroll1.png` | energy breakdown (fresh scroll1) | `components/EnergyBreakdownModal.tsx` |  |
| `hud__energy-breakdown__fresh.png` | energy breakdown (fresh) | `components/EnergyBreakdownModal.tsx` |  |
| `hud__energy-breakdown__late-scroll1.png` | energy breakdown (late scroll1) | `components/EnergyBreakdownModal.tsx` |  |
| `hud__energy-breakdown__late.png` | energy breakdown (late) | `components/EnergyBreakdownModal.tsx` |  |
| `hud__gem-wallet__fresh-scroll1.png` | gem wallet (fresh scroll1) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__gem-wallet__fresh-scroll2.png` | gem wallet (fresh scroll2) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__gem-wallet__fresh.png` | gem wallet (fresh) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__gem-wallet__late-spend-scroll1.png` | gem wallet (late spend scroll1) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__gem-wallet__late-spend-scroll2.png` | gem wallet (late spend scroll2) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__gem-wallet__late-spend.png` | gem wallet (late spend) | `components/GemShopModal.tsx (Gem wallet)` |  |
| `hud__happiness-breakdown__fresh-scroll1.png` | happiness breakdown (fresh scroll1) | `components/HappinessBreakdownModal.tsx` |  |
| `hud__happiness-breakdown__fresh.png` | happiness breakdown (fresh) | `components/HappinessBreakdownModal.tsx` |  |
| `hud__happiness-breakdown__late-scroll1.png` | happiness breakdown (late scroll1) | `components/HappinessBreakdownModal.tsx` |  |
| `hud__happiness-breakdown__late.png` | happiness breakdown (late) | `components/HappinessBreakdownModal.tsx` |  |
| `hud__health-breakdown__fresh.png` | health breakdown (fresh) | `components/HealthBreakdownModal.tsx` |  |
| `hud__health-breakdown__late-scroll1.png` | health breakdown (late scroll1) | `components/HealthBreakdownModal.tsx` |  |
| `hud__health-breakdown__late.png` | health breakdown (late) | `components/HealthBreakdownModal.tsx` |  |
| `hud__money-breakdown__fresh.png` | money breakdown (fresh) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late-scroll1.png` | money breakdown (late scroll1) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late-scroll1_se.png` | money breakdown (late scroll1) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late-scroll2.png` | money breakdown (late scroll2) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late-scroll2_se.png` | money breakdown (late scroll2) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late.png` | money breakdown (late) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__money-breakdown__late_se.png` | money breakdown (late) | `components/MoneyBreakdownModal.tsx` |  |
| `hud__networth-breakdown__fresh-scroll1.png` | networth breakdown (fresh scroll1) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__fresh.png` | networth breakdown (fresh) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late-scroll1.png` | networth breakdown (late scroll1) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late-scroll1_se.png` | networth breakdown (late scroll1) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late-scroll2.png` | networth breakdown (late scroll2) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late-scroll2_se.png` | networth breakdown (late scroll2) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late.png` | networth breakdown (late) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__networth-breakdown__late_se.png` | networth breakdown (late) | `components/NetWorthBreakdownModal.tsx` |  |
| `hud__offer-center__late-scroll1.png` | offer center (late scroll1) | `components/OfferCenterModal.tsx` |  |
| `hud__offer-center__late.png` | offer center (late) | `components/OfferCenterModal.tsx` |  |
| `hud__season-modal__fresh.png` | season modal (fresh) | `components/SeasonalIndicator.tsx` |  |
| `hud__season-modal__late.png` | season modal (late) | `components/SeasonalIndicator.tsx` |  |
| `hud__shop-modal__fresh-scroll1.png` | shop modal (fresh scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__fresh-scroll2.png` | shop modal (fresh scroll2) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__fresh.png` | shop modal (fresh) | `components/GemShopModal.tsx (Store)` | Store prices show "Unavailable" on web (no StoreKit). |
| `hud__shop-modal__late-featured-scroll1.png` | shop modal (late featured scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-featured-scroll1_se.png` | shop modal (late featured scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-featured-scroll2.png` | shop modal (late featured scroll2) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-featured-scroll2_se.png` | shop modal (late featured scroll2) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-featured.png` | shop modal (late featured) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-featured_se.png` | shop modal (late featured) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-gems-scroll1.png` | shop modal (late gems scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-gems.png` | shop modal (late gems) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-perks-scroll1.png` | shop modal (late perks scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-perks-scroll2.png` | shop modal (late perks scroll2) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-perks.png` | shop modal (late perks) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-upgrades-scroll1.png` | shop modal (late upgrades scroll1) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-upgrades-scroll2.png` | shop modal (late upgrades scroll2) | `components/GemShopModal.tsx (Store)` |  |
| `hud__shop-modal__late-upgrades.png` | shop modal (late upgrades) | `components/GemShopModal.tsx (Store)` |  |

## Pop-ups

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `popup__daily-reward__day1.png` | daily reward (day1) | `components/DailyRewardPopup.tsx` |  |
| `popup__daily-reward__late.png` | daily reward (late) | `components/DailyRewardPopup.tsx` |  |
| `popup__discord-community__bonus-offer.png` | discord community (bonus offer) | `components/CommunityRewardPopup.tsx` |  |

## Weekly events

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `events__weekly-event-modal__decision.png` | weekly event modal (decision) | `components/WeeklyEventModal.tsx` |  |
| `events__weekly-event-modal__decision_se.png` | weekly event modal (decision) | `components/WeeklyEventModal.tsx` |  |
| `events__weekly-event-modal__second-scroll1.png` | weekly event modal (second scroll1) | `components/WeeklyEventModal.tsx` |  |
| `events__weekly-event-modal__second.png` | weekly event modal (second) | `components/WeeklyEventModal.tsx` |  |

## Work tab

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `work__apply-job__sheet.png` | apply job (sheet) | `app/(tabs)/work.tsx (apply flow)` |  |
| `work__career__fresh-scroll1.png` | career (fresh scroll1) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__fresh-scroll2.png` | career (fresh scroll2) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__fresh.png` | career (fresh) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late-scroll1.png` | career (late scroll1) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late-scroll1_se.png` | career (late scroll1) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late-scroll2.png` | career (late scroll2) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late-scroll2_se.png` | career (late scroll2) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late.png` | career (late) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__career__late_se.png` | career (late) | `app/(tabs)/work.tsx, components/work/JobCard.tsx` |  |
| `work__crime-jobs__fresh-scroll1.png` | crime jobs (fresh scroll1) | `app/(tabs)/work.tsx, components/work/CrimeSkillCard.tsx` |  |
| `work__crime-jobs__fresh.png` | crime jobs (fresh) | `app/(tabs)/work.tsx, components/work/CrimeSkillCard.tsx` |  |
| `work__crime-jobs__late-scroll1.png` | crime jobs (late scroll1) | `app/(tabs)/work.tsx, components/work/CrimeSkillCard.tsx` |  |
| `work__crime-jobs__late-scroll2.png` | crime jobs (late scroll2) | `app/(tabs)/work.tsx, components/work/CrimeSkillCard.tsx` |  |
| `work__crime-jobs__late.png` | crime jobs (late) | `app/(tabs)/work.tsx, components/work/CrimeSkillCard.tsx` |  |
| `work__job-details__expanded.png` | job details (expanded) | `components/work/JobCard.tsx` |  |
| `work__street-hustle__fresh-scroll1.png` | street hustle (fresh scroll1) | `app/(tabs)/work.tsx` |  |
| `work__street-hustle__fresh.png` | street hustle (fresh) | `app/(tabs)/work.tsx` |  |
| `work__street-hustle__late-scroll1.png` | street hustle (late scroll1) | `app/(tabs)/work.tsx` |  |
| `work__street-hustle__late.png` | street hustle (late) | `app/(tabs)/work.tsx` |  |

## Life tab

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `life__family-sheet__child-profile-scroll1.png` | family sheet (child profile scroll1) | `components/FamilyTab.tsx` |  |
| `life__family-sheet__child-profile.png` | family sheet (child profile) | `components/FamilyTab.tsx` |  |
| `life__family-sheet__fresh.png` | family sheet (fresh) | `components/FamilyTab.tsx` |  |
| `life__family-sheet__late-scroll1_se.png` | family sheet (late scroll1) | `components/FamilyTab.tsx` |  |
| `life__family-sheet__late.png` | family sheet (late) | `components/FamilyTab.tsx` |  |
| `life__family-sheet__late_se.png` | family sheet (late) | `components/FamilyTab.tsx` |  |
| `life__health-activity__done.png` | health activity (done) | `app/(tabs)/health.tsx` |  |
| `life__health__fresh-scroll1.png` | health (fresh scroll1) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__fresh-scroll2.png` | health (fresh scroll2) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__fresh.png` | health (fresh) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__fresh_se.png` | health (fresh) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__late-scroll1.png` | health (late scroll1) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__late-scroll2.png` | health (late scroll2) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__health__late.png` | health (late) | `app/(tabs)/life.tsx -> app/(tabs)/health.tsx` |  |
| `life__market__fresh-scroll1.png` | market (fresh scroll1) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__fresh-scroll2.png` | market (fresh scroll2) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__fresh-scroll3.png` | market (fresh scroll3) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__fresh-scroll4.png` | market (fresh scroll4) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__fresh.png` | market (fresh) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll1.png` | market (late scroll1) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll1_se.png` | market (late scroll1) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll2.png` | market (late scroll2) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll2_se.png` | market (late scroll2) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll3.png` | market (late scroll3) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll4.png` | market (late scroll4) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late-scroll5.png` | market (late scroll5) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late.png` | market (late) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__late_se.png` | market (late) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |
| `life__market__rent-confirm-late.png` | market (rent confirm late) | `app/(tabs)/life.tsx -> app/(tabs)/market.tsx` |  |

## Profile tab and its sheets

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `profile__achievements-card__late-scroll1.png` | achievements card (late scroll1) | `components/AchievementsSummaryCard.tsx / AchievementsModal.tsx` |  |
| `profile__achievements-card__late-scroll2.png` | achievements card (late scroll2) | `components/AchievementsSummaryCard.tsx / AchievementsModal.tsx` |  |
| `profile__achievements-card__late.png` | achievements card (late) | `components/AchievementsSummaryCard.tsx / AchievementsModal.tsx` | The achievement category chips (All 52 / Wealth 7 / ...) render as giant full-height pills (orange = selected) in -scroll1/-scroll2. Likely a web flex-stretch artifact in a horizontal chip row; verify on device. Also note the card says 0/42 while the Profile header says 0/159. |
| `profile__achievements__late-scroll1.png` | achievements (late scroll1) | `components/AchievementsModal.tsx` |  |
| `profile__achievements__late-scroll2.png` | achievements (late scroll2) | `components/AchievementsModal.tsx` |  |
| `profile__achievements__late.png` | achievements (late) | `components/AchievementsModal.tsx` |  |
| `profile__commitments__late-scroll1.png` | commitments (late scroll1) | `components/ActivityCommitmentModal.tsx` |  |
| `profile__commitments__late.png` | commitments (late) | `components/ActivityCommitmentModal.tsx` |  |
| `profile__hobbies__late-scroll1.png` | hobbies (late scroll1) | `components/HobbiesModal.tsx` |  |
| `profile__hobbies__late-scroll2.png` | hobbies (late scroll2) | `components/HobbiesModal.tsx` |  |
| `profile__hobbies__late.png` | hobbies (late) | `components/HobbiesModal.tsx` |  |
| `profile__legacy-pass__late-scroll1.png` | legacy pass (late scroll1) | `components/LegacyPassModal.tsx` |  |
| `profile__legacy-pass__late-scroll2.png` | legacy pass (late scroll2) | `components/LegacyPassModal.tsx` |  |
| `profile__legacy-pass__late-scroll3.png` | legacy pass (late scroll3) | `components/LegacyPassModal.tsx` |  |
| `profile__legacy-pass__late.png` | legacy pass (late) | `components/LegacyPassModal.tsx` |  |
| `profile__life-skills__late-scroll1.png` | life skills (late scroll1) | `components/SkillTreeModal.tsx / SkillTalentTree.tsx` |  |
| `profile__life-skills__late-scroll2.png` | life skills (late scroll2) | `components/SkillTreeModal.tsx / SkillTalentTree.tsx` |  |
| `profile__life-skills__late.png` | life skills (late) | `components/SkillTreeModal.tsx / SkillTalentTree.tsx` |  |
| `profile__life-stats__late-scroll1.png` | life stats (late scroll1) | `app/(tabs)/progression.tsx (Life Stats)` |  |
| `profile__life-stats__late-scroll2.png` | life stats (late scroll2) | `app/(tabs)/progression.tsx (Life Stats)` |  |
| `profile__life-stats__late.png` | life stats (late) | `app/(tabs)/progression.tsx (Life Stats)` | "Life Stats" tap did not open a separate sheet; shows Profile Life Stats block. |
| `profile__notifications__late-scroll1.png` | notifications (late scroll1) | `components/SmartNotificationCenter.tsx` |  |
| `profile__notifications__late.png` | notifications (late) | `components/SmartNotificationCenter.tsx` |  |
| `profile__profile-tab__fresh-scroll1.png` | profile tab (fresh scroll1) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__fresh.png` | profile tab (fresh) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__late-scroll1.png` | profile tab (late scroll1) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__late-scroll1_se.png` | profile tab (late scroll1) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__late-scroll2_se.png` | profile tab (late scroll2) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__late.png` | profile tab (late) | `app/(tabs)/progression.tsx` |  |
| `profile__profile-tab__late_se.png` | profile tab (late) | `app/(tabs)/progression.tsx` |  |
| `profile__your-look__late-scroll2.png` | your look (late scroll2) | `components/avatar/PortraitSheet.tsx` |  |
| `profile__your-look__late.png` | your look (late) | `components/avatar/PortraitSheet.tsx` |  |
| `profile__your-story__late-scroll1.png` | your story (late scroll1) | `components/LifeStoryModal.tsx` |  |
| `profile__your-story__late.png` | your story (late) | `components/LifeStoryModal.tsx` |  |

## Settings

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `settings__bug-report__sheet-scroll1.png` | bug report (sheet scroll1) | `components/settings/BugReportSheet.tsx` |  |
| `settings__bug-report__sheet.png` | bug report (sheet) | `components/settings/BugReportSheet.tsx` |  |
| `settings__data-deletion__confirm.png` | data deletion (confirm) | `components/SettingsModal.tsx` |  |
| `settings__discord__from-settings.png` | discord (from settings) | `components/CommunityRewardPopup.tsx` | Tapping the Discord row on web granted the reward immediately ("Reward Claimed!"). |
| `settings__gem-shop-offers__from-settings-scroll1.png` | gem shop offers (from settings scroll1) | `components/GemShopModal.tsx` |  |
| `settings__gem-shop-offers__from-settings.png` | gem shop offers (from settings) | `components/GemShopModal.tsx` |  |
| `settings__help-faq__sheet-scroll1.png` | help faq (sheet scroll1) | `components/HelpModal.tsx` |  |
| `settings__help-faq__sheet.png` | help faq (sheet) | `components/HelpModal.tsx` |  |
| `settings__help-support__late-scroll1.png` | help support (late scroll1) | `components/HelpModal.tsx` |  |
| `settings__help-support__late-scroll2.png` | help support (late scroll2) | `components/HelpModal.tsx` |  |
| `settings__help-support__late.png` | help support (late) | `components/HelpModal.tsx` |  |
| `settings__ingame__from-profile-scroll1.png` | ingame (from profile scroll1) | `components/SettingsModal.tsx` |  |
| `settings__ingame__from-profile-scroll2.png` | ingame (from profile scroll2) | `components/SettingsModal.tsx` |  |
| `settings__ingame__from-profile.png` | ingame (from profile) | `components/SettingsModal.tsx` |  |
| `settings__ingame__general-scroll1.png` | ingame (general scroll1) | `components/SettingsModal.tsx` |  |
| `settings__ingame__general-scroll2.png` | ingame (general scroll2) | `components/SettingsModal.tsx` |  |
| `settings__ingame__general.png` | ingame (general) | `components/SettingsModal.tsx` |  |
| `settings__life-goals-tab__late-scroll1.png` | life goals tab (late scroll1) | `components/settings/LifeGoalsPanel.tsx` |  |
| `settings__life-goals-tab__late-scroll2.png` | life goals tab (late scroll2) | `components/settings/LifeGoalsPanel.tsx` |  |
| `settings__life-goals-tab__late.png` | life goals tab (late) | `components/settings/LifeGoalsPanel.tsx` |  |
| `settings__redeem-code__sheet.png` | redeem code (sheet) | `components/SettingsModal.tsx (redeem)` |  |
| `settings__restart-game__confirm.png` | restart game (confirm) | `components/settings/DangerZone.tsx` |  |
| `settings__switch-save-slot__late.png` | switch save slot (late) | `app/(onboarding)/SaveSlots.tsx` | Opens the Save Slots screen. |
| `settings__whats-new__ingame.png` | whats new (ingame) | `components/WhatsNewModal.tsx` |  |

## Paywall / DeepLife+

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `paywall__deeplife-plus__from-shop-scroll1.png` | deeplife plus (from shop scroll1) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__deeplife-plus__from-shop-scroll1_se.png` | deeplife plus (from shop scroll1) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__deeplife-plus__from-shop-scroll2.png` | deeplife plus (from shop scroll2) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__deeplife-plus__from-shop-scroll2_se.png` | deeplife plus (from shop scroll2) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__deeplife-plus__from-shop.png` | deeplife plus (from shop) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__deeplife-plus__from-shop_se.png` | deeplife plus (from shop) | `components/SubscriptionModal.tsx / DeepLifePlusUpsell.tsx` |  |
| `paywall__remove-ads__from-settings-scroll1.png` | remove ads (from settings scroll1) | |  |

## Prestige

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `prestige__after-prestige__home-scroll1.png` | after prestige (home scroll1) | `app/(tabs)/home.tsx + components/PrestigeStatsCard.tsx` |  |
| `prestige__after-prestige__home.png` | after prestige (home) | `app/(tabs)/home.tsx + components/PrestigeStatsCard.tsx` |  |
| `prestige__confirm__lose-keep.png` | confirm (lose keep) | `components/PrestigeModal.tsx (confirm step)` |  |
| `prestige__new-life-begins__celebration-first.png` | new life begins (celebration first) | `components/PrestigeModal.tsx (celebration)` |  |
| `prestige__new-life-begins__celebration.png` | new life begins (celebration) | `components/PrestigeModal.tsx (celebration)` |  |
| `prestige__prestige-info__modal-scroll1.png` | prestige info (modal scroll1) | `components/PrestigeInfoModal.tsx` |  |
| `prestige__prestige-info__modal.png` | prestige info (modal) | `components/PrestigeInfoModal.tsx` |  |
| `prestige__prestige-modal__available-scroll1.png` | prestige modal (available scroll1) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available-scroll1_se.png` | prestige modal (available scroll1) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available-scroll2.png` | prestige modal (available scroll2) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available-scroll2_se.png` | prestige modal (available scroll2) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available-scroll3.png` | prestige modal (available scroll3) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available.png` | prestige modal (available) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__available_se.png` | prestige modal (available) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__choose-path-scroll1.png` | prestige modal (choose path scroll1) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__choose-path.png` | prestige modal (choose path) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__from-profile-scroll1.png` | prestige modal (from profile scroll1) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__from-profile-scroll2.png` | prestige modal (from profile scroll2) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__from-profile-scroll3.png` | prestige modal (from profile scroll3) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-modal__from-profile.png` | prestige modal (from profile) | `components/PrestigeModal.tsx` |  |
| `prestige__prestige-shop__with-points-scroll1.png` | prestige shop (with points scroll1) | `components/PrestigeShopModal.tsx + components/prestige/DynastyBoard.tsx` |  |
| `prestige__prestige-shop__with-points-scroll2.png` | prestige shop (with points scroll2) | `components/PrestigeShopModal.tsx + components/prestige/DynastyBoard.tsx` |  |
| `prestige__prestige-shop__with-points.png` | prestige shop (with points) | `components/PrestigeShopModal.tsx + components/prestige/DynastyBoard.tsx` |  |

## Legacy / dynasty

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `legacy__legacy-lineage__from-settings-scroll1.png` | legacy lineage (from settings scroll1) | `components/FamilyTreeModal.tsx / LegacyTimeline.tsx / MemoryBookModal.tsx` |  |
| `legacy__legacy-lineage__from-settings-scroll2.png` | legacy lineage (from settings scroll2) | `components/FamilyTreeModal.tsx / LegacyTimeline.tsx / MemoryBookModal.tsx` |  |
| `legacy__legacy-lineage__from-settings-scroll3.png` | legacy lineage (from settings scroll3) | `components/FamilyTreeModal.tsx / LegacyTimeline.tsx / MemoryBookModal.tsx` |  |
| `legacy__legacy-lineage__from-settings.png` | legacy lineage (from settings) | `components/FamilyTreeModal.tsx / LegacyTimeline.tsx / MemoryBookModal.tsx` |  |

## Death and heir

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `death__after-heir__gen2-under-devtools.png` | after heir (gen2 under devtools) | `app/(tabs)/home.tsx (Gen 2) under components/DevToolsModal.tsx` | Heir continuation worked (Gen 2, Baby Harris, age 18) but the Dev Tools sheet opened earlier is still on top; the Gen-2 Home is visible only in the text dump. |
| `death__after-heir__gen2-under-devtools_se.png` | after heir (gen2 under devtools) | `app/(tabs)/home.tsx (Gen 2) under components/DevToolsModal.tsx` |  |
| `death__death-popup__legacy-tab-scroll1.png` | death popup (legacy tab scroll1) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__legacy-tab-scroll2.png` | death popup (legacy tab scroll2) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__legacy-tab-scroll3.png` | death popup (legacy tab scroll3) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__legacy-tab-scroll4.png` | death popup (legacy tab scroll4) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__legacy-tab.png` | death popup (legacy tab) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__summary-scroll1.png` | death popup (summary scroll1) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__summary-scroll2.png` | death popup (summary scroll2) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__summary-scroll3.png` | death popup (summary scroll3) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__summary-scroll4.png` | death popup (summary scroll4) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__summary.png` | death popup (summary) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__with-heirs-summary-scroll1.png` | death popup (with heirs summary scroll1) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__with-heirs-summary-scroll1_se.png` | death popup (with heirs summary scroll1) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__with-heirs-summary.png` | death popup (with heirs summary) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__death-popup__with-heirs-summary_se.png` | death popup (with heirs summary) | `components/DeathPopup.tsx (+ components/death/DeathHero.tsx, LifeQualityGauge.tsx)` |  |
| `death__fresh-start-confirm__dialog.png` | fresh start confirm (dialog) | `components/DeathPopup.tsx + components/ConfirmDialog.tsx` |  |
| `death__heir-selection__heir-picked.png` | heir selection (heir picked) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__heir-picked_se.png` | heir selection (heir picked) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll1.png` | heir selection (legacy tab scroll1) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll1_se.png` | heir selection (legacy tab scroll1) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll2.png` | heir selection (legacy tab scroll2) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll2_se.png` | heir selection (legacy tab scroll2) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll3.png` | heir selection (legacy tab scroll3) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab-scroll3_se.png` | heir selection (legacy tab scroll3) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab.png` | heir selection (legacy tab) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__heir-selection__legacy-tab_se.png` | heir selection (legacy tab) | `components/DeathPopup.tsx (Legacy tab heir list)` |  |
| `death__no-heirs__legacy-tab-scroll1.png` | no heirs (legacy tab scroll1) | `components/DeathPopup.tsx (Legacy tab, no children)` |  |
| `death__no-heirs__legacy-tab-scroll2.png` | no heirs (legacy tab scroll2) | `components/DeathPopup.tsx (Legacy tab, no children)` |  |
| `death__no-heirs__legacy-tab.png` | no heirs (legacy tab) | `components/DeathPopup.tsx (Legacy tab, no children)` |  |
| `death__read-story__obituary-scroll1.png` | read story (obituary scroll1) | `components/LifeStoryModal.tsx / ObituaryShareCard.tsx` |  |
| `death__read-story__obituary-scroll2.png` | read story (obituary scroll2) | `components/LifeStoryModal.tsx / ObituaryShareCard.tsx` |  |
| `death__read-story__obituary.png` | read story (obituary) | `components/LifeStoryModal.tsx / ObituaryShareCard.tsx` |  |
| `death__share-card__obituary.png` | share card (obituary) | `components/ObituaryShareCard.tsx` |  |

## Dev tools (not player-facing)

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `dev__devtools__after-actions.png` | devtools (after actions) | `components/DevToolsModal.tsx` |  |
| `dev__devtools__top-scroll1.png` | devtools (top scroll1) | `components/DevToolsModal.tsx` |  |
| `dev__devtools__top-scroll2.png` | devtools (top scroll2) | `components/DevToolsModal.tsx` |  |
| `dev__devtools__top-scroll3.png` | devtools (top scroll3) | `components/DevToolsModal.tsx` |  |
| `dev__devtools__top.png` | devtools (top) | `components/DevToolsModal.tsx` |  |

## Phone and computer apps

| File | Shows | Rendered by | Note |
|---|---|---|---|
| `apps__bank__account-statement.png` | bank (account statement) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__fresh-scroll1.png` | bank (fresh scroll1) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__fresh.png` | bank (fresh) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__late-scroll1.png` | bank (late scroll1) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__late-scroll1_se.png` | bank (late scroll1) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__late.png` | bank (late) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__late_se.png` | bank (late) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-accounts.png` | bank (tab accounts) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-borrow.png` | bank (tab borrow) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-budget-scroll1.png` | bank (tab budget scroll1) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-budget.png` | bank (tab budget) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-tax-scroll1.png` | bank (tab tax scroll1) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__bank__tab-tax.png` | bank (tab tax) | `components/mobile/BankApp.tsx (fresh) / components/computer/AdvancedBankApp.tsx (Bank Pro), components/banking/*` |  |
| `apps__contacts__fresh-scroll1.png` | contacts (fresh scroll1) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__fresh.png` | contacts (fresh) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__late-scroll1.png` | contacts (late scroll1) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__late.png` | contacts (late) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__profile-expanded-scroll1.png` | contacts (profile expanded scroll1) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__profile-expanded.png` | contacts (profile expanded) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__tab-attention.png` | contacts (tab attention) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__tab-favors.png` | contacts (tab favors) | `components/mobile/ContactsApp.tsx` |  |
| `apps__contacts__tab-network.png` | contacts (tab network) | `components/mobile/ContactsApp.tsx` |  |
| `apps__crypto__coin-detail-holding.png` | crypto (coin detail holding) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__late-scroll1.png` | crypto (late scroll1) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__late-scroll2.png` | crypto (late scroll2) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__late.png` | crypto (late) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-mine-scroll1.png` | crypto (tab mine scroll1) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-mine.png` | crypto (tab mine) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-portfolio-scroll1.png` | crypto (tab portfolio scroll1) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-portfolio.png` | crypto (tab portfolio) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-upgrades-scroll1.png` | crypto (tab upgrades scroll1) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__crypto__tab-upgrades.png` | crypto (tab upgrades) | `components/computer/BitcoinMiningApp.tsx, components/crypto/*` |  |
| `apps__dark-web__late-scroll1.png` | dark web (late scroll1) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__late-scroll2.png` | dark web (late scroll2) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__late.png` | dark web (late) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__tab-gear-scroll1.png` | dark web (tab gear scroll1) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__tab-gear.png` | dark web (tab gear) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__tab-jobs.png` | dark web (tab jobs) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__tab-wallet-scroll1.png` | dark web (tab wallet scroll1) | `components/computer/OnionApp.tsx` |  |
| `apps__dark-web__tab-wallet.png` | dark web (tab wallet) | `components/computer/OnionApp.tsx` |  |
| `apps__deepmail__finance-folder.png` | deepmail (finance folder) | `components/mobile/Mail/MailApp.tsx (+MailDetail.tsx)` |  |
| `apps__deepmail__fresh.png` | deepmail (fresh) | `components/mobile/Mail/MailApp.tsx (+MailDetail.tsx)` |  |
| `apps__deepmail__late.png` | deepmail (late) | `components/mobile/Mail/MailApp.tsx (+MailDetail.tsx)` |  |
| `apps__deepmail__message-open.png` | deepmail (message open) | `components/mobile/Mail/MailApp.tsx (+MailDetail.tsx)` |  |
| `apps__education__enroll-sheet.png` | education (enroll sheet) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__education__late-scroll1.png` | education (late scroll1) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__education__late.png` | education (late) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__education__tab-earned-scroll1.png` | education (tab earned scroll1) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__education__tab-earned.png` | education (tab earned) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__education__tab-enrolled.png` | education (tab enrolled) | `components/mobile/EducationApp.tsx, components/education/EnrollModal.tsx` |  |
| `apps__garage__late-scroll1.png` | garage (late scroll1) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__late.png` | garage (late) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__tab-dealership-scroll1.png` | garage (tab dealership scroll1) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__tab-dealership.png` | garage (tab dealership) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__tab-insurance.png` | garage (tab insurance) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__vehicle-detail-scroll1.png` | garage (vehicle detail scroll1) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__garage__vehicle-detail.png` | garage (vehicle detail) | `components/computer/VehicleApp.tsx, components/vehicles/BuyVehicleModal.tsx` |  |
| `apps__hustle__company-detail-scroll1.png` | hustle (company detail scroll1) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__company-detail.png` | hustle (company detail) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__late-scroll1.png` | hustle (late scroll1) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__late-scroll1_se.png` | hustle (late scroll1) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__late-scroll2.png` | hustle (late scroll2) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__late.png` | hustle (late) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__late_se.png` | hustle (late) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__tab-milestones-scroll1.png` | hustle (tab milestones scroll1) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__hustle__tab-milestones.png` | hustle (tab milestones) | `components/mobile/Hustle/HustleApp.tsx (+screens/CompanyDetailScreen.tsx)` |  |
| `apps__launcher__fresh-scroll1.png` | launcher (fresh scroll1) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__fresh.png` | launcher (fresh) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__late-scroll1.png` | launcher (late scroll1) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__late-scroll1_se.png` | launcher (late scroll1) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__late-scroll2_se.png` | launcher (late scroll2) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__late.png` | launcher (late) | `app/(tabs)/apps.tsx` |  |
| `apps__launcher__late_se.png` | launcher (late) | `app/(tabs)/apps.tsx` |  |
| `apps__locked-app-sheet__fresh.png` | locked app sheet (fresh) | `app/(tabs)/apps.tsx (locked-app sheet)` |  |
| `apps__locked-group-sheet__fresh.png` | locked group sheet (fresh) | `app/(tabs)/apps.tsx (locked list expander)` | The "Locked apps" row only expands/collapses the list; no sheet. |
| `apps__luxury__item-detail.png` | luxury (item detail) | `components/computer/LuxuryApp.tsx` |  |
| `apps__luxury__late.png` | luxury (late) | `components/computer/LuxuryApp.tsx` |  |
| `apps__luxury__tab-browse-scroll1.png` | luxury (tab browse scroll1) | `components/computer/LuxuryApp.tsx` |  |
| `apps__luxury__tab-browse-scroll2.png` | luxury (tab browse scroll2) | `components/computer/LuxuryApp.tsx` |  |
| `apps__luxury__tab-browse.png` | luxury (tab browse) | `components/computer/LuxuryApp.tsx` |  |
| `apps__pets__late-scroll1.png` | pets (late scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__late-scroll1_se.png` | pets (late scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__late.png` | pets (late) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__late_se.png` | pets (late) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__pet-profile-scroll1.png` | pets (pet profile scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__pet-profile.png` | pets (pet profile) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-compete-scroll1.png` | pets (tab compete scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-compete.png` | pets (tab compete) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-shop-scroll1.png` | pets (tab shop scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-shop.png` | pets (tab shop) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-vet-scroll1.png` | pets (tab vet scroll1) | `components/mobile/PetApp.tsx` |  |
| `apps__pets__tab-vet.png` | pets (tab vet) | `components/mobile/PetApp.tsx` |  |
| `apps__political-office__late-scroll1.png` | political office (late scroll1) | `components/computer/PoliticalApp.tsx` |  |
| `apps__political-office__late-scroll2.png` | political office (late scroll2) | `components/computer/PoliticalApp.tsx` |  |
| `apps__political-office__late.png` | political office (late) | `components/computer/PoliticalApp.tsx` |  |
| `apps__political-office__tab-career.png` | political office (tab career) | `components/computer/PoliticalApp.tsx` |  |
| `apps__political-office__tab-influence.png` | political office (tab influence) | `components/computer/PoliticalApp.tsx` |  |
| `apps__political-office__tab-policies.png` | political office (tab policies) | `components/computer/PoliticalApp.tsx` |  |
| `apps__pulse__compose.png` | pulse (compose) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__late-scroll1.png` | pulse (late scroll1) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__late-scroll2.png` | pulse (late scroll2) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__late.png` | pulse (late) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__tab-alerts.png` | pulse (tab alerts) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__tab-dms.png` | pulse (tab dms) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__tab-trending-scroll1.png` | pulse (tab trending scroll1) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__pulse__tab-trending.png` | pulse (tab trending) | `components/mobile/Pulse/PulseApp.tsx (+screens/*)` |  |
| `apps__real-estate__late.png` | real estate (late) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__late_se.png` | real estate (late) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__mortgage-sheet.png` | real estate (mortgage sheet) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__property-manage-scroll1.png` | real estate (property manage scroll1) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__property-manage.png` | real estate (property manage) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__tab-activity.png` | real estate (tab activity) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__tab-browse-scroll1.png` | real estate (tab browse scroll1) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__tab-browse.png` | real estate (tab browse) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__tab-rent-scroll1.png` | real estate (tab rent scroll1) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__real-estate__tab-rent.png` | real estate (tab rent) | `components/computer/RealEstateApp.tsx, components/realEstate/BuyPropertyModal.tsx, ManagePropertyModal.tsx` |  |
| `apps__spark__its-a-match.png` | spark (its a match) | `components/mobile/Spark/SparkApp.tsx (+screens/SwipeScreen, MatchesScreen, LikesScreen)` |  |
| `apps__spark__late.png` | spark (late) | `components/mobile/Spark/SparkApp.tsx (+screens/SwipeScreen, MatchesScreen, LikesScreen)` |  |
| `apps__spark__late_se.png` | spark (late) | `components/mobile/Spark/SparkApp.tsx (+screens/SwipeScreen, MatchesScreen, LikesScreen)` |  |
| `apps__spark__tab-likes.png` | spark (tab likes) | `components/mobile/Spark/SparkApp.tsx (+screens/SwipeScreen, MatchesScreen, LikesScreen)` |  |
| `apps__spark__tab-matches.png` | spark (tab matches) | `components/mobile/Spark/SparkApp.tsx (+screens/SwipeScreen, MatchesScreen, LikesScreen)` |  |
| `apps__statistics__late-scroll1.png` | statistics (late scroll1) | `components/computer/StatisticsApp.tsx` |  |
| `apps__statistics__late.png` | statistics (late) | `components/computer/StatisticsApp.tsx` |  |
| `apps__statistics__tab-milestones.png` | statistics (tab milestones) | `components/computer/StatisticsApp.tsx` |  |
| `apps__statistics__tab-planning.png` | statistics (tab planning) | `components/computer/StatisticsApp.tsx` |  |
| `apps__statistics__tab-systems-scroll1.png` | statistics (tab systems scroll1) | `components/computer/StatisticsApp.tsx` |  |
| `apps__statistics__tab-systems.png` | statistics (tab systems) | `components/computer/StatisticsApp.tsx` |  |
| `apps__stocks__late-scroll1_se.png` | stocks (late scroll1) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__late.png` | stocks (late) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__late_se.png` | stocks (late) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__stock-detail.png` | stocks (stock detail) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__tab-market-scroll1.png` | stocks (tab market scroll1) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__tab-market-scroll2.png` | stocks (tab market scroll2) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__tab-market.png` | stocks (tab market) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__stocks__trade-sheet.png` | stocks (trade sheet) | `components/mobile/StocksApp.tsx, components/stocks/StockRow.tsx, StockTradeModal.tsx` |  |
| `apps__streaming__late.png` | streaming (late) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__streaming__tab-go-live-scroll1.png` | streaming (tab go live scroll1) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__streaming__tab-go-live.png` | streaming (tab go live) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__streaming__tab-history.png` | streaming (tab history) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__streaming__tab-shop-scroll1.png` | streaming (tab shop scroll1) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__streaming__tab-shop.png` | streaming (tab shop) | `components/computer/GamingStreamingApp.tsx` |  |
| `apps__travel__destination-detail-scroll1.png` | travel (destination detail scroll1) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__destination-detail.png` | travel (destination detail) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__late-scroll1.png` | travel (late scroll1) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__late-scroll2.png` | travel (late scroll2) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__late.png` | travel (late) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__tab-business.png` | travel (tab business) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__tab-my-trip.png` | travel (tab my trip) | `components/computer/TravelApp.tsx` |  |
| `apps__travel__tab-passport.png` | travel (tab passport) | `components/computer/TravelApp.tsx` |  |
| `apps__youvideo__late.png` | youvideo (late) | `components/computer/GamingApp.tsx` |  |
| `apps__youvideo__tab-channel.png` | youvideo (tab channel) | `components/computer/GamingApp.tsx` |  |
| `apps__youvideo__tab-studio-scroll1.png` | youvideo (tab studio scroll1) | `components/computer/GamingApp.tsx` |  |
| `apps__youvideo__tab-studio.png` | youvideo (tab studio) | `components/computer/GamingApp.tsx` |  |
| `apps__youvideo__tab-videos.png` | youvideo (tab videos) | `components/computer/GamingApp.tsx` |  |

## Not reached / gaps (and why)

- **Life Moment modal** (`components/LifeMomentModal.tsx`): fires on a 5% weekly roll with a 30-week pity; none fired in the ~10 weeks played and there is no dev action that forces one.
- **Week recap modal / Year-end break** (`LastWeekRecap.tsx` as modal, `YearEndBreak.tsx`): on this build the recap shows inline on Home ("YOUR WEEK, LIVED", in `home__home-tab__late*`); no separate recap modal appeared after a Next-week tap. Year-end break needs a year boundary; Dev Tools "+52 Weeks" skips the tick UI (and killed the first late character, which is where `st_dead` came from).
- **Spark chat screen** (`Spark/screens/ChatScreen.tsx`): the Matches row tap missed; only the match banner (`apps__spark__its-a-match`) and Matches/Likes lists were captured.
- **Spark Profile tab, Pulse go-live, Streaming Go Live console, YouVideo recording result, Dark Web purchase, Political campaign, Wedding/Ring modals, Sickness/Cure modals, Jail, Promotion celebration, Welcome-back popup, In-app review, Ad reward orb**: need specific game states (illness, arrest, election, engagement, ad SDK) not reachable in the time box; not attempted one by one.
- **Real paywall purchase states**: DeepLife+ and gem packs render, but every price is "Unavailable" on web, so purchased/active-subscription states are not shown.
- **Prestige confirm "View Your Life Story"** route: not captured separately (the Life Story sheet itself is in `profile__your-story__late*` and `death__read-story__obituary*`).
- **Date / calendar tap** on the HUD opens nothing on web (see note).
- **Light mode**: unreachable by design.
- **Native-only surfaces**: ATT prompt, StoreKit sheets, AdMob ads, share sheet (Share on the death screen produced the in-app share card only).
- **SE (375x667) coverage is a subset**: all onboarding, fresh Home/Health, late Home/Work/Apps/Market/Family/Profile, Store, DeepLife+, Money and Net Worth breakdowns, weekly event, Prestige modal, Details, Spark/Stocks/Bank/Pets/Real Estate/Hustle, and the death + heir flow.
