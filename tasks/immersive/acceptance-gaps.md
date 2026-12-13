> **Status (13 Dec, after this report):** the capture runner is fixed and both captures were redone with the popups closed; P1-1 to P1-6 and P1-8, the §4 text bugs and the store/wallet price rule are fixed on this branch (see `stage-10-report.md` §2). P1-7's banner is a flat row now; the image file stays for the owner. P2/P3 items remain as listed.

# Stage 10 acceptance: where the app still misses the targets

Auditor pass, 13 December 2026, branch `claude/immersive-stage-10` (HEAD `8e5f9f1`; the web build used is
`web-dist-s10`, built at 01:31 after the literal sweep `bf556c1`).

Targets: `README.md` §3 and §4, `audit/S1.md`, `S2.md`, `S3.md`, `SYSTEM.md`, `ASSETS.md`, read through
the owner's plain rules, which win where they disagree with an audit: no decorative glow, gradient or
shimmer; no tiny caps labels; left-aligned structure (no centred hero stacks); plain copy; one accent
colour; one primary per screen. Concept board: `evidence/concept-*.jpg` and
`swarm/design/concept/pair-*.png`.

Severity: **P1** = visibly off-target on a main screen, or breaks a principle. **P2** = a secondary
screen, or partly done. **P3** = polish.

---

## 0. Read this first: the a10 capture is mostly one popup

**368 of the 466 PNGs in `swarm/design/shots/a10/` (79%) show the same thing: the Welcome Back popup over
Home.** Only 98 shots are real, and they are almost all fresh-life shots. Every late-state shot is the
popup: Bank, Stocks, every other app, Profile and its sheets, Settings from Profile, the Store tabs, the
paywall, Legacy Pass, Legacy & Lineage, the prestige screens, the weekly event, and the late breakdown
sheets. I found them by comparing each shot's centre against a known popup frame. A random sample of 12
confirmed it (`/tmp/acc/blocked.txt` has the list).

- **Cause.** The late fixture `pw/st_late2.json` was saved on 10 December. Two days later
  `WelcomeBackPopup` fires on boot. The job runner (`swarm/design/pw/jobs.js`, line 15) only dismisses
  popups whose button reads `Nice!`, `Got it`, `Collect` or `Claim`. Stage 8/9 renamed the daily reward
  button to `Done`, and the Welcome Back popup has no dismiss button at all (see P1-2). So neither popup
  closes, and every later tap lands on the scrim.
- **What it means for Stage 10.** The literal-sweep regression check in
  `evidence/stage-10/pixel-diff.txt` compares before and after shots that are both this popup. For example,
  `evidence/stage-10/apps__bank__late.jpg` is the popup in both halves. The "no visual regressions in the
  touched screens" gate was never exercised for the late set: 0.15% diffs on Bank, Contacts and Crypto
  mean nothing.
- **What I did.** I re-ran the late jobs (L1-L4, P2 and SE1, against the same `web-dist-s10` on the same
  origin) with a copy of the runner that sends Escape to the Welcome Back popup and adds `Done` to the
  dismiss list. The copies are `/tmp/acc/pw/jobs.js` and `lib.js`. No repo file and nothing in `pw/` was
  edited. The shots are in **`swarm/design/shots/a10b/`**. Below, an `a10b/` filename means the re-capture
  and a bare filename means a valid `a10` shot. The fix for the real runner is a two-line change: add
  `'Done'` to the list and press Escape when `Welcome back` is on screen. Or re-save the fixture's
  `lastLogin`.
- Onboarding is not in a10 at all, apart from Save Slots. For onboarding and the death screen I used the
  Stage 9 and Stage 8b after-shots (`evidence/stage-9/*.jpg`, `evidence/stage-8b/*.jpg`, taken before the
  Stage 10 sweep). They are marked **(pre-sweep)** wherever they are cited.

---

## 1. P1 gaps

