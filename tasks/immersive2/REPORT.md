# Immersive 2: interactive, immersive, 3D and rich (final report)

Owner ask, 13 December 2026: "gör allt mer interaktivt, immersive, 3d och rich". Four read-only audits (`IM1` to `IM4`) produced a five-stage plan (`PLAN.md`). The owner chose all stages in order, a weekly history field, a raised art ceiling, and quiet routine taps.

| Stage | PR | What it did |
|---|---|---|
| A, touch and truth | #309 | One cue map, quiet taps, refusals you can feel, physical sliders, a press state on every pressable, the Spark drag on the native driver |
| B, a home that is your life | #310 | Your household and car on the plinth, a weekly light that marks change, tappable scene parts, state-true stages, a season strip |
| C, moments for every life step | #311 | Milestone sheets, family steps, ownership, exits, arrest and release, retirement, app zoom and tab fade |
| D, objects everywhere | #312 | New badge-free bakes, a creator desk, date places, 31 event objects with a mood test, emoji removed, unlit empty states |
| E, the game remembers | this PR | v61 history, TrendChart, waterfalls, career ladder, credentials, life ribbon, travel map, bank ledger |

Every stage got its own independent jury, a full suite run (between 14,689 and 15,286 tests, 0 failures each time) and green CI before it was merged.

**New guards:**
- `hapticsThroughCue` (0)
- `pressFeedbackGuard` (16 exemptions)
- the event mood test
- no emoji in notification titles
- mask bounds kept in step with the art
- the history size budget

**Art:** studio-night art went from 1,550 KB to 1,958 KB, inside the about 2,000 KB the owner approved. The payload is still far under 24 MB.

**Lessons recorded in `tasks/lessons.md`:**
- worktree symlinks are not ignored by `node_modules/`;
- a 44 pt target floor must never steal a neighbour's area;
- a second root-level Suspense can hang React 19's `act()`;
- fold a duplicate announcement only after the replacement has shown.

**Check on a device:**
- the Spark gesture-handler drag on iOS 26;
- the app zoom;
- the tab fade;
- the `app/_layout.tsx` moment mounts.

Bump the version past 2.21.0 before the next TestFlight build.
