# Immersive 2 Stage B report: a home that is your life

Branch `claude/immersive2-b`, stacked on Stage A (`claude/immersive2-a`, PR #309). Presentation only: no game logic, save format, economy or purchase changes.

## What changed
- **Household on the plinth.** Your partner (spouse first) and up to two children stand behind you, with faces inherited from you both. Your car or motorcycle stands beside the plinth, as a new badge-free bake. The scene label says who is there.
- **The weekly light marks what changed.** A crisis, a pay change (first pay, new job, raise), a new home or a new bond lights its part of the scene. Routine payday and rent are quiet. Changes made between weeks still count, through the last landed state.
- **Count-ups.** Net worth counts up when a week moves it by 1% or more. Gems count up on a gain of 5 or more. A tap lands the count, and Reduce Motion snaps.
- **Tap the scene.** The window opens housing (or Real Estate when you own your home and a computer). The screen opens Work, or Education for a student. The lamp opens Family. Hit boxes come from the baked masks, and screen readers get one action per part. A lit part brightens while held; the tap itself is silent.
- **State-true stages.**
  - Houses keep their job and bond lights.
  - The corner office appears from 60% of the career ladder.
  - Crypto racks light by the number of rigs online.
  - The shared room and the bedsit have their own scenes.
  - Home shows a static season strip.
- **Art:** studio-night is at 1,751 KB of 1,800 (+200 KB in this stage). The ceiling was not raised.

## Proof
- Full suite in the worktree (before the jury fixes): 1,356 suites, **14,914 passed, 0 failed**.
- Jury: 0 P0, 1 P1, 5 P2, all fixed.
  - P1: two `node_modules` symlinks from the worktree had been committed. They are untracked now, and `.gitignore` matches a symlink too.
  - P2s: 44 pt hotspots where they cost no neighbour its taps; silent navigation tap; "motorcycle" not "car"; owners without a computer go to housing; the `since` guard checks the generation.
- After the fixes:
  - type-check, type-check:tests, ui:ratchet and lint:ratchet (565) all exit 0.
  - Home, hotspot and render suites green (254 tests).

## Honest limits
- In the small rooms the lamp and the screen sit closer together than 44 pt. Their targets stay smaller there, because a 44 pt box would cover the neighbour's centre and open the wrong part. Both parts can still be reached through the scene's accessibility actions.
- The old `_final` vehicle cutouts look like real brands and are still bundled (about 500 KB), through the template `image` field in `lib/vehicles/vehicles.ts`. No component reads that field. Removing it needs a new supercar for the store frames: an owner item.