| # | Screen (shot) | Target it misses | What I see | Likely fix (files) |
|---|---|---|---|---|
| P1-1 | The whole late capture (`a10/*late*`, `evidence/stage-10/*`) | README §5 gate: "A before/after screenshot set for every changed screen" | 79% of the acceptance capture and the Stage 10 pixel-diff evidence show the Welcome Back popup, not the screen named | Fix `swarm/design/pw/jobs.js:15` as above. Re-run `s10_run.sh` before and after, then redo `pixel-diff.txt` |
| P1-2 | Welcome Back popup (every `a10` late shot) | S1 H-target ("one dominant thing to do"), plain copy, no tiny caps | The popup's only button reads **"Leave a dynasty →"** and navigates to that goal. A returning player cannot dismiss it without being taken to prestige; only Android back or Escape closes it. Labels "Net Worth" and "Life Progress" are about 9 pt. "Week 6 \| Age 20" uses a pipe. The "Next: Leave a dynasty - $13M / $10M" line shows progress past the target | `components/WelcomeBackPopup.tsx:158-163` (`continueGoal`), `:425-437` (the only Pressable). Add a plain "Continue" as the primary and make the goal a secondary row. Fix the label size (`:282` area, `responsiveFontSize.xs` styles at `:558`) |
| P1-3 | Daily reward (`home__working-toward__late.png`, `home__details-sheet__late*.png`) | S1 U8, one accent, Stage 9 owner decision (no second fill) | A purple gift disc and a purple filled **"Done"** button over Home, every day. "Day 1 streak" on a late life | `components/DailyRewardPopup.tsx:218, 251-252, 307, 376, 383, 393` (`#8B5CF6`). Use `accent.fill` for Done and the gem object in place of the gift disc (`studioNightArt` gem) |
| P1-4 | Decisions pill on every tab (`a10b/work__career__late.png`, `life__market__late*.png`, `life__health__late-scroll1.png`, `apps__launcher__late.png`, `profile__profile-tab__late-scroll1.png`) | S1 N4 ("on other tabs a capsule docked to the tab bar's top edge"; on Home a ranked row) | The pill still floats mid-content. It covers "Quit your current job to apply" on Work, the $950/wk rent and "Penthouse" on Market, the $12,000 price on Health, two app icons on the launcher, and the Life Goals row on Profile. On SE (`a10b/*_se.png`) it shrinks to a round "3" badge that sits on top of the Manage, Try for a baby and Prestige buttons | `app/(tabs)/_layout.tsx:246` and `utils/scaling.ts:193` (`eventPillPlacement`): dock above the tab bar and add matching bottom padding to the scroll content. Home already has the ranked "Decisions" row, so hide the pill when Home is focused |
| P1-5 | Store › Upgrades and Gem wallet › Spend gems (`a10b/hud__gem-wallet__late-spend.png`, `hud__shop-modal__late-upgrades*.png`) | S2 G1 and P9 ("unaffordable = muted cost + 'Need N more', button hidden") | Names and copy are crushed by a wide disabled **"Not enough gems"** button: "Most pop…", "Money Multipl…", "All earnings increase…", "Energy regenerate s 50%…" (a broken word) | `components/GemShopModal.tsx:623` (`'Not enough gems'` button). When the row can't be afforded, drop the button and show "Need 3,825 more". The text column in `components/store/StoreRow.tsx` needs `flex: 1` with a min width. The `8e5f9f1` fix covered only the gem count |
| P1-6 | Bank, fresh, on scroll (`apps__bank__fresh-scroll1.png`, `-scroll2.png`) | S3 A6 Wallet deck, concept pair 3; principle 1 (content opaque) | The deck collapses downward under the Deposit / Withdraw / Open account row, so "$0" shows through the translucent tonal buttons ("$0eposit"). "Open account" is clipped at the right edge | `components/stage/AppStage.tsx:86-104`: the collapse `translateY` lags the stage down into the content below it. Clip the stage (`overflow: 'hidden'`), or give the action row in `components/mobile/BankApp.tsx` (around `:697-724`) an opaque background and a higher z-order. Check every `AppStage` app for the same overlap |
| P1-7 | Store, every tab (`hud__shop-modal__fresh.png`, `a10b/hud__shop-modal__late-*.png`) | Plain rule "no decorative glow, gradient or shimmer"; S2 G2 ("banner loops → one shimmer per open") | The DeepLife+ banner is a gold bokeh photo with light streaks and sparkles, repeated at the top of all four tabs | `components/DeepLifePlusUpsell.tsx:32, 140` and `assets/images/deeplife-plus-banner.webp`. Use a flat e1 row with the crest object (the paywall already has it) |
| P1-8 | Gem wallet › Top up (`hud__gem-wallet__fresh-scroll2.png`) | One accent; Stage 9 owner decision 3 (gold fill retired) | A solid gold filled **"Claim your 20 daily gems"** button and a gold-tinted DeepLife+ row. That puts a second saturated fill on the sheet | `components/DailyGemClaim.tsx:52-61` (`GOLD = accent.gold` on solid surfaces). Use `accent.fill` for the claim and keep gold on the crest only |

---

## 2. Gaps by area

