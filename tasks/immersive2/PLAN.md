# Immersive 2: interactive, immersive, 3D and rich - plan

Owner ask (13 Dec 2026): "gör allt mer interaktivt, immersive, 3d och rich". This follows Immersive Stages 0-10 and Swarm 3, and keeps their rules: the world carries the light, chrome stays quiet, light means state, no decorative glow or pulse, one accent, Reduce Motion safe, native-driver only.

Evidence: four read-only audits in this folder.
- `IM1-interaction.md`: touch, gestures, haptics.
- `IM2-world.md`: 3D coverage and the art budget.
- `IM3-moments.md`: how the world reacts.
- `IM4-richness.md`: thin screens, charts, real-app DNA.

All are based on the 466-shot capture of main at `809c8733`.

## What the audits agree on

1. **Home is you, alone.** The stage never shows a partner, children, a car or a pet, even when the art exists (IM2 W3, IM3 #8). Owning a house turns off the job and bond lights (IM2 W2). The weekly light always marks payday, so a raise or a new job never gets its own (IM3 #2).
2. **Big life steps still arrive as toasts.** Graduation, hired, first $1M, engaged, moving in, expecting, IPO, company sale, arrest, release, retirement and market purchases are banners, toasts or `gameAlert`s. With 3 or more messages in a week, a degree can collapse into "+N more" (IM3).
3. **You tap flat buttons; the world does not answer.**
   - Home's lit window, screen and lamp cannot be tapped (IM1-01).
   - Two of the cue map's events, `refuse` (the shake) and `warning`, are never fired (IM1, IM3).
   - Event choices give no haptic.
   - Next Week buzzes three times and plays sound twice (IM1-04).
   - The Bank slider steals vertical scrolls, which is a bug (IM1-05).
4. **Objects are missing where they matter most.**
   - Events only use 10 objects, while 20 shipped objects sit unused (IM2 W1).
   - Emoji stand in for objects in 7 places (IM2 W6).
   - A critical pet still grins (IM2 W7, IM4).
   - Work looks the same at level 1 and level 6.
5. **The game has no memory.** There is no history of vitals, bonds, revenue or prices. Two charts are decorative, and the breakdown sheets are row lists with an essay (IM4).

## Stages (one branch and one PR each, merged before the next)

### Stage A: Touch and truth (S-M, 0 KB)
- Bugs:
  - The Bank slider direction check (IM1-05).
  - A number that truncates on the Bank account page (IM4-07).
- Next Week gets one press beat and one land beat (IM1-04). Routine taps become silent.
- Event choices get a select haptic and an outcome cue (IM1-08).
- `refuse`: the button shakes and the empty HUD ring flashes. `warning`: the low-vital cue (IM1-02).
- Every haptic goes through `cue()`, with a ratchet so direct calls only go down (IM1-03).
- Sliders get detents and a thumb that grows while held; −/+ repeat when held (IM1-06).
- The pet reacts to taps and care, with no stat change (IM1-10).
- A press state on the 131 pressables that have none.
- The Spark swipe drag moves to the native driver (IM1, rule break).
- Statistics "Relationships 0" relabelled to what it counts ("People met").

### Stage B: A home that is your life (M, about 15 KB)
- The household on the plinth: partner, children, car (IM2 W3, IM3 #8).
- House exteriors re-baked with job and bond lights (IM2 W2).
- The weekly light marks what changed; routine payday stays quiet (IM3 #2).
- Home's net worth and gems count up (IM3 #5).
- Stage hotspots: tap the lit window, screen or lamp. Hit boxes come from the mask bounds, and screen readers get matching actions (IM1-01).
- State-true stages: the pet's state, the Work level, Crypto racks, and distinct rental rooms (IM2 W7).
- Season as a static ground strip, if approved.

### Stage C: Moments for every life step (M-L, 0 KB)
- A milestone watcher turns the tick's milestones into MilestoneSheets, at most one per week, ranked: graduation, hired, first $1M, ambition, chapter (IM3 #1).
- Family steps as moments: engaged, moving in, expecting, going steady (IM3 #3).
- AcquireSheet for Market items and the passport (IM3 #4).
- Business exits: IPO, acquisition and sale (IM3 #6). Arrest (solemn) and release (IM3 #7). Retirement.
- Apps zoom open from their icon; tabs fade (IM3 #9).

### Stage D: Objects everywhere (M, about 85-190 KB)
- Events mapped to the 20 unused shipped objects (IM2 W1).
- Emoji replaced by objects in ambitions, challenges, live events, the pet shop, elder activities, luxury medals and heirlooms (IM2 W6).
- Possessions as real objects: bike, guitar, suit, passport, gym (IM2 W4).
- A creator desk whose gear lights as you buy it, for YouVideo and Streaming (IM2 W5, IM4-03).
- Empty states as unlit stages from existing bakes (IM4-15).
- The cafe and lounge bakes (already QA-passed) shipped as date places (IM2 W9).

### Stage E: Rich screens and memory (M-L)
- The breakdown sheets as waterfall charts, with a "why it moved" line on every vital (IM4-01).
- One shared `TrendChart`, drawn only with 2 or more real points. Scrub on the Crypto and net-worth charts (IM4-04, IM1-07).
- A career ladder and history ribbon on Work (IM4-06). Education credentials as objects, with a progress ring (IM4-10).
- The life ribbon as the body of the Profile tab (IM4-08).
- The Travel map, a stamp book and a boarding pass (IM4-02).
- Bank transactions built from the payslips and statements in mail (IM4-07).
- With approval: a weekly `history` save field, 52-week ring buffers of net worth, cash, vitals, bonds, prices and revenue, about 20 KB per save (STATE_VERSION 61).

## Budget

Studio-night art is at 1,550 of 1,800 KB, and the full payload is at 12.8 of 24 MB.
- Stages A-C need about 15 KB.
- Stage D's core needs about 85 KB; with the creator desk and the date places, about 190 KB.
- Everything beyond that (office tiers, room variants, seasonal strips, more turntables) needs a raise to about 2,000 KB.

## Owner decisions (defaults in brackets)
1. Order of the stages. [A, B, C, D, E]
2. The weekly `history` save field. [yes, in Stage E]
3. Raise the studio-night ceiling to about 2,000 KB. [no; stay inside 1,800 KB]
4. Routine taps silent, and one haptic per week at the land. [yes]
5. One tick moment per week, ranked. [yes]
6. Season on Home. [yes, static]
7. Regenerate the travel, luxury, media and pet art as transparent cutouts that meet the art rules. [later, a separate art pass]
8. Re-encode the achievement art from 384 to 288 px, saving about 4 MB. [yes]
9. Gyro parallax (`expo-sensors`, a new native module). [no]
10. Car turntable art. [no, about 1.75 MB]
11. Crime tone: solemn arrest. [yes]

## Owner answers (13 Dec 2026, 20:5x)
- Order: **all stages A to E in order**, one PR per stage, no questions between stages. PRs are stacked (each branch starts from the previous stage); merging stays the owner's call.
- History save field: **yes, in Stage E** (v61).
- Studio-night ceiling: **raise to about 2,000 KB** (in the stage that spends it).
- Haptics and sound: **routine taps silent, one beat at the week's land**.
- Defaults kept for the rest: one tick moment per week (ranked), static season on Home, solemn arrest, achievement re-encode to 288 px, no gyro, no car turntable, the cutout art regeneration later.
