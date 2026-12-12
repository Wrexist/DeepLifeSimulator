# Stage 7 wave C report: Education, Spark, Contacts, Pulse, Hustle, Travel

12 December 2026. Branch `claude/immersive-stage-7c`. Spec: `audit/S3.md` A1, A2, A4, A7, A8, B7.
Presentation only: no change to game logic, charges, gating, save format or `lib/`.

## What changed

- **Education.**
  - Courses are cards, and tapping a card opens the detail sheet. Its one primary is Enroll, which calls the same handler.
  - Each card's cover is a subject object on the slate plinth: a laptop, briefcase, book stack, diploma, grad cap or desk.
  - Enrolled courses show a progress ring with weeks left.
  - Earned degrees form a diploma wall with the seals lit.
  - A big enrolment opens "Enrolled". The charge shown is exactly what the action charges, including scholarship, tuition credit and $0 on a loan.
- **Spark.**
  - The card is a portrait plate: the face, a rose glow, and name and age on a scrim below the face. The face shrinks on short phones so the name never covers it.
  - The bio sits behind a tap-to-expand prompt.
  - The next profile peeks behind at 0.95.
  - Dragging rotates the card at most 8°, and the LIKE/NOPE stamps fade in.
  - Rewind and Boost are plain buttons, and the like is the one primary.
  - The match banner slides the faces in and pulses the flame once, with no loop. A new `match` cue gives a success haptic and sound.
- **Contacts.**
  - The mugs are gone. "Closest to you" puts the three strongest bonds on the plinth, with "N close" from `closeness.ts`.
  - Rows look like iOS Contacts, each with a 28 pt bond ring and its ladder word. Red means only estranged; amber means only overdue.
  - Three segments replace the four tabs. The old Attention tab is now a "Needs attention" section on Personal.
  - On a catch-up the ring sweeps and shows a "+N". Crossing a rung makes the person's glow breathe once.
- **Pulse.**
  - Every author gets a face; the initials discs are gone.
  - About one post in four carries a studio-night picture, seeded by post id.
  - On the Profile tab the player stands on the plinth, with followers as the number.
  - A viral post counts its likes up. The `moneyIn` cue fires only when it pays.
- **Hustle.**
  - The dashboard stage is the HQ interior for the company's industry. It is lit when the company made a profit last week and dark when it lost money. Several companies get a pager; none gets the empty plinth.
  - The fifth interior (factory) is now shipped.
  - Metrics are white.
  - Company tiles show their interior as a thumbnail.
  - A big founding opens "Open for business".
  - The five dialogs use `Sheet` directly.
- **Travel.**
  - Cards follow the Airbnb layout: the art bleeds to the top, then the white price, with a lock and "Passport" when one is needed.
  - My Trip is a boarding pass, with the destination code as the number.
  - A big booking opens "Bon voyage". Every confirm and refusal alert is unchanged.

## Measurements

- Full suite in-band: 1,250 suites, 13,812 passed, 33 skipped, exit 0. After the review fixes, the targeted Contacts, Hustle and Spark suites pass.
- Both type-checks are clean. All 7 gates pass.
- Ratchets lowered:

  | Ratchet | Before | After |
  |---|---|---|
  | gradientElements | 87 | 86 |
  | heavyWeights | 566 | 564 |
  | hexLiterals | 1067 | 1064 |
  | rgbaLiterals | 1087 | 1064 |
  | rawTouchables | 554 | 539 |
  | halfStepFontScale | 109 | 107 |
  | rawBorderRadius | 201 | 200 |
  | lint warnings | 627 | 624 |

- Art: the factory interior was added. The budget is now full (100 files, about 1,066 KB).
- Independent review: 0 blockers and 4 should-fix items. I fixed three:
  - a stale catch-up watch;
  - rings animating on every change;
  - the pager's screen-reader role and its page index.

  The fourth is listed under Owner.
- Screenshots: the Spark name covered the face on a 375 pt phone, so the face now fits the plate.
- Evidence is in `evidence/stage-7c/` (375x667, before | after).

## Left for later

- The graduation MilestoneSheet, which needs the week flow.
- The IPO moment and dimming the HQ during a scandal.
- A revenue sparkline, which has no stored history.
- New art: the subject props (police badge, gavel, stethoscope, flask, scroll), the DeepMail letter tray, the travel souvenirs, and transparent destinations.
- Pulse ambient posts still get ids and avatar URLs from `Date.now()`, `Math.random()` and `ui-avatars` in `lib/social/*`. The pictures are stable per id, but the ids change when the feed regenerates.

## Owner

1. The Contacts "Personal N" badge counts network contacts too, because it carries the old Attention tab's count. The options are to keep it, or to split network items onto the Network tab.
2. Children can stand on the Contacts stage while the caption counts only close non-child bonds ("0 close"). The options are to keep children off the stage, or to label it differently.
3. Real provider names for courses ("State academy"): there is none in the data.
4. Seed Pulse's ambient post ids, which is a `lib/` change.
