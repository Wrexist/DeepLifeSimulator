# Stage 9 report: onboarding and the store

Branch `claude/immersive-stage-9`. Owner: "Merga och starta nästa" (12 December 2026). Spec: `audit/S1.md` O1-O8, `audit/S2.md` G1-G5, `audit/ASSETS.md` §4.8-4.9, read through the plain rules (no caps, no decorative glow or gradient, left-aligned, plain copy). Presentation only: prices, SKUs, offer order, purchase, restore, claim and reward handlers are byte-identical to `main` (checked by the authors and again by the independent reviewer).

## What changed

### Art (20 new objects, 3 shipped from the Stage 3 bake)
- New studio-night hero objects, one per life path plus store and perk props: delivery-bag, id-badge, shop-shutter, kettlebell, backpack, cash-phone, ring-light, safe, suitcase, key-tag, stroller, stethoscope, duffel, rent-sign, hourglass, crown, dice, gift-box, headphones, frame. Built in `models.mjs`, baked through the one rig, all pass `art:qa` (saturation 0.08-0.49, mask spill at most 0.26%).
- `gem-pile-small`, `gem-pile-large` and the `pill` capsule (baked in Stage 3, never shipped) now ship, so the store's gem ladder climbs one object family and the Youth Pill is the capsule.
- Studio-night family: 1,066 KB -> 1,552 KB on disk, inside the 1,800 KB ceiling, which was not raised.

### Onboarding
- **Main menu (O1):** the lit starter room on a HeroStage replaces the line drawing; the window lights 400 ms after the stage lands (instant under Reduce Motion). Play / Continue is the one primary; Custom life, Save Slots and Settings are one row of plain buttons. The news button is a plain icon.
- **What's New (O2):** a bottom Sheet, at most three lines per release with "Full notes" behind a disclosure, one neutral tag style.
- **Save slots (O3):** a slot is a place: the room thumb, name, age and cash; an empty slot is the bare plinth with "New life".
- **Customize (O5):** a portrait stage (the avatar at 160 on the plinth), an always-visible age scrubber that previews 18 to 80 without touching the draft, dice and shuffle icon buttons, one selection language (SegmentedControl).
- **Choose Scenario (O4):** compact cards with the life's own object on the left; selecting lights the object's glow part. Recommended is the kicker "Good first life". Blur shell, gradient wash and check disc gone. The info button opens a centred Sheet.
- **Mindsets and Perks (O6):** Mindsets are rows (name, upside, downside) under one stage where the chosen Mindset relights the player's own avatar. Earned perks are lit objects; locked perks are silhouettes in a 4-column grid with the requirement as one line. The Settings "Life goals" panel uses the same lit/silhouette objects.
- **Intro (O7):** one pinned stage across the chapters (the room dark, then its screen lit, then the family home with two generated faces on the wide plinth). The retired soft-3D portraits and the 1.5 MB logo PNG are gone (a 3.6 KB WebP replaces it).
- **Footer (O8):** the Continue button sits on a bar surface the content scrolls under.

### Store, paywall, Legacy Pass
- **Store sheet (G1):** every product is a row with its object, a sentence-case value word, the price once in number type and one secondary Buy. The featured offer is the only primary. Tier washes, tinted rims and coloured pills gone. An offline store shows one notice at the top instead of a banner per tab.
- **DeepLife+ paywall (G2):** the crest on a still stage; "+25%", the daily gems and "0" ads as number heroes read from the same constants the game applies; plans as cards, the selected one lifted. The gold CTA fill is now the accent fill (owner item below).
- **Offer Center (G4):** the offer's object, price in number type, "This week" as the selected card, no amber.
- **Youth Pill (G5):** a Sheet with the pill capsule; after the existing handler lands, "-N years" as a number hero (or "your age stays the same" when it was already at the target age).
- **Legacy Pass (G3):** a road of 25 columns of reward objects (gems by amount, pill, frame, the room for themes); claimed lit, claimable with a Claim button on the existing handler, locked as silhouettes. The neon villa, sparkles and three loops are gone. Premium is one plain row.