### 2.1 Onboarding (pre-sweep evidence only; a10 has Save Slots)

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Create Character, Mindset (`evidence/stage-9/customize.jpg`, `mindset.jpg`) | Plain rule: left-aligned, no centred hero stacks | The avatar is centred on the plinth with the name centred under it: a centred hero stack | P2 | `app/(onboarding)/Customize.tsx`, `Perks.tsx`: left-align the name and identity line under a left-anchored stage, as on Home |
| Main menu (`evidence/stage-9/mainmenu.jpg`, `a10b` boot frames) | No tiny caps | "S I M U L A T O R" is letter-spaced caps under the wordmark | P3 | Treat it as the logo (owner call) or set it in sentence case. `app/(onboarding)/MainMenu.tsx` |
| Save Slots (`onboarding__saveslots__with-save.png`) | S1 O3 | Meets it: the room thumbnail, then name, age and week, with cash on the right. "Start New Game" is title case and the title is centred | P3 | Copy only: "Start a new game" |

### 2.2 Home

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Home late (`a10b/home__home-tab__late.png`) | S1 Home target zone 1 ("light carries meaning": window, laptop and lamp); README §4 Stage 5 overlays | A $13.7M, married, employed life shows a tower exterior with no lit window, laptop or lamp, and no partner, pet or wealth overlay. Light does not carry state on the busiest life | P2 | Known Stage 5 leftover. Bake the overlays, and add a penthouse interior or window mask to the tower bake (`components/home/HomeStage.tsx`, `lib/home/homeScene.ts`, `art/studio-night/manifest`) |
| Home caption (`a10b/home__home-tab__late.png`, `home__home-tab__fresh.png`) | S1 §9 addendum #2 ("net worth with its own delta"; cash belongs in the recap row) | "$13.73M **+$12.32K cash this week**": a cash delta sits beside the net worth figure in green | P2 | `components/home/HomeStage.tsx`: show the net-worth delta ("net worth this week"), or no delta. Cash already has the "Your week" row |
| Prestige lead (`a10b/home__home-tab__late.png`, also Profile) | S1 zone 2 (crown thumb) | A blue gem stands in for the crown. A gem means currency in this app, so the icon reads as "buy gems" | P2 | A crown exists: Prestige review uses it (`a10b/prestige__prestige-shop__from-profile.png`). Reuse it in `PrestigePreviewCard` and the lead card |
| Lead card, fresh (`home__home-tab__fresh.png`) | S1 zone 2 ("a 56 pt thumb, title, one line, one Button") | It carries both the 3D briefcase and a briefcase icon disc. The body is four lines, then a goals row inside the card | P3 | `app/(tabs)/home.tsx` lead slot: drop the icon disc and cut the copy to one line ("Entry roles pay from $110 a week") |
| Next-goal row (`a10b/home__home-tab__late-scroll1.png`) | Plain copy | "Leave a dynasty · $13M / $10M": progress shown past the target | P3 | Clamp the label in the goal formatter (`lib/goals/catalogue.ts:384` family) or say "Ready" |
| Details sheet, Goals sheet, Ambition, Net Worth sheet | S1 H3/H4, U4 | Not reached by the capture (taps `Details`, `/^Survive/`, `/^Net Worth \$/` miss). The Stage 5 report says the H3 redesign was not done | P2 (H3) | `components/IdentityCard.tsx` details mode; see §5 |

### 2.3 HUD and its sheets

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Energy, Happiness, Health breakdowns (`hud__energy-breakdown__fresh.png`, `a10b/hud__energy-breakdown__late.png`) | S1 U2 (bottom sheet, ring hero, zero rows hidden, "How it works" collapsed) | Centred cards, not sheets. The hero is "100 / 100" text on a card. "+0 Energy (at max)" in green, "Nobody close yet … 0" rows, and the 7-10 bullet essay fully open. Title-case headers "Energy Income (Next Week)" | P2 | `components/ui/StatBreakdownModal.tsx` (one template): `Sheet`, `ProgressRing` hero, filter zero rows, `summary` into a `CollapsibleSection` |
| Your Money (`hud__money-breakdown__fresh.png`, `a10b/hud__money-breakdown__late.png`) | S1 U3 ("NumberHero in white") | "$1,500" and "$9.28M" in **green** 28 pt. An amber piggy icon. "About Your Money" essay open | P2 | `components/MoneyBreakdownModal.tsx`: white `NumberHero`, essay into a disclosure |
| Season (`hud__season-modal__fresh.png`, `a10b/hud__season-modal__late.png`) | S1 U7 (one date sheet with a 4-week strip); plain rule (left-aligned) | A centred card with a centred icon + "New Year" + line stack. No week strip. The date line and the season disc are still two entries | P2 | `components/SeasonalIndicator.tsx`: left-align, add the month strip, open it from the HUD date line |
| Gem wallet (`hud__gem-wallet__fresh.png`) | S1 U5 | Meets most of it: the gem object hero, gem piles, one inline "Store unavailable" notice. Gaps: P1-5, P1-8, and the truncated "50,0…" pack (fixed in `8e5f9f1` after the capture; verify) | — | — |
| HUD itself (every shot) | S1 U1 | Meets it: two rows, cash never truncated ($9.28M), date as one line, one fill (Next week) | — | — |

