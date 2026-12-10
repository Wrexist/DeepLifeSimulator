# DeepLife Immersive: Claude Code prompts, one per stage

Paste one prompt per session, in order. Each stage is its own branch and PR. Every prompt assumes the
repo's CLAUDE.md, `tasks/lessons.md` and `tasks/immersive/README.md` are read first.

Shared rules for every stage (the prompts below refer to these as "the program rules"):
- Read `tasks/immersive/README.md` §3 (principles) and §5 (gates) and the audit sections named in the
  prompt. The audits are evidence, not orders: re-read the source before changing anything.
- Presentation only. No game logic, save format, economy or purchase changes. If a fix needs one,
  stop and write it under "Owner" in the stage's report.
- Swarm style: plan the files, then parallel agents on DISJOINT files, every behaviour change with a
  test, then the full suite (also in-band without `--forceExit`), both type-checks, `npm run preflight`
  gates, and an independent reviewer that did not write the code.
- Lower every ratchet you beat in the same commit. Never raise one.
- Before/after screenshots of every touched screen at 375x667 and 393x852 (web export + Playwright)
  into `tasks/immersive/evidence/stage-N/`, small JPGs only.
- Write `tasks/immersive/stage-N-report.md`: what changed, measurements, what is left, owner items.
- Open the PR; do not merge.

---

## Stage 0: Truth before polish

> Run Stage 0 of `tasks/immersive/README.md` under the program rules.
> Read `tasks/immersive/audit/S1.md` (U1, finding 7), `S2.md` (the "Flags for other owners" items),
> `S3.md` (quick wins section) and `ASSETS.md` §6.
> 1. HUD cash must never truncate ("$9...."): compact formatting that always fits, with a test at
>    $9,999,999 and $1.2B on a 375 pt width.
> 2. The three money figures on Home (recap cash delta, weekly forecast, net worth change) can
>    disagree in sign. Trace each to its source, decide which label each needs, and label or reconcile
>    them. If they disagree because of a logic bug, report it and fix only with an owner OK.
> 3. Confirm and fix: `SicknessModal` missing from `INTERRUPTION_PRIORITY`; `Math.random()` in
>    `WeddingPopup` render; the PERFECTIONIST ribbon on a zero-happiness death (may be dev-forced).
> 4. S3 quick wins with no art: Stocks rows to Apple colours (white text, signed green/red pill only),
>    Statistics and Bank Pro numbers white, flat Crypto and Politics CTAs, Bank's ad bonus as a plain
>    row, a neutral CashChip.
> 5. Delete `assets/images/Games/` (third-party game likenesses) and the unreferenced folders ASSETS
>    lists; re-encode oversized masters to their display size. Report the payload before and after.

## Stage 1: Foundation tokens

> Run Stage 1 under the program rules. Spec: `tasks/immersive/audit/SYSTEM.md` §3 (tokens), §5.4
> (performance budgets), §6 (migration).
> 1. Add `lib/config/depth.ts` and `lib/config/motion.ts` exactly as SYSTEM 3.1 to 3.8, re-exported
>    from `lib/config/theme.ts` so existing imports keep working; keep the deprecated `animation.*`
>    aliases compiling.
> 2. The accent split (`brand`, `brandText`, `fill`, `tint`) and the AA fixes in SYSTEM 1.6; freeze
>    the type ladder and retire weights 800/900 through the shared typography; add `textCaps`.
> 3. `hooks/useAmbientActive.ts` (focus + AppState), and make every looping animation in the app use
>    it (SYSTEM 1.4 lists them). Add a guard test that a new `Animated.loop` without it fails.
> 4. Add the twelve ratchet metrics in SYSTEM 6.2 to `scripts/check-ui-ratchet.js` at today's counts,
>    then lower what this stage beats.

## Stage 2: Chrome primitives and the quiet HUD

> Run Stage 2 under the program rules. Spec: `audit/SYSTEM.md` §4.2 and §5.1-5.3; `audit/S1.md` U1
> (HUD) and the HUD top-5 item.
> 1. Build `DepthCard`, `Sheet`, `Button`, `NumberHero`, `SceneHeader` in `components/ui/` with the
>    APIs in SYSTEM 4.2, render tests, Reduce Motion paths, 44 pt targets.
> 2. Re-point `utils/glassmorphismStyles.ts`, `Card` and `BaseModal` at the depth tokens so existing
>    screens pick up elevation without per-screen edits. Screenshot the five tabs before and after.
> 3. The HUD in two quiet rows (about 112 pt) as S1 specifies; animate the vital rings over
>    `duration.reveal` instead of `duration: 0`.
> 4. Migrate raw `<Modal>` usages to `Sheet` in batches of about 10, lowering the ratchet each batch.

## Stage 3: The studio-night bake pipeline

> Run Stage 3 under the program rules. Spec: `audit/ASSETS.md` §3 (proof), §4 (art bible), §5 (hero
> objects); starting code: `tasks/immersive/studio-night-rig/` and `art/game-assets-v1/source/`.
> 1. Create `art/studio-night/` with ONE shared rig (warm key upper-left, soft fill, cool rim with
>    fresnel, studio reflection map, 64-direction AO or better, contact shadow, transparent background,
>    3x output) used by a single `npm run bake` script. Calibrate against reference screenshots before
>    mass rendering; write the calibration notes.
> 2. Re-bake every scenes/home/game-assets render; emit `<id>.mask.webp` glow masks for the parts the
>    audits name (windows, screens, lamps, vault wheel). Keep old files until each screen switches.
> 3. Build the new hero objects in `models.mjs` (wallet card slab, coins, gem and gem piles, pill,
>    phone, laptop, diploma and books, house-exterior kit with window glow, plinth).
> 4. A QA script (size, alpha coverage, saturation <= 0.55, mask registration, byte budget per class)
>    run in CI on `art/` changes. Report payload against the 45 MB ratchet.

