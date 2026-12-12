# Stage 7 wave D report: the launcher and the remaining apps

12 December 2026. Branch `claude/immersive-stage-7d`. Spec: `audit/S3.md` L1, L2, A3, B4, B5, B6, B8, B9.
Presentation only: no change to game logic, charges, gating, save format or `lib/`. This closes Stage 7.

## What changed

- **Launcher as a home screen.**
  - Icons stand straight on the canvas, with no cards: 4 columns, 60 pt squircles and 12 pt one-line labels.
  - The header is a small stage: the phone, or on the computer host a laptop on a desk. The first time Apps opens after the computer is bought, the laptop's screen lights over 400 ms.
  - Locked apps are dimmed with a small padlock and no "Chapter N" pill. They fold into one row: "N more apps unlock as you play".
  - An app that unlocks while you play "installs" the iOS way: a ring fills, then the icon goes to full colour.
  - All of this is session memory per life (`lineageId:generationNumber`), never the save.
- **Locked-app sheet.** It is now a bottom `Sheet`: the icon on its identity glow, then the routes as cards. The closest route sits raised with a progress bar and a "Show me" that opens Home or Work. "Got it" is a secondary button.
- **App icons.**
  - One script (`scripts/generate-app-icons.mjs`) builds all 19 from one template: a single-hue diagonal gradient, a white Lucide glyph and a 1 px highlight.
  - System apps take their `APP_IDENTITY` hue; branded apps keep their brand colour.
  - YouVideo is now red and Streaming purple (they were swapped).
  - DeepMail has a real icon, and the dead `paw` alias is gone.
  - Total icon size went from 71 KB to 34 KB.
- **DeepMail.**
  - The empty state shows the phone object above the copy.
  - Payslip amounts are right-aligned and white.
  - If you fall for a scam, the `failure` cue plays and the mail shows struck through with a "Scam" chip. A reported scam reads "Reported".
- **Statistics.**
  - Numbers are white; category colour stays on glyphs only.
  - The net-worth chart is real, built from the history, and its caption gives the span it covers.
  - Long values wrap onto two lines.
- **Dark Web.**
  - The terminal uses one phosphor green. Red is only for risk, amber only for the heat band. The phosphor glow is low.
  - One blinking cursor sits on the prompt, gated by `useAmbientActive`.
  - A buy prints its transfer as typed lines.
  - A raid flickers the terminal once and plays the `failure` cue the next time it opens.
  - The stage sits on the terminal's near-black in either theme.
- **Political Office.**
  - The stage is your workplace: the briefcase as a citizen, the desk with its lamp lit once you hold office. The caption is approval plus its band word.
  - Run is a flat primary button.
  - Election night: a win opens a `MilestoneSheet`; a loss opens a solemn sheet with the `failure` cue.
- **YouVideo.**
  - The channel banner shows your avatar and subscribers.
  - The Videos tab lists videos as thumbnail rows.
  - Topics are one row where you pick one.
  - Upload is the one red primary.
  - An upload runs a bar along the thumbnail first.
  - A viral video gets a `MilestoneSheet`.
- **Streaming.**
  - The channel preview is the stage.
  - Going live flips the badge to a red LIVE pill with one pulse and a glow breath, and the viewer count counts up.
  - Revenue is white.
  - The summary is a `Sheet`.

## Measurements

- Full suite in-band: 1,257 suites, 13,905 passed, 33 skipped, exit 0. After the review fixes, the Statistics, Launcher and Dark Web suites pass (91 tests).
- Both type-checks are clean. All 7 gates pass. lint:errors was re-run alone after it ran out of memory alongside the tests.
- Ratchets lowered:

  | Ratchet | Before | After |
  |---|---|---|
  | heavyWeights | 564 | 562 |
  | hexLiterals | 1064 | 1056 |
  | rgbaLiterals | 1064 | 1024 |
  | rawModals | 54 | 52 |
  | rawTouchables | 539 | 528 |
  | rawShadowColor | 53 | 52 |
  | rawElevation | 49 | 48 |
  | durationLiterals | 134 | 132 |
  | rawBorderRadius | 200 | 196 |
  | heavyLiteralWeights | 153 | 152 |

- Independent review: 0 blockers and 4 should-fix items, all fixed:
  - the install ring now keys on the life;
  - the raid flicker plays on the next open;
  - the Dark Web stage has terminal contrast in light mode;
  - the chart caption is honest.
- Evidence: `evidence/stage-7d/` (375x667, before | after).

## Left for later

- Art the budget could not take: a letter tray for DeepMail, a lectern and chamber scenes for Politics, a video-specific viral prop.
- Politics tells a loss apart from a win by matching the loss message, which a test pins. A structured `runForOffice` outcome would be better, but that is a logic change.
- `scripts/generate-luxury-icon.mjs` still exists, because a test requires it. Re-running it would overwrite the new luxury icon.
- The YouVideo recap can be lost if you leave the Record tab while the upload bar runs. The video itself is still saved.

## Owner

1. Streaming "Go live": global blue (pinned by two tests today) or Twitch purple, which the branded rule allows.
2. The launcher's laptop moment and install rings are session memory, so the laptop lights once after every relaunch. Should they be a device preference instead?
3. Dark Web identity burn stays red, as a destructive reset.
4. Should "play 120 weeks" get a "Show me" pointing at Next Week?
