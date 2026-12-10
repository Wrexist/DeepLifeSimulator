# Stage 0 report: truth before polish

Branch `claude/immersive-stage-0`, 10 Dec 2026. This stage changes presentation only. It makes no change to game logic, the save format, the economy or purchases. Evidence is in `evidence/stage-0/`. Each image there is a side-by-side at 393x852 and 375x667, captured from a web export with Playwright.

## What changed

| # | Item | Result |
|---|---|---|
| 1 | HUD cash showed as "$9...." | Fixed with `formatHudMoney`, which always fits in 7 characters or fewer. It truncates instead of rounding, so $9,999,999 shows as "$9.99M" and anything under $10k shows exact dollars. The root cause was layout: the cash chip was the one element allowed to shrink, and the wallet glyph took about 20 pt. The chip no longer shrinks and the glyph is gone. Evidence: `hud-home-late.jpg`, which went from "$9...." to "$9.27M". |
| 2 | Home showed money figures with opposite signs | No logic bug. All three figures are correct; the labels didn't say what each one measures. They now read "Net Worth (incl. holdings)", "Projected cash next week" and "Cash this week". The recap adds one line when net worth can move the opposite way. A 179-week persona probe matched the recap to the real cash change in 179 of 179 weeks. |
| 3a | SicknessModal not in the interruption queue | Added at priority 65. It does not count toward the weekly budget, because the player opens it. The independent review found a blocker in the first version: on a fresh mount, the sheet faded out before it had ever shown, which swallowed the slot grant. The sheet stayed invisible while it held the slot and blocked every other surface until the next week. Fixed, with a test that mounts the real sheet using real animation timing; the test fails without the fix. `sickness-flow.jpg` shows the sheet opening and the queue moving on to the next surface. |
| 3b | `Math.random()` in WeddingPopup's render | The confetti is now seeded. Determinism ceiling (TIER 3) lowered from 44 to 43. |
| 3c | PERFECTIONIST ribbon on a death from zero happiness | Not a bug. That death cannot earn the ribbon, and the screenshot came from a hand-edited state. |
| 3d | Achievements showed 0/42 and 0/159 | Profile now has one live count, and the dead `ProgressOverview` (979 lines) is deleted. The catalogue it opens also leads with claimed: "0 of 159 claimed · 39 ready to claim". It used to say "39 completed" one tap away from "0/159". |
| 4 | S3 quick wins | Stocks rows are white, with only the signed pill in green or red. Statistics and Bank Pro numbers are white. The Crypto and Politics CTAs are flat. Bank's ad bonus is now a plain row. The CashChip is neutral. Crypto's list Buy button changed from amber to an accent tint with a white label, to match the rig sheet's Buy. |
| 5 | Assets | Deleted `Games/` (third-party likenesses), `YouVideo/` and `media/` (media-v1). Masters were re-encoded to display size with the same filenames. The worst case is 34 dB, which shows no visible difference (`shop-art-reencode-3x.jpg`). |

## Measurements

- Shipped images went from 33.72 MB to **18.81 MB**, and the budget from 45 MB to 30 MB. On disk, from 41.76 MB to 23.90 MB.
- UI ratchet: gradients from 105 to **102**, heavy weights from 634 to **632**. The determinism TIER 3 ceiling went from 44 to **43**.
- Full jest run in-band, without `--forceExit`: 1,174 suites and 12,679 tests pass. Both type-checks pass, and so do `check:routes`, `lint:errors`, `lint:ratchet`, `ui:ratchet`, `check:content`, `check:liveops` and `audit:save`.

## Left for later stages

- **Home at 375 pt (Stage 2/5).** The identity card is about 20 px taller, which pushes the recap half below the fold. The new "Cash this week" label is small and crowded. The decisions bell overlaps the recap (this was already true before).
- **Stocks.** The owned-stock subline truncates, so P/L is never readable in the list. The sort chips are still purple. The Recipe B hero is still to do.
- **Bank Pro.** The third tab is clipped with no label. The "See where your tax goes" button should be a plain row.
- **Sickness sheet.** The chips and the orange mild-condition card have low contrast (Stage 2 tokens).
- **Text-safe accent.** `actionColors.primary` (#0864C8) is too dark to use as text on a card. Stage 1 needs a brand-text token.
- **Asset cleanup.** `art/media-v1/manifest.json` still lists the deleted `media/` files, and re-running `normalize-media-art.cjs media-v1` would recreate them. The `Vehicles/*` requires in `lib/vehicles/vehicles.ts` render nowhere (about 0.4 MB); check whether `Vehicle.image` is saved before removing them. 4 of the 6 retired portraits in `Intro.tsx` are unreferenced.

## Owner

- **Statistics shows zero for real data.** For a married Engineering Manager with two kids it shows Roles 0, Career $0, Relationships 0 and Children 0. This looks like a data-read bug, not presentation, so it was not touched here. Worth a look before Stage 7.
- **Bank ad bonus.** Should the Bank front screen show it at all, or only under "Rewards"? (S3 §8 item 5)
- **Wallet glyph.** It was removed from the HUD cash chip. Putting it back would make the HUD row wrap at 375 pt.
