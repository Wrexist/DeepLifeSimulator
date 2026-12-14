# Immersive 2 Stage D report: objects everywhere

Branch `claude/immersive2-d`, on top of main (Stages A, B and C merged). Presentation only, apart from the approved studio-night ceiling raise.

## What changed
- **New original bakes, all badge-free:** bicycle, guitar, a suit on a valet, passport and gym bag.
  - Market rows show them dark until you own them, lit once they are yours.
  - The AcquireSheet shows each item's own object.
- **A creator desk for YouVideo and Streaming.** The camera, mic, light, backdrop and screen each light as you buy that gear.
- **The cafe and lounge** (already baked) ship as date places. Spark shows the place a date went; Contacts shows where you met. Only places the game actually knows are shown (class to university, gym to gym), never invented.
- **Events use 31 shipped objects instead of 10.**
  - The phone went from 115 templates to 37.
  - No loss, crime, scandal or death event shows a celebratory object (guarded by a mood test over every template).
- **Emoji are gone** from:
  - ambition, challenge and live-event crests (now objects);
  - the pet shop, elder, luxury and heirloom rows (now icons);
  - 46 notification titles (now guarded, ternaries included).
- **Empty states are unlit stages** picked from their own copy, except where the screen already draws its own object (Mail).
- **Art:** studio-night is at 1,946 KB. The ceiling went from 1,800 to 1,950 KB (owner approved about 2,000).

## Proof
- Full suite before the jury fixes: 1,377 suites, **15,158 passed, 0 failed**.
- Jury: 0 P0, 1 P1 (two objects on Mail's empty state) and 5 P2, all fixed with tests. Eleven further mood mismatches were found and fixed during the template scan.
- After the fixes:
  - type-check, type-check:tests, ui:ratchet and lint:ratchet (565) all exit 0.
  - events, mail, social, spark, contacts, stage, moments, tooling, components and render suites green.

## Owner items
- `distant_relative_inheritance` shows a gift box. A relative died, but the event is about what you receive. Change it if you prefer something more muted.
- The gym membership is a gym bag with a lit fob.
- The crime ambition is the duffel bag.
- Empty-state actions are secondary buttons, so a screen never gets two primaries.
