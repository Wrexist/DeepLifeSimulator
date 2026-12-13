# IM1: Interaction and tactility (Immersive 2 audit)

Auditor IM1, 13 Dec 2026, read-only, HEAD 809c8733. Shots are from `/home/claude/swarm/design/shots/s3/`.
Scope: where the player only taps flat buttons and could act on the world directly, plus how
consistent press feedback, gestures, haptics and sound are across the app.

## 0. What exists today (measured)

**Native modules already in the binary** (`package.json`): `expo-haptics`, `expo-audio`,
`react-native-gesture-handler` ~2.28 (mounted at the root in `app/_layout.tsx`, used nowhere else),
`expo-blur`. No Reanimated, no `expo-sensors`. So haptics, sound and gestures need **no new native
module**. Gyro parallax would (owner item, see §4).

**Feedback plumbing**
- `cue(event)` (`utils/cue.ts`) over `cues` in `lib/config/motion.ts` is well built: de-dupe window,
  money thresholds, settings, Reduce Motion. Callers: about 29 direct `cue(...)` calls, 7 `useCue()`
  hosts, and the `cue=` prop on `MilestoneSheet` / `AcquireSheet` (wedding, promotion, birth,
  achievement, politics).
- Two cue events have **no callers at all**: `refuse` ("shake 6 pt x2, the TopStatsBar pattern") and
  `warning` ("vital low, once per crossing"). A grep for `REFUSE_SHAKE` or any shake finds nothing; the
  TopStatsBar pattern the table cites does not exist. The app has about 75 refusal messages ("Not
  enough energy...") that arrive as toasts or alerts with no tactile answer.
- The haptic grammar is split across four routes: `cue()`; direct `haptic.*` / `useFeedback()` in 37
  files; three per-app wrappers (`sparkHaptics`, `pulseHaptics`, `hustleHaptics`); and
  `useFeedback().buttonPress()` (light haptic plus the `button_click` sound) in 20 call sites,
  including MainMenu, Customize, launcher icons and TopStatsBar. That contradicts the table's
  `press` row ("routine taps are silent").
- `select` (selection haptic for segment, chip, toggle) is fired by HeirPicker, PrestigeModal and
  MomentSheet only. `SegmentedControl` (30 importing files) and the `AppScaffold` segments are silent.
  The tab bar fires `haptic.light()` on every tab press (`app/(tabs)/_layout.tsx:378`), a different
  haptic than the table says for the same kind of control.
- Sounds: 7 WAVs, 98 KB in `assets/audio/` (not counted by `ASSET_BUDGET_MB`, which only walks
  image extensions).

**Press feedback**
- `<Pressable>`: 603 in `app/` + `components/` (no `TouchableOpacity` left). 472 dim to
  `PRESSED_OPACITY`; **131 have no pressed state at all** (top files: `Hustle/CompanyDetailScreen` 8,
  `AdRewardOrb` 5, `CommunityRewardPopup` 4, `Pulse/BrandDealsScreen` 4, `Spark/ChatScreen` 4,
  `Spark/PartnerProfileScreen` 4). Some are scrim backdrops, which is fine.
- Scale-on-press: `Button` (53 files) and `DepthCard onPress` (35 sites) use `usePressMotion`
  (0.97, native driver, Reduce Motion path). `MotionPressable` (24 uses) hard-codes 0.975 and its own
  opacity. Image cards (Real Estate listings, Housing, Scenario options) are DepthCards, so they
  already depress. **WalletDeck cards and the Next Week button's siblings in the HUD do not scale.**

**Gestures in the app** (all RN `PanResponder`):
| Where | Gesture | Native driver | Scroll conflict | Tap/a11y equivalent |
|---|---|---|---|---|
| `Spark/SwipeScreen` | card drag + fling, super-like up | **No** (`Animated.event ... useNativeDriver: false`, spring too) | none (deck is not in a ScrollView) | Pass / Like / Super buttons. OK |
| `ui/Sheet` | swipe down on header to dismiss | Yes | guarded (`dy > 6`, vertical) | Close button. OK |
| `ui/AmountSlider` | drag the track | n/a (state) | guarded since APP-7 | `adjustable` + increment/decrement, text field, 10/25/50/Max. Good |
| `banking/AccountTransferPanel` (Bank deposit/withdraw) | drag the track | n/a | **Not guarded**: claims on start AND on any move, no direction check, no termination request | adjustable actions, chips. OK |
| `TopStatsBar` vital rings | long-press = quick actions | n/a | n/a | hint says "long press" but no `accessibilityActions` entry for it |
| `HealthActivityRow` | long-press = details | n/a | n/a | visible info button. OK |
| `Pulse/FeedScreen` | pull to refresh | n/a | n/a | n/a |

**Objects you can touch**: 29 files mount `HeroStage`, which has no `onPress`. On Home the avatar
and the net-worth caption are tappable; the scene itself (the lit window, desk screen, lamp) is not.
Work, Health clinic, Pets, Garage, Crypto coin and Bank card stages are all look-only.

**Already good, leave alone**: the Sheet swipe-down; AmountSlider after APP-7; WalletDeck
tap-to-front with its spoken role (`components/bank/WalletDeck.tsx`); the event choice ring preview
on press-in (`WeeklyEventModal.tsx:418`, `LifeMomentModal`); the Next Week border sweep
(`TopStatsBar.tsx` `NextWeekSweep`); DepthCard press on listing cards; Spark's deck promote and
velocity fling.

## 1. Proposals

Ranked by player impact per effort. Art cost is studio-night bytes (family at **1,550 KB on disk
against the 1,800 KB ceiling**, so 250 KB headroom).

### IM1-01 Tap the lit parts of the Home scene (StageHotspots)
- **Screens**: `home__home-tab__late.png`, `home__home-tab__fresh.png`.
- **Today**: the scene is the biggest thing on Home and the one thing on it you cannot touch. Its
  three lights already mean something (`lib/home/homeScene.ts`: window = home and rent fine,
  screen = a job or study, lamp = someone close), but the player has to read a list below to act
  on any of them.
- **Change**: a new `components/stage/StageHotspots.tsx` overlay for `HeroStage`'s `children` slot.
  Each region gets a transparent 44 pt-minimum `Pressable` placed on the bounding box of its mask
  part. Bake-time: `art/studio-night/composite.mjs` writes each mask's alpha bbox (normalised 0-1)
  into `manifest.json`, and a generated `lib/home/sceneHotspots.ts` table ships it. Window opens
  housing (Life > Market housing, or Real Estate when owned), screen opens Work (or Education when
  studying and jobless), lamp opens Life > Family. Press-in raises that region's existing GlowMask
  layer by 0.1 for the hold (press state, 120 ms, no loop) plus scale 0.98 on the stage art.
  `cue('press')` (silent).
- **A11y**: the scene element keeps its label ("Lights: window on, desk off, lamp on") and gains
  `accessibilityActions` `[Open housing, Open work, Open family]`, only for regions the scene draws.
- **Why**: turns the hero from a picture into the place you live. The lights stop being decoration
  you look at and become the way in, which is the Atlas method's promise.
- **Effort** M. **Art** 0 KB (bbox metadata, under 1 KB of JSON). **Risk**: hit boxes on an SE
  screen may overlap the avatar (avatar must win; it sits lower-left), and the parallax/drift
  transforms must be applied to the overlay too (put it inside the transformed art box).
- **Owner**: confirm that a press highlight on a glow region is allowed under "light means state"
  (recommended yes: pressed is a state, it is transient, and nothing loops).

### IM1-02 Wire the two dead cues: `refuse` and `warning`
- **Screens**: `life__health__late.png` (activity rows), `work__street-hustle__late.png`, the HUD on
  any shot.
- **Today**: a gate says no and a toast appears. The control you pressed does nothing; the vital
  you lack does not react. When a vital crosses low, nothing is felt.
- **Change**: (a) `usePressMotion` gains a `refuse()` that plays `REFUSE_SHAKE` (6 pt x2 over
  240 ms, translateX, native driver; Reduce Motion: no shake) and `cue('refuse')` (warning haptic +
  error sound). `Button`, `DepthCard` and `HealthActivityRow` expose it. (b) The lacking vital is
  named through the existing `utils/ringPreview.ts` channel with a `critical` tone, so the energy
  ring flashes once while the toast shows. Adopt first in the five busiest refusal paths: health
  activities, job apply, street jobs, crime stages, food. (c) `warning`: a committed-state effect
  in TopStatsBar fires `cue('warning', { key: vital:crossing })` once per downward crossing of the
  low line, with `glow.critical` single pulse on that ring.
- **Why**: the world says no in its own body (the button shakes, the ring that is empty lights) and
  the player learns the economy without reading a toast.
- **Effort** M (S for the primitive, S per adoption batch). **Art** 0. **Risk**: shaking must never
  run on success paths; the action result (`success:false`) decides, not a pre-check (§4.4 gate ->
  grant rule stays intact because the refuse runs after the updater returns).
- **Owner**: no (the cue table already decided it in Stage 4).

### IM1-03 One haptic grammar (route everything through `cue()`)
- **Screens**: every tab bar press (`app/(tabs)/_layout.tsx`), `apps__launcher__late.png`,
  `apps__crypto__late.png` (segments), onboarding MainMenu.
- **Today**: tabs buzz `light`, segments are silent, launcher icons buzz and click, MainMenu clicks,
  Spark/Pulse/Hustle use their own wrappers. The same gesture feels different per screen, and
  routine taps make a click sound the cue table says they should not.
- **Change**: tab bar and `SegmentedControl` / `AppScaffold` segments -> `cue('select')`.
  `buttonPress()` callers -> `cue('press')` (silent) or `cue('confirm')` where it is a primary.
  The three app wrappers become thin maps onto cue events (`sparkHaptics.swipe` -> `select`,
  `error` -> `refuse`). Add a lint ratchet: count of `haptic.*` / `buttonPress()` outside
  `utils/` must only go down.
- **Why**: consistency is what makes haptics read as information. When every segment ticks the
  same, a `success` buzz means something.
- **Effort** M (about 60 mechanical sites). **Art** 0. **Risk**: low; jest mocks haptics.
- **Owner**: yes, confirm dropping the `button_click` sound from routine taps (it is the table's
  rule, but players will notice the clicks going away).

### IM1-04 Next Week: one press, one land
- **Screens**: the HUD on every shot, e.g. `home__home-tab__late.png`.
- **Today** (`TopStatsBar.tsx` NextWeekButton): press fires `buttonPress()` (light haptic + click)
  and `haptic('medium')` back to back, then the land fires `light` and `GameAudioBridge` plays
  `week`. That is three haptics and two sounds per week, and the spec (motion.ts §3.8 step 6) says
  the haptic and sound fire once, when the numbers land, not on press. The button itself depresses
  via `usePressableScale`, which is good.
- **Change**: press = scale only plus one `medium` impact (the lever, kept because this is the
  highest-frequency tap and a felt "commit" matters), no click. Land = `light` + `week` (unchanged).
  Delete `buttonPress()` there. Optional: while the sweep runs, the button's label stays and its
  fill steps back (already true).
- **Why**: two distinct beats (I pulled it, it landed) instead of a buzz cluster.
- **Effort** S. **Art** 0. **Risk**: none.
- **Owner**: yes, small: keep the press impact (recommended) or follow §3.8 literally (silent press).
- **Rejected on purpose**: hold-to-auto-advance. Batched weeks shipped as story mode and were retired
  after playtesting (CLAUDE.md §7 v38); do not bring it back as a gesture.

### IM1-05 Fix the Bank transfer slider stealing scroll
- **Screens**: `apps__bank__late.png` / `apps__bank__fresh-scroll1.png` (the deposit/withdraw panel).
- **Today**: `AccountTransferPanel` sets `onStartShouldSetPanResponder` and
  `onMoveShouldSetPanResponder` to `true` with no direction check and no termination request, so a
  vertical scroll that starts on the track changes the amount. AmountSlider fixed exactly this in
  APP-7; this second slider was missed.
- **Change**: copy AmountSlider's rules (claim only once the move is clearly horizontal past a 4 px
  slop, tap-on-release, `onPanResponderTerminationRequest: () => !dragging`). Better: replace the
  panel's track with `AmountSlider` so one slider exists.
