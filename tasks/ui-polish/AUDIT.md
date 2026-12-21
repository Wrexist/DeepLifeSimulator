# UI polish audit, 2026-12-20

How this was seen: the static web export (`npx expo export --platform web`),
served locally and driven by Playwright in system Chrome at 393x852, DPR 3
(`tasks/ui-polish/capture.mjs`, run instructions at the top of the file). Two
lives: a fresh one (menu, onboarding, every tab on week 1) and a mid-game one
seeded through the in-app dev tools (a job application, +$1M, a spouse and two
kids, a computer, a business suit and a gym membership bought in the Market).
88 screens per set. Raw shots stay local (gitignored); the committed record is
`compare.jpg` (before/after pairs of what changed) and `before-sheet.jpg` /
`after-sheet.jpg` (every primary screen, no scroll pages).

The owner's TestFlight shots were the other input. Two differences between web
and device matter when reading this: iOS draws SF Pro where the web build draws
Inter, so text widths differ (the HUD age truncation only shows on device), and
react-native-web resolves some style shorthands differently (see "Web only"
below).

Ranking: P1 = wrong or broken on screen, P2 = clearly off-system or confusing,
P3 = polish.

## Fixed in this pass

| # | Screen | Problem | Fix |
|---|---|---|---|
| 1 | HUD (every tab) | P1. Row 2 printed the age as "A..." on a 393 pt iPhone. Row 2 had no width budget: three ring + number pairs, a collapsed spacer that still cost two column gaps, two 44 pt discs. | Vitals gap 8 to 6, ring-to-number gap 4 to 3, the collapsed spacer hands one gap back, the age shrinks (min 0.8) instead of ellipsizing. New budget test for row 2 at 375 and 393 pt; it fails on the old values. `components/TopStatsBarStyles.ts` |
| 2 | Home, first-week coach card | P1. Two briefcases (the object art and the coach's own badge), and the title, body and button squeezed into the right third of the card. | `FirstSessionCoach` takes a `renderLeading` slot; Home's lead card puts its art there. Art beside the title, copy and button at full width. Other embedded coaches keep the badge. |
| 3 | Life > Health, Gym | P2. Its own glass card, a blue "Current Fitness: 10" subtitle, a hand-rolled button and an amber warning box for a membership nobody had bought yet. | DepthCard, the same header shape as the sections around it ("Gym session", "Fitness 10" on the right), the shared Button, and a quiet lock row "Needs a gym membership from the Market." with a Market button that deep-links to Life > Market. Session logic untouched. |
| 4 | Home and Goals, chapter row | P2. "Earn $500 / chapter 0 of 3 done" read as a chapter counter. | "Chapter 1 · 0 of 3 goals done". |
| 5 | Profile, "Your life so far" | P2. Degrees headed "Earned, week not recorded", which reads as a bug report. | Headed "Qualifications". The save records that a degree was earned, not when. |
| 6 | Profile timeline | P1. A new hire read "Started as chef" for a Line Cook and "Started as musician" for a Street Performer: before the first paid week the timeline fell back to the career ID. | Resolves the id to the career's entry-level name (capitalised id when unknown). The test that pinned "Started as ceo" now pins the opposite. |
| 7 | Net worth sheet | P2. With no debt: "Total net worth $995K / Assets $995K / Assets", the same word and number three times. | The assets-minus-owed block shows only when something is owed. |
| 8 | Onboarding, scenario card | P3. Stat tile "None / Study". | "None / Education". |

## Seen and left, with the reason

### Home
- P3. The mid-game lead card body ("Application under review. Advance a week to
  hear back...") is five lines of instruction. It is copy owned by the coach
  steps and their copy test (`__tests__/onboarding/firstSessionCoachCopy.test.ts`);
  with fix 2 it now has the full width, which was most of the problem.
- The stage, plinth and figure above the card are the other agent's
  (`components/home/HomeStage*`, `components/avatar/**`). See the last section.

### Work
- P3. Job rows carry a small chevron after the title ("Trainee Agent ⌄") that
  expands the row. It reads as a dropdown, not as "more detail". Left: the
  expand behaviour is pinned by Work tests and needs a product call.
- P3. Pending application dims every other Apply button to the same tonal
  style as a disabled one; fine, but "Another application is pending." sits
  above the list in small muted text that is easy to miss.

### Apps
- No layout bugs found on the launcher or in the 18 apps that opened (Spark,
  Contacts, DeepMail, Pulse, Stocks, Bank Pro, Pets, Education, Crypto, Real
  Estate, Dark Web, YouVideo, Streaming, Travel, Politics, Statistics, Garage,
  Luxury). Hustle was not captured: the capture's reload-and-resume path missed
  it once.
- P3. Several app headers use a filled "$995K" chip on the right and Bank Pro
  uses a credit-score chip ("650") in the same slot with no label. A label or
  icon would make "650" readable.
- P3. Education's program modal can open from a scroll gesture on web (the
  capture's scroll landed on a card). Not reproduced on device; noted only.

### Life > Health
- P2. Activity rows are inconsistent: rows priced above 5% of cash get a "Do"
  button, cheaper and free rows are tapped as a whole, so the price column is
  ragged and a player cannot tell from a free row that it is tappable. The
  behaviour is a deliberate S2 L1 rule pinned by
  `__tests__/health/healthSegment.render.test.tsx`; changing it is an
  interaction change, not polish, so it needs an owner decision. A consistent
  option: every row gets a trailing tonal price button that does the activity,
  the row tap always opens details.
- P3. The Diet Plans header's glyph tile is outlined, the Gym card's (fix 3) is
  filled. Both now sit in the same family, but `CollapsibleSection` and the
  Gym card could share one glyph-well component.

### Life > Market and Family
- P3. Family with a spouse from the dev tools shows "No partner yet" under
  "partner contributes $364/yr". This is likely the dev-tools spouse shape
  rather than a real player state, but worth a check with a Spark-made partner.
- The Family stage plinth is the other agent's (see below).

### Profile
- P3. Fresh life: the empty "Your life so far" text sits flush against the card
  edge on web. On device (owner shot, older build) it is padded, so this is a
  react-native-web shorthand-ordering quirk (`padding: 0` from DepthCard then
  `paddingHorizontal` from the caller). Not changed.

### Onboarding
- P2 (web only). Settings opened from the main menu renders 1122 px wide on web,
  so only the toggles and chevrons show and every label is off screen. The
  in-game Settings is fine. Something in the menu-launched modal sizes to its
  content on web; it was not reproduced on device and was left for a
  device check.
- P3. Save Slots: an empty slot shows a dark empty plinth as its picture. It
  reads as a broken image. The art is the other agent's.

### Store
- "Store unavailable. Check your connection and try again in a moment." on web
  is expected (no StoreKit). Layout fine.

## Problems in paths owned by the parallel agent (not edited)

- `components/avatar/**`: the profile and Home figures sit on a heavy dark
  stone plinth whose rim glows gold; next to the clean rendered buildings it is
  the darkest, heaviest object on screen. On Family the plinth is drawn far
  wider than the figures on it, with a dashed empty circle beside them.
- `components/pets/**` and the pet shop: the empty Pets app shows a small dark
  plinth floating in the middle of the screen above "Your companion will live
  here". The shop grid's pet plinths are the platform the owner asked to fix.
- Save Slots and Real Estate empty states reuse the same bare dark plinth as a
  placeholder; it reads as a missing image.
- `components/home/HomeStage*`: the figure stands at the left edge of the
  street scene, partly over the snow bank, and is cropped at the waist by the
  plinth.

## Gates

See the PR body for exit codes. `lint:ratchet` fails on `main` already (567
warnings against a ceiling of 565); this branch adds no warnings (the changed
files carry 2 warnings on both `main` and the branch).
