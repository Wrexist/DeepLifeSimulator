# Stage 8 wave B report: death, heir, next life, prestige, share cards

12 December 2026. Branch `claude/immersive-stage-8b`. Spec: `audit/S2.md` §6 M1-M4, read through the owner's plain rules (no caps labels, no decorative glow or gradient, left-aligned, plain copy).
Presentation only. Revive, Revival Pack IAP, rewind, store bridge, inheritance, heir transition, prestige, save retry, prices and offer order are unchanged. The independent reviewer compared old and new handlers line by line.

## What changed

- **Death screen.** It is now a full-screen place, not a popup over the HUD.
  - Stage: the life's own home goes dark one light at a time down to the candle. The avatar stands at its final age. One `death` cue fires as the last light goes out (haptic, no sound). Homeless lives get the memorial stone.
  - Below the stage: the name, then "Age · weeks · generation", net worth, and life quality / peak net worth / relationships as rows.
  - "What happened" is the cause and the fair-failure text as short lines (no duplicated subtitle), followed by the ribbon row.
  - The heir picker comes next, then one primary: "Continue as {heir}" or "Start a new life".
  - The revive offers are grouped in one "Keep this life" card with neutral icons and their prices unchanged. Read story and Share are plain buttons.
  - Removed: the cartoon gravestone, the purple mood ramp, the Summary/Legacy tabs and the gradient card.
  - Kept on purpose: the raw Modal, because the store bridge opens the shop from its `onDismiss`.
- **HeirPicker** (`components/heir/HeirPicker.tsx`) is one picker for both death and prestige.
  - The children stand on the wide plinth, and the one you pick steps forward. The facts card shows what they inherit: the paid inheritance plus their savings, the same figure on both screens.
  - It scrolls sideways for large families and always uses dark-surface colours.
  - Nobody picked gives a plain hint, not a disabled button with instructions.
- **GenerationHandover** (`components/moments/GenerationHandover.tsx`). When a generation step or a prestige lands during this session, the new life's home lights and "Generation N" counts up once.
  - It uses session memory per lineage and checks the new life's own record of the one before, so it never fires on a load, a slot switch or a new game.
  - It waits while the death popup, a wedding or the prestige sheet is up, plus `MODAL_HANDOFF_MS`.
- **Prestige** (1,424 → about 650 lines).
  - The crown on the plinth, then the points as the number, then net worth / generation / legacy points as facts.
  - Two plain path cards with the heir picker inline, plain lists of what carries over and what resets, one brand primary, and a confirm step.
  - It closes on a landed prestige, and the handover celebrates it once.
  - Removed: the two infinite loops, the amber CTA and its coloured shadow, the path hues and the confetti.
- **Share cards.** One frame, `ShareCardFrame`, with the face and the place: the obituary shows the home at night with the candle, the living card shows it lit.
  - The private palette, the glow blobs, the indigo button and the 1.5 MB `icon.png` load are gone.

## Review

The independent reviewer found no blockers. Fixed, with tests:

1. HeirPicker was dark-on-dark in light mode.
2. With seven or more children, some figures were off-screen and could not be picked.
3. The death screen showed the inheritance without the child's savings.
4. The handover could present over a prestige sheet that was still saving.
5. The real-transition tests were missing: one now runs `continueAsChild` and both prestige paths through the handover.
6. The share card had no guard around the home-scene lookup.

Before the review I also made the prestige sheet close on success, so a landed prestige no longer stacks two Modals.

## Measurements

- **Full suite in-band before the review fixes:** 14,058 passed, 33 skipped. The only failures were the fix agent's new tests, written ahead of its fixes. After the fixes, the affected suites pass (75 suites, 731 tests; the heir, moments, startup and ratchet suites 214/214).
- **Gates:** both type-checks, `lint:errors`, `lint:ratchet` (616), `ui:ratchet`, routes, content and liveops all exit 0.
- **Ratchets lowered:**

  | Ratchet | From | To |
  |---|---|---|
  | hex | 971 | 915 |
  | rgba | 961 | 862 |
  | rawModals | 50 | 49 |
  | rawTouchables | 526 | 505 |
  | rawShadowColor | 47 | 45 |
  | rawElevation | 43 | 41 |
  | durationLiterals | 96 | 88 |
  | halfStepFontScale | 104 | 100 |
  | rawBorderRadius | 190 | 166 |
  | heavyLiteralWeights | 144 | 137 |
  | lint warnings | 619 | 616 |

- **Evidence:** `evidence/stage-8b/01-05`, before next to after at 375x667: the death screen (top, heir, Keep this life) and prestige (review, paths).

## Owner

- **Ribbon vs cause:** the ribbon can contradict the cause of death (S2 M1, `lib/legacy/ribbonSystem`).
- **Revive offers:** where they sit on the death screen is your call (S2 §9). Today they come after the primary.
- **No light to put out:** a life whose home had no light on at the end shows a dark stage, and the cue fires when the stage lands.
- **Share card logo:** the footer has no logo glyph, because the repo has no small app-icon WebP.
- **Device check:** one Android check is still needed, to confirm the SVG avatar, the WebP scene and the tinted masks all capture through `shareViewAsImage`.
- **`DeathFallback`:** it still says "Start New Life", in title case.

## Next

Stage 9: onboarding and the store in the game's object language, under the plain rules.
