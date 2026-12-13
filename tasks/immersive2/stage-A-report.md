# Immersive 2 Stage A report: touch and truth

Branch `claude/immersive2-a`, from main `809c8733`. Presentation only: no game logic, save format, economy or purchase changes.

## What changed
- **One cue map.** Every haptic and sound goes through `cue()`. Direct calls went from about 300 to 0, and the new `hapticsThroughCue` guard pins them at 0.
- **Quiet routine taps** (owner decision). Next Week is silent on press and lands with one beat. Tabs, segments and routine buttons are silent.
- **Refusals you can feel.**
  - The control you pressed shakes once.
  - The ring of the lacking vital flashes once.
  - One refusal gives one cue, even when two paths signal it.
  - The low-vital warning fires once each time a vital crosses into critical.
- **Event choices** tick on press and play their outcome when it commits. A refused or stale choice plays nothing.
- **Physical controls.**
  - The Bank slider no longer steals vertical scrolls.
  - Sliders have detents, and the thumb grows while held.
  - Steppers repeat while held.
  - 116 silent Pressables now dim while held; the guard pins the exemptions at 16.
- **Spark** drags on the native driver (gesture handler, with a PanResponder fallback). It ticks at the like/pass line, and touching a flying card no longer cancels the swipe.
- **Pets** hop when tapped and react to care. A pet in trouble no longer looks happy.
- **Text that read false:** Bank account numbers no longer truncate. Statistics shows "People met" and "None yet".
- **Jail weeks** now land with the same beat as Next Week.

## Proof
- Full suite in-band before the jury fixes: 1,345 suites, **14,689 passed, 0 failed** (33 skipped are `RUN_*` soaks).
- Jury: 0 P0, 1 P1, 6 P2. All seven confirmed and fixed with tests. After the fixes:
  - type-check, type-check:tests, ui:ratchet and lint:ratchet (565) all exit 0.
  - 13 affected folders green: 3,210 tests.
- Ratchets: `jsDrivenAnimations` went from 9 to 6. New guards: `hapticsThroughCue` (0) and `pressFeedbackGuard` (16).

## Check on a device
1. The Spark drag is the first production use of react-native-gesture-handler. Test it on an iOS 26 TestFlight build.
2. A refusal shakes the control whose press raised it. Confirm in play that it is the right one.
3. The sounds that are now gone: the routine-tap click and the info-toast chime. Say if any should come back.
4. A pet in trouble gets a dark scrim at 0.55. Say if that reads well.
