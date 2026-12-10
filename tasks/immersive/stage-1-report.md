# Stage 1 report: foundation tokens

Branch `claude/immersive-stage-1`, 10 Dec 2026. This stage changes presentation only: no game logic, no save format and no purchases. No existing token value changed, so screens look the same as before. The two exceptions are an unused `display` style (32 → 34) and the `extrabold` weight (800 → 700), and neither has any consumers.

## What changed

| # | Item | Result |
|---|---|---|
| 1 | Tokens | Two new files, `lib/config/depth.ts` and `lib/config/motion.ts`. Both are re-exported from `theme.ts`, so existing imports keep working. Contents: depth tiers e0–e4 with shadow and highlight, plus glow, scrim, glass and light tokens from SYSTEM §3.1–3.4. Motion durations, easings and springs, the cue map for 13 events, and the Next Week timeline from §3.6–3.8. `animation.*` stays as `@deprecated` aliases with unchanged values. |
| 2 | Accent split | `brand`, `brandText`, `fill` and `tint`, plus `dangerText` and `premiumText`, all checked against WCAG AA in tests. `brandText` reaches 5.93:1 on the card surface and 4.73:1 on e2. White on `fill` is 5.73:1. The fixed type ladder has 13 steps; weights 800 and 900 map to 700 through the tokens. `textCaps` is new. |
| 3 | Loops | New `hooks/useAmbientActive` (focus, AppState and Reduce Motion). All 39 `Animated.loop` calls in 24 files now run only while it is true: 35 are gated and 4 are exempt, each marked `ambient-exempt` (the busy spinner, the boot dots, LoadingSpinner, and the finite shine on promotion). A guard test fails on any new loop without the gate. Before this stage, only SceneCard paused when its screen lost focus. |
| 4 | Ratchet | 13 new metrics in `check-ui-ratchet.js`: SYSTEM §6.2 plus `heavyLiteralWeights`. Each ceiling is set to today's measured count. Lint warnings drop from 664 to 654. |

The independent review found no blockers and one should-fix, which is now fixed. Adding focus as a dependency made the FirstSessionCoach pulse replay every time the player came back to Home. Each step now pulses at most once, and a test checks this. A small fix in the same area: the AppState change listener now uses the same foreground test as the initial read.

## Measurements

- Full jest run (in-band, without `--forceExit`): 1,182 suites and 12,770 tests pass.
- Both type-checks pass, as do `check:routes`, `lint:errors`, `lint:ratchet` (654), `ui:ratchet`, `check:content`, `check:liveops` and `audit:save`.

## Metric baselines (ceiling → goal)

| Metric | Ceiling → goal |
|---|---|
| hexLiterals | 1183 → 150 |
| rgbaLiterals | 1350 → 100 |
| alphaSuffixHacks | 70 → 0 |
| rawModals | 82 → 3 |
| rawTouchables | 627 → 150 |
| rawShadowColor | 72 → 0 |
| rawElevation | 67 → 0 |
| durationLiterals | 153 → 20 |
| halfStepFontScale | 117 → 0 |
| rawBorderRadius | 228 → 0 |
| unpausedLoops | 0 → 0 |
| jsDrivenAnimations | 12 → 4 |
| heavyLiteralWeights | 171 → 0 |

## Left for later stages

- **Light surfaces:** `brandText`, `dangerText` and `premiumText` fall below 4.5:1 on the two oldest light surfaces, `surfaceElevated` `#243B53` and `surfaceSelected` `#123F64`. Stage 2 should move those surfaces onto the e1/e2 tiers.
- **Heavy weights:** 171 literal `fontWeight` '800'/'900' remain in 73 component files. Stage 2 and the later sweeps burn these down.
- **Old `animation.*` callers:** 5 files still use it: `AnimatedMoney`, `CollapsibleSection`, `SectionGroup`, `MotiStub` and `usePressableScale`.
- **Loop gates:** they work per file, not per loop. `utils/feedbackSystem.ts` has a `loop` option that no gate scans, and nothing calls it with `loop: true` today.
- **VectorAvatar:** it rebuilds its art on each focus change, which costs little.

## Owner

- **iOS `inactive` counts as background.** Pulling down Notification Center, or a Face ID or StoreKit sheet, pauses ambient loops. On the purchase surfaces (SubscriptionModal, PremiumPassPromo, LegacyPassModal, DeepLifePlusUpsell) the CTA glow and shine stop while the payment sheet is up and restart afterwards. That is the old SceneCard behaviour, now applied everywhere. The recommendation is to keep it, since the sheet covers the modal anyway.