- **Effort** S. **Art** 0. **Risk**: none. **Owner**: no. Bug-grade; do it first.

### IM1-06 Sliders that feel physical
- **Screens**: `apps__stocks__trade-sheet.png`, Bank transfer, Crypto order, Loan quote.
- **Today**: the thumb is a static circle; dragging across 25/50/Max gives nothing; the `-`/`+`
  steppers are bare glyphs that move 1% per tap.
- **Change** (in `AmountSlider`, so 10 hosts get it): thumb scales to 1.2 while held (native driver,
  Reduce Motion: none); `cue('select')` when the value crosses 0, 25%, 50%, 75% and max (the same
  stops the chips offer), throttled to crossings only; press-and-hold on `-`/`+` repeats with
  acceleration (300 ms, then 80 ms). Nothing changes for screen readers (adjustable actions stay).
- **Why**: detents make a slider feel like a dial with notches, and give a blind drag a sense of
  where half is.
- **Effort** S. **Art** 0. **Risk**: haptic spam on a fast drag (mitigated by crossing-only).

### IM1-07 Scrub the charts that have real history
- **Screens**: Crypto coin detail (`crypto-coin-chart` in `components/computer/BitcoinMiningApp.tsx`,
  116 pt `Sparkline` over `CoinMarket.priceHistory`, 100 real weeks); Statistics net-worth chart
  (`statistics-networth-chart`, `apps__statistics__late.png`).