### 2.4 Next Week and events

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Weekly event (`a10b/events__weekly-event-modal__decision.png`) | S1 N5 ("choices with inline effects"; the player should not read each option twice) | A bottom sheet with inline chips and no separate effects block. But every choice label repeats its chips: "Save it wisely (+$300)" then the chip "+$300". "Invest in yourself (+$150, +Energy)" then "+$150 · Happiness +3 · Energy +20" | P2 | Strip the parenthetical from choice labels at render (`components/WeeklyEventModal.tsx`), or in the event copy |
| Weekly event stage | S1 N5 (category object: an envelope for a gift); principle 2 | A gem stands in for "a small envelope". The stage is a hard-edged dark box with a bottom fade inside the sheet, not a borderless stage | P2 | `WeeklyEventModal.tsx` stage art map; the envelope object is not baked (ASSETS §5) |
| Next Week motion, toast, Life Moment | S1 N-target | Not capturable from stills; no shot reached Life Moment | — | Device pass (README §4 Stage 10) |

### 2.5 Work

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Career (`work__career__fresh.png`, `a10b/work__career__late.png`) | S2 Work target | Meets it: workplace stage, pay as hero, "Your next step" (3) and "Switch careers (28)". One primary | — | — |
| Crime (`work__crime-jobs__fresh.png`, `a10b/work__crime-jobs__late.png`) | Principle 2 (one hero per screen); S2 Crime ("night alley, one street-lamp mask") | **Two stages on one screen**: the office stage above the segments and an "Underworld" stage below. The Underworld art is a daylight townhouse | P2 | `app/(tabs)/work.tsx:1094-1150` and `:1391-1410`: on the Crime segment, swap the job stage for the Underworld stage rather than stacking both |
| Street Hustle late (`a10b/work__street-hustle__late*.png`) | S2 W3 ("Odd jobs" collapse over $50k) | A $13.7M engineering manager is offered Wash Cars $55 and Sell Water $30 as full rows | P3 | Presentation filter in `work.tsx` Street Hustle list |
| Career rows late (`a10b/work__career__late-scroll1.png`) | Plain copy | Requirements truncate mid-clause: "Requires - Education: Master's Degree and …" | P3 | `components/work/JobCard.tsx`: allow 2 lines, drop the "Requires -" prefix |

### 2.6 Life (Health, Market, Family)

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Health (`life__health__fresh.png`) | S2 L1 | Meets most of it: Health as hero, three vitals open, compact rows with icon+number pairs. Gaps: a "Do" button on every row, including free ones (target: tap the row; a button only for paid rows above 5% of cash). The clinic stage is a bedroom with a cross on the wall | P3 | `app/(tabs)/health.tsx` row component |
| Market items (`life__market__fresh.png`, `a10b/life__market__late.png`) | S2 L2 ("possessions shelf … lit when owned") | Bed and computer are objects. Bike, Passport and Guitar are Lucide glyphs in dark wells, and Gym Membership is a flat card. "Owned" is text only; no lit state | P2 | Bake bike, passport, guitar and gym card (`art/studio-night/manifest`); map them in `components/stage/studioNightArt.ts` |
| Market housing (`a10b/life__market__late-scroll4/5.png`) | S2 L2 ("current home = DepthCard selected with window glow ON") | The current home ("Penthouse Lease", tower art) reads "Your home · Tap to move out" with no lit or selected state | P3 | `app/(tabs)/market.tsx` housing card |
| Child profile (`a10b/life__family-sheet__child-profile.png`) | S2 L3 ("tap a figure → that person's sheet"); one accent; S3 1.5 colour sweep | A raw modal (Stage 6 leftover). Five stat icons in five hues, a blue "3/3 this week" pill, and green "$ 20" / amber "⚡5" chips on every activity | P2 | `components/FamilyTab.tsx` child sheet → `Sheet`, neutral icon+number pairs |
| Family (`life__family__fresh.png`, `a10b/life__family-sheet__late.png`) | S2 L3 | Meets it: the portrait stage, mood as hero, one primary ("Try for a baby"), plain rows. Gaps: the plinth is a very large flat ellipse that dwarfs the figures; child rows truncate ("bond 8…") | P3 | `components/FamilyTab.tsx` stage sizing; allow the row meta to wrap |

