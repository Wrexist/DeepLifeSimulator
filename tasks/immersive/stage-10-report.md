# Stage 10 report: sweeps and acceptance

Branch `claude/immersive-stage-10`. Owner: "Merga och fortsätt", then "Keep going" (13 December 2026). Spec: `audit/SYSTEM.md` §6.2 goals; `README.md` §4 Stage 10. Presentation only: no game logic, save format, economy or purchase changes.

## 1. Literal sweeps

Five agents on disjoint directories replaced literals with the token that already carries the same value (rules: `/tmp/s10_rules.md`, summarised here):

- `TouchableOpacity` -> `Pressable`, every prop kept (an independent reviewer compared 466 of 469 conversions prop for prop). Explicit `activeOpacity` values carried over; buttons that set none now dim to one shared `PRESSED_OPACITY` (0.7, `lib/config/motion.ts`) where they used to dim to TouchableOpacity's default 0.2.
- Raw radii -> radius tokens, shadows -> `elevationStyle`, half-step font sizes onto the ladder, 800/900 weights -> the bold token, animation durations -> motion tokens, colours -> a token of the same value (878 swaps resolved to identical values; 14 near-matches within 6/255 of the same meaning).
- Left literal on purpose: colours with no same-meaning token (an exact match under a stat or finance name was not used), in-app brand palettes (Mail, Spark, Pulse, Luxury, the Dark Web terminal), crash-screen and dev-tool font sizes, spinner and breathing periods with no nearby token, `useNativeDriver: false` that drive width/height/SVG.

| Metric (SYSTEM 6.2) | Stage 0 baseline | main before Stage 10 | Now | Goal |
|---|---|---|---|---|
| rawTouchables | 632 | 469 | **0** | 150 (reached; goal now 0) |
| rawShadowColor | 74 | 40 | **0** | 0 (reached) |
| halfStepFontScale | 117 | 72 | **0** | 0 (reached) |
| durationLiterals | 154 | 81 | **17** | 20 (reached; goal now 17) |
| heavyWeights | - | 429 | **2** | reached (goal now 2) |
| heavyLiteralWeights | - | 93 | **2** | 0 |
| rawBorderRadius | 228 | 148 | **6** | 0 |
| rawElevation | 69 | 36 | **1** | 0 |
| alphaSuffixHacks | 73 | 49 | **1** | 0 |
| rgbaLiterals | 1,353 | 722 | **108** | 100 |
| hexLiterals | 1,226 | 864 | **339** | 150 |
| rawFontSizes | - | 87 | **48** | 0 |
| rawModals | 82 | 47 | 47 | 3 |
| jsDrivenAnimations | 12 | 9 | 9 | 4 |
| lint warnings | - | 605 | **578** | 0 |

Every ceiling in `scripts/check-ui-ratchet.js` and `scripts/lib/lintRatchet.js` is lowered to the measured count in the commit that earned it.

## 2. Acceptance: full-app capture against the targets

`tasks/immersive/acceptance-gaps.md` is the gap list: every area graded against the audit targets and the plain rules, with what meets the target, what does not (P1/P2/P3 with the files to touch), real bugs, and coverage gaps.

The first capture was wrong and I reported it as passing: 79% of the shots (before and after) were the Welcome Back popup, because the capture runner did not close it. A pixel diff of two identical popups found them identical. The runner now closes both popups (`swarm/design/pw/jobs.js`), both captures were redone, and the lesson is in `tasks/lessons.md` (2026-12-13).