- **Today**: the line is a picture. You cannot ask "what was it 20 weeks ago".
- **Change**: a `ScrubChart` wrapper around `Sparkline`: touch shows a 1 pt hairline and a dot at
  the nearest week, the stage `NumberHero` shows that week's value and a "Week N" label, release
  returns to now. `cue('select')` per 4 weeks crossed (throttled). Horizontal-only claim, so the page
  still scrolls. A11y: `adjustable` with increment/decrement stepping one point and an
  `accessibilityValue.text` of "Week N, $X".
- **Why**: the Robinhood/Apple Stocks gesture, the most natural direct manipulation a money app has.
- **Effort** M. **Art** 0. **Risk**: the chart lives in a ScrollView (follow the AmountSlider claim
  rule).
- **Stocks is excluded on purpose**: `apps__stocks__stock-detail.png` says "Illustrative trend · not
  price history". Scrubbing it would show prices that never happened. A stock scrub needs stored
  weekly prices, which is a save-format change: **owner item**.

### IM1-08 Event choices you can feel
- **Screens**: `events__weekly-event-modal__decision.png`, `..._second.png`.
- **Today**: a choice row depresses (MotionPressable 0.975) and lights the HUD rings it touches while
  held. But the HUD sits under the sheet's scrim (visibly dimmed in the shot), the preview lives for
  the length of a tap, and choosing has no haptic at all.
