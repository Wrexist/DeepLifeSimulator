# Swarm 3 / 09: accessibility and performance

Auditor: a11y/perf pass, 13 Dec 2026, branch `claude/swarm3-audit` (release 2.21.0). Read-only.
Method: AST scans over `app/` and `components/` (every touchable, every TextInput/Switch, nested
touchables, hidden subtrees, static labels over dynamic text, icon-only and thin buttons, fixed heights
around text), contrast computed from the real theme tokens (`lib/config/theme.ts` transpiled and
evaluated), grep sweeps for animation/timer/listener/selector patterns, a10c screenshots, and one
throwaway jest test kept outside the repo (`/tmp/a11ytest/rmrace.test.tsx`).

## Summary

- No P0/P1. The big sweeps held: 609 touchables, 0 unlabeled icon-only buttons in shipped UI, stateful roles all carry state, every `Animated.loop` is ambient-gated, no leaked intervals/listeners, overlays read narrow selectors, tabs freeze on blur.
- The main gap is Reduce Motion itself: `useReducedMotion` returns `false` on the first render, so every Sheet, moment and ambient loop starts its motion before the OS answer arrives (confirmed in jest). 13 raw Modals still slide, and the ad orbs spring in, with no Reduce Motion path.
- Contrast: `accent.danger` / `accent.info` / `accent.brand` are used as small text about 30 times, at 3.8-4.4:1 on the sheet and e1 fills, though the theme ships `dangerText`/`brandText` for exactly this. White text sits on mid-tone fills (PAC buttons 2.2-3.7:1, "Use this portrait" 3.7:1).
- Main-path targets under 44 pt: the Bank account Deposit/Withdraw/Close buttons are about 22 pt tall (shot-measured). Selection chips in the buy-property, buy-vehicle and manage-property sheets don't say which option is selected.
- Perf: 16 identity selectors (`useGameSelector((s) => s)`). These include the Work, Market, Health and Profile screens and two always-mounted Home rows, so they re-render on every state change. The HUD also starts native glow loops that nothing reads.

## Findings

### A11Y-1 (P2): Reduce Motion and Reduce Transparency read `false` on the first frame, so entrances play for RM users
- Evidence: `hooks/useReducedMotion.ts:30` `useState(false)`, with the real value set only after `isReduceMotionEnabled()` resolves (`:37-44`). Same in `hooks/useReduceTransparency.ts:11`. Consumers that animate on mount include `components/ui/Sheet.tsx:286-320`, where the open effect runs with `reduced === false` and starts the 24 pt slide and fade; the later flip only snaps it (`:289-297`). Also `components/stage/MomentSheet.tsx:390,463,536` (motes and count-up), `hooks/useAmbientActive.ts` (every ambient loop starts and then stops), `components/contacts/BondRing.tsx:47`, `components/feedback/WeekChangeToast.tsx:29-31`, and 68 `useReducedMotion()` call sites in total.
- Repro (verified): a jest test outside the repo stubs `AccessibilityInfo.isReduceMotionEnabled` to resolve `true`. The hook's first value is `false` and its last is `true`. Mounting `<Sheet visible>` under it calls `Animated.timing` (the entrance). Most sheets in the app mount already visible (`{open && <XModal visible/>}`), so this hits every sheet open, every moment and every celebration. The in-repo tests never see it because they `jest.mock('@/hooks/useReducedMotion')` with a constant (e.g. `__tests__/hud/hudWeekLand.render.test.tsx:29`).
- Fix: one module-level store (`lib/a11y/motionPrefs.ts`). Query both settings once at boot in `app/_layout.tsx` init, keep one `AccessibilityInfo` listener each, and have the two hooks read it through `useSyncExternalStore` with the cached value as the initial snapshot. This also replaces 68+5 per-instance native queries and listeners with two (perf). Until the first answer lands, treat "unknown" as reduced for entrances only, or delay first-mount entrances by the boot query, which resolves before any sheet can open.
- Files: `hooks/useReducedMotion.ts`, `hooks/useReduceTransparency.ts`, `app/_layout.tsx` (boot query), new `lib/a11y/motionPrefs.ts`.
- Test: yes. Render `Sheet` with the native query stubbed true and the hook unmocked; assert no `Animated.timing` call and `opacity === 1` on the first commit.