### 2.7 Profile and its sheets

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Profile (`profile__profile-tab__fresh.png`, `a10b/profile__profile-tab__late.png`) | S2 P1 | Meets the structure: portrait on the plinth, a tier-1 card (prestige or chapter), trophies, stat strip, one grouped list. Gaps: the avatar sits centred in the middle of the screen, and the "Prestige · Lv 0 / Ready to prestige" row repeats the prestige card right above it | P3 | `app/(tabs)/progression.tsx` |
| Chapter card (`profile__profile-tab__fresh.png`) | Plain copy | **"Chapter 1 · Chapter 1"**: Chapter 1's title is literally "Chapter 1" | P2 | `components/profile/ProfileChapterCard.tsx:79-81`: use `chapter.subtitle` ("Fresh Start") when the title equals `Chapter N` |
| Life Skills (`a10b/profile__life-skills__late.png`) | S2 P3 | Untouched: a filled blue Career segment, an amber "0 Points left" pill and a green "20 Unlocked" pill, and nodes in four hues (blue, purple, green, amber) with check badges | P2 | `components/SkillTreeModal.tsx`, `SkillTalentTree.tsx` |
| Commitments (`a10b/profile__commitments__late.png`) | S2 P5 | Untouched: "How It Works" bullet essay first, hue icon wells, bars at "1/100". The title truncates to "Activity Commitm…" | P2 | `components/ActivityCommitmentModal.tsx` |
| Smart Notifications (`a10b/profile__notifications__late.png`) | S2 P7 | Untouched: a filled "All" pill, priority dots in four colours plus "High / Medium / Low", generic tips. The "Warn…" chip is clipped | P2 | `components/SmartNotificationCenter.tsx` |
| Your Story (`a10b/profile__your-story__late.png`) | S2 P6 | A centred card with four rows, each in a different hue (purple, violet, cyan, green) | P3 | `components/story/YourStoryModal.tsx` |
| Hobbies (`a10b/profile__hobbies__late.png`) | S2 P4 | Emoji are gone (Lucide glyphs now). "Novice" pills remain; no props | P3 | Waits on the prop batch |
| Your Look (`a10b/profile__your-look__late.png`) | Left-aligned; one accent | A centred stack. "Use this portrait" looks a lighter blue than `accent.fill` (verify on device) | P3 | — |
| Achievements browse, Life Stats, Prestige shop | S2 P2, P9 | Not reached (see §5) | — | — |

### 2.8 Settings

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Settings (`settings__ingame__general*.png`) | S2 S-1 | Meets it: grouped lists, toggle rows, Restart Game alone in red text. Gaps: the store rows are still duplicated here (Gem Shop & Offers, Remove Ads). Life Goals and Legacy & Lineage sit in **both** Settings and Profile. "Soft feedback. Respects silent mo…" truncates | P3 | `components/SettingsModal.tsx` |
| Help (`a10b/settings__help-support__late.png`) | S2 S-3 | A centred card; "Contact Support" is a full fill (target: secondary) | P3 | `components/HelpModal.tsx` |
| Report a Problem (`a10b/settings__bug-report__sheet.png`) | S2 S-2 (pushed page, not a sheet over a sheet) | Still a card stacked over Settings. The Discord button label truncates to **"Disc…"** | P3 | `components/settings/BugReportSheet.tsx` |
| Redeem Code (`a10b/settings__redeem-code__sheet.png`) | S2 S-4 (system alert, no icon) | A centred alert with a blue "?" icon tile and an OK fill. The copy points to the "Google Play Store app" | P3 | `components/SettingsModal.tsx` redeem branch, via `gameAlert` |
| Legacy & Lineage (`a10b/legacy__legacy-lineage__from-settings.png`) | S2 P8 | The violet gradient is gone. Still entered from Settings. "Inherited Bonuses +0.0% / +0.0% / +0" shows when all are zero (target: hidden) | P3 | `components/LegacyOverviewTab.tsx` |