- **Change**: press-in fires `cue('select')` with the ring preview. Resolution fires the outcome's
  cue (money gain over the threshold -> `moneyIn`, a loss -> `moneyOut`, a bad outcome -> `failure`,
  otherwise `confirm`), from the committed result, not from the choice text. Verify on device that
  the HUD preview reads through the scrim; if not, let the HUD ring layer render above the scrim
  while a preview is active (the rings are the only lifted thing, no new chrome).
- **Effort** S. **Art** 0. **Risk**: none; chips already show effects in text for screen readers.

### IM1-09 Spark: a detent at the commit line, and a native drag
- **Screens**: `apps__spark__late.png`.
- **Today**: the drag works and the LIKE/NOPE stamps fade in, but nothing tells your finger "release
  now and it counts". The drag runs on the JS thread (`useNativeDriver: false` in `SwipeScreen.tsx`
  lines 205, 218, 229), the one place that breaks the native-driver rule.
- **Change**: (a) S: one `cue('select')` when the drag crosses `SWIPE_THRESHOLD` or
  `SUPER_THRESHOLD` (and again on crossing back), via an `Animated` listener on `pan.x`. (b) M: move
  the drag to `react-native-gesture-handler`'s `PanGestureHandler` with
  `Animated.event([{ nativeEvent: { translationX, translationY } }], { useNativeDriver: true })`,
  which drives transforms natively without Reanimated. RNGH is already linked and its root view
  mounted.
