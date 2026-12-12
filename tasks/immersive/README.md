# DeepLife Immersive: the whole-app design program

Started 10 Dec 2026 from the owner's ask: "Do a full UI/design audit. Look at how we did Atlas (3D,
immersive) and make a structure so we change the whole app, everything we can, so it looks good."

This folder is the structure. Read this file first, then run the stages in order with the prompts
in `PROMPTS.md`. The evidence behind every claim is in `audit/` and `evidence/`.

| File | What it is |
|---|---|
| `README.md` | The program: direction, principles, stages, gates, owner decisions |
| `PROMPTS.md` | One Claude Code prompt per stage, copy-paste ready |
| `audit/SYSTEM.md` | Tokens, primitives, motion, platform and accessibility, measured; the target system spec |
| `audit/ASSETS.md` | Every art family, the coherence verdict, the bake proof, the art bible, hero objects per app |
| `audit/S1.md` | Onboarding, Home, HUD and the Next Week flow, graded, with targets |
| `audit/S2.md` | Work, Life, Profile, Settings, Store, and the big moments (death, heir, prestige, wedding, birth) |
| `audit/S3.md` | The launcher and all 20 phone and computer apps, with their real-app DNA |
| `audit/REFERENCES.md` | What Apple, BitLife, Sims Mobile, Monument Valley, Headspace, Robinhood and others do, with sources |
| `evidence/*.jpg` | The studio-night bake proof (current vs re-baked vs lit active state) and today's art families |
| `evidence/concept-*.jpg` | Concept mockups of Home, Next Week, Bank and the death moment, current vs target |
| `studio-night-rig/` | The proof rig (render script, compositor) to start Stage 3 from |

## 1. What the audit found

The audit covered 237 screenshots of the current build (pass 2 plus the jury round, binary 2.20.0),
the art library, the design system code and outside references.

1. **The chrome is calm now; the app is flat.** Passes 1 and 2 removed most noise: one accent, no
   stripes, fewer gradients. What is left reads as navy cards on a navy canvas. Cards sit on the
   background at a 1.16:1 contrast, so there is almost no depth (SYSTEM 1.6). Depth grades on Home,
   the HUD and Next Week are D or F (S1).
2. **Ten visual languages.** Isometric white-slab dioramas, satin Blender props, ornate AI still lifes,
   cartoon store icons, painted pets on navy, photo cars, neon synthwave houses, flat app tiles,
   avataaars, and a retired portrait set that still ships (ASSETS 2). The most-seen 3D in the app looks
   pasted on: bright cream slabs lit for daytime on a night UI.
3. **Nothing reacts.** Pressing Next Week has no motion; the HUD rings snap with `duration: 0`
   (`components/TopStatsBar.tsx:317-336`). Buying a house is the same toast as buying a sandwich.
   A child's birth is a generic notification. Eight ownership moments are `gameAlert` or a toast (S3).
4. **The game already owns the hard part.** `components/home/HomeScene.tsx` picks a room, home or
   city scene from the life's state, and nothing mounts it. Five business interiors exist as GLBs and
   are unshipped. The repo has its own Three.js bake toolchain with 79 GLBs and 24 sources. The
   best moment in the game, `PromotionCelebrationModal`, is a template for the rest.
5. **The Atlas method works on our own toolchain.** We re-rendered four existing models with one
   "studio night" rig (warm key upper-left, cool rim, 64-direction ambient occlusion, contact shadow,
   transparent background) plus a per-part glow mask. See `evidence/business-bank.before-after.jpg`.
   About 6 to 9 seconds per asset in software WebGL, about 1 KB per glow mask, the whole family in
   about five minutes.
6. **Payload has room.** 402 images ship, 33.7 MB against the 45 MB ratchet. About 12 to 15 MB can be
   freed (1024 px masters shown at 48 pt, unreferenced folders). `assets/images/Games/` holds
   likenesses of other studios' games (Among Us, Fortnite, League, Minecraft, Valorant): a trademark
   risk, delete it.

## 2. The direction in one sentence

**The chrome stays quiet; the world carries the light.** Navigation, lists, numbers and controls stay
Apple/Linear clean with one accent. Places, objects, people and moments are baked, lit 3D that reacts
when your life changes.

This is the Atlas method applied to a life sim: depth comes about 70% from assets and lighting and 30%
from code. No live 3D on device. Bake once with one lighting rig, composite images at runtime, and
light parts from within when something becomes yours or changes.

