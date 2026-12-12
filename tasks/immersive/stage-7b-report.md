# Stage 7 wave B report: Real Estate, Garage, Luxury, Pets

12 December 2026. Branch `claude/immersive-stage-7b`. Spec: `audit/S3.md` §1.3, §1.4, §1.6, A9, B3,
B10, B11. Presentation only: no change to game logic, charges, save format or gating.

## What changed

**Shared pieces**
- `components/stage/EmptyStage.tsx`: the stage with nothing on it (plinth at 40%, quiet glow, one
  line, one primary). It replaces the icon-in-a-disc empty state in Real Estate, Garage and Pets.
- `purchaseGetsMoment` (`lib/config/motion.ts`): one rule for when a buy opens the `AcquireSheet`.
  The cash a buy charges now (the down payment on a financed buy) must be at least 5% of the cash
  before the buy. All five apps that have a purchase moment call it: Real Estate, Garage, Luxury,
  Pets and Crypto.
- `MODAL_HANDOFF_MS` (450 ms): the purchase moment opens only after the buy modal has closed.
  Opening the second modal in the same commit freezes iOS (lessons 2026-09-25).

**Real Estate.** Listings use the studio-night house kit (6 archetypes, windows dark) instead of the
neon set, which is deleted: 17 WebPs, about 2.48 MB. Each card has the price as the number, a muted
spec line, one "As your home" line and no button. Buy and rent live on the listing page. Portfolio
rows show the house with its windows lit when lived in and dark when vacant. With nothing owned,
the screen shows only the empty plinth, with no $0 stage above it. Buying opens "Keys are yours"
on the house with its windows lighting; renting opens "Moved in".

**Garage.** Each car stands on the slate plinth. Dealer cards stay at full brightness without a
licence. One banner explains the licence, Buy shows a lock, and VoiceOver says why. The Garage tab
puts the active car on the stage, with condition and fuel as neutral bars that turn amber or red
only when low. An empty garage shows the empty plinth. A big buy opens "New ride".

**Luxury.** Lots are catalogue cards ("Lot 01 · Entry", price, one upkeep line) that open the
detail sheet, where Buy is the one primary. The Collection tab is a cabinet of plinths: owned
objects are lit, unowned ones dimmed and read as "Not owned". Screenshots found that web sized
each object from its image's natural height (384 pt), so every piece floated a row up; the bay now
has explicit sizes. The caption counts the cabinet up,
"n / 12". A big buy opens "Added to your collection".

**Pets.** The pet stands on the plinth in a hero stage with the oak glow, its name above the art.
Under it are Fullness, Happiness and Health meters, neutral until low, with the warning word on its
own line. Feed, Play and Vet are equal secondary buttons. With two or more pets the stage becomes a
pager with dots. With no pet it shows the empty plinth and "Adopt". The shop is flat rows plus
breed cards on mini plinths. A big adoption opens "Welcome home".

## Measurements

- Full suite in-band after the review fixes: 1,243 suites, 13,727 passed, 33 skipped, exit 0.
- Both type-checks are clean. All seven gates pass: routes, lint:errors, lint:ratchet, ui:ratchet,
  content, liveops, audit:save.
- Ratchets lowered: hexLiterals 1068 → 1067, rgbaLiterals 1099 → 1087, rawTouchables 572 → 554.
  Lint warnings held at 627.
- Assets: −2.48 MB (neon set).
- Independent review: 1 blocker (the iOS modal handoff) and 5 should-fix items, all fixed. The 13
  nits are partly fixed; the rest are listed below.
- Evidence: `evidence/stage-7b/` (375x667, before | after).

## Left for later

- Transparent art for the 16 cars, 19 pets and 12 luxury pieces (S3 §5 phase 2). Today the art is
  opaque squares or 2:1 pictures. That means:
  - the pets are cropped to a circle;
  - the cars sit on an art panel;
  - unowned luxury pieces are dimmed pictures instead of silhouettes.
- No headlight mask on cars, no keys prop or "Sold" sign in the Real Estate sheet, and no adopt
  drop-in animation or pet mood swaps.
- The pet portrait does not drift with the plinth (HeroStage animates only its art).
- Sleep moved from the Pets tab to the pet's profile page.
- Owning a 7th luxury piece turns off every per-plinth glow (performance rule).
- Bedroom, bathroom and size figures on Real Estate cards are derived from price; the game has no
  such data.
- `scripts/capture-rich-state.mjs` / `capture-store-2026-10.mjs` press Buy on the old listing card.
  They need to open the listing first. `generate-app-dna-previews.mjs` was already broken.

## Owner

1. The purchase rule is "cash charged now, at least 5% of cash", so a financed car with a small down
   payment gets no sheet. The alternative is to judge by the sticker price.
2. Order the transparent regenerations (cars, pets, luxury) so the plinth scenes can read as objects.
3. "Fullness" instead of "Hunger" on the pet meters (the stat rises when fed).