### Deleted
- `assets/images/Scenarios`, `Mindsets`, `Perks`, `iap`, `portraits`, `scenes/entry-*`, `utils/iapArt.ts`, `lib/config/entryArtwork.ts`, and the three dead preview generators that read those folders. The unused `icon` field left the scenario, perk and mindset data and the onboarding draft (nothing read it; the reviewer checked saves, prestige, Home and Settings).

## Measurements

| | Before (main) | After |
|---|---|---|
| Shipped image payload | 18.2 MB (485 files) | 12.9 MB (433 files) |
| Payload ratchet `ASSET_BUDGET_MB` | 30 | 24 |
| Studio-night family | 1,066 KB | 1,552 KB (ceiling 1,800) |
| heavyWeights | 537 | 429 |
| hex / rgba literals | 915 / 862 | 864 / 722 |
| raw touchables | 505 | 469 |
| half-step font scale | 100 | 72 |
| raw border radius | 166 | 148 |
| heavy literal weights | 137 | 93 |
| lint warnings | 616 | 605 |

All lowered ceilings are in `scripts/check-ui-ratchet.js` and `scripts/lib/lintRatchet.js`.

## Verification
- Full suite in-band (`--forceExit`), final head: 1,275 suites, 14,206 passed, 33 skipped, 0 failed. The first run had 7 failing suites from one bug of mine (a constant placed above its import in `LifeGoalsPanel`, invisible to Metro, fatal under ts-jest); fixed and recorded in `tasks/lessons.md`.
- Both type-checks 0. `lint:errors` 0, `lint:ratchet`, `ui:ratchet`, `check:routes`, `check:content`, `check:liveops`, `art:qa` all exit 0.
- Independent review: no blockers; one should-fix (the import order above) and three nits, all fixed. Purchase, restore, claim and reward handlers confirmed unchanged against `main`. A new test proves a row's Buy and the featured primary buy their own product.
- Before/after screenshots at 375x667 and 393x852: `evidence/stage-9/` (29 pairs plus the selected scenario and Mindset). The captures caught three things the tests did not, all fixed: the scenario stats truncated to "$1,..." in the text column (now full card width), locked Legacy Pass rewards read as blobs as slate silhouettes (now the object unlit at 45%), and the Mindset relight changed the frame by under one colour step (now `glow.active` in a wider pool). The paywall's pinned plans got a structural hairline so the last scrolled card reads as continuing under them.

## Left
- The stethoscope reads weakest at 64 px; the headphones' status light is small. Candidates for a re-model.
- The three store sheets keep their raw `Modal` (count unchanged); moving them onto `Sheet` is Stage 10 sweep work.
- `components/shop/ShopItemCard.tsx` is unused by the app (only its tests import it).
- The generated-art batch (pets, cars, luxury, destinations) is not done: it needs an image generator under the ASSETS 4.8 template, which this box does not have. It is a decision for the owner whether to run it with a paid generator.

## Owner
1. **The save's own home on the menu and save slots.** The slot summary stores only name, age, cash, weeks and death, so every slot shows the starter room. Showing the real home tier (and the player's face on the slot) needs two new fields in the slot-meta cache, a save-pipeline change.
2. **Slot cash vs net worth.** The card says "Cash" because that is what the summary stores.
3. **Paywall CTA colour.** Gold fill retired for the accent fill. Say if gold should come back.
4. **Disabled onboarding Continue** is now the system Button's inert state (half opacity) instead of the grey surface.
5. **Mindset hues.** Eleven muted hues light the avatar on the Mindset step only; this is the one place the screen has more than one accent, by the audit's design.
6. **Store behaviour words:** offline rows hide their buttons; buttons read "Buy" with the price beside them once; Revive shows "Ready"/"Used"; Youth Pill stays open to show the result.
7. **Dropped Legacy Pass copy:** the tagline and the "Yours forever: one-time" tile (not true for the subscription path).
8. **Generated-art batch:** run it with a paid image generator, or keep the current pets, cars, luxury and destination art.