- **Effort** S + M. **Art** 0. **Risk**: (b) uses RNGH's legacy handler API; test on an iOS 26
  TestFlight build before shipping, since this would be RNGH's first real use. No new native module.
- **Owner**: (b) yes, because it is the first production use of RNGH since the iOS 26 crashes.

### IM1-10 Pets you can touch
- **Screens**: `apps__pets__late.png`.
- **Today**: the dog stands on a plinth; Feed / Play / Vet are three flat buttons below it, and the
  dog does not react to any of them.
- **Change**: tap the pet = a 6 pt hop (translateY, 260 ms, native) and `cue('select')`. No stat
  change, no cooldown, so no game logic. Feed / Play / Vet success makes the pet react on the stage
  (hop for play, a small settle for feed) through the same animation. Reduce Motion: no hop, haptic
  stays.
- **Why**: the Tamagotchi DNA the S3 audit asked for is "it responds to you".
- **Effort** S. **Art** 0. **Risk**: none; the stage is `HeroStage`, the overlay slot holds a
  Pressable. **A11y**: decorative tap, so no extra action needed.

### IM1-11 Work and Clinic stages join the hotspot overlay
- **Screens**: `work__career__late.png`, `life__health__late.png`.
- **Today**: the workplace room and the clinic room are look-only.
- **Change**: after IM1-01, the same `StageHotspots`: Work's lit `screen` mask (work-network,
  work-retail) opens job details (the same target as "Manage"); the clinic's bed scrolls to and
  highlights the rest activities, and does not run one (no accidental action from a tap on art).
- **Effort** S (after IM1-01). **Art** 0. **Risk**: duplicate paths to the same sheet, which is fine.

### IM1-12 Wallet cards that depress and tick
- **Screens**: `apps__bank__late.png`.
- **Today**: tap-to-front animates nicely, but a peeking card gives no press response and no haptic.
- **Change**: `usePressMotion` on each card (0.97) and `cue('select')` when a card comes to the front.
  A Wallet-style drag to fan the deck is not worth it: tap-to-front already does the job.
- **Effort** S. **Art** 0. **Risk**: none.

### IM1-13 Long-press peek on launcher icons
- **Screens**: `apps__launcher__late.png`.
- **Today**: an icon opens its app; the badge is the only glance.
- **Change**: long-press shows a small `Sheet`-styled popover with the app's one number (Bank: cash,
  Pets: lowest need, Spark: swipes left, Stocks: portfolio change) and an Open button. `cue('select')`
  on open. Read-only selectors, so presentation only. A11y: `accessibilityActions [{ name: 'peek',
  label: 'Peek' }]`.
- **Effort** M (per-app summary selectors). **Art** 0. **Risk**: long-press is invisible, so this is
  a delight for people who find it, not a path anyone needs.

### IM1-14 Hold-to-confirm for big purchases
- **Screens**: `apps__real-estate__property-manage.png` and the buy sheets behind AcquireSheet.
- **Today**: big buys confirm with a tap on a primary button.
- **Change**: only where `purchaseGetsMoment()` is true, the buy button fills along its border over
  600 ms while held (the same four-edge sweep as Next Week), with `select` ticks at a third and two
  thirds, and commits on full. Early release cancels. VoiceOver activate commits at once.
- **Why**: buying a house should take a breath. It also stops a fat-finger mortgage.
- **Effort** M. **Art** 0. **Risk**: slows repeat buyers.
- **Owner**: yes (friction on a money path, even if logic is unchanged).

### IM1-15 Small accessibility gaps in existing gestures
- Vital ring long-press: add `{ name: 'longpress', label: 'Quick actions' }` to the ring's
  `accessibilityActions` (`TopStatsBar.tsx` ~line 471). The hint names the gesture but no action
  exists for it. S.