### A11Y-2 (P2): animations with no Reduce Motion path (owner rule: every animation has one)
- 13 raw Modals use `animationType="slide"` unconditionally: `app/(tabs)/progression.tsx:395,426`, `components/LifeStoryModal.tsx:62`, `components/FamilyTab.tsx:946`, `components/LegacyOverviewTab.tsx:42`, `components/settings/BugReportSheet.tsx:89`, `components/mobile/RingSelectionModal.tsx:64`, `components/mobile/WeddingPlanningModal.tsx:131`, `components/OfferCenterModal.tsx:183`, `components/mobile/Pulse/modals/RewardedAdModal.tsx:177`, `components/AdRewardOrb.tsx:696`. The repo's own pattern is `animationType={reducedMotion ? 'fade' : 'slide'}` (`LegacyPassModal.tsx:207`, `SubscriptionModal.tsx:523`).
- JS motion with no `useReducedMotion` in the file:
  - `components/RemoveAdsOrb.tsx:126` and `components/AdRewardOrb.tsx:403`: a spring slide-in from the screen edge, damping 14, so it overshoots. It runs over gameplay every 10-15 min.
  - `components/DailyRewardPopup.tsx:142`: a scale spring on a popup shown daily.
  - `components/MemoryBookModal.tsx:75`: a spring slide of 50.
  - `components/SkillTalentTree.tsx:188,208`: a full-height slideY (opened from the Work tab, `work.tsx:1482`).
  - `components/health/HealthCard.tsx:85` and `app/(tabs)/work.tsx:231`: feedback fades. Fades are acceptable; listed for completeness.
- Fix: gate each one, using the same ternary for the Modals and `setValue(target)` under `reduced` for the springs. Add a static guard next to `__tests__/tooling/ambientLoopGuard.test.ts`: every `animationType="slide"` and every `Animated.spring(`/translate `Animated.timing(` must sit in a file that reads `useReducedMotion` or `useAmbientActive`, or carry a `// motion-exempt:` reason.
- Test: yes (static guard).

### A11Y-3 (P2): Bank account actions are about 22 pt tall, and the row variant does not name the account
- Evidence: `components/banking/AccountRow.tsx:364-391`, the row variant used by `components/computer/AdvancedBankApp.tsx:562` (Bank Pro) and `components/mobile/BankApp.tsx:763`. `actionBtn` is `paddingVertical: responsiveSpacing.xs` (4) with no minHeight (`:461-466`), and the label is `responsiveFontSize.xs` (10 pt, `:470-473`). Shot `a10c/apps__bank__tab-accounts.png` (Savings card): Deposit/Withdraw measure about 22 pt. These Pressables have no `accessibilityLabel`, so VoiceOver hears "Deposit, button" once per account. The card variant does name it (`:263`). That variant's `cardBtn` is also `minHeight: scale(38)` (`:545`), under 44. "Close" is drawn in `accent.danger` (`:389`, 3.97:1 on e1, see A11Y-4).
- Fix: `minHeight: touchTargets.minimum` on `actionBtn` and `cardBtn`, a 12 to 13 pt label, `accessibilityLabel={`Deposit to ${account.name}`}` (as the card variant does), and `accent.dangerText` for Close.
- Test: yes. A render test asserting the row variant's labels include the account name. The min height can be pinned by reading the style.

