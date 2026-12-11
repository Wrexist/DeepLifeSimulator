# Stage 5 report: Home and the Next Week moment

Branch `claude/immersive-stage-5`, 11 Dec 2026. Spec: `audit/S1.md` (H1-H4, N1-N6, top 5 #1, #2, #5) and `audit/SYSTEM.md` §3.8. Presentation only: the independent review found no game, save, economy or GameState change.

## What changed

| # | Area | Result |
|---|---|---|
| 1 | Home stage (zone 1) | `components/home/HomeStage.tsx`. A night-baked scene is picked by an extended `resolveHomeScene`: street for homeless, room for shared room / bedsit / studio, living room for a rented apartment, and the house exteriors from studio up to penthouse and mansion. Owned homes are matched by catalogue id, with a price fallback. Lights come from state: the window is on when housed and not in arrears, the desk when there is a job or study, the lamp when there is a close bond. Every light is also in the accessibility label, so no state is colour-only. The avatar stands on the plinth (tap opens Details). Net worth is a `NumberHero` with last week's cash change (tap opens the breakdown). Equipped Legacy Pass frame and theme show on the avatar. The old unused `HomeScene` is deleted. |
| 2 | Home feed (zones 2-3) | The lead (lethal tip > prestige > tip > goals, now the pure `pickHomeLead`) is the one `DepthCard e2`, overlapping the stage, with an object thumb. Below it the "Now" rows are ranked by `rankHomeRows`: arrears, decisions, your week, next goal, ambition, elder. Everything else sits behind one "More". Removed: the identity strip, the Profile card, "Show details" and "Show more", both section bands, `PrestigeButton` (gradient and three loops) and the preview card on Home. The Details and Net Worth sheets live on through `IdentityCard variant="sheets"`. |
| 3 | Decisions | On Home, the "Decisions" row opens the inbox (`requestOpenEventInbox` → tab layout) and the floating pill hides. Off Home the pill stays. |
| 4 | Next Week | A 2 pt sweep around the button replaces the spinner loop. `weekReaction` picks one light: arrears → window cold, payday → desk, rent cleared → window, a bond reaching close → lamp. Home pulses that light once, or breathes once when the scene has no such light. The rings ease over 400 ms; cash counts up on a change of 1% or more. The land haptic fires at 400 ms. The `week` sound moved from commit to land in `GameAudioBridge`, so it plays once, at land. On Home the toast stays quiet, but the payday cue still fires and a screen reader still hears the week. |
| 5 | Event and life-moment sheets | Bottom `Sheet` with a category object on a card stage (`eventStageArt`). The type is a kicker in its semantic colour. Each choice is a full-width row with its own effect chips; the separate "Choice effects" block is gone, using the same money and stat helpers, so the numbers are identical. Pressing in on a choice lights the HUD rings it will touch (`ringPreview`). The preview clears on release, choose, the next event and unmount. A life moment shows the person it names on the plinth, and its own title ("Alex asks a favour") instead of "Life Moment". |
| 6 | Art | 35 studio-night files registered in `studioNightArt` (~410 KB): Home's scene tiers, the plinth, the lead objects and the event objects. Payload 18.85 → 19.2 MB of 30. |

## Review fixes (independent reviewer: 1 blocker, 5 should-fix, 10 nits)

- **B1, blocker.** On Home, a homeless player at 0 health or happiness lost the "$45 room" sentence (the PLAY-1 fix for the week-15 death), because the lead card replaced the banner and printed only the countdown. The lead now has the same words as the banner, and the line is never clipped. There is a Home-level test for "$45/wk".
- **S1.** With the toast hidden, VoiceOver and TalkBack users heard nothing on Home. The week summary is now announced on both platforms.
- **S2.** The compact recap said "Last week" but showed the forward drift. It now reads "+$30 cash · each week -5 happiness, -3 health", through `formatMoney`.
- **S3.** Equipped Legacy Pass cosmetics had disappeared from Home. They are back on the stage avatar.
- **S4.** The tab-layout wiring (pill hidden on Home, row opens the inbox) now has a test, which fails without the wiring.
- **S5.** The prestige-gate test now checks the decision Home makes (`pickHomeLead`), not just the card it would draw.
- **Nits fixed:**
  - The breath animation stops on unmount, and an off-screen stage ignores the pulse.
  - Android back in a Details panel steps back.
  - The net-worth test asserts visible text.
  - A stale test name is renamed.
- **Found in screenshots:**
  - The caption sat on the scene's buildings and the identity line broke across them. It now sits in `HeroStage`'s in-flow header slot, above the art.
  - The gold-tinted prestige gem looked like a yellow pebble. Lit parts now keep their own light colour; the gold is the ring.
- **Integration:** `home.tsx` and `HomeStage` both wrote the "stage on screen" flag. HomeStage is now its one owner.

## Evidence

`tasks/immersive/evidence/stage-5/`: `before-393.jpg`, `before-375.jpg`, `after-393.jpg`, `after-375.jpg`, `event-393.jpg`. Each shows Home in a fresh life (scrolled) and after one week, plus a late $13.7M life before and after a week. Captured from a web export (no native blur, haptics or sound), so motion can't be judged from stills. On SE the event shot tapped through to Apps, so it is 393 only.

## Verification

- Full jest suite, in-band, no `--forceExit`: 1,216 suites passed and 18 skipped; 13,411 tests passed.
- After the review fixes, the affected directories were re-run (home, render, hud, components, tooling, feedback, startup, utils, events): all pass.
- All 9 gates pass: check:routes, lint:errors, lint:ratchet (642/642), ui:ratchet, check:content, check:liveops, audit:save, type-check, type-check:tests.
- Ratchets lowered (none raised):

  | Ratchet | Before | After |
  |---|---|---|
  | gradientElements | 95 | 93 |
  | heavyWeights | 627 | 618 |
  | hexLiterals | 1153 | 1112 |
  | rgbaLiterals | 1276 | 1237 |
  | alphaSuffixHacks | 68 | 65 |
  | rawTouchables | 613 | 603 |
  | rawShadowColor | 56 | 55 |
  | rawElevation | 53 | 51 |
  | durationLiterals | 142 | 135 |
  | halfStepFontScale | 117 | 116 |
  | rawBorderRadius | 218 | 213 |
  | heavyLiteralWeights | 169 | 167 |

  durationLiterals measured 134. It is set to 135 because one literal is the Stage 4 ConfettiBurst constant, which was only moved, not removed.

## Owner decisions

1. **Next Week press feedback.** SYSTEM 3.8 says press is silent and feedback comes only at land. The button still gives its old haptic and click on press, plus the land haptic. Keep it, or go silent on press?
2. **Homeless scene** (S1 owner item 2). Every Quick Play life now opens on a dark street with a bench. That is honest, but it is the first screen a player sees.
3. **Life Moment titles** live in a presentation table matched on each template's text, because the data has no title or person field. A test flags any new template without one. Moving titles into the data would be a content change.
4. **Payday loudness** (from Stage 4) still needs a playtest. The desk now also pulses on most paydays.

## Left

- **Art not baked:**
  - the partner pillow and mug, the pet bed and the wealth frame overlays;
  - a crown for prestige (a gem stands in);
  - the kitchenette variant for a rented studio, which uses the room.
- **Not supported by the current components:**
  - The SE stage is 220 pt, not the spec's 150, because `HeroStage` "hero" is a fixed height. On SE the lead card's button sits at the fold.
  - The avatar has no mood (the mouth swap needs an expression prop).
  - The pulse can't dip the stage's own glow (HeroStage has no pool-strength prop).
- **Not visible:**
  - The "cold" window pulse can't be seen, because the window is already off whenever arrears open.
  - A renter's window pulses almost every week (correct by the spec's order).
- **Not done:**
  - The H3 Details redesign (StatStrip plus KeyValueRows); the sheet carries the old content.
  - The `glow.critical` pulse on a lethal lead.
  - `PrestigePreviewCard` moving to Profile (Stage 6).
  - Deleting the now-unused IdentityCard strip mode.
- **Not checked on a device:** the sweep's corner rendering and the avatar's position on the event-sheet plinth.