### 2.9 Store, paywall, Legacy Pass, Offer Center

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Store (`hud__shop-modal__fresh*.png`, `a10b/hud__shop-modal__late-*.png`) | S2 G1 ("Unavailable: one inline notice; price and button rows hidden") | The "Store unavailable" notice sits above rows that still show prices ($2.99, $79.99, $9.99, $49.99). Meanwhile the gem wallet says "Price unavailable" for the same session. That is a contradiction | P2 | `components/GemShopModal.tsx`: use one availability rule for both hosts (`isProductAvailable`) |
| Store bundles (`hud__shop-modal__fresh-scroll1.png`) | Plain copy | Each bundle states its contents twice: "12,000 Gems + 10 Youth Pills + All Gold Upgrades", then "12,000 Gems / 10 Youth Pills / All 9 gold upgrades". "Mega Pack" truncates "…including …" | P2 | Bundle row in `GemShopModal.tsx`: keep the list and drop the joined description |
| DeepLife+ banner, daily gem claim | — | P1-7, P1-8 | P1 | — |
| Paywall (`evidence/stage-9/paywall.jpg`, pre-sweep; the a10/a10b jobs never opened it) | S2 G2 | Meets it: crest, three number heroes, plans side by side, accent CTA | — | — |
| Legacy Pass (`a10b/profile__legacy-pass__late.png`) | S2 G3 | Meets it: a tier number hero, a road of objects with Free and Premium rows, an accent upsell, no loops. Gap: the road shows three columns and a lot of empty card below the art | P3 | `components/LegacyPassModal.tsx` |
| Offer Center (`a10b/hud__offer-center__late.png`) | S2 G4 ("push as a page inside the store sheet") | It opens as its own sheet over the store (glass on glass). The content meets the target: safe object, rotation rows, "This week" selected | P3 | `components/OfferCenterModal.tsx` |

### 2.10 Moments (death, heir, prestige, wedding, birth, promotion)

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Prestige review (`a10b/prestige__prestige-shop__from-profile.png`; the "prestige-shop" job lands on the review) | S2 M3 | Meets it: crown on the plinth, "+11,839" points hero, a stat list, path cards, one primary. Gap: about 120 pt of empty stage between the crown and the number | P3 | `components/PrestigeModal.tsx` stage size |
| Death (`evidence/stage-8b/01-03`, pre-sweep) | S2 M1 ("the home dims to one light", concept pair 4) | Left-aligned with net worth as hero; offers are grouped under "Keep this life". But the stage is the tower in full light, not dimmed | P2 | Verify on the current build. The dim sequence lives in `components/death/DeathHero.tsx` / `DeathPopup.tsx` |
| Heir (`evidence/stage-8b/02-death-heir-se.jpg`, pre-sweep) | S2 M2 ("Continue as {heir}" when there are children) | With two children, the only primary reads "Start a new life" until a child is tapped | P2 | `DeathPopup.tsx` legacy section: preselect the eldest heir, or make the primary "Choose who carries on" |
| Wedding, birth, promotion | S2 M5, M6, M9 | Only Stage 8a evidence, which predates the plain rules (caps kickers, centred stack). The current `components/stage/MomentSheet.tsx:650` sentence-cases kickers, but the layout is not captured | — | Coverage gap |

### 2.11 Launcher and apps

