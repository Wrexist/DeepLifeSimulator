# Stage 4 report: world primitives and the cue map

Branch `claude/immersive-stage-4`, 11 Dec 2026. This stage adds building blocks and a dev screen. No player screen uses the new primitives yet; Stage 5 is the first consumer. The only player-facing change is that four money moments now go through `cue()`.

## What changed

| # | Item | Result |
|---|---|---|
| 1 | World primitives | `components/stage/`: `Glow` (one SVG radial or ring pool, strength from the `glow.*` tokens, optional ambient breath), `GlowMask` (baked image plus per-part masks, tinted at runtime), `HeroStage` (pool, edge scrims, art box, drift, parallax, contact gutter), `AppStage` (object plus `NumberHero`, or a quiet glow behind the number) and `AppScaffold` (top bar, `SceneHeader`, stage and body in one native-driven scroll). `studioNightArt.ts` is the single registry of shipped studio-night art. |
| 2 | Art | 7 files in `assets/images/studio-night/` (room plus 4 masks, laptop plus screen mask), 51 KB. The payload goes from 18.81 to 18.85 MB, against a budget of 30 MB. |
| 3 | Moment sheets | `MomentSheet` is the shared frame on `Sheet level="e4"`. `MilestoneSheet` has three tones (celebrate, solemn, decision) and claims the new `LIFE_MILESTONE` interruption slot (priority 85) only while visible. `AcquireSheet` is the ownership moment and claims no slot. Each open fires one cue at the land, holds the celebration gate and jumps to the end state on a tap. |
| 4 | `cue()` | `utils/cue.ts` and `hooks/useCue.ts` drive motion, haptic and sound from one row of the cue map in `lib/config/motion.ts`. Rules, in order: de-dupe per event and key, money thresholds, the settings, then Reduce Motion (haptic and sound still fire). |
| 5 | Money cue callers | Payday (`WeekChangeToast`, `recurring`), the ad orb cash claim, an item sale on Market and a vehicle sale (all `initiated: 'player'`). The dead `money` sound now has callers. |
| 6 | Primitive Gallery | A dev screen with 12 sections covering every state of the Stage 2 and Stage 4 primitives, plus a cue panel. It is reached via Settings > Game Dev Tools > System > Primitive Gallery and is only in dev builds or `EXPO_PUBLIC_ENABLE_DEVTOOLS=true`. A test pins that gate. |
| 7 | Spec fixes | `NumberHero` gets `countDuration`. `ConfettiBurst` gets `duration`, so the motes are 900 ms. `RECURRING_MONEY_SOUND_SHARE` (0.05) and `MOTES` now live in `motion.ts`. |

## Decisions I made (change any of them)

- **A tap the player made always keeps its haptic.** Below the money threshold only the sound is dropped. Passive money below the threshold stays silent.
- **Payday plays the money sound only at 5% or more of net worth.** The haptic keeps the 1% rule. This needs a playtest (see open questions).
- **The celebrate count is 700 ms. A purchase keeps 400 ms**, because a purchase confirms rather than celebrates.
- **AppStage is 120 pt tall** (S3 lists both 120 and 160). Edge scrims are on by default, so a clipped glow never shows a box edge.

## Review fixes (independent review)

The review found no blockers and one should-fix.

1. **Rewinding the device clock silenced cues and sounds.** A negative time since the last fire counted as "inside the window", so a cue or sound stayed muted until real time caught up with the old stamp. Players rewind clocks on purpose. Fixed in `utils/cue.ts` and in the older 120 ms limit in `utils/soundManager.ts`, and stamps from the future are now pruned. Both new tests fail without the fix.
2. **Ratchet honesty.** S4D had lowered the `durationLiterals` ceiling from 142 to 141 by moving ConfettiBurst's fall times into named constants. That hides the literal from the pattern but removes nothing, so the ceiling is back at 142 with a comment saying why.
3. **A loose assertion was tightened.** The native-driver test now checks that the only JS-driven timing is the number count, not "at most one of anything".

## Found in the screenshots

- **The celebrate tone painted the laptop screen gold.** `HeroStage` uses the scene hue for the glow pool *and* for any mask part without its own hue. The gallery now sets the screen's own colour. **Rule for Stage 5:** every light part (screen, lamp, window) sets its own `hue`; the scene hue is for the pool.
- The Solemn sample showed career stats (level, raise) on a memorial. The sample now shows age, children and generation.

## Evidence

`tasks/immersive/evidence/stage-4/`, web export at 393 x 852, dark mode:

- `gallery-a.jpg` and `gallery-b.jpg`: the full gallery page.
- `moments.jpg`: Celebrate, Celebrate + motes, Solemn, Decision and Acquire, each about 2.8 s after opening (after the land).

Limits: a web build only, so no native blur, haptics, sound or native font metrics. Motion can't be judged from stills.

## Verification

- Full jest suite, in-band: 1,203 suites passed and 18 skipped; 13,221 tests passed. This run was before the review fixes; the affected suites were re-run afterwards.
- After the fixes: the cue, cueSettings, momentSheets, primitiveGallery and dev-only suites all pass. `type-check`, `lint:errors` and `ui:ratchet` pass.
- Gates run on the stage: `check:routes`, `lint:errors`, `lint:ratchet`, `ui:ratchet`, `check:content`, `check:liveops`, `audit:save`, `type-check`, `type-check:tests`.

## Open questions for you

1. **Payday loudness.** Early lives earn 1% or more of net worth almost every week, so the success haptic lands beside the Next Week tap most weeks. The sound is capped at 5%. Playtest it.
2. **"Payday" means net cash in across the week**, bills included. A week where bills cancel the salary reads as no payday. Keep it, or count salary only?
3. From earlier stages, still open: the Bank ad bonus placement, the HUD wallet glyph, age on HUD row 2, and all sheets being opaque.

## Left as nits

- A tap before the count starts lets the number count during the sheet's 180 ms exit. This is cosmetic.
- Finite enter animations aren't stopped on unmount. They're short and native-driven; every loop is gated and cleaned up.
- `motionTokens.test.ts` pins the text of a comment string.