### A11Y-4 (P2): `accent.danger` / `accent.info` / `accent.brand` used as small text below 4.5:1
- Computed on the real tokens. Text fill e1/sheet `#132840`: danger `#EF4444` 3.97, info `#3B82F6` 4.06, brand `#168BFF` 4.39, purple `#A855F7` 3.78. On e2 `#1A3350`: 3.42 / 3.50 / 3.78 / 3.25. The theme comment says to use `accent.dangerText` (5.40) / `accent.brandText` (5.49) for text (`lib/config/theme.ts:158-183`).
- Text sites (not icons):
  - Money-form validation alerts: `crypto/PlaceOrderModal.tsx:226,234`, `banking/OpenAccountModal.tsx:188`, `banking/AddBillModal.tsx:106,135`, `crypto/DCAModal.tsx:116,135`.
  - Quote refusals: `realEstate/BuyPropertyModal.tsx:195`, `vehicles/BuyVehicleModal.tsx:134`.
  - `banking/AccountRow.tsx:291,389` (Close).
  - `realEstate/ManagePropertyModal.tsx:436` ("Sell" heading) and `:417` (purple).
  - `computer/PoliticalApp.tsx:1191,1700` (against %).
  - Style-level text: `ui/StatBreakdownModal.tsx:286,351`, `HealthBreakdownModal.tsx`, `HappinessBreakdownModal.tsx`, `ContextualTip.tsx:70-94`, `banking/LoanRow.tsx:139`, `BillPayRow.tsx:108`, `AmountInputModal.tsx:210`, `LoanQuoteModal.tsx:296`, `ApplyCardModal.tsx:292`, `DivorceConfirmModal.tsx:667,830`, `RingSelectionModal.tsx:226`, `FamilyTab.tsx:1691`, `PrestigeShopModal.tsx:915`, `ActivityCommitmentModal.tsx:53,641`.
  - Info as text: the shared primitives `ui/AmountSlider.tsx:138-139` ("Smaller range" / "Larger range") and `ui/EmptyState.tsx:81` (the CTA), plus `MemoryBookModal.tsx:195`, `ContextualTip.tsx:111`, `app/+not-found.tsx:69`.
  - Brand as text: `computer/StatisticsApp.tsx:1287` ("Claim +N").
- Fix: swap to `accent.dangerText` / `accent.brandText` (and `premiumText` for purple) wherever the token colours text. Icons and fills keep the base token.
- Test: yes. A static check that `color: accent.(danger|info|brand|purple)` never appears inside a Text `style` (the same shape as the ui:ratchet regexes), or a ratchet on the count.

### A11Y-5 (P2): white text on mid-tone accent fills fails AA
- White on `accent.success` 2.54:1, on `warning` 2.15:1, on `info` 3.68:1. Only `accent.fill` (5.73:1) passes.
- `components/politics/PACCard.tsx:61-75`: "Raise clean" on success, "Funnel BTC" on warning, "Spend" on info. The label is 10 pt bold (`:120`) and the buttons are about 22 pt tall (`:112-118`), so this is both a contrast and a target failure.
- `components/avatar/PortraitSheet.tsx:63,65`: "Use this portrait" / "Browse portraits" is 14 pt/600 on `accent.info`. This is the "lighter blue than accent.fill" item in acceptance-gaps §2.7, and it is a contrast failure, not just a different hue.
- `realEstate/BuyPropertyModal.tsx:128-135`, `vehicles/BuyVehicleModal.tsx` (same chips): the selected chip is white 12 pt on `accent.info`.
- `politics/ScandalRow.tsx:77,119-124`: white 10 pt "Suppress", about 22 pt tall.
- Fix: primary actions use `Button` (accent.fill). Semantic buttons get a tinted fill with `*Text` tokens. Selected chips use the SegmentedControl look (neutral raised pill).
- Test: yes. Contrast unit test over the token pairs actually used (a table in the test).

### A11Y-6 (P2): selection chips in money sheets don't say which option is selected
- `realEstate/BuyPropertyModal.tsx:122` (down payment tier) and `:147` (15y/30y term), `vehicles/BuyVehicleModal.tsx:95,115`, `realEstate/ManagePropertyModal.tsx:204` (mode). Each is `accessibilityRole="button"` with no `accessibilityState`, and selection is shown only by fill colour. A VoiceOver player choosing a mortgage down payment cannot tell which tier is active. Elsewhere the repo uses `radio` plus `checked` (`banking/LoanQuoteModal.tsx:94`, `EnrollModal.tsx:170`).
- Fix: `accessibilityRole="radio"`, `accessibilityState={{ checked: tier === t }}`, and a `radiogroup` wrapper with the field label. Or use `SegmentedControl`.
- Test: yes (render and query by role and state).

### A11Y-7 (P2): a static label hides the visible reason or amount from screen readers
- An explicit `accessibilityLabel` replaces the child text on both platforms, so these speak less than the screen shows:
  - `computer/GamingStreamingApp.tsx:836`: the label is always "Go live", but the button shows "Weekly cap reached" or "Need 30 energy" when disabled. VoiceOver says "Go live, dimmed" with no reason.
  - `computer/PoliticalApp.tsx:885`: "Divert campaign funds…" while the face shows "up to $X this week" / "Already moved money this week" / "Not enough in the chest…".
  - `education/EnrollModal.tsx:171,194`: the radios say only "Pay cash" / "Student loan" and drop "Cash on hand: $X" and "N weeks · R% APR", the two facts the choice turns on.