| Screen | Target | What I see | Sev | Fix |
|---|---|---|---|---|
| Launcher (`apps__launcher__fresh.png`, `a10b/apps__launcher__late.png`) | S3 L1 | Meets it: icons on the canvas in four columns, a phone or desk stage, locked apps folded into one line. Gap: "Political Of…" truncates (a known risk in `components/launcher/AppLauncher.tsx:333`) | P3 | Use the short label "Politics" |
| Bank / Bank Pro (`apps__bank__fresh.png`, `a10b/apps__bank__late.png`) | S3 A6, B1, concept pair 3 | The late deck meets it (Primary card in front with its balance). Fresh: the front card is the **$0 Savings** card ("Savings … Savings", a doubled label), while the $1,500 checking is a strip behind it. That inverts the hierarchy. The separate Net worth card the concept removes is still on both. Collapse overlap: P1-6 | P2 | `components/bank/WalletDeck.tsx` front-card order (primary first); drop the net-worth card in `BankApp.tsx` / `AdvancedBankApp.tsx` |
| Stocks (`a10b/apps__stocks__late.png`) | S3 A5 | Apple-style rows and colours. The stat strip truncates **"-$185…"** unrealized; the holding meta truncates "avg …" | P2 | `components/mobile/StocksApp.tsx` stat strip: compact format ($185K) |
| Crypto (`a10b/apps__crypto__late.png`, `tab-portfolio.png`) | S3 B2 | Coinbase rows. Every coin uses the same gold coin (known). The holding row shows the coin **price** on the right and truncates the holding's value in the meta ("65.493 · $2,…") | P2 | `components/computer/BitcoinMiningApp.tsx` holdings row: value on the right, price in the meta |
| Real Estate, Garage, Luxury, Pets (`a10b/apps__real-estate__late.png`, `garage__late.png`, `luxury__late.png`, `pets__late.png`) | S3 B3, B10, B11, A9 | Stages and plinths are in. Art is still the opaque generated family: cars on a boxed panel, the pet cropped to a circle, unowned luxury pieces in full colour (no silhouettes). Plinths are oversized flat ellipses. Pets in critical condition offer three equal tonal buttons; Feed should be the primary | P3 (owner art decision 8) | — |
| Education (`a10b/apps__education__late.png`) | S3 A7 | Catalogue cards with objects. They are tall: about 170 pt each for one line of facts | P3 | — |
| Hustle (`a10b/apps__hustle__late.png`) | S3 A8 | The HQ interior stage. Copy: "Take-home per week $8,000 **+$8,000 after payroll**" (the delta equals the value). **"Found a company" runs to the screen edge** | P2 | `components/mobile/Hustle/screens/DashboardScreen.tsx:266` (show the delta only when payroll > 0); section-header button margin |
| Politics (`a10b/apps__political-office__late.png`) | S3 B8 (lectern for a citizen or candidate) | A briefcase stands in on the Office stage | P3 | Art leftover (Stage 7d) |
| Statistics (`a10b/apps__statistics__late.png`) | S3 B9; truth | **"Weekly earnings $0/wk"** for a life on $3,750/wk with an $8,000/wk company. The card averages a history series that is empty ("0wk sample") and prints that as $0 | P2 | `components/computer/StatisticsApp.tsx:402-417`: show "No history yet" when `sampleSize === 0` |
| DeepMail (`apps__deepmail__fresh.png`) | S3 A3 (empty state = letter tray) | The empty state art is a thin white sliver that reads as a broken image | P3 | Hide the art until the tray is baked |
| YouVideo (`a10b/apps__youvideo__late.png`, `tab-channel.png`) | ASSETS (no neon synthwave family); S3 B5 (banner with `scrim.image`); legibility | The draft thumbnail is the neon synthwave villa. On the Channel tab the "Subscribers" label sits unscrimmed on a bright bokeh lamp and is illegible | P2 | `components/creator/ChannelBanner.tsx`: add the image scrim behind the caption; swap the placeholder thumbnail |
| Pets Vet and Shop (`a10b/apps__pets__tab-vet.png`, `tab-shop.png`) | S3 1.5 (semantic colour sweep), ASSETS (one art family) | Vet rows carry red "+10 health" pills, amber "Treats illness" and blue "Vaccinates" chips. Shop and vet items use emoji-style food and medicine icons | P3 | `components/mobile/PetApp.tsx` vet and shop rows: icon+number pairs, no tinted pills |
| Dark Web, Pulse, Spark, Contacts, Streaming, Travel | S3 | Meet the target (terminal one-hue; flat feed with seeded avatars; brand rose only on the primary; Contacts hero "1 close"; Streaming stage; Airbnb cards). Travel and Bank Pro use a scrolling segment row with chevrons that clips the third tab ("€…") | P3 | `AppScaffold` segment variant |

---

## 3. What clearly meets the target