- 131 Pressables with no pressed state: add `PRESSED_OPACITY` or switch to `Button`/`DepthCard`,
  starting with `Hustle/CompanyDetailScreen` and the Spark chat/profile screens. Add a ratchet
  metric (count of `<Pressable` without `pressed`/`onPressIn`). S per batch.

### Considered and not recommended
- **Garage turntable** (`apps__garage__vehicle-detail.png`): the cars are 256 px opaque generated
  paintings, not `models.mjs` objects (no vehicle builder exists). A real turntable needs about 5
  transparent angles per car; at about 25 KB each that is roughly 1.75 MB for 14 vehicles, seven
  times the family's headroom. Faking rotation on one flat image reads as cheap. Defer until cars
  are regenerated as transparent renders (an art and owner decision).
- **Real Estate gallery or interior peek**: there is one exterior per house tier and no interiors.
  The listing cards already depress and the windows already mean state (lit = occupied). Already
  good for interaction; the gap is art, not gestures.
- **Pull down on Home to advance the week**: it would conflict with the feed's scroll and invite
  accidental weeks.
- **Device-tilt parallax**: needs `expo-sensors` (a new native module, Hard Rule #4, iOS 26 risk),
  and it runs a sensor loop while nothing happens. No.

## 2. Top 10 (impact per effort)

| # | ID | What | Effort | Art | Owner |
|---|---|---|---|---|---|
| 1 | IM1-05 | Bank transfer slider stops stealing scroll | S | 0 | no |
| 2 | IM1-04 | Next Week: one press beat, one land beat | S | 0 | small |
| 3 | IM1-08 | Event choices: select tick on hold, outcome cue on resolve | S | 0 | no |
| 4 | IM1-02 | Wire `refuse` (shake + the empty ring lights) and `warning` | M | 0 | no |
| 5 | IM1-01 | Tap the lit window, screen and lamp on Home | M | 0 | light rule |
| 6 | IM1-06 | Slider detents, thumb grab, hold-to-repeat steppers | S | 0 | no |
| 7 | IM1-10 | Pets react to touch and to Feed/Play/Vet | S | 0 | no |
| 8 | IM1-03 | One haptic grammar through `cue()`, plus a ratchet | M | 0 | sound |
| 9 | IM1-07 | Scrub the Crypto and net-worth charts | M | 0 | no |
| 10 | IM1-09a | Spark commit-line detent | S | 0 | no |

Next in line: IM1-11 (Work and Clinic hotspots), IM1-12 (wallet card press), IM1-15 (a11y gaps),
IM1-09b (native Spark drag), IM1-13 (launcher peek), IM1-14 (hold-to-confirm).

None of the top 10 needs new art, a new native module, a save change or an economy change.

## 3. Owner decisions

1. **Press highlight on glow regions** (IM1-01, IM1-11): may a held finger brighten a mask region?
   Recommended yes: it is the pressed state, transient, and no loop.
2. **Routine taps go silent** (IM1-03): drop the `button_click` sound from menu, launcher and HUD
   taps, as the cue table already says. Recommended yes.
3. **Next Week press haptic** (IM1-04): keep one `medium` impact on press, or follow §3.8 literally
   (nothing on press). Recommended: keep the one impact.
4. **First production use of react-native-gesture-handler** (IM1-09b): native-driven Spark drag via
   the legacy `PanGestureHandler`. Recommended yes, behind an iOS 26 TestFlight check.
5. **Hold-to-confirm on big purchases** (IM1-14): adds friction to a money path. Recommended: try it
   on property and vehicle buys only.
6. **Stock price history** (IM1-07): a scrub on Stocks needs stored weekly prices, which is a
   save-format change (new field, migration, `createTestGameState`). Recommended: not now; scrub
   Crypto and net worth first.
7. **Car turntable** (considered, not recommended): needs regenerated multi-angle car art (about
   1.75 MB) and a higher studio-night ceiling. Recommended: no.
8. **New per-object sounds** (card slide, coin, door): `expo-audio` is in, the WAVs would be about
   10 to 25 KB each and `ASSET_BUDGET_MB` does not count audio. Recommended: not before IM1-03 has
   made the existing seven sounds consistent.