- Fix: build the label from the same strings (or drop the label and let the children read), e.g. `` `Student loan, ${termWeeks} weeks at ${apr}% APR` ``.
- Test: yes (render and assert the label contains the amount).

### A11Y-8 (P2): the week announcement reads a delta as a level ("Health 3")
- `components/feedback/WeekChangeToast.tsx:17-20`: `weekChangeLabel` builds `Health ${Math.round(change.health)}`. A +3 week is spoken "Week advanced. Cash +$420. Health 3, happiness 2, energy -10." A listener hears health 3, not +3. It is spoken on every Next Week press, on Home via `announceForAccessibility` (`:58`) and off Home via the toast label and live region (`:66,81-82`). The visual toast shows `+3` correctly (`:87`).
- Fix: sign the vitals the way cash is signed (`Health +3`), or word it ("health up 3").
- Test: yes (unit test on `weekChangeLabel`, exported).

### A11Y-9 (P3): controls drawn inside another control are unreachable by VoiceOver
- `components/RemoveAdsOrb.tsx:159-181`: the Dismiss X is nested in the labelled orb Pressable, so iOS hides it. `AdRewardOrb.tsx:663-686` fixed the same structure with `accessibilityActions` (dismiss); RemoveAdsOrb did not get it. Its target is also 12 pt glyph + 2 pt padding + `hitSlop={10}`, about 36 pt (`:172-175,210`).
- `components/mobile/Mail/MailRow.tsx:192-205`: the star toggle sits inside the row button. An alternate path exists in `MailDetail.tsx:136`, so this is P3. Its target is about 21 pt + slop 10, about 41 pt.
- Fix: copy AdRewardOrb's `accessibilityActions` + `onAccessibilityAction`. Use `hitSlopToMinTarget`.
- Test: yes (render and assert `accessibilityActions` on the orb).

### A11Y-10 (P3): other targets under 44 pt (verified sizes)
- `components/LifeTimelineModal.tsx:67`: the "This Life" close is a 22 pt glyph with no padding and no slop (Profile → This Life).
- `components/Journal.tsx:257,318`: entry close is 32 pt and the filter is 26 pt, with no slop (`:544,791`). The filter also lacks `accessibilityState.expanded`.
- `components/mobile/Mail/MailApp.tsx:440`: "Clear search" is 15 pt + 8 slop, about 31 pt.
- `components/settings/CloudBackupRow.tsx:136-186`: the backup actions are about 24 pt tall (`:272-277`, `verticalScale(4)` + 12 pt).
- `components/computer/GamingStreamingApp.tsx:1346`: `gearBtn` minHeight 36.
- `components/mobile/social/DMSystem.tsx:589,706,791`: back and send are 40 pt.
- `components/ErrorMessage.tsx:119,125`: retry and support are about 28 pt.
- Fix: `minHeight/minWidth: touchTargets.minimum` or `hitSlopToMinTarget(size)` (already in `utils/touchTargets`).
- Test: partly. A static scan like `/tmp/a11yscan/thin.js` could become a ratchet.

### A11Y-11 (P3, needs device check): the Dynamic Type cap policy covers 5% of Text, and the decisions pill outgrows its reserved space
- `lib/config/hierarchy.ts:211-230` defines the caps (chrome 1.3, body 2.0, number 1.2). Only 181 of 3,333 `<Text>` in `app/`+`components/` carry `maxFontSizeMultiplier`/`textCapProps`, so most text scales to about 3.1x at AX5. For example `WeeklyEventModal.tsx` (16 Text, 0 caps), `WelcomeBackPopup.tsx` (15/0), `app/(tabs)/health.tsx` (10/0), and launcher labels `AppLauncher.tsx` (3/0, single line).
- Concrete case: `EventInboxPill` (`app/(tabs)/_layout.tsx:138-146`) has uncapped 13 pt text in a `minHeight: 44` capsule. Scroll content reserves exactly `EVENT_PILL_MIN_HEIGHT + 12` (`utils/scaling.ts:174,195`). At about 2.4x+ the pill is taller than the reserve and covers the last row on every tab. The pill is chrome; `textCaps.chrome` keeps it at about 17 pt and inside the reserve.
- Smaller: 14 fixed-height circles hold uncapped initials or counts (e.g. `Mail/MailRow.tsx:100`, `Spark/SparkApp.tsx:260`, `Pulse/InsightsScreen.tsx:161`).
- Fix: cap the pill, the launcher labels and the badge circles now. Plan a codemod that gives `<Text>` a role cap via a thin `AppText` (React 19 has no `Text.defaultProps`).
- Test: the pill cap, yes. The rest needs the device pass (see capture requests).