## Stage 4: World primitives and the cue map

> Run Stage 4 under the program rules. Spec: `audit/SYSTEM.md` §4.1 and §3.7; `audit/S3.md` (AcquireSheet,
> AppScaffold/AppStage); `audit/S2.md` (the three-tone celebration sheet, ported from
> `PromotionCelebrationModal`).
> 1. `components/stage/`: `HeroStage`, `GlowMask`, `Glow`, `MilestoneSheet` (celebrate / solemn /
>    decision), `AcquireSheet`, `AppScaffold`, `AppStage`. Native driver only, `useAmbientActive`,
>    Reduce Motion and Reduce Transparency paths, Android-safe glows (SVG radial until `boxShadow` is
>    device-verified).
> 2. `cue(event)` from `lib/config/motion.ts` drives motion + haptic + sound; give the `money` sound
>    its callers. Interruption queue: add the `LIFE_MILESTONE` slot.
> 3. A storybook-style dev screen (behind the existing dev tools) that shows every primitive in every
>    state, for screenshots.

## Stage 5: Home and the Next Week moment

> Run Stage 5 under the program rules. Spec: `audit/S1.md` (Home H1-H4, Next Week N1-N6, top 5 #1,
> #2, #5) and `audit/SYSTEM.md` §3.8; target picture: `evidence/concept-home.jpg`,
> `evidence/concept-next-week.jpg`.
> 1. Home life stage: mount the night-baked scene chosen by `resolveHomeScene`, overlays for partner,
>    pet and wealth, the avatar on the plinth, net worth as `NumberHero`, the lead card as the one e2
>    element over the stage, then one urgency-ranked list. Remove what S1 lists (prestige gradient
>    loops, stacked bands, duplicate cards).
> 2. The Next Week reaction exactly as SYSTEM 3.8; a second tap skips it; nothing blocks input.
> 3. Weekly event and life-moment sheets on `Sheet`, effects inline with each choice, and the HUD
>    rings a choice touches light up while it is pressed.

## Stage 6: The tabs

> Run Stage 6 under the program rules. Spec: `audit/S2.md` (Work, Life, Market, Family, Profile,
> Achievements, Settings, and its top 5 #3 and #4).
> 1. Work: the held job's workplace scene as `SceneHeader`, weekly pay as hero, lists that shrink with
>    progress ("Your next step" plus one "Switch careers" disclosure).
> 2. Life: Family as a third segment with the family portrait stage on the shared plinth; Market with a
>    possessions shelf (owned items lit) and the housing ladder using Home's scenes; moving house uses
>    `AcquireSheet`.
> 3. Profile: achievements locked art as silhouettes (`Image tintColor`), unlock fades to full colour.
> 4. Settings as an iOS grouped list; Danger Zone as a plain red row.

## Stage 7: The apps

> Run Stage 7 under the program rules, one wave per PR. Spec: `audit/S3.md` (every app's DNA, target,
> assets; §1.1 identity rule; top 5).
> Wave A: the `APP_IDENTITY` rule and `AppScaffold` adoption, retire the local "Recipe B" hero in the
> 14 apps; Bank and Bank Pro as a Wallet card deck; Stocks; Crypto.
> Wave B: Real Estate house kit with lit windows when owned; Garage turntable; Luxury cabinet with
> silhouettes for unowned; Pets stage with Tamagotchi meters. Every purchase goes through
> `AcquireSheet`.
> Wave C: Education (Coursera cards, diploma wall), Spark, Contacts, Pulse, Hustle HQ (the five
> unshipped business interiors), Travel.
> Wave D: the remaining apps and the launcher as a real home screen (4 columns, one icon template,
> the device stage that lights when a computer is bought, an install ring on unlock).

## Stage 8: The big moments

> Run Stage 8 under the program rules. Spec: `audit/S2.md` (big moments, top 5 #1 and #2);
> target picture: `evidence/concept-death.jpg`.
> 1. `MilestoneSheet` for birth, wedding, new home, promotion and achievement unlock, in the
>    interruption queue, within the interrupt budget. Remove the wedding confetti loops.
> 2. Death, heir and next life as one lit sequence (home dims to one light, family on the plinth, the
>    heir lights up, crossfade to the heir's home as the generation counts up); prestige uses the same
>    handover; one heir picker instead of two; the share card shows the face and the place.

## Stage 9: Onboarding and the store

> Run Stage 9 under the program rules. Spec: `audit/S1.md` (O1-O8, top 5 #4), `audit/S2.md` (Store,
> paywall, Legacy Pass, top 5 #5), `audit/ASSETS.md` §4.8 (generated-art template) and §4.9.
> 1. One lit hero object per scenario and perk (locked = silhouette); choosing a Mindset relights the
>    player's avatar; delete the cartoon icon family and its fallbacks.
> 2. Store, paywall and Legacy Pass in the game's object language. Do not change prices, SKUs, offer
>    order or purchase code.
> 3. The generated-art batch (pets, cars, luxury, destinations) to the art bible, each through the QA
>    script.

## Stage 10: Sweeps and acceptance

> Run Stage 10 under the program rules. Spec: `audit/SYSTEM.md` §6.2 goals; `README.md` §4 Stage 10.
> 1. Literal sweeps (hex, rgba, radii, font sizes, durations) to the goals, ratchets lowered.
> 2. A fresh full-app capture compared with the audit targets and the concept board; list every gap.
> 3. Write the TestFlight device checklist (SE-size phone, mid-range Android, Reduce Motion, Reduce
>    Transparency, large text, 20-minute battery session) and the release notes for the redesign.