### P1 gaps fixed in this stage
- **Welcome Back** could only be left by navigating to the next goal. It now has a plain Continue; the goal is a secondary row; labels are 14 pt; a reached goal says "Target reached" instead of "$13M / $10M".
- **Daily reward and daily gem claim** used purple and gold fills. Both use the one accent now; the gift disc is the gem object.
- **Store upgrades / wallet spend**: a wide disabled "Not enough gems" button crushed the row text ("regenerate s 50%"). Unaffordable rows show "Need N more" and no button.
- **DeepLife+ store banner** was a gold bokeh photo on all four tabs. It is a flat row with the crest; the image file stays in the repo (owner item).
- **Store vs wallet prices** read two availability rules. One rule now, without changing when a purchase is allowed.
- **Decisions pill** floated over content on every tab and became a badge on buttons on SE. It docks to the tab bar on every phone; tab padding reserves it.
- **App stages** let the collapsing hero show through the action row (Bank "$0eposit"). `AppStage` clips its collapse, for every app.
- **Text bugs**: "Chapter 1 · Chapter 1", truncated Stocks and Crypto numbers, "$0/wk" with no paid weeks, the Hustle payroll line, six truncated labels, the partner-contribution label, YouVideo channel text unreadable on the art, and the gem pack count "50,0…".

## 3. TestFlight checklist and release notes
- `tasks/immersive/testflight-checklist.md`: SE-size iPhone, a current iPhone and a mid-range Android; onboarding, the core loop, store and money paths in sandbox, death and the next life, Reduce Motion, Reduce Transparency, largest text, screen readers, and a 20-minute battery session with numbers to record.
- `tasks/immersive/release-notes-redesign.md`: short App Store copy and a WHATS_NEW block, version left to the owner (CLAUDE.md §9).

## 4. Verification
- Full suite in-band (`--forceExit`): 14,243 passed, 33 skipped; the one failure on that run (an em dash in a new Statistics placeholder) is fixed and its two suites re-run green. Both type-checks 0, `lint:errors` 0, `lint:ratchet` (578), `ui:ratchet`, `check:routes`, `check:content`, `check:liveops`, `art:qa` all exit 0.
- Independent review of the sweep: no blockers, no should-fix; six nits, fixed.
- Full-app capture on main and on the branch, both with the popups closed (466 shots each, 393x852 and 375x667, opened and checked by eye per area): 284 pairs identical; of the 57 unscrolled screens that differ, every one traces to a fix in §2 (wrapped labels, the docked pill, the store rows, the Bank action row, the YouVideo banner) or to the Pulse feed's own content changing between runs; the rest are scrolled frames shifted by the new tab padding. Pairs and the per-shot diff are in `evidence/stage-10/`.

## 5. Left (from the gap list, P2/P3)
- HUD breakdown sheets unchanged since the audit (green Money hero, explainer open by default).
- Profile sub-sheets (Life Skills, Commitments, Notifications, Your Story, child profile) close to their audit-time state.
- Crime tab shows two stages on one screen; late Home has no lights or partner/pet/wealth overlays.
- Stand-in art: a gem for the crown, envelope and lectern objects.
- 47 raw modals (Sheet migration changes layout; it needs its own pass with screenshots) and 9 JS-driven animations.
- Capture coverage: Net Worth sheet, Home details, Achievements browse, Prestige shop, Spark chat, Life Moment, the moment sheets on the current build and onboarding were not reached by the capture jobs.

## 6. Owner
1. **Press feedback**: about 285 buttons dimmed to 0.2 while held; they now dim to 0.7 with no fade (Pressable highlights instantly, like an iOS row).
2. **Weight 800/900 -> 700** everywhere outside the wordmark (the retired-weight policy from Stage 1).
3. **DeepLife+ banner image** is no longer shown; delete `assets/images/deeplife-plus-banner.webp` or keep it.
4. **Offline store** no longer shows config fallback prices.
5. **YouVideo banner**: the channel name and subscriber count moved below the art (they were unreadable on it).
6. **Decisions pill** at rest sits over whatever is just above the tab bar (on SE, the Family tab's "Try for a baby" button until you scroll), the Apple Music mini-player pattern; scrolling always clears it. The alternative is a band that takes layout space on every tab while decisions are waiting.
7. Carried over: home tier on save slots, paywall CTA colour, the generated-art batch (Stage 9 report).