### A11Y-12 (P3): 70 text styles below 11 pt in shipped UI
- `fontSize: fontScale(9|10)` or `10`. Main-path examples:
  - `LastWeekRecap.tsx:390` (Home "Your week" label)
  - `WeeklyEventModal.tsx:595` (rarity)
  - `AchievementsSummaryCard.tsx:200,215,220` (Profile)
  - `LiveEventsCard.tsx:296,324,336`
  - `AmbitionCard.tsx:168`, `WeeklyChallengeCard.tsx:176`
  - `Mail/MailRow.tsx:287`, `Pulse/PostCard.tsx:408` (9 pt)
  - `Spark/SparkApp.tsx:432` (9 pt)
  - `politics/PACCard.tsx:120`, `banking/AccountRow.tsx:470`
  - The tab bar's fixed 10 pt is deliberate (`_layout.tsx:385-390`).
- Fix: floor body/meta at `tier3` (12 to 13). This also serves the owner's "no tiny labels" rule.
- Test: a ratchet on the count (same as `rawFontSizes`).

### A11Y-13 (P3): redundant spoken words
- `ui/CollapsibleSection.tsx:158` and `ui/ToastNotification.tsx:229` hints start "Double tap to…", which VoiceOver already says. `GemShopModal.tsx:1026` uses role `tab` with the label "`${label} tab`", read as "Gems tab, tab".
- Fix: drop the redundant words. Not worth a test.

### PERF-1 (P2): 16 identity selectors subscribe to the whole state, including 4 tab screens and 2 always-mounted Home rows
- `useGameSelector((s) => s)` re-renders on every state change, the same as `useGameState()`, but the name suggests it does not. CLAUDE.md §4.1 names this channel as the one that narrows.
- Screens: `app/(tabs)/work.tsx:159`, `market.tsx:93`, `health.tsx:70`, `progression.tsx:83`.
- Home (always mounted, and the selector runs even while the tab is frozen): `home.tsx:985` (`NextGoalRow`, which also runs `buildGoalRows` on every change), `components/home/HomeLeadCard.tsx:314`, `hooks/useLiveOps.ts:66`.
- Behind Home "More": `LifeChapterCard.tsx:28`, `AmbitionCard.tsx:36`, `WeeklyChallengeCard.tsx:53`, `WeekAheadCard.tsx:95`, `NextGoalsCard.tsx:81`, `ScenarioChallengeCard.tsx:36`, `ElderCard.tsx:71`, `GoalsCard.tsx:328`, `FamilyRecordsCard.tsx:39`.
- Cost: on the focused Work tab every tap or tick commit re-renders the whole 1,768-line screen and its ~40 unmemoized `JobCard`s. `work.tsx:984-985` recomputes `canonicalNetWorth` and `nextStepCareers` per commit, because their memos are keyed on `gameState`. Market and Health do the same. `freezeOnBlur` (`_layout.tsx:381`) keeps blurred tabs cheap, but the focused one pays.
- Fix: select the slices each screen reads (the `home.tsx:94-144` pattern with `shallowEqual`), or read through `useGameStateGetter` inside handlers. Add a lint rule or tooling test that forbids an identity selector without an `// whole-state:` reason.
- Test: yes. A static guard on the identity-selector pattern, plus a render-count test for Work under an unrelated state change.

### PERF-2 (P3): the HUD starts glow loops that nothing reads
- `components/TopStatsBar.tsx:145-164,350-390`. On every vital change `runGlow` starts a 3-iteration native loop (or a stop timing) for each of the three stats on `glowAnimations`. The comment at `:353` says nothing in the bar reads these values any more. It is native-driven, so the cost is small but real (native animated nodes on each weekly change) and it is dead code.
- Fix: delete `glowAnimations`, `runGlow` and the ambient reset effect, or wire them to the planned `glow.critical`.
- Test: not needed.

