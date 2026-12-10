# SYSTEM: the design-system layer, measured, and the immersive target

Auditor: SYSTEM (design swarm, 10 Dec 2026). Repo state: `claude/design-immersive-program`
(PR #287 head, binary 2.20.0). Everything below was measured from source in this checkout
unless marked otherwise. All counts are over `app/ components/ src/ contexts/ hooks/`
(`.ts`/`.tsx`, tests excluded): the same net as `scripts/check-ui-ratchet.js`, 471 files.

Ground rule for the whole document: **the chrome stays quiet; the world carries the depth.**
Tokens below are split along that line. "Chrome" tokens (surfaces, text, borders, buttons,
headers) get *more disciplined*. "World" tokens (glows, stages, lit assets, scrims) are new
and are allowed only inside the primitives listed in section 4.

---

## 1. Current state: measurements

### 1.1 Tokens that exist

| Layer | Where | What it has | What it lacks |
|---|---|---|---|
| Colour | `lib/config/theme.ts` | `palette`, `colors.dark/light` (bg, surface, surfaceElevated, surfaceInteractive, surfaceSelected, surfaceInset, border, borderStrong, text x3, overlay, glassBg/Border), `accent` (7 + muted), `financeColors`, `uiPalette`, `actionColors`, `creatorBrand`, `withAlpha()` | glow, scrim, highlight, light direction, an explicit "brand text" colour |
| Type | `lib/config/hierarchy.ts` (`tier1Title`, `tier1Value`, `tier2-4`, `kicker`, `textStyles`), `utils/scaling.ts` (`responsiveFontSize`, `fontScale`) | 6 tier styles, tabular hero number at 28 | a "number hero" above 28, a `maxFontSizeMultiplier` policy, a count-up |
| Space / radius | `utils/scaling.ts` `responsiveSpacing`, `responsiveBorderRadius`, `rhythm` in hierarchy.ts | full ladders, scaled | nothing; adoption is the problem |
| Elevation | `theme.ts` `shadows.sm/md/lg/xl`; `utils/glassmorphismStyles.ts` `getPlatformShadows()` | two independent shadow systems | levels that mean something (fill + border + highlight + shadow as one unit) |
| Motion | `theme.ts` `animation` (micro 100, fast 150, normal 300, slow 500, 3 springs) | durations and springs | easing curves, a "reveal" (~400 ms) tier, a per-event spec, loop policy |
| Identity | `lib/config/statIdentity.ts` | one colour + icon per stat, HUD-matched | nothing; this one is healthy |
| Feedback | `utils/haptics.ts` (7 intents), `utils/soundManager.ts` (7 cues), `utils/feedbackSystem.ts` | a single haptic authority | a cue MAP: which event gets which haptic + sound + motion |

### 1.2 Drift outside tokens

| Metric | Count | Notes |
|---|---|---|
| hex literals `'#xxxxxx'` | **1,226** in 152 files | 182 distinct 6-digit values. `#3B82F6` alone appears 96 times, `#10B981` 109, `#F59E0B` 92, `#EF4444` 84, `#8B5CF6` 60 |
| `rgb(a)(` literals | **1,353** in 181 files | `withAlpha()` exists and is used in 48 files; 21 `+ 'NN'` hex-suffix and 51 `${c}NN` template alpha hacks remain |
| Parallel theme modules | 4 | `Pulse/styles/pulseTheme.ts` (141 lines), `Mail/mailPalette.ts` (115), `Spark/sparkTheme.ts` (55), `Hustle/hustleTheme.ts` (51). These are legitimate "DNA" palettes for in-phone apps, but none derive from `theme.ts` |
| Gradient elements (ratchet) | **104** (ceiling 105, goal 20) | ratchet can be lowered by 1 today |
| Raw `fontSize: N` (ratchet) | **91** (ceiling 91, goal 0) | |
| Heavy weights 700+ (ratchet) | **634** (ceiling 634, goal 540) | 392 x `700`, 151 x `800`, 71 x `bold`, 20 x `900`. Only **2** declarations use `400` |
| Distinct `fontScale(N)` sizes | **34** | half-steps (`11.5`, `12.5`, `10.5`, `13.5`, `9.5`, `14.5`, `15.5`, `8.5`) = **117** uses; one `fontScale(0.5)` |
| `borderRadius` distinct values | **52** | 228 raw numeric, 624 `scale(N)`, 580 via token. Top: 12 (174), 16 (79), 8 (72), 10 (69), 14 (60), 20 (54), 999 (42) |
| `shadowColor:` | 74 in 43 files | 11 distinct `shadowRadius`, 15 distinct `shadowOpacity`. The `shadows.*` token is used **twice** |
| `elevation: N` | 69 in 44 files | Android elevation shadows are always black; the ~15 coloured `shadowColor` "glows" (`#3B82F6`, `#F59E0B`, `#8B5CF6`, `#10B981`) render as grey smudges or nothing on Android |
| `getPlatformShadows(` | 54 in 41 files | the second shadow system |
| `getGlass*(` helpers | 324 calls in 62 files | `getGlassCard` (39 files) is actually a SOLID surface; translucent `getGlassContainer/Button/IconContainer` used in 1/8/17 files, i.e. glass on non-overlays |
| `BlurViewFallback` refs | 45 | no real blur anywhere (see 1.5) |
| Literal animation `duration:` | **154** | **43 distinct values**; only 11 references to `animation.*` tokens. Easing: 10+ curves, incl. three different "emphasized" beziers |

### 1.3 Primitive adoption

| Primitive | Files using | Roll-your-own measure | Verdict |
|---|---|---|---|
| `BaseModal` | 24 files, 25 elements | **81 raw `<Modal>` elements** (82 minus BaseModal's own) in ~53 files | worst gap. Every celebration, sheet and popup has its own chrome |
| `Card` / `cardStyle` | 13 + 11 | hundreds of hand-styled card containers (no reliable static count; `getGlassCard` alone in 39 files) | the feed card is right; nothing else uses it |
| `GradientButton` (now flat primary) | **2 files** | primary/secondary buttons are hand-rolled `TouchableOpacity` fills. VIS2-7 found seven CTA fills before pass 2 | needs a real `Button` |
| `MotionPressable` | 5 files, 10 uses | **632 `<TouchableOpacity>`**, 121 `<Pressable>` | press feedback is inconsistent: opacity-only on 630+ targets |
| `ScreenHeader` / `AppHeader` | 4 / 27 | | fine as chrome |
| `SegmentedControl` | 28 | onboarding pills fixed in pass 2 | healthy |
| `ProgressRing` | 16 files (26 uses, 24 with `ambient={false}`) | | healthy; its ambient loop is the right idea in the wrong default |
| `ProgressBar` | 13 | | |
| `EmptyState` | 21 | | healthy |
| `StatStrip` | 24 | | healthy; has `hero` but tops out at tier1Value 28 |
| `SceneCard` | 5 | | **the only "world" primitive.** Lit WebP + native-driver drift that pauses on blur/background/reduce-motion. This is the pattern to generalise |
| `ImageScrim` | 4 | 4 more hand-rolled flat bands were replaced earlier | healthy |
| `CatalogArt` | 4 | | |
| `AnimatedMoney` | 2 | no count-up anywhere (removed on purpose for the HUD) | |
| `ConfettiBurst` | 4 | | |
| `Gradient` (SVG) | 55 files | 104 elements | mostly decorative; ratchet goal 20 |
| `useReducedMotion` | 64 files | | good coverage, but see loops below |

### 1.4 Motion and feedback

- **Engine.** `react-native-reanimated` was removed (iOS 26 TurboModule crash, `babel.config.js`).
  All motion is RN `Animated`: 202 `timing/spring` calls, 184 `useNativeDriver: true`, 12 `false`.
  `MotiStub` (5 files) is a moti-shaped wrapper over `Animated`. No Lottie, Skia, expo-image,
  expo-sensors. **Every new primitive must run on `Animated` + native driver (opacity and
  transform only).**
- **Loops.** 39 `Animated.loop(` in 24 files. All 24 check reduce motion. **Only 2 of the 24**
  (`SceneCard`, `VectorAvatar`) pause when the screen loses focus or the app backgrounds. The
  other 22 (HUD glow, `PrestigeButton`, `GoldStoreButton`, `ClaimableBadge`, `AdRewardOrb`,
  `Skeleton`, Pulse `StoriesRail`, ...) keep animating behind other tabs and modals. That is a
  battery cost today, and it multiplies once glows become common.
- **Haptics.** 102 call sites: light 33, medium 27, success 21, selection 8, error 8, heavy 3,
  warning 2. One authority (`utils/haptics.ts`), toggle respected. No map from event to intent.
- **Sound.** 7 cues in `utils/soundManager.ts`: `button_click`, `success`, `error`,
  `notification`, `money`, `level_up`, `week`. `week` fires from `GameAudioBridge` on a committed
  tick; `level_up` from 3 places (promotion, skill tree, creator recap); `button_click`/`success`/
  `error`/`notification` via `useFeedback()`. **`money` has zero callers** (`playMoney()` is dead):
  the cue a money game most needs is never played.
- **Next Week.** Spinner on the HUD button while advancing, `week` sound, HUD vitals animate
  their ring values (`TopStatsBar.tsx:317-339`, JS timing), `AnimatedMoney` pops, and
  `WeekChangeToast` slides 8 pt in 180 ms and holds 2.6 s. Functional and honest, but it reads as
  a notification, not a moment: nothing in the world changes, no number counts, no glow.
- **Success moments.** Rich in `PromotionCelebrationModal` and `PrestigeModal`; everything else
  is a toast or `gameAlert` (see `tasks/premium-experience-2026-10-05.md`, still open:
  MilestoneSheet, CountUp, purchase moment).
- **Cheap vs premium today.** Cheap: opacity-only press on 630+ touchables; 43 unrelated
  durations; coloured shadow glows that vanish on Android; spin-loader as the only Next Week
  feedback; translucent "glass" over content with no blur (reads as dirty overlay). Premium:
  `SceneCard` drift, `ProgressRing` sweep, `MotionPressable` (0.975 scale, 140 ms),
  `PromotionCelebrationModal`.

### 1.5 Platform facts that constrain the target

| Capability | Status in this build | Consequence |
|---|---|---|
| New Architecture | **on** (`android/gradle.properties:38 newArchEnabled=true`; Expo 54 default on iOS) | RN 0.81 core styles below are available |
| `boxShadow` style (colour, spread, inset) | core RN 0.81, new-arch only. Types at `StyleSheetTypes.d.ts:435` | one shadow implementation for iOS, Android (API 28+) and web; **coloured glows finally render on Android**. Experimental: needs a device check before it replaces `shadow*`/`elevation` |
| `experimental_backgroundImage` (linear + **radial** gradients) | core RN 0.81 (`processBackgroundImage.js:130`) | native radial glows with no SVG node. Experimental, and react-native-web support is unverified, so ship the SVG path first and treat this as an optimisation |
| `filter` (`blur`, `drop-shadow`, `brightness`) | core RN 0.81 | Android 12+ only for blur/drop-shadow; iOS supports a subset. **Do not build on it**; at most `brightness` for a lit/unlit state, verified per platform |
| `react-native-svg` gradients (linear + radial) | installed, proven (`Gradient`, `ImageScrim`, `ProgressRing`, `DeepLifePlusUpsell`) | the safe default for glows and scrims on all three platforms |
| Real backdrop blur (`expo-blur`) | in `package.json` (~15.0.8) so it is linked, but **zero live imports** since the May 2026 P0-7 record blamed it for an iOS 26 hard abort (`tasks/archive/2026-05/critical-bugs-2026-05-29.md:100`) | glass = fill-based in this program. A real-blur spike is possible without a new binary, but only behind a flag and a TestFlight check (section 5.3) |
| iOS 26 Liquid Glass (`expo-glass-effect`) | listed in Expo 54's bundled modules (`~0.1.10`), **not installed** | new native module = new binary + exactly the TurboModule class that crashed before. **Out of scope** for this program; revisit for the tab bar only, after a native release |
| Device tilt parallax | needs `expo-sensors` (not installed, native, battery) | replaced by **scroll-linked parallax** (`Animated.event`, native driver), zero deps |
| Images | RN `<Image>`, no `resizeMethod` anywhere, no expo-image | big WebP decodes at full size on Android. Shipped payload **33.7 MB / 45 MB** (`scripts/lib/assetBudget.js`), 402 images: 11.3 MB of headroom for the whole immersive program |
| Fonts | system (SF / Roboto); 5 `AvenirNext-*` uses are iOS-only and fall back silently on Android | keep system fonts; delete the Avenir names |

### 1.6 Accessibility on the dark canvas (WCAG 2.1, computed)

Contrast of current tokens against `bg #071321` / `surface #102235` / `surfaceElevated #243B53`:

| Token | bg | surface | elevated | Verdict |
|---|---|---|---|---|
| text `#FFFFFF` | 18.7 | 16.1 | 11.5 | pass |
| textSecondary `#CBD5E1` | 12.6 | 10.9 | 7.8 | pass |
| textMuted `#A3B1C6` | 8.6 | 7.4 | 5.3 | pass |
| accent.muted `#7C8BA1` | 5.4 | 4.7 | **3.3** | icons only on elevated |
| palette.primary `#168BFF` | 5.5 | 4.7 | **3.4** | not for small text on elevated |
| accent.info `#3B82F6` (96 literals) | 5.1 | **4.4** | **3.1** | **fails AA as body text on cards** |
| accent.danger `#EF4444` | 5.0 | **4.3** | **3.1** | **fails AA as text on cards**; `dangerLight #F87171` passes (5.8) |
| accent.purple `#A855F7` | 4.7 | **4.1** | **2.9** | fails on cards |
| success `#10B981` / warning `#F59E0B` / gold | 6.4 / 7.5 / 10.5 on surface | | | pass |
| white on actionColors.primary `#0864C8` | | | | 5.7, pass |
| white on palette.primary `#168BFF` | | | | **3.4, fails** for a 15 pt label |
| **surface vs bg** | | 1.16 : 1 | | **the "muddy navy on navy" problem in one number.** Cards separate from the canvas only by a 10% white hairline |

- **Dynamic type.** `fontScale()` scales with screen WIDTH only; the OS text-size setting
  multiplies on top (RN default `allowFontScaling`). There is no global cap: only 32
  `maxFontSizeMultiplier` props (values 1.2-1.6) in 15 files. The HUD, tab bar, chips and
  segmented controls are the surfaces that break at accessibility sizes.
- **Touch targets.** `touchTargets.minimum = scale(44)` exists; `hitSlop` appears in 92 files,
  which is how most small targets get to 44. `__tests__/render/touchTargetsAndConfirm.test.ts`
  guards some. Fine as is; new primitives must meet 44 x 44 without `hitSlop`.
- Screen-reader basics are widespread (715 `accessibilityRole`, 711 `accessibilityLabel`).

---

## 2. Gaps for the immersive direction

1. **No depth vocabulary.** Shadows are two systems with 11 radii and 15 opacities; nothing
   says "this is level 2". Surfaces separate from the canvas at 1.16 : 1. There is no
   highlight, no light direction, no ambient glow token.
2. **No "world" primitives except `SceneCard`.** Lit assets, glows, active-state masks, big
   numbers and stages are hand-built per screen or absent.
3. **Glass is on the wrong things.** Translucent helpers sit on cards and icon chips; overlays
   (81 raw modals) each pick their own scrim and fill.
4. **Motion has no spec.** 43 durations, 10 curves, no reveal tier, no count-up, 22 loops that
   never pause.
5. **Feedback has no map.** Haptic intents and sound cues are chosen per call site; the money
   cue is dead.
6. **One accent is a rule without a token.** Three blues (`#168BFF` brand, `#3B82F6` info,
   `#0864C8` fill) and no token for "brand-coloured text", so call sites reach for `#3B82F6`,
   which fails AA on cards.
7. **Type has too many steps and too much weight.** 34 sizes, 117 half-steps, 634 heavy
   weights; and no number style bigger than 28 for the "numbers as heroes" bar.

---

## 3. Target tokens

All new tokens go in **`lib/config/depth.ts`** (new, colour/elevation/glow/scrim/light) and
**`lib/config/motion.ts`** (new, durations/easings/cue map), re-exported from `theme.ts` so the
existing import line keeps working. Geometry stays in `utils/scaling.ts` (the rule recorded in
`theme.ts`: no raw ladder twins). Dark is the designed theme; every token has a light value
that is *flat* (glows off, highlight off), because light mode is a legacy path, not a target.

### 3.1 Canvas, surfaces and elevation (chrome)

One unit per level: fill + border + top highlight + shadow. Never set one without the others;
the `DepthCard` primitive is the only intended consumer.

| Token | Fill | Border (1 px, all four sides) | Top highlight (inset) | Shadow (`boxShadow`, legacy fallback in 5.2) | Use |
|---|---|---|---|---|---|
| `elevation.e0` canvas | `#071321` (unchanged) | none | none | none | screen background |
| `elevation.e1` card | `#132840` (was `#102235`; 1.26 : 1 vs canvas) | `rgba(255,255,255,0.08)` | `inset 0 1px 0 rgba(255,255,255,0.06)` | `0 1px 2px rgba(0,0,0,0.35)` | feed cards, list groups |
| `elevation.e2` raised | `#1A3350` (1.45 : 1) | `rgba(255,255,255,0.12)` | `inset 0 1px 0 rgba(255,255,255,0.08)` | `0 4px 12px rgba(0,0,0,0.40)` | the ONE tier-1 card per screen, selected rows, popovers |
| `elevation.e3` overlay | `glass.sheet` (3.4) | `rgba(255,255,255,0.14)` | `inset 0 1px 0 rgba(255,255,255,0.10)` | `0 12px 32px rgba(0,0,0,0.55)` | sheets, modals, toasts, the floating tab bar |
| `elevation.e4` moment | `#1A3350` | `rgba(255,255,255,0.16)` | same as e3 | `0 20px 48px rgba(0,0,0,0.60)` + optional `glow.*` | celebration sheets only |
| `elevation.inset` | `#0B1B2C` (existing `surfaceInset`) | `rgba(255,255,255,0.06)` | none | `inset 0 1px 2px rgba(0,0,0,0.4)` | wells, inputs, segmented track |

Rules:
- **Light comes from above** (`light.direction = 'top'`): highlights are always on the top edge,
  shadows always fall straight down (`x = 0`, `y > 0`). This matches the bake rig's upper-left
  key closely enough that UI chrome and baked assets agree; do not offset UI shadows sideways.
- Contrast check for e1/e2 (computed): `textMuted` 6.9 / 5.9, `dangerLight` 5.4 / 4.7,
  `accent.brandText` (below) 5.4 / 4.7: all pass AA.
- Nesting: a child is at most one level above its parent; never e2 inside e2. No shadow on
  anything inside a card (the blueprint's "containers inside containers" finding).
- Radii: `radius.card = responsiveBorderRadius.lg (12)`, `radius.sheet = xl (16)` top corners
  only, `radius.control = md (8)`, `radius.pill = full`, `radius.stage = 2xl (20)`. Five values.
  Every other radius is drift (52 distinct today).

### 3.2 The one accent

| Token | Value | Use | Contrast |
|---|---|---|---|
| `accent.brand` | `#168BFF` (existing `palette.primary`) | icons, rings, focus, active segment icon, **glow colour** | 4.7 on e0-surface, UI-component 3:1 everywhere |
| `accent.brandText` (new) | `#4D9FFF` | any text that is brand-coloured (links, "See all", tonal button label) | 5.4 on e1, 4.7 on e2 |
| `accent.fill` | `#0864C8` (existing `actionColors.primary`) | the filled primary button, ONE per viewport | white label 5.7 |
| `accent.tint` | `withAlpha(brand, 0.14)` + border `withAlpha(brand, 0.35)` | tonal/secondary button, selected chip | |
| `accent.info` | **deprecated for text**; map literal `#3B82F6` to `brand` (icons) or `brandText` (text) | | 4.4 on cards (fails) |

Semantic colour stays for meaning only: `success #10B981`, `warning #F59E0B`,
`danger #EF4444` for fills/icons, **`dangerText #F87171`** (new alias of `dangerLight`) for
any red text on a card. `accent.purple` becomes `premiumText #C084FC` (5.5 on e1) for text and
is only legal on premium/identity surfaces. Category hues (`financeColors`, `STAT_IDENTITY`,
the four in-phone app palettes) are identity, not accent: icons, chips, rings, glows inside a
`HeroStage`, never button fills and never card borders.

### 3.3 World tokens: glow, scrim, highlight

| Token | Value | Notes |
|---|---|---|
| `glow.ambient` | radial, centre `withAlpha(hue, 0.22)` -> edge 0, diameter 1.4 x stage width, centred 35% from top | the soft pool behind a hero object. `hue` defaults to `accent.brand`; a scene may pass its identity hue |
| `glow.ambientQuiet` | same, alpha 0.12 | behind secondary stages, and the default under Reduce Transparency |
| `glow.active` | outer `boxShadow 0 0 20px 2px withAlpha(hue, 0.45)` + inner fill linear `withAlpha(hue,0.28) -> withAlpha(hue,0.10)` top-to-bottom | "lit from within": the Atlas active state. For masked asset regions, the same hue drives `GlowMask` |
| `glow.critical` | `glow.active` with `accent.danger`, alpha 0.35 | replaces the HUD's hand-rolled vital glow |
| `scrim.image` | `ImageScrim` curve (t squared), `strength 0.72`, colour `#071321` | unchanged, now named |
| `scrim.modal` | `rgba(2, 8, 16, 0.64)` | replaces `colors.dark.overlay` (0.6 black) and the per-modal scrims |
| `scrim.stageTop` / `scrim.stageBottom` | linear `#071321` 0 -> 1 over 24% of stage height | blends a stage into the canvas so there is no box edge |
| `highlight.rim` | `rgba(255,255,255,0.10)` 1 px | the top-edge highlight in 3.1 |
| `light.key` | `'upper-left'` | documentation token for the bake rig (`art/game-assets-v1/source`): key upper-left, soft fill, rim from behind, AO in seams, transparent background, rendered at 3x |

### 3.4 Glass (overlays only)

| Token | Value | Allowed on |
|---|---|---|
| `glass.sheet` | fill `rgba(19, 40, 64, 0.92)`, border/highlight from `e3` | bottom sheets, modals, popovers |
| `glass.bar` | fill `rgba(11, 27, 44, 0.88)`, top hairline `rgba(255,255,255,0.10)` | floating tab bar, sticky composer, the decisions pill |
| `glass.toast` | fill `rgba(26, 51, 80, 0.94)` | toasts, `WeekChangeToast` |

Rules: glass only on things that float over other content. **Never on cards, chips, icon
bubbles or list rows** (those are e1/e2/inset). Opacity is high (0.88-0.94) on purpose: with no
real blur, a low-alpha fill over busy content is what reads as "dirty overlay". Under
Reduce Transparency (`AccessibilityInfo.isReduceTransparencyEnabled`, iOS) fills go to 1.0.

### 3.5 Type additions

| Token | Size / line | Weight | Extras | Use |
|---|---|---|---|---|
| `number.hero` (new) | `fontScale(40)` / 46 | 600 | tabular, letterSpacing -0.8, `maxFontSizeMultiplier 1.2` | the ONE hero number in a `NumberHero` (net worth, take-home, a milestone ordinal) |
| `number.large` | = `tier1Value` (28/34, 600, tabular) | | | secondary hero / stage caption |
| `number.medium` (new) | `fontScale(20)` / 26 | 600 | tabular | stat tiles, list-row values |
| `number.delta` (new) | `fontScale(13)` / 18 | 500 | tabular, colour by sign, never green/red for 0 | "+$420 this week" |

The type ladder is frozen at **10, 11, 12, 13, 14, 15, 16, 18, 20, 24, 28, 34, 40** (13 steps,
from 34). Half-steps snap down (11.5 -> 11, 12.5 -> 12, 13.5 -> 13); visual difference is under
a pixel on a 375 pt screen. Weight policy: 400 body, 500 metadata, 600 titles and numbers,
700 only for `tier1Title` and the `display` style. 800/900 are retired.

`maxFontSizeMultiplier` policy (new constants `textCaps` in `hierarchy.ts`):
`chrome: 1.3` (HUD, tab bar, chips, segmented, button labels), `body: 2.0`,
`number: 1.2` (hero numbers already big), `kicker: 1.3`. Applied by the primitives and by
spreading `textCaps` props; a global `Text.defaultProps` is not available on React 19.

### 3.6 Motion tokens (`lib/config/motion.ts`)

| Token | Value | Replaces |
|---|---|---|
| `duration.instant` | 0 | reduce-motion target for every row |
| `duration.press` | 120 | 100/140/150/160/180 press values |
| `duration.fast` | 180 | small state changes, toast in |
| `duration.base` | 260 | sheet, tab content, card reveal |
| `duration.reveal` | **400** | the Atlas "watch it light up": active-state glow, stage enter, number land |
| `duration.celebrate` | 700 | count-ups, milestone entrances |
| `duration.ambientCycle` | 3600 | half-cycle of idle drift/pulse loops (SceneCard's value) |
| `easing.standard` | `Easing.bezier(0.2, 0, 0, 1)` | ease-out for everything entering or changing |
| `easing.emphasized` | `Easing.bezier(0.16, 1, 0.3, 1)` | reveals, count-ups (the curve already used in 3 places) |
| `easing.exit` | `Easing.bezier(0.4, 0, 1, 1)` | leaving |
| `easing.ambient` | `Easing.inOut(Easing.sin)` | loops |
| `spring.snappy / gentle` | existing | `bouncy` retired (overshoot reads as toy) |

Keep `animation.micro/fast/normal/slow` as deprecated aliases (100/150/300/500) so
`MotiStub` and `usePressableScale` keep compiling; move them to the new names in the same
change that adds `motion.ts`.

### 3.7 Feedback cue map (`motion.ts` `cues`)

One table decides motion + haptic + sound per event. Call sites ask for the event
(`cue('purchase')`), never for a haptic or sound by name.

| Event | Motion | Haptic | Sound | Notes |
|---|---|---|---|---|
| `press` | scale 0.97, `duration.press` | none | none | routine taps are silent (current `MotionPressable` rule) |
| `select` (segment, chip, toggle) | indicator slide `duration.fast` | `selection` | none | |
| `confirm` (primary action accepted) | button settle | `light` | `button_click` | |
| `refuse` (gate said no) | shake 6 pt x2, 240 ms | `warning` | `error` | already the TopStatsBar pattern |
| `weekAdvance` | see 3.8 | `light` on land | `week` | |
| `moneyIn` (salary lands, sale, payout >= 1% of net worth) | `NumberHero` count-up | `success` | **`money`** (revives the dead cue) | under 1%: no sound, delta chip only |
| `moneyOut` large (purchase >= 5% of cash) | count-down `duration.reveal` | `medium` | none | |
| `purchase` (item acquired) | asset `HeroStage` enter + `glow.active` | `success` | `success` | replaces plain `gameAlert` |
| `levelUp` (promotion, skill, chapter) | `MilestoneSheet` | `success` | `level_up` | |
| `warning` (vital low) | `glow.critical` single pulse, no loop | `warning` | `notification` | once per crossing, not per week |
| `failure` (fired, arrested, scam) | sheet with no glow, `duration.base` | `error` | `error` | |
| `death` / `prestige` | full-screen moment | `heavy` | `level_up` (prestige) / none (death) | |

### 3.8 Next Week, specified

1. Press: `press` cue; button shows a 2 px progress sweep along its own border (not a spinner).
2. On commit: HUD vitals animate to new values over `duration.reveal` with `easing.emphasized`
   (today JS timing; move to `scaleX` on a native-driven fill where the ring allows, otherwise
   keep JS but only for the 3 vitals).
3. Cash in the HUD: `NumberHero`-style count over `duration.celebrate` when the change is
   >= 1% of cash, else the current pop. Reduce Motion: jump.
4. `WeekChangeToast` stays (it is the accessible summary) but rides `glass.toast` and enters
   with `duration.fast` / `easing.standard`.
5. If the visible screen has a `HeroStage`, its glow does one `duration.reveal` breath
   (0.12 -> 0.22 -> 0.12). The world reacts to time passing; the chrome does not move.
6. Haptic `light` and sound `week` fire once, when the numbers land, not on press.

---

## 4. Target primitives

All live in `components/ui/` (chrome) or `components/stage/` (world, new). All: native driver
only, `useReducedMotion`, pause loops on blur/background (lift `SceneCard`'s
`useIsFocused` + `AppState` pair into a shared `hooks/useAmbientActive.ts`), 44 pt targets,
no one-sided borders (Hard Rule #7), no raw `fontSize`.

### 4.1 World

**`<HeroStage>`** (`components/stage/HeroStage.tsx`). The lit object on its ambient pool.

```ts
interface HeroStageProps {
  source: ImageSourcePropType;          // baked 3x transparent WebP
  hue?: string;                          // glow colour; default accent.brand
  size?: 'hero' | 'card' | 'thumb';      // stage heights: scale(220) / scale(120) / scale(56)
  glow?: 'ambient' | 'quiet' | 'none';   // default 'ambient' for hero, 'quiet' otherwise
  active?: boolean;                       // adds glow.active ring under the object
  idle?: 'drift' | 'none';               // SceneCard's 2 pt / 1% drift; default 'drift' for hero
  parallax?: Animated.Value;              // a ScrollView scrollY; object moves at 0.15x, glow at 0.05x
  scrimEdges?: boolean;                   // scrim.stageTop/Bottom so the stage has no box edge
  accessibilityLabel?: string;            // decorative by default (hidden from a11y)
  children?: React.ReactNode;             // overlay slot (badge, caption)
}
```
Composition: `View` (no background) > SVG radial glow (one node) > `Animated.View`
(drift/parallax transforms) > `Image` (`resizeMode="contain"`, `resizeMethod="resize"` on
Android, `fadeDuration={0}`). Reduce Motion: no drift, no parallax, glow static. Light mode:
glow off. **Replaces** `SceneCard`'s internals (SceneCard becomes `HeroStage size="card"` + copy).
Tilt is deliberately absent (needs `expo-sensors`); `parallax` covers the depth cue.

**`<GlowMask>`** (`components/stage/GlowMask.tsx`). Tint/glow one baked region for an
active state.

```ts
interface GlowMaskProps {
  base: ImageSourcePropType;       // the lit object
  mask: ImageSourcePropType;       // same-size white-on-transparent region mask (baked with the asset)
  hue: string;
  intensity?: number;              // 0-1, animated; default 1 when active
  active: boolean;
  transition?: 'reveal' | 'instant';
}
```
Implementation without native code: render `mask` as an `Image` with `tintColor={hue}` at
`opacity = intensity * 0.85`, stacked over `base`, plus a second copy of the mask with
`tintColor` and a soft outer glow (`boxShadow` or a pre-blurred mask variant baked by the
pipeline: `<name>.glow.webp`). The pre-blurred variant is the safe route on every platform;
it is ~10-20 KB per mask at 512 px. Turning on: opacity 0 -> 1 over `duration.reveal`,
`easing.emphasized`. Reduce Motion: instant. Bake contract for the art pipeline: every
maskable asset ships `name.webp`, `name.mask-<part>.webp`, `name.glow-<part>.webp`, same canvas.

**`<NumberHero>`** (`components/ui/NumberHero.tsx`). Tabular big number with count-up.

```ts
interface NumberHeroProps {
  value: number;
  format?: (n: number) => string;   // default formatMoney
  size?: 'hero' | 'large' | 'medium';
  label?: string;                   // kicker above
  delta?: { value: number; caption?: string }; // number.delta line, neutral at 0
  countUp?: boolean;                // default false; true only for moments and weekAdvance
  from?: number;                    // default previous rendered value
  tint?: string;                    // semantic only
}
```
Count-up uses one `Animated.Value` with a listener that sets text at most every 32 ms
(30 fps, not 60: a JS-thread text update is the one non-native animation allowed, and it must
be cheap). `accessibilityLabel` is always the final value; `accessibilityLiveRegion="polite"`.
Reduce Motion: no count. Width is reserved with the final string so layout does not jump.

**`<MilestoneSheet>`** (`components/stage/MilestoneSheet.tsx`). The one celebration frame
(from `tasks/premium-experience-2026-10-05.md`): `HeroStage size="hero"` + `NumberHero`
ordinal/amount + one noun line + one accent line + `StatStrip` of 3 + one primary "Keep going".
`elevation.e4`, `scrim.modal`. Props: `{ visible, onClose, asset, hue, number, numberFormat,
title, accentLine, stats: StatTileProps[3], ctaLabel?, cue: 'levelUp'|'purchase'|'moneyIn' }`.
Fires its cue when the number lands.

**`<SceneHeader>`** (`components/stage/SceneHeader.tsx`). A tab's top band that is world,
not chrome: a short `HeroStage` (scale(140)) behind the screen title, `scrim.stageBottom`
fading into the canvas, title in `tier1Title`, optional `NumberHero size="large"` on the
right. Props: `{ title, subtitle?, scene: ImageSourcePropType, hue?, number?: NumberHeroProps,
scrollY?: Animated.Value, right?: ReactNode }`. Collapses to `ScreenHeader` height on scroll
(native-driven translate + opacity). Use on the five tabs, not inside in-phone apps (those keep
their own DNA headers via `AppHeader`).

### 4.2 Chrome

**`<DepthCard>`** (`components/ui/DepthCard.tsx`). `Card` with levels.

```ts
interface DepthCardProps {
  level?: 'e1' | 'e2' | 'inset';      // default e1
  onPress?: () => void;               // becomes MotionPressable; press cue
  selected?: boolean;                 // e2 + accent.tint border
  state?: 'success' | 'warning' | 'danger'; // full four-sided border in the semantic colour
  padding?: 'none' | 'compact' | 'md';
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}
```
`Card` and `cardStyle` become thin re-exports of `DepthCard level="e1"` so the 13 + 11 users
move for free. `getGlassCard()` returns the e1 style, so its 39 files move for free too.

**`<Sheet>`** (`components/ui/Sheet.tsx`). The overlay primitive; `BaseModal` becomes a wrapper
around it (keeps its API for its 24 users).

```ts
interface SheetProps {
  visible: boolean;
  onClose: () => void;
  variant?: 'bottom' | 'center' | 'fullscreen';  // default 'bottom'
  title?: string; subtitle?: string;
  hero?: React.ReactNode;        // optional HeroStage slot above the title
  footer?: React.ReactNode;      // sticky, holds the ONE primary Button
  dismissible?: boolean;         // scrim tap + swipe-down (gesture-handler, already installed)
  maxHeightFraction?: number;    // default 0.9
  testID?: string;
  children: React.ReactNode;
}
```
Fill `glass.sheet`, `elevation.e3`, `scrim.modal`, enter `translateY` 24 -> 0 + opacity over
`duration.base`/`easing.standard`, exit `duration.fast`/`easing.exit`. Reduce Motion: fade only.
Uses RN `Modal` with `animationType="none"` (motion is ours), `statusBarTranslucent`,
`navigationBarTranslucent` on Android.

**`<Button>`** (`components/ui/Button.tsx`). The one button.

```ts
interface ButtonProps {
  label: string;
  onPress: () => void;
  emphasis?: 'primary' | 'secondary' | 'plain' | 'destructive'; // destructive = dangerText label on tint, never a red fill
  size?: 'md' | 'lg';             // heights 44 / 52, min width 44
  icon?: React.ReactNode; iconRight?: React.ReactNode;
  loading?: boolean; disabled?: boolean;
  fullWidth?: boolean;
  cue?: CueName;                  // default 'confirm' for primary, none otherwise
  accessibilityLabel?: string;
}
```
`primary` = `accent.fill`, white 600 label, `maxFontSizeMultiplier 1.3`; `secondary` =
`accent.tint` + `brandText`; `plain` = `brandText` only. Press = `MotionPressable`.
`GradientButton` and `LoadingButton` re-export it.

**`<Glow>`** (`components/stage/Glow.tsx`). The building block under `HeroStage` and active
states, exported for the few places that need a pool without an asset (HUD critical vital,
the tier-1 card on Home). `{ hue, shape: 'radial'|'ring', size, intensity, animated?: 'breath'|'none' }`.
SVG radial, one node; `breath` is a native opacity loop gated by `useAmbientActive`.

Keep as is: `ScreenHeader`, `AppHeader`, `SegmentedControl`, `ProgressRing` (flip `ambient`
default to `false`, it is passed `false` 24 of 26 times), `EmptyState`, `StatStrip` (add
`hero` -> `NumberHero`), `ImageScrim`, `Chip`, `CatalogArt` (route through `HeroStage
size="card"` when the art is a baked object), `MotionPressable`.

---

## 5. Rules

### 5.1 Glass and elevation

1. Canvas e0 has no border and no shadow. Everything the player reads sits on e1.
2. One e2 per screen: the tier-1 element from `lib/config/hierarchy.ts`. A second e2 means the
   screen has two dominant things; fix the hierarchy, not the token.
3. e3/glass only on things that float. e4 only inside `MilestoneSheet`.
4. Glows only inside `HeroStage`, `GlowMask`, `Glow`, and the active state of a `DepthCard`
   that is the tier-1 element. Never behind text-only cards, never on buttons.
5. Coloured `shadowColor` is banned: use `glow.*` (it renders on Android; `shadowColor` does not).
6. At most **one ambient loop on screen** at a time (the hero stage), and none while a sheet
   is open over it.

### 5.2 Shadow implementation

`depth.ts` exports `elevationStyle(level)`. Phase A returns the legacy props
(`shadowColor/Offset/Opacity/Radius` + `elevation`) plus `boxShadow` on web, i.e. today's
behaviour, one source. Phase B (after a device check on iOS 26 and an Android 9-14 spread)
switches native to the RN 0.81 `boxShadow` string, which is what makes the inset highlight and
coloured glows render on Android. If Phase B fails on a device class, the highlight falls back
to a 1 px absolutely positioned `View` at the top edge (a full-width structural hairline, which
Hard Rule #7 allows; it is not a side stripe).

### 5.3 Blur

Not in this program by default. Optional spike, owner's call: a `RealBlur` leaf that
lazy-`require`s `expo-blur` in a try/catch behind `EXPO_PUBLIC_REAL_BLUR === 'true'`
(`=== 'true'` opt-in like every native-SDK flag, per CLAUDE.md §4.6), used only by `Sheet` and
the tab bar on iOS, verified on an iOS 26 TestFlight build before the flag ships on. Android and
web keep `glass.*` fills permanently (Android blur is the most expensive thing on the list for
mid-range devices).

### 5.4 Performance budgets

| Budget | Limit | How it is checked |
|---|---|---|
| Image payload | stays under the 45 MB ratchet; **the immersive program gets 8 MB of the 11.3 MB headroom**, the rest is margin | `scripts/preflight-check.js` §11 |
| Per baked asset | hero 720 px wide max (240 pt x 3), card 360 px, thumb 168 px; WebP q80; mask/glow variants 512 px max. Target <= 60 KB hero, <= 25 KB card | add to `scripts/convert-assets-to-webp.js` |
| Decoded images on screen | <= 6 hero-or-card images; Android `resizeMethod="resize"` always | `HeroStage` enforces size presets |
| Ambient loops | <= 1 visible; 0 when unfocused/backgrounded/sheet open | `useAmbientActive`, new ratchet metric (6.2) |
| JS-driven animations | only `NumberHero` text and the HUD vitals; everything else native driver | `useNativeDriver: false` count ratchet (today 12) |
| Shadows | <= 1 shadowed element per list row; no shadow on Android inside a `FlatList` row (overdraw) | `DepthCard` drops the shadow when `inList` |
| SVG nodes | one SVG per glow, no SVG inside list rows except `ProgressRing`/sparklines | review |
| Frame budget | Next Week land sequence holds 55+ fps on a mid-range Android (Pixel 4a / Galaxy A52 class) in a release build | manual device check, recorded in the jury doc |

### 5.5 Accessibility

1. Text on e1/e2 uses `text`, `textSecondary`, `textMuted`, `brandText`, `dangerText`,
   `premiumText`, `success`, `warning`. `#3B82F6`, `#EF4444` and `#A855F7` are not text colours.
2. Every glow and colour state also has a non-colour signal (icon, word, weight). Identity says
   which; state says how (the `statIdentity` / `vitalState` rule, unchanged).
3. `textCaps` on every text style a primitive owns; `chrome` caps (1.3) on HUD, tab bar, chips,
   segmented and button labels. Body text may grow to 2.0.
4. Targets 44 x 44 pt from the primitive's own box (no `hitSlop` dependence in new primitives).
5. Reduce Motion: every row of 3.6/3.7 has an `instant` path; loops stop; count-ups jump; parallax
   off. Reduce Transparency: glass fills opaque, glows at `ambientQuiet`.
6. Decorative stages are hidden from screen readers; `NumberHero` announces the final value.

---

## 6. Migration with the ratchets

The repo already has the mechanism: `scripts/check-ui-ratchet.js` (ceiling may only fall, CI in
`.github/workflows/quality-ratchets.yml`, part of `npm run preflight`). Extend it; do not add a
second gate.

### 6.1 Lock today's win

`gradientElements` is at 104 against a ceiling of 105: lower the ceiling to 104 in the first commit.

### 6.2 New metrics (ceilings = today's measured counts; goals = target)

| Metric key | Pattern (same style as the existing three) | Ceiling now | Goal |
|---|---|---|---|
| `hexLiterals` | `/'#[0-9A-Fa-f]{3,8}'/g` (UI dirs only; theme files are in `lib/`) | 1226 | 150 (in-phone app DNA palettes) |
| `rgbaLiterals` | `/rgba?\(/g` | 1353 | 100 |
| `alphaSuffixHacks` | `/\+ ?'[0-9A-Fa-f]{2}'\|\$\{[\w.]+\}[0-9A-Fa-f]{2}`/g` | 73 (measure on commit) | 0 |
| `rawModals` | `/<Modal\b/g` | 82 | 3 (Sheet, AlertHost, one system dialog) |
| `rawTouchables` | `/<TouchableOpacity\b/g` | 632 | 150 (in-phone apps may keep theirs) |
| `rawShadowColor` | `/shadowColor:/g` | 74 | 0 (only `depth.ts`, which is in `lib/`) |
| `rawElevation` | `/elevation:\s*\d/g` | 69 | 0 |
| `durationLiterals` | `/duration:\s*\d/g` | 154 | 20 |
| `halfStepFontScale` | `/fontScale\(\d+\.5\)/g` | 117 | 0 |
| `rawBorderRadius` | `/borderRadius:\s*\d/g` | 228 | 0 |
| `unpausedLoops` | files with `Animated.loop(` and no `useAmbientActive\|useIsFocused\|AppState` | 22 | 0 |
| `jsDrivenAnimations` | `/useNativeDriver:\s*false/g` | 12 | 4 |

Each metric gets the same `{ max, goal, pattern }` shape and the same "lower in the commit that
earns it, never raise" comment. `unpausedLoops` is a per-file predicate, so `measure()` gains a
second, file-level counter type; keep it 15 lines.

### 6.3 Order of work (each step lowers ceilings in its own commit)

1. **Tokens, no visual change.** Add `depth.ts`, `motion.ts`, `textCaps`, `accent.brandText`,
   `dangerText`, `premiumText`; alias the old names. Add the ratchet metrics at today's counts.
   Unit tests: contrast of every text token on e0/e1/e2 >= 4.5 (a 20-line luminance helper),
   type ladder membership, `elevationStyle` shape per platform.
2. **Re-point the shared helpers** so drift falls without touching screens: `cardStyle`,
   `getGlassCard`, `getPlatformShadows`, `shadows.*` all return `elevationStyle()`;
   `getGlassContainer/Button/IconContainer` return e1/inset (they are on non-overlays);
   `ProgressRing ambient` default false; `MotionPressable` and `usePressableScale` read
   `motion.ts`. Lowers `rawShadowColor`/`rawElevation` only where call sites used the helpers;
   the visual delta is the surface lift (1.16 -> 1.26) and must be screenshot-checked.
3. **`useAmbientActive` + loop sweep.** Mechanical, 22 files; `unpausedLoops` 22 -> 0.
4. **`Sheet` + `Button` + `DepthCard`.** `BaseModal`, `GradientButton`, `LoadingButton`, `Card`
   become wrappers. Then migrate the 81 raw modals in batches by folder (celebrations first,
   because they become `MilestoneSheet`). `rawModals` falls per batch.
5. **World primitives.** `Glow`, `HeroStage` (SceneCard re-implemented on it, so 5 users
   prove it), `NumberHero`, `MilestoneSheet`, `GlowMask`, `SceneHeader`. Each lands with a render
   test (`__tests__/render/`), a Reduce Motion test, and a `useAmbientActive` test.
6. **Feedback map.** `cue()` over `haptics.ts` + `soundManager`; route `useFeedback()` through
   it; wire `moneyIn` so `money` plays. Then Next Week per 3.8.
7. **Screen passes** (owned by the screen auditors' plans) consume only these primitives. A
   screen pass that needs a new hex, radius, duration or shadow is a sign the primitive is
   missing something: add it to the primitive, not the screen.
8. **Literal sweeps** last and mechanical: `#3B82F6` -> `accent.brand/brandText` (96),
   half-step font sizes (117), raw radii (228), durations (154), heavy weights to goal 540 then
   lower the goal to the 25%-of-declarations target (~400).

### 6.4 Guards beside the ratchet

- `__tests__/render/depthTokens.test.ts`: contrast table above as assertions; e1/e2 fills;
  every glass fill >= 0.88 alpha.
- `__tests__/render/ambientLoops.test.ts`: every file with `Animated.loop(` imports
  `useAmbientActive` (static, like `sideAccentBars.test.ts`).
- `__tests__/render/oneAccent.render.test.tsx` (exists): extend to fail on a filled
  `TouchableOpacity`/`Pressable` whose `backgroundColor` is a saturated non-`accent.fill` colour
  (VIS2-7's proposed test).
- Extend `sideAccentBars.test.ts` to the new primitives (Hard Rule #7 still applies to glows:
  a glow is all-round or radial, never a one-sided coloured edge).

---

## 7. Top 5 system changes by impact

| # | Change | Effort | Player impact |
|---|---|---|---|
| 1 | **Elevation ladder + surface lift** (`depth.ts`, `DepthCard`, re-point `cardStyle`/`getGlassCard`/shadow helpers). Cards go from 1.16 : 1 to 1.26 : 1 with a top highlight: the whole app stops reading as navy-on-navy in one change | M | H |
| 2 | **`HeroStage` + `Glow` + bake contract** (generalise `SceneCard`; masks and pre-blurred glow variants from `art/game-assets-v1`). This is the Atlas method's 70%; every screen auditor's "hero object" needs it | M | H |
| 3 | **`Sheet` (and `MilestoneSheet`) replacing 81 raw modals**, with one scrim, one fill, one motion | L | H |
| 4 | **Motion spec + cue map + Next Week sequence** (`motion.ts`, `cue()`, `NumberHero` count-up, revived `money` sound). Turns the core loop from "a toast appeared" into "the world reacted" | M | H |
| 5 | **Ratchet extension + `useAmbientActive` loop sweep.** Twelve new ceilings so drift can only fall, and 22 loops that stop burning battery off-screen | S | M (protects everything above) |
