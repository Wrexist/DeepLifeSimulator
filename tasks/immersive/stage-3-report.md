# Stage 3 report: the studio-night bake pipeline

Branch `claude/immersive-stage-3`, 11 Dec 2026. This stage is art and tooling only. No screen uses the new files yet; Stages 4–7 wire them in. The shipped payload is unchanged: 18.80 of 30 MB.

## What changed

| # | Item | Result |
|---|---|---|
| 1 | Rig | `art/studio-night/`: one shared rig (`rig.mjs`), run by `npm run bake` over a manifest. It reuses `art/game-assets-v1/source/models.mjs` instead of copying it. The rig: ACES tone mapping at 1.2, a warm key light upper left, a soft fill, a cool rim light with fresnel, RoomEnvironment reflections, 64-direction AO, a contact shadow, a transparent background, rendered at 2x and downsampled to the size class. Output is deterministic: two runs give byte-identical files. |
| 1b | Calibration | Checked against the ASSETS proof and the concept frames (`CALIBRATION.md`, `calibration/progression.jpg`). I tried Khronos Neutral first and rejected it: saturation came out at 0.615, the room went dark and orange. The final rig puts the room at 0.21 saturation and the briefcase at 0.48. It also fixes two weak points in the proof, the cool grey interior wall and the weak key-light shadows. |
| 2 | Re-bake | All 34 existing models re-baked, plus a glow mask per part (window, screen, lamp, vault, LED, candle). Mask format: `<id>.mask.<part>.webp`, white with alpha as coverage, in exact pixel registration with the image. Stage 4 tints it at runtime with `tintColor`, so no shader is needed. Old files under `assets/` are untouched. |
| 3 | Hero objects | 24 new original models, with no brands and no card-network marks: card slab, wallet, coin, coin stack, cold wallet, gem and two gem piles, pill, pill bottle, phone, laptop, diploma, grad cap, book stack, server rack, portrait plinths, a memorial with candle, and a house exterior kit in 6 tiers, each with window glow. Hero objects get a contact shadow and no plinth; the plinth is for portraits only. |
| 4 | QA gate | `npm run art:qa` (`scripts/lib/artQa.mjs` and `scripts/art-qa.mjs`) checks size class, alpha coverage, saturation ≤ 0.55, mask registration and a byte budget per class. It has 16 unit tests. A new `art-qa.yml` workflow runs on art changes. During this stage the gate caught real defects: an empty lamp mask, oversized gem and condo masks, and a coin at saturation 0.613. |

## Measurements

- 58 images and 93 masks. Images total 1.23 MB and masks 0.11 MB.
- A full bake takes 355 s on 2 CPUs.
- `art:qa`: 418 checks, 0 failures.
- About 2.4 MB added to git, of which 0.68 MB is the two contact sheets and 0.23 MB the calibration images.
- Shipped payload is unchanged, because no code requires the new files.

## Left for later stages

- **Not built yet:** the "Sold" sign (better drawn in the app), ID badge, hard hat, chef knife, pets, cars, food, and candles for the other home interiors.
- **Desk lamp mask:** registration sits at 0.87%, close to the 1% limit. Small lamps are the most likely assets to trip this check again.
- **Work-prop tiles:** they keep their large slate bases. That is a layout decision for whichever stage uses them.
- **Villa:** ASSETS §5 lists one, but the game's housing ladder has no villa tier, so the kit follows the game's real tiers.