### PERF-3 (P3): decorative pulses remain (owner rule "no pulse")
- All are Reduce-Motion and focus gated, so this is a design-rule item, not a battery bug:
  - `ClaimableBadge.tsx:24` scales 1.18 on launcher icons (`AppLauncher.tsx:365`), Profile (`progression.tsx:328`) and the prestige shop.
  - `AdRewardOrb.tsx:417` scales 1.08 continuously while the orb is up.
  - `FirstSessionCoach.tsx:229` breathes twice.
  - `Pulse/StoriesRail.tsx:50` and `Pulse/LiveStreamScreen.tsx:56` pulse a live ring. This one is arguably semantic.
- Fix: static badge and orb (owner call for the live ring).
- Test: no.

## Capture requests
1. Device pass at iOS Accessibility Text Size AX5 (largest) with the late fixture: Home, Work → Career, Life → Health, Profile, the Bank app, a weekly event sheet, and any tab with the Decisions pill up (scroll to the bottom). This checks A11Y-11.
2. iOS with Reduce Motion ON: open Settings from the HUD, any app sheet, and trigger a weekly event. A screen recording at 60 fps shows the first-frame slide (A11Y-1). Also capture the Remove Ads / ad-reward orb entrance (A11Y-2).
3. VoiceOver walk of the Remove Ads orb, the Bank account row actions and the buy-property sheet chips (A11Y-3/6/9).
4. VoiceOver on Next Week, on Home and on Work. Check whether the week summary is cut off by the per-stat "Gained 3 Health" announcements from `ui/StatChangeIndicator.tsx:117-123`. iOS cancels a pending announcement when a new one starts; needs check.

## Checked and fine
- Touchables: 609 scanned. Every shipped icon-only Pressable has a label. The 21 without labels are scrims with `accessible={false}` or `importantForAccessibility="no"`, or dev tools. Every `radio`/`switch`/`tab`/`checkbox` role carries `accessibilityState`. No interactive element sits inside a hidden subtree. All TextInputs and Switches are labelled. Nested touchables are handled with `accessibilityActions` except the two in A11Y-9.
- Sheet primitive: `accessibilityViewIsModal`, escape gesture, a 44 pt Close, title role header, opaque fill (no Reduce Transparency issue), an inert exit, and a correct reading order (hero art labelled or decorative, then title).
- Contrast of the core text tokens on every surface (text, textSecondary and textMuted are all ≥ 5.3:1 on e0/e1/e2/inset). White on `accent.fill` is 5.73. The tab bar's active and inactive tints are ≥ 6.7:1. The light theme is unreachable (no toggle; `darkMode: true` default), so its failing pairs were not reported.
- Reduce Transparency: the HUD bar sits in normal layout, so nothing scrolls under its 0.88 fill. The tab bar stacks glass twice (≈0.986). The toast and onboarding footer switch to `glassOpaque`.
- Loops: every `Animated.loop` is behind `useAmbientActive` (focus + foreground + RM), enforced by `ambientLoopGuard`. ProgressRing ambient is off in every list. No `setInterval` or `addEventListener` is left without cleanup. Autosave skips an unchanged state (`lastPersistedRef`). The jail and live-stream intervals stop themselves.
- Selectors: the always-mounted overlays (HUD, orbs, ticker, toasts, moments, pill, layouts) all read narrow selectors. `netWorth` has a reference-keyed cache. Sheets and popups mount only while open. `freezeOnBlur` is on.
- Lists: Pulse feed, Contacts, Achievements and Journal are FlatLists with stable `renderItem`. Mail is capped at 50 and the timeline at `MAX_TIMELINE_ENTRIES`. PostCard, MailRow, VectorAvatar and CharacterAvatar are memoized, and the DiceBear SVG is memoized.
- Images: the largest runtime art (luxury 1774×887) renders with `resizeMethod="resize"`. The others are close to display size.
- JS-driven animations: only the sanctioned ones (NumberHero, the HUD vitals, ProgressBar/Ring SVG, the Spark swipe), all with Reduce Motion paths.
