# Immersive 2 Stage C report: moments for every life step

Branch `claude/immersive2-c`, on top of main (Stages A and B merged). Presentation only: no game logic, save format, economy or purchase changes. What each action does or costs is untouched; only how it is announced changed.

## What changed
- **Milestone sheets:** graduation, hired, first $1M, ambition complete and chapter complete each get a lit MilestoneSheet built from shipped objects.
  - At most one per week. The order of priority is first $1M, then graduation, hired, ambition, chapter.
  - Never shown on load, rewind, prestige, an heir or a new life.
  - A sheet folds its own banner only once it has actually shown.
- **Family steps:** engaged, moved in (from Family or Contacts), expecting and going steady become moments that show the two of you on the plinth. Confirms and refusals stay as dialogs.
- **Ownership:**
  - Big Market buys get the AcquireSheet; the computer names the apps it opens.
  - The passport now gives feedback.
  - IPO, acquisition and sale of a company are moments.
  - Each gets one feedback beat, not two.
- **Crime:**
  - A solemn arrest moment before the jail view, from any source, watched app-wide. A tick arrest waits its turn behind an event.
  - A quiet release moment.
  - The jail view can never be hidden without the sheet on screen.
- **Retirement:** retiring and standing down from office are pension moments.
- **Transitions:**
  - Apps zoom open from their icon and close back to it, with the start transform frozen for each phase.
  - Tabs fade. Reduce Motion cuts instantly everywhere.

## Proof
- Full suite before the jury fixes: 1,371 suites, **15,032 passed, 0 failed**.
- Jury: 0 P0, 0 P1, 3 P2 plus one minor note, all fixed with tests.
- After the fixes:
  - type-check, type-check:tests, ui:ratchet and lint:ratchet (565) all exit 0.
  - moments, crime, launcher, market, render and tooling suites green.
  - All 14 startup files green, run one at a time.
- Found on the way: an extra root-level Suspense sibling put React 19's test `act()` into an endless retry loop and ran out of memory. Every moment now shares one Suspense boundary in `app/_layout.tsx`, each with its own ErrorBoundary.

## Check on a device
1. The app zoom on iOS and Android, especially the first frames, while the stats bar hides and returns.
2. Android back while an app opens or closes.
3. The tab fade on Home.
4. `app/_layout.tsx` now mounts LifeMilestones and JailWatcher next to BirthMilestone. Check the TestFlight launch.
