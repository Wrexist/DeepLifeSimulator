# Stage 2 report: chrome primitives and the quiet HUD

Branch `claude/immersive-stage-2`, 11 Dec 2026. This stage changes presentation only: no game logic, no save format, and no change to purchases or rewards. Evidence is in `evidence/stage-2/` (20 side-by-sides at 393x852 and 375x667, web export).

Note that the evidence was captured **before** the final fixes. Since then, the sheets are opaque, the HUD date uses short month names, and the quick actions are 44 pt tall.

## What changed

| # | Item | Result |
|---|---|---|
| 1 | Primitives | New `Button`, `Sheet`, `NumberHero`, `DepthCard` and `SceneHeader` in `components/ui/`, built on the Stage 1 tokens. Every target is at least 44 pt, each has a Reduce Motion path, and 58 render tests cover them. |
| 2 | Shared surfaces | `glassmorphismStyles`, `Card` and `BaseModal` now take fill, border, shadow and highlight from `depth.ts` (cards e1, hero e2, modals e3, scrim token). Card-type radius changes from 16 to `radius.card` (12), per SYSTEM §3.1. |
| 3 | HUD | Two quiet rows. **The height drops from about 203 pt to 112 pt**, so every screen gains 80–95 pt of content. Row 1 has cash, gems, the date and Next week. Row 2 has the three vital rings, the age, Saved, settings and the store. The rings ease from their old value to the new one over `duration.reveal`; with Reduce Motion they jump straight to the new value. The date uses short month names ("Feb · wk 4") because full names were cut off in late lives. The quick actions are an opaque popover with 44 pt buttons. The Next Week handler is byte-identical. |
| 4 | Sheets | `BaseModal` is now a thin wrapper over `Sheet`, and 27 raw modals moved to `Sheet` in three batches. **`rawModals` goes from 82 to 55.** Closing, Android back and scrim behaviour stay as they were on every surface. Must-answer sheets still can't be dismissed early. |

### Review fixes (independent review plus screenshot pass)

**B1, blocker.** During its ~180 ms exit, a Sheet kept its content live. A double tap could therefore take a loan twice and pay out the principal twice; ApplyCard, AddBill, Launder, StartJob, DCA and ConfirmDialog → quitJob had the same risk. The exit is now inert: `pointerEvents="none"`, and every close path is a no-op.

**B2, blocker.** An alert raised while a Sheet closed (for example "No checking account" or a campaign failure) could vanish. The nested AlertHost now mounts only while the sheet is visible. An AlertHost that unmounts hands any unanswered alerts on to the next host, or to `Alert.alert` if there is none, after 350 ms. That delay matters because UIKit refuses a modal while another is still dismissing.

**Other fixes:**
- Reopening a sheet during its exit now shows it.
- A swipe that dismisses no longer leaves the panel offset.
- Content no longer flashes the parent's cleared state during the exit.
- Toggling Reduce Motion no longer replays the entrance.
- The Buy gems hitSlop no longer overlaps the date line.

**See-through sheets.** No blur is drawn: `expo-blur` was removed after the iOS 26 crash. Translucent glass therefore just showed the text underneath, so every Sheet and the quick-action popover now use `glassOpaque.sheet`. The rule is written next to the `glass` token: translucent glass only over a real blur.

**Tests.** Every blocker fix has a test that uses a timing mock which *delays* animation completion (`sheetExitWindow`, 10 tests). Each test was shown to fail when its fix was reverted. The plain jest mock completes animations instantly, which is why the original suite missed both blockers.

## Measurements

- Full jest run in-band, without `--forceExit`: 1,191 suites and 12,952 tests pass. Both type-checks pass, as do `check:routes`, `lint:errors`, `lint:ratchet`, `ui:ratchet`, `check:content`, `check:liveops` and `audit:save`.
- Ratchet ceilings lowered to measured values:

| Metric | Before | After |
|---|---|---|
| gradients | 102 | 95 |
| heavyWeights | 632 | 627 |
| hexLiterals | 1183 | 1153 |
| rgbaLiterals | 1350 | 1276 |
| alphaSuffixHacks | 70 | 68 |
| rawModals | 82 | 55 |
| rawTouchables | 627 | 613 |
| rawShadowColor | 72 | 56 |
| rawElevation | 67 | 53 |
| durationLiterals | 153 | 142 |
| rawBorderRadius | 228 | 218 |
| jsDrivenAnimations | 12 | 11 |
| heavyLiteralWeights | 171 | 169 |
| lint warnings | 654 | 642 |

## Left for later stages

**51 raw modals remain (55 occurrences).**
- Not migrated because Sheet doesn't fit them: DeathFallback (the crash screen), DeathPopup, SkillTreeModal (its celebration layer) and DailyRewardPopup (its `onDismiss` ad sequencing).
- Revenue surfaces held back on purpose: GemShop, OfferCenter, Subscription, PremiumPassPromo, LegacyPass, RewardedAd and AdRewardOrb. These need a provably identical migration with tests.
- Celebration surfaces that wait on an e4 celebration variant: Promotion, Wedding and WelcomeBack.
- Developer-only surfaces: DevTools, AIDebug and LogViewer.
- About 30 plain cards (app tabs, Settings, Legacy, real estate, stocks, vehicles), to be done in further batches.

**Other leftovers:**
- About 200 `getGlassCard` call sites override the fill with `theme.surface`, so they get the new shadow but not the lighter e1 fill. The single fix is to set `colors.dark.surface` to e1 (SYSTEM §6.3 step 2), and it needs a screenshot pass.
- The week toast (`glass.toast` 0.94), the decisions pill and SicknessModal's `BlurViewFallback` header are also translucent without a blur, and should be made opaque.
- `ProgressRing` has a 700 ms literal and is scaled twice. `GoldStoreButton` shines in a loop instead of once per session.
- The light-mode status bar strip above the now-dark HUD bar.

## Owner

1. **Opaque sheets.** Every sheet is opaque. The glass look only comes back with a real blur, which would mean re-adding expo-blur and revisiting the iOS 26 crash. Recommendation: keep them opaque.
2. **Double-submit guards (game logic, CLAUDE.md §4.4).** These handlers have no guard of their own: `acceptLoan`, `applyForCard`, `addBill`, Launder, StartJob, DCA and `quitJob`. Sheet now blocks the double tap, but the guard belongs in the action itself (gate → grant inside one updater). Recommendation: a separate small logic PR.
3. **HUD layout.** Age moved to row 2. The year is no longer in the HUD; VoiceOver still announces it, and it is meant to come back in the date sheet. In the extreme case (−$9.99M with exactly 10,000 gems at 375 pt) the date shrinks.
4. **Sheet chrome.** Migrated sheets get a new header (an h2 title, no divider and a plain X), are 420 wide instead of 460, use Sheet's motion, and gain a grabber with swipe-to-close on bottom sheets.
