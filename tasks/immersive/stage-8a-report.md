# Stage 8 wave A report: the moments on MilestoneSheet

12 December 2026. Branch `claude/immersive-stage-8`. Spec: `audit/S2.md` §6 (M-kit, "Interrupt budget for moments", M5 Wedding, M6 Birth, M8 Achievement, M9 Promotion, M10 New home).
Presentation only: no change to game logic, grants, gating, save format or GameState. Wave B (death, heir, prestige, share card) follows.

## What changed

- **The moment frame.** `MomentSheet` / `MilestoneSheet` gained two stage props:
  - `figures`: people standing on the stage art (the couple, the newborn). They are decorative, because the title says who they are.
  - `silhouette`: the art starts as its own dark shape and lights to full colour at the 400 ms light-up. Under Reduce Motion, or after a tap before the land, it shows lit.
- **Art budget.** The flat cap (at most 100 files and 1,100 KB) was exactly full after 7D. It is replaced by two checks:
  - every file must match an art-bible size class and fit that class's byte budget;
  - the family has a ceiling sized from the plan: 1,800 KB, which is what ships now plus the Stage 8–9 art at class budget. The derivation sits in `scripts/lib/studioNightBudget.js`.

  The 30 MB payload ratchet is untouched (18.3 MB used).
- **Promotion.**
  - The briefcase's clasp lights.
  - The weekly pay counts up from the old figure with light haptic ticks.
  - Title "Senior Engineer", accent line "was Software Engineer". Stats: raise per week, rank, pay per year.
  - The cue is `levelUp`, as before. `moneyIn` would have scaled by a net worth the sheet does not know.
  - Removed: the gold gradient, the rays, the confetti and the hex palette.
- **Wedding.**
  - The couple stands on the wide plinth under warm amber light.
  - Kicker "MARRIED", title "You married Alex Rivera". The accent line comes from `metAt` (v51) when the save has it.
  - The bond is the hero number. The spouse's own annual income is labelled as theirs ("Alex earns $X/yr"), not as household income.
  - Motes play once.
  - Removed: the 50-icon scatter, the three infinite loops, the pink gradient, the reward list and the caps title.
- **Birth.** A new `LIFE_MILESTONE` (85) claim that counts toward the weekly budget. It shows only for a child born during this app session.
  - The record is session memory per life, so loading a save never replays history: the v50 bug class.
  - A birth deferred by the budget still shows on a later week.
  - Twins get one sheet. Motes play for the first child only.
  - Accent line: "A baby girl, to you and Alex Rivera". Stats: children, the top inherited trait, your age.
- **Achievement claim.**
  - The toast's thumb is the achievement's own art, lighting up from its silhouette.
  - Rarity is now the only hue; the category hues and the gradient are gone.
  - A legendary claim opens the sheet with the art lighting up, and "+N gems" appears only when the claim actually mints gems.
  - The moment follows the claim that landed in state, so a double tap shows one.
- **New home (M10)** stays the Market's own `AcquireSheet` from Stage 6, which already does a step up only. A second watcher built in this wave was removed after review, because it showed the same moment twice.

## Review (independent reviewer, did not write the code)

One blocker and five should-fix findings. All are fixed, with tests:

1. Blocker: the new-home moment showed twice, because the Market already owns it. The watcher was deleted.
2. A second pending birth skipped the modal handoff and the weekly budget. Each group now has its own queue id, and the next group waits `MODAL_HANDOFF_MS` after a dismissal.
3. Closing the wedding could stack the birth sheet on it mid-exit. The new `useTrailingFlag` holds the birth while the wedding is up and for 450 ms after.
4. The new-home price read the listing price, not the price paid. This went away with item 1.
5. The spouse's income was labelled "Household income". It is now "{Name} earns".
6. The legendary sheet had no exit animation. The last moment is now kept while it closes.

Two nits are also fixed: the duplicate claim haptic is gone, and the "Household" stat is now "Children". The deferred-birth-on-relaunch case is left as designed (see Owner).

## Measurements

- Full suite in-band: 1,266 suites, 13,989 passed, 33 skipped, exit 0. Wedding and test fixes after that run were re-checked: 13/13 passed.
- Both type-checks exit 0. Also exit 0: `lint:errors`, `lint:ratchet` (623/623), `ui:ratchet`, `check:routes`, `check:content` and `check:liveops`.
- Ratchets lowered:

  | Ratchet | From | To |
  |---|---|---|
  | gradients | 86 | 81 |
  | rawFontSizes | 91 | 87 |
  | heavyWeights | 562 | 550 |
  | hex | 1056 | 1023 |
  | rgba | 1024 | 999 |
  | rawModals | 52 | 50 |
  | rawTouchables | 528 | 526 |
  | rawShadowColor | 52 | 50 |
  | rawElevation | 48 | 46 |
  | durationLiterals | 132 | 113 |
  | rawBorderRadius | 196 | 191 |
  | jsDriven | 11 | 10 |
  | heavyLiteralWeights | 152 | 147 |
  | lint warnings | 624 | 623 |

- Evidence: `evidence/stage-8/01-04`, before (7D build) next to after, at 375x667 and 393x852, for wedding, birth, first birth and promotion.
  - Captures use a re-signed copy of the late-game save. The capture tool is not committed.
  - Before, a birth is only a banner that has already gone when the week lands.

## Owner

- **Births across a relaunch.** A birth that the weekly budget defers and that is then interrupted by an app relaunch is not shown. The banner and the journal entry still record it. A persisted "celebrated" id would need a save field, so this is the safe direction.
- **Wedding and birth figures** are the round `CharacterAvatar` portraits on the plinth, the same as the Family stage. S2 also asks for an interlocked-rings object and a rattle. Both now fit the new budget but need a bake.
- **Long stat values** such as "Strong Constitution" shrink to fit on device (`adjustsFontSizeToFit`), but truncate in the web preview.
- **Common, rare and epic re-claims** in a later life mint 0 gems, so the `reward > 0` gate shows no toast. Legendary re-claims still open the sheet, without "+N".
- **Promotion and wedding yearly figures** use the house compact format ("$130K/yr").

## Next

Wave B:
- Death as the home going dark down to one candle.
- The heir standing up on the plinth, with one picker shared by death and prestige.
- The crossfade to the heir's home as the generation counts up.
- The obituary share card with the face and the place.