- **HUD**: two quiet rows, one fill, the date as one line, cash in compact form that never truncates (S1 U1). The vital rings carry numbers beside them.
- **Home structure**: stage at the top, avatar on the plinth overlapping it, net worth as the caption number, the lead card overlapping the stage, one ranked list ("Decisions / Your week / Next goal / Ambition / More"). The prestige band, its loops and the stacked bands are gone (S1 top 5 #1, apart from the light-state gaps above).
- **Work**: the held job's workplace stage with pay as hero, "Your next step" capped at three, "Switch careers (N)" disclosure, one primary per list, white money, amber risk.
- **Life**: three peer segments with Family inline. Health hero with vitals open. Food list with satiety pips. Housing ladder with scene art. Family portrait stage with one family action.
- **Profile tab** structure, **Settings** as an iOS grouped list with a quiet Restart, **Prestige review**, **Legacy Pass** road, **paywall** (pre-sweep), **Offer Center** content.
- **Apps**: the launcher as a home screen; Bank Pro deck (late); Stocks rows; Coinbase-style Crypto; terminal Dark Web; Spark, Pulse and Contacts on the brand/identity rule; the Real Estate house kit; Hustle HQ; Education objects; Travel cards; the Statistics white-number layout. CashChip is neutral in every app header.
- **Plain rules in source**: 0 `textTransform: 'uppercase'` in `components/` and `app/`. `LinearGradient` remains only in fallbacks, debug and two premium surfaces. No looping shimmer found except the bokeh image itself (P1-7).

---

## 4. Real bugs seen (independent of the redesign)

| Bug | Where | Note |
|---|---|---|
| Welcome Back cannot be dismissed without navigating to the next goal | `WelcomeBackPopup.tsx:158-163, 425-437` | P1-2 |
| Text crushed or broken mid-word beside a disabled button ("regenerate s 50%") | Store Upgrades, Gem wallet Spend | P1-5 |
| Balance shows through the action buttons when the Bank deck collapses | `AppStage.tsx` collapse, `BankApp.tsx` | P1-6 |
| Decisions pill covers prices, titles and icons on every non-Home tab | `_layout.tsx:246` | P1-4 |
| "Chapter 1 · Chapter 1" | `ProfileChapterCard.tsx:79` | |
| "50,0…" gem pack count | `StoreRow.tsx` | Fixed in `8e5f9f1` after the capture; verify |
| "-$185…" unrealized | Stocks portfolio stat strip | |
| The crypto holding value is truncated while the price takes the right column | Crypto portfolio | |
| "Weekly earnings $0/wk" on an employed life | `StatisticsApp.tsx:402-417` | Empty-history state printed as zero |
| "+$8,000 after payroll" under "$8,000" | `DashboardScreen.tsx:266` | |
| "Found a company" runs to the screen edge | Hustle dashboard | |
| "Subscribers" illegible on the channel banner | `components/creator/ChannelBanner.tsx` | No scrim over the photo |
| "Activity Commitm…", "Political Of…", "Respects silent mo…", "Compact Hatchb…", "bond 8…", "Master's Degree and …" | Commitments, launcher, Settings, Garage, Family, Work | Truncations that drop the information |
| "Store unavailable" beside live prices; the gem wallet says "Price unavailable" in the same session | `GemShopModal.tsx` | |
| "$364/yr household income" while the spouse "earns $1,500/yr" (wedding sheet) | `FamilyTab.tsx:319-329` | `householdPartnerIncome` is the contribution, not the household income. Label it "partner contributes" |
| Daily reward says "Day 1 streak" on a life with a long play history | `DailyRewardPopup.tsx` | Probably fixture state; verify |
| "Leave a dynasty · $13M / $10M" | goal label | Progress past the target |

---

## 5. Coverage gaps (not reached by a10 or a10b)

- **Onboarding** (main menu through intro) is not in the a10 job set. Only Save Slots and the boot frame are; the rest comes from Stage 9 pre-sweep evidence.
- **Not opened by the jobs** (taps miss on current labels; the shot shows the screen underneath): Home Details (H3), Goals detail, "What you're working toward", Ambition picker, Net Worth sheet (U4), Achievements browse (P2), Life Stats, Prestige shop (P9; the job lands on the review), Legacy overview from Profile (`legacy__legacy-overview__*` shows the Profile tab; the Settings route does open it), Life Goals tab in Settings, DeepLife+ paywall from the store and Remove Ads from Settings (G2), locked-app and locked-group sheets (L2), the Spark chat (`spark__match-chat` shows the matches list), the date calendar (`hud__date-calendar__fresh` shows Home with the season card), apply-job sheet, job details, Education enroll sheet, Real Estate mortgage sheet, Travel destination detail, health activity "done" feedback.
- **No job at all**: Life Moment (N6), the death screen and heir picker on the current build, wedding, birth, promotion and achievement-unlock moments, Youth Pill (G5), sickness, jail, AcquireSheet purchase moments (S3 1.3), Next Week motion, quick actions.
- **SE (375x667)**: the a10 `_se` late shots are all the popup. The a10b SE1 re-run finished (400 shots in `a10b/` in total). The SE frames add one finding (the pill badge over buttons, P1-4) and otherwise repeat the 393 findings ("-$185…" on Stocks, the green Money hero, "Found a company" at the edge). `events__weekly-event-modal__decision_se` shows the launcher, so the event sheet on SE is not captured.
- **Name mismatches**: `apps__bank__late*` is **Bank Pro** (the computer host); the late phone Bank app is not captured. `prestige__prestige-shop__*` is the prestige review. `legacy__legacy-overview__*` is the Profile tab.
- **Device pass** (README §4 Stage 10: SE phone, mid-range Android, Reduce Motion, Reduce Transparency, large text, battery) is not covered by any web capture.

## 6. Re-capture status

`swarm/design/shots/a10b/` (400 PNGs, all six late jobs complete) holds the late jobs re-run with the popups dismissed. Every finding above that
cites `a10b/` was checked on those frames. To regenerate:
`cd /tmp/acc/pw && URL=http://localhost:8790/ node jobs.js /home/claude/swarm/design/pw/<job>.json /home/claude/swarm/design/pw/st_late2.json big`
(the server must serve `web-dist-s10` on port 8790, because the fixture's localStorage is bound to that
origin).