## 3. Principles (every stage is checked against these)

1. **Two layers.** Glass and blur only on things that float (sheets, tab bar, toasts). Content is
   opaque cards on an elevation scale (SYSTEM 3.1, 3.4). Apple's own guidance says the same.
2. **One hero per screen.** Each screen has one lit object or scene and one number as its hero
   (Program 4's one-dominant-element rule, now with depth). Everything below it is flat rows.
3. **Light means state.** A glow is information: owned, active, ready, critical. Never decoration, and
   never a loop that runs while nothing happens.
4. **The world reacts, the chrome does not move.** When a week lands, vitals ease over 400 ms, cash
   counts up, and one glow region on the stage breathes once. Input is never blocked; a second tap
   skips the animation.
5. **One rig, one art bible.** Every 3D asset is lit by the `studio-night` rig, on a transparent
   background, at the camera rule for its class (ASSETS 4). Generated art is only for what Three.js
   cannot build (pets, cars, luxury), and it follows the same prompt template and QA script.
6. **Real-app DNA.** Bank is a Wallet card deck, Stocks are Apple Stocks rows, Real Estate is Zillow
   cards with lit windows, Pets is a Tamagotchi stage, Education is Coursera cards with a ring
   (S3 for all 20 apps).
7. **Numbers as heroes.** Every lit object shows a number or a next step. Polish never replaces
   readable progress (the Sims Mobile lesson, REFERENCES).
8. **Cheap to run.** Native-driver animation only (Reanimated is out since the iOS 26 crash), one
   ambient loop visible at a time, loops pause off-screen and in the background, Reduce Motion and
   Reduce Transparency honoured, designed opaque fallbacks for Android blur, payload under the ratchet.
9. **Ratchets only go down.** Every stage lowers ceilings in the same commit that earns it (SYSTEM 6).
10. **No game logic, save format or money path changes.** This is a presentation program. Anything
    that needs one goes to the owner first.

## 4. The stages

Run them in order. Each stage is one branch and one PR, merged before the next starts, so a
regression points at one change. Effort: S under a day, M a few days, L about a week of Claude Code
sessions.

### Stage 0: Truth before polish (S, no art)
Fix what would be wrong to animate, and the free wins.
- HUD cash truncates to "$9...." on every late-game shot (S1 U1).
- Home shows three money figures that can disagree in sign (recap +$10,419 cash, forecast +$9,320/wk,
  net worth falling). Label them or reconcile them before any of them count up (S1 finding 7).
- `SicknessModal` missing from `INTERRUPTION_PRIORITY`; `WeddingPopup` calls `Math.random()` in
  render; the PERFECTIONIST ribbon on a zero-happiness death (S2 flags; confirm each in source).
- Quick wins from S3: Stocks rows to Apple colours, Statistics and Bank Pro numbers white, flat
  Crypto and Politics CTAs, Bank's ad bonus as a plain row, CashChip neutral.
- Delete `assets/images/Games/` and the other unreferenced folders; re-encode oversized masters
  (ASSETS 6).
- Gate: all suites green, payload down, no visual regressions in the touched screens.

### Stage 1: Foundation tokens (M)
- New `lib/config/depth.ts` (elevation e0 to e4 and inset, glow, scrim, glass, light) and
  `lib/config/motion.ts` (durations incl. the 400 ms reveal, easings, the cue map, the Next Week
  sequence), re-exported from `theme.ts` (SYSTEM 3.1 to 3.8).
- Accent split: `brand` for icons and glows, `brandText` for text, `fill` for the one primary button;
  failing text colours replaced (SYSTEM 3.2, 1.6). Type ladder frozen at 13 steps, weight 800/900
  retired, `textCaps` for font scaling (SYSTEM 3.5).
- `hooks/useAmbientActive.ts` and the loop sweep: 22 of 24 looping animations never pause today.
- Twelve new ratchet metrics at today's counts (SYSTEM 6.2).

### Stage 2: Chrome primitives (M)
- `DepthCard`, `Sheet`, `Button`, `NumberHero`, `SceneHeader` (SYSTEM 4.2). Re-point the shared
  helpers (`glassmorphismStyles`, `Card`, `BaseModal`) at the new tokens so most screens move at once.
- HUD down to two quiet rows, about 112 pt (S1 top 5 #3). This one has no art dependency and can ship
  early.
- Migrate the raw `<Modal>`s (81) to `Sheet` in batches, lowering the ratchet each time.

### Stage 3: The studio-night bake pipeline (M, art)
- Move the proof rig into `art/studio-night/` as one shared rig file for Three.js (and Blender later).
- Re-bake every scene, home and game-assets render; add glow masks (`<id>.mask.webp`); QA script that
  checks size, alpha, saturation and mask registration (ASSETS 4).
- New Three.js hero objects that `models.mjs` can build: wallet card slab, coins, gem, pill, phone,
  diploma and books, the house-exterior kit with window glow, gem piles (ASSETS 5).
- Calibrate the rig against references before mass-baking; it is the 70%.

### Stage 4: World primitives and the cue map (M)
- `HeroStage` (lit asset + ambient glow + scroll parallax + Reduce Motion fallback), `GlowMask`
  (tint or light a region from its mask), `Glow`, `MilestoneSheet` (three tones: celebrate, solemn,
  decision), `AcquireSheet` (the ownership moment), `AppScaffold` / `AppStage` (SYSTEM 4.1, S3).
- `cue(event)` drives motion, haptic and sound together; the dead `money` sound gets callers
  (SYSTEM 3.7).

### Stage 5: Home and the Next Week moment (L)
- Home life stage: the night-baked scene chosen by housing state (the unused `HomeScene` logic), with
  partner, pet and wealth overlays, the avatar on a plinth, net worth as `NumberHero`, the lead card
  overlapping the stage as the one e2 element, then one urgency-ranked list. Remove the prestige
  gradient loops and the stacked bands (S1 top 5 #1).
- The Next Week reaction exactly as SYSTEM 3.8 (S1 top 5 #2).
- Event and life-moment sheets: one `Sheet`, effects inline with each choice, and pressing a choice
  lights the HUD rings it will touch (S1 top 5 #5).

### Stage 6: The tabs (L)
- Work: the held job's workplace scene with weekly pay as hero; lists shrink with progress (S2).
- Life: Family as a third segment with the family portrait stage, shared with the heir, wedding and
  birth moments; Market with a possessions shelf and the housing ladder using Home's scenes (S2).
- Profile: achievements with locked art as silhouettes (no new art), statistics with white numbers.
- Settings as an iOS grouped list; Danger Zone quiet (S2).

### Stage 7: The apps (L, in waves)
- One identity rule: system apps use the global accent, their hue lives only in the icon, the hero glow
  and the active segment icon (`APP_IDENTITY` table); branded apps (Spark, Pulse, DeepMail, YouVideo,
  Streaming, Dark Web) may fill their one primary with their brand hue. Retire the local "Recipe B"
  hero in 14 apps (S3 top 5 #2).
- Wave A, money: Bank and Bank Pro as a Wallet deck, Stocks, Crypto.
- Wave B, ownership: Real Estate house kit, Garage turntable, Luxury cabinet, Pets stage.
- Wave C, life: Education, Spark, Contacts, Pulse, Hustle HQ (the five unshipped interiors), Travel.
- Wave D, the rest, and the launcher as a real home screen (4 columns, icons on the canvas, one icon
  template, a phone or laptop stage that lights when a computer is bought) (S3 top 5 #5).

### Stage 8: The big moments (M)
- `MilestoneSheet` for birth, wedding, new home, promotion and achievement unlock (art lights up from
  silhouette) inside the interruption queue with a `LIFE_MILESTONE` slot (S2 top 5 #1).
- Death, heir and next life as one lit sequence: the home dims to one light, the family stands on the
  plinth, the heir steps forward and lights up, the stage crossfades to the heir's home as the
  generation counts up. Prestige uses the same handover. The share card shows the face and the place
  (S2 top 5 #2).

### Stage 9: Onboarding and the store (M, art)
- One lit hero object per scenario and perk; choosing a Mindset relights the player's own avatar;
  delete the cartoon icon family and its fallbacks (S1 top 5 #4).
- Store, paywall and Legacy Pass in the game's object language: gem piles, perk objects, numbers as
  heroes, the Legacy Pass as a road of reward objects. Money paths untouched (S2 top 5 #5).
- Generated art batch (pets, cars, luxury, destinations) re-made to the art bible.

### Stage 10: Sweeps and acceptance (M)
- Literal sweeps (hex, rgba, radii, font sizes, durations) down to the SYSTEM 6.2 goals.
- A fresh full-app capture compared screen by screen with `evidence/concept-*` and the audit targets.
- Device pass on TestFlight: an iPhone SE-size phone, a mid-range Android, Reduce Motion, Reduce
  Transparency, large text, battery over a 20-minute session.

## 5. Gates for every stage

- CLAUDE.md rules hold (Hard Rule #7, one accent, `scale()`/`fontScale()`, logger, no `as any`).
- `npm run preflight` gates, both type-checks and the full suite green; the full suite also passes
  in-band without `--forceExit` (that is how the coverage job runs).
- Ratchets lowered to the new measured counts in the same commit.
- A before/after screenshot set for every changed screen, at 375x667 and 393x852.
- Image payload measured against the payload ratchet (`ASSET_BUDGET_MB`, 24 MB since Stage 9); per-asset budgets from ASSETS 4.6. Studio-night art is held per file to its size class and as a family to the planned ceiling in `scripts/lib/studioNightBudget.js` (1,800 KB, sized from the Stage 8-9 art plan); a stage that adds art the plan did not foresee adds it to that table.
- Reduce Motion: every new animation has an instant path. No loop runs off-screen.

## 6. Decisions only the owner can make

Collected from the audits. Each has a recommended default so work can start; change any of them.

| # | Decision | Recommended default | Where |
|---|---|---|---|
| 1 | Greenlight the direction from the concept board | Yes, start with Stages 0 to 2 | `evidence/concept-*` |
| 2 | Identity hue table and the branded-app exception | As proposed in S3 1.1 | S3 §8 |
| 3 | Real Estate art: Three.js house kit or generated dusk photos | House kit (coherent with Home, lights up when owned) | S3 §8 |
| 4 | Death tone: "the home dims to one light" | Yes | S2 |
| 5 | Revive offers below the ending on the death screen | Yes, below | S2 |
| 6 | Premium CTAs: gold fill or the one brand colour | Brand colour; gold only on the crest | S2 |
| 7 | Family as a third Life segment | Yes | S2 |
| 8 | Hide jobs the player has outgrown | Behind one "Switch careers" disclosure | S2 |
| 9 | Settings in the HUD or only in Profile and the main menu | Keep in the HUD row 2 | S1 |
| 10 | The homeless start scene (every Quick Play starts homeless) | A street-lamp scene that reads hopeful, not bleak | S1 |
| 11 | Dark Web as a one-hue terminal | Yes | S3 §8 |
| 12 | App unlock animation memory | Device-preference key outside the save | S3 §8 |
| 13 | Blender on your own machine for the hero renders | Optional; Three.js first, Blender for pets/cars if generated art falls short | ASSETS 3 |

## 7. What this program will not do

- No live 3D, WebGL or new native 3D module in the app.
- No Reanimated (removed after the iOS 26 crash) and no `expo-glass-effect` until a new binary is
  planned; glass is opaque-ish fills with a flagged iOS blur spike at most.
- No save-format, game-logic, economy or purchase changes.
- No confetti, streak fires or infinite celebration loops. Moments are 400 to 700 ms and then still.

Next: decide item 1 in §6, then run Stage 0 from `PROMPTS.md`.

### Concept board notes
- The concept frames use made-up copy: "DeepLife Bank", "Northwind Labs", the heir "Maya, 34", the ribbon "The Long Game", and the $712 payday. None of it comes from the simulation.
- The fresh-life Home shows the shared room, because there is no bake of the homeless street scene yet (S1 owner decision).
- In these frames, settings stays as a button in HUD row 2 (S1 owner decision).
- The glow on the window and laptop is faint against cream walls. Stage 3 should calibrate the glow colour per room.
- The room bake is still the simple first version. The premium look depends on the ASSETS §3 calibration pass.

### Capture of today's build
`capture/` holds 36 contact sheets and an INDEX of 472 screenshots (393x852 plus an iPhone SE subset). The full PNGs live outside the repo. Coverage gaps are listed in INDEX.md: Life Moment, the Spark chat screen, and the rare states (sickness, jail, wedding, promotion). Two findings belong in Stage 0:
- **Profile achievement chips** render as full-height pills (`profile__achievements-card__late-scroll1`). Verify this on a device, since it may be a web flex artifact.
- **Achievement count disagrees:** the card says 0/42 and the Profile header says 0/159. One of the two counts is wrong.
