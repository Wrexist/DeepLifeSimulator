# REFERENCES: immersive but clear (design-audit swarm, 2026-12-10)

Scope: what makes the best current mobile apps and games feel premium and immersive without
losing clarity, and how each technique maps to DeepLife's "quiet chrome, lit world" split
(DESIGN_BRIEF.md). Quotes are kept under 15 words; everything else is paraphrase.

**How sure each claim is.** Tags show where a claim comes from:
- **[S]**: the cited page states it.
- **[O]**: widely known product behaviour that I did not re-check against a source this session.
  Treat [O] items as hypotheses to confirm with a screenshot before anyone builds on them.
- Third-party analyses (blog design teardowns) are named as such. They are not first-party statements.

---

## 0. The governing rule (Apple, first-party)

This is the most useful source for DeepLife's split between chrome and world. Apple now writes the
same split into its platform guidance.

- Liquid Glass "forms a distinct functional layer for controls and navigation elements" that
  floats above content [S]. The HIG says plainly: **"Don't use Liquid Glass in the content layer."**
  Content-layer surfaces get standard materials instead [S].
  ([HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials.md))
- Use it sparingly. Overusing it in custom controls "can provide a subpar user experience," so
  limit it to the most important functional elements [S].
  ([Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass.md))
- Don't stack glass on glass. Elements on top of glass use fills and vibrancy instead. Tint only
  primary actions, because tinting everything means nothing stands out. "Color for decoration
  belongs in the content layer" (paraphrase of the WWDC session) [S].
  ([WWDC25 219 Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/?time=440))
- Clear vs regular glass: use clear only over rich media, with a dark **35% dimming layer** when the
  content underneath is bright. Never mix the two variants [S]. (HIG Materials; WWDC25 219)
- Half sheets are inset so content peeks through. A sheet becomes more opaque when expanded to full
  height, "to help maintain focus on the task" [S]. Custom bars over scrolling content should use a
  **scroll edge effect** to keep the bar legible [S]. (Adopting Liquid Glass)
- Reduce Transparency, Increase Contrast and Reduce Motion change the material, so custom
  elements must be tested in all three [S].

**DeepLife mapping.** This confirms the brief: glass only on the tab bar, the HUD strip,
sheets and modals. Cards, lists and hero stages are opaque, layered surfaces with no blur. Apply
the 35% dim rule wherever a glass sheet sits over a bright baked scene (the Home hero, property
photos). One tinted primary CTA per screen; this matches Program 4's single dominant element
(`lib/config/hierarchy.ts`).

**Pitfall (Android/web).** expo-blur on Android does a real blur only with a `BlurTargetView` and
the RenderNode path (Android 12+). The default method draws "a semi-transparent view instead" of a
blur. The older RenderScript path is "much less efficient," and `dimezisBlurView` may cost
performance on SDK 30 and below [S].
([Expo BlurView SDK 54](https://docs.expo.dev/versions/v54.0.0/sdk/blur-view.md))
→ So every glass surface needs a designed **opaque fallback** (a tinted solid at ~92% plus a hairline
border) that looks intentional, not broken. Use that fallback on Android below 12, on web, and when
Reduce Transparency is on.

---

## 1. Life-sim competitors

### BitLife (Candywriter)
- **What it is:** "the original text-based life simulator," built around "every tap is a choice."
  About 1.8M ratings at 4.8 [S]. ([App Store](https://apps.apple.com/US/app/id1374403536))
- **Where depth comes from:** almost none visually. The pull is narrative consequence, plus the
  four stat bars at the bottom and an emoji-driven event log [O]. Seasonal themed modes (Spooky
  Season, Magic Mode) carry the visual variety [S].
- **What stays flat:** everything. That works because the core loop (Age +1 → consequence) is
  instant and legible.
- **Lesson for DeepLife:** the competitor bar for clarity is very high, and for depth very low.
  Depth is a differentiator only if it never slows the "next week" tap. Never put an animation in
  front of the week tick that the player must wait through. Apple's HIG says to "let people cancel
  motion" and not make people wait on repeated animations [S]
  ([HIG Motion](https://developer.apple.com/design/human-interface-guidelines/motion.md)).
- **Maps to:** Home/week loop. The Week recap stays a fast list. Depth goes into the *portrait
  stage* and *one hero number*, not the log.

### The Sims Mobile (EA)
- **What creates depth:** full real-time 3D. A Deconstructor of Fun teardown praised it as "a very
  polished, full 3D experience" with top-notch art and short loading times [S].
- **What breaks it:** the same teardown called it a "Beautiful Soulless Product." Progress was hard
  to read ("the player has no idea what progress to expect"), costs were opaque, and "the core
  loop is broken" [S]. ([Deconstructor of Fun](https://www.deconstructoroffun.com/blog/2018/7/2/simz))
- **Lesson:** visual polish cannot replace readable progress. Every lit hero object in DeepLife
  must *state a number or a next step*: the Atlas "numbers as heroes" rule.
- **Maps to:** Career/Work and Progression. Each lit card shows its next step (promotion ring,
  XP to next) as a large number.

### Avatar Life: My World (CELLSOFT) and the 3D avatar-sim genre
- **Data:** a 380.4 MB download, rated 2.6 from 952 ratings, and a version note that says "Optimize
  performance game" [S]. ([App Store](https://apps.apple.com/us/app/-/id6467384725))
- **Lesson (pitfall):** live-3D avatar sims pay for it in install size and performance, and their
  ratings show it. DeepLife's bake-to-image route (Atlas method) keeps the look and drops the
  runtime cost. Keep the binary well under Apple's **200 MB over-the-air limit**: above it, users
  need Wi-Fi to install. This comes from a third-party summary of App Store Connect Help, so check
  it against Apple's page [S, third-party]
  ([newly.app guide](https://newly.app/guides/ios-app-size-limit-cellular)). The repo's 45 MB image
  ratchet is comfortably inside that limit.

### Reigns (Nerial) — adjacent: choice-driven life/rule sim
- **What creates immersion:** a single physical gesture. Swiping like Tinder through a deck of
  advisor cards, with every swipe moving four pillars of power [S]. The designer calls it "a toy
  with surprising depth" [S].
  ([Game Developer deep dive](https://gamedeveloper.com/design/game-design-deep-dive-creating-an-adaptive-narrative-in-i-reigns-i-))
- **What stays flat:** the gauges are plain icons. While a card is dragged, they preview which
  stats will move (dots) without revealing the amount [O].
- **Maps to:** event/choice modals. Before commit, preview *which* stats a choice touches (tinted
  stat chips glow). Clarity improves with no extra copy.

### Florence (Mountains, Ken Wong, ex-Monument Valley)
- **What creates immersion:** interactions that mirror feelings. Conversations are jigsaw pieces
  whose shapes change as the relationship does. Belongings get arranged on a shared shelf and later
  taken off it. Each lead has a signature instrument (cello, piano). Wong: the feeling "has to come
  from the interactions, not from the images" [S].
  ([Game Developer](https://gamedeveloper.com/audio/designing-i-florence-i-to-convey-the-ineffable-feeling-of-being-in-love))
- **What stays flat:** a deliberately simple palette and minimal animation leave room for the
  player to project [S].
- **Maps to:** Dating/Spark and Family. Small diegetic gestures (moving in together = a shelf that
  fills, a breakup = items leaving) beat decorative effects. Low art cost, high emotional return.

---

## 2. Apple's own apps that use depth

### Wallet (card stack)
- **Technique:** a stack that looks like physical cards gives "a clear conceptual model." The
  front card is the active one, motion shows cards shifting in the stack, and haptics plus sound
  confirm a payment [S].
  ([Pratt IxD critique, 2026](https://ixd.prattsi.org/2026/09/design-critique-apple-wallet-ios/))
- **Critique to avoid copying:** weak signals that cards can be moved or which card is default, and
  a confirmation that is easy to miss when haptics alone carry it [S].
- **Also:** peeking card edges, a full-bleed card face carrying the brand art, and the pass list
  kept flat [O].
- **Maps to:** Bank (already in the brief's DNA). Accounts and cards are a stacked deck of baked
  card faces. Label the default/active card in text, and show money confirmations on screen as well
  as through haptics.

### Weather
- **Technique:** a full-screen animated scene showing sun position, cloud and precipitation, with
  "thousands of variations" of background. The module order adapts to conditions (when rain is
  coming, the hourly forecast and radar move up) [S].
  ([9to5Mac hands-on](https://9to5mac.com/2021/09/24/ios-15-weather-app-hands-on/))
- **What stays flat:** data modules are uniform translucent tiles with a white-on-scene type
  hierarchy, and the big temperature is the hero number [O].
- **Maps to:** **Home**. A baked "life scene" backdrop keyed to state (time of life, home tier,
  season or week-of-month), with uniform quiet tiles over it. Reorder tiles by urgency (overdue
  bills first when arrears exist), the way Weather pulls radar up when rain is coming.

### Fitness / Activity rings
- **Technique:** saturated rings on a **pure black** background with a fixed margin, never
  decorated. They are a glanceable motivator; Blahnik called them "Simple, elegant, unique, easy to
  view" [S].
  ([HIG Activity rings](https://developer.apple.com/design/human-interface-guidelines/activity-rings.md),
  [Engadget](https://www.engadget.com/2015/03/10/apple-watch-activity-design/))
- **Rule to respect:** the HIG forbids using Activity-ring lookalikes for other data, or rings as
  decoration or branding [S]. DeepLife must **not** clone the three concentric red/green/cyan
  rings. Borrow the *principle* instead: a progress ring with a gradient stroke and a glowing end
  cap on near-black, using the app's one accent gradient. The glow fires when the ring completes.
- **Maps to:** Education (Coursera-style course card plus a progress ring), Health vitals, chapter
  goals.

### Stocks
- **Technique:** a dense watchlist where each row carries a ticker, a sparkline and a signed
  colour pill; tapping the pill cycles %/price/market cap. The detail chart supports drag-to-scrub
  and range switches [O for the row; the scrub and range switches are S]
  ([AppleMagazine](https://applemagazine.com/apple-stocks-app/)).
- **What stays flat:** everything. Colour is semantic only (green up, red down).
- **Maps to:** Market tab and crypto. Keep it flat on purpose. This is a "chrome" surface where depth
  would cost legibility. Depth appears only in the header hero (portfolio value as a hero number).

---

## 3. Baked 2.5D / illustration art direction

### Monument Valley 1–3 (ustwo games)
- **Technique:** colour is set directly in shaders "instead of creating a true lighting system,"
  with a fixed camera so each screen reads as illustration. A printed "colour script" wall plans
  the colour flow across levels [S].
  ([Creative Bloq](https://creativebloq.com/computer-arts/making-monument-valley-71412213))
  Bold block colour with no fine detail [S] ([Creative Review](https://creativereview.co.uk/monument-valley)).
  MV3 keeps "every screen is a piece of art" and puts flat 2D cut-out shapes against 3D
  architecture for contrast [S]
  ([It's Nice That](https://www.itsnicethat.com/features/ustwo-games-monument-valley-3-illustration-digital-spotlight-111224)).
  Sound is tied to movement for a synaesthetic feel [S].
- **Lesson:** "lighting" can be authored per face (top light, side mid, side dark) rather than
  simulated. That is exactly what a bake does. Low detail with strong value separation reads at
  thumbnail size.
- **Maps to:** the bake pipeline (`art/game-assets-v1`). Fix three face values per material
  (top/left/right) and keep a **colour script** per life stage or tab, so screens feel related.
  Detail stays low.

### Townscaper (Oskar Stålberg)
- **Technique:** a "bright, abstract yet detailed" toy look; "more of a toy than a game." Outlines
  stay crisp at any distance, and simple birds react to the geometry as ambient life [S].
  The look is deliberately "a bit of an abstract representation" [S].
  ([Game Developer](https://www.gamedeveloper.com/game-platforms/how-townscaper-works-a-story-four-games-in-the-making))
  Soft AO in the seams and warm-cool sky lighting are what make it look toy-like [O].
- **Maps to:** Real estate and the home scene. Use one consistent miniature style for owned
  properties, and add a tiny ambient loop (a bird, smoke from a chimney) as an *opt-in* still with
  slow motion, off under Reduce Motion.

### Headspace
- **Technique (first-party):** a warm, friendly illustration style, with navigation stripped back
  so there is "simplicity at the surface" [S].
  ([Apple Behind the Design](https://developer.apple.com/news/?id=fkfnhq8u))
- **Technique (third-party teardown):** rounded forms, no sharp corners; shadows "use colored
  overlay, never gray"; transitions run about 400–600 ms with strong easing; the breathing exhale is
  longer than the inhale [S, third-party]
  ([Blake Crosley guide](https://blakecrosley.com/guides/design/headspace)).
- **Maps to:** shadows and glows. Coloured ambient shadow (accent or near-black purple) instead of
  grey drop shadows on lit objects. The ~400 ms ease-out for state changes matches the Atlas rule.

### Duolingo (2023+ characters)
- **Technique:** Rive state machines drive characters at runtime. There are 20+ mouth shapes
  (visemes) per character, separate idle states (blink, nod), and reaction states for right or
  wrong answers. Files stay "small enough to run on Android, iOS, and the Web," and sending timing
  data instead of video keeps data transfer low [S].
  ([Duolingo blog](https://blog.duolingo.com/world-character-visemes))
- **Lesson:** a character feels alive from **state-driven micro-reactions**, not from fidelity.
- **Maps to:** the avatar portrait stage (VectorAvatar). Add idle blink and reaction states
  (happy, stressed, sick) driven by stats. Rive is a native dependency, though. Within the no-new-native
  constraint, the same effect comes from swapping layered images plus a Reanimated cross-fade.
  Treat Rive as a later option.

### Robinhood (2024 rebrand) and Revolut
- **Robinhood:** "a focused palette of black, white and mature neutrals" with one accent (Robin
  Neon). A technical illustration style "inspired by financial graphs"; single-subject,
  luxury-lens photography (an egg for returns, chains for crypto) [S].
  ([Porto Rocha](https://www.portorocha.com/robinhood), [Design Compass](https://designcompass.org/en/robinhood-rebranding/))
- **Revolut:** a central **3D Library** keeps illustrations "cohesive." 3D assets are built in
  Cinema 4D for static and animated in-app use [S].
  ([Revolut careers](https://www.revolut.com/en-US/careers/position/a29bbd11-d89b-4126-9ca5-d5a108fd893f/))
- **Lesson:** premium fintech keeps **product UI near-monochrome plus one accent**. 3D shows up as
  a few single-subject hero objects from one shared library and one lighting rig, never as
  decoration in rows.
- **Maps to:** Bank, Market, Luxury, Business. One baked hero object per screen (a vault door, a
  chart-glass, a watch) from a shared rig. Rows stay flat.

---

## 4. Premium management games with diegetic UI

These are the patterns that apply to DeepLife [O; well-known titles, not re-sourced]:
- **Diegetic status:** the world itself shows state (a house tier that visibly upgrades, a car in
  the driveway, lights on at night) so a number does not have to. Pair it with the number, don't
  replace it. Florence's shelf [S] and Townscaper's ambient birds [S] are the sourced examples.
- **Collection shelves:** owned items appear as lit objects on a shelf or garage stage. This is
  Wallet's "physical metaphor" [S] applied to luxury items and vehicles.

---

## 5. Pitfalls checklist (App Store / performance / accessibility)

| Risk | Source | DeepLife rule |
|---|---|---|
| Glass in the content layer, or glass on glass | HIG Materials; WWDC25 219 [S] | Glass only on tab bar, HUD strip, sheets. Cards are opaque. |
| Unreadable text over bright scenes | HIG clear variant + 35% dim [S] | Dim scrim under every overlay on baked art; check contrast against the scene's brightest crop. |
| Android blur is costly or silently absent | Expo BlurView docs [S] | Designed opaque fallback; no animated blur intensity on Android < 12. |
| Motion blocks the core loop | HIG Motion: let people cancel [S] | Week tick never waits on an animation. Celebrations can be skipped with a tap. |
| Reduce Motion / Transparency / Contrast | HIG Materials + Adopting LG [S] | Every animated or glass primitive has three tested fallbacks. |
| Sustained oscillation (~0.2 Hz) causes discomfort | HIG Motion (visionOS section) [S] | No looping bob or pulse on idle hero objects; at most one slow ambient loop per screen. |
| Frame rate | HIG Motion: 30–60 fps consistent [S] | Composite images with transform/opacity only (UI-thread Reanimated); no per-frame shadow re-rasterization. |
| Install size | 200 MB OTA limit (third-party summary) [S] | Keep the 45 MB image ratchet; ship WebP; bake at 3x only for hero assets and 2x for the rest. |
| Copying Activity rings | HIG Activity rings [S] | Single-accent rings only, never a red/green/cyan triple. |
| Polish over readable progress | Deconstructor of Fun on Sims Mobile [S] | Every lit object carries a number or next step. |

---

## 6. The 12 most transferable techniques → DeepLife screens

1. **Two-layer law:** glass only for navigation and overlays; the content layer is opaque (Apple HIG) → tab bar, HUD, sheets; all cards.
2. **Context-ordered tiles over a stateful scene** (Weather) → Home: a baked life-scene backdrop, with tiles reordered by urgency (arrears first).
3. **Physical card deck** (Wallet) → Bank: a stacked baked card face, a text "Default" label, and an on-screen money confirmation.
4. **Flat, semantic watchlist rows** (Stocks) → Market and Crypto: a sparkline and signed pill; depth only in the portfolio hero number.
5. **Single-accent progress ring with a lit end-cap** (Fitness principle, not a copy) → Education, Health, chapter goals.
6. **Authored per-face lighting plus a colour script** (Monument Valley) → bake pipeline: fixed top/left/right values, one palette per life stage or tab.
7. **Coloured ambient shadows, never grey** (Headspace, third-party) → every lit hero object and active card glow.
8. **~400 ms ease-out state changes that never block input** (Headspace timing + HIG "let people cancel") → promotions, purchases, the week recap.
9. **State-driven micro-reactions on the character** (Duolingo/Rive) → avatar portrait stage: blink, mood and sickness states, done as image-layer swaps.
10. **Gesture-as-feeling diegetic moments** (Florence) → Dating and Family: shelf fills on moving in, items leave on a breakup.
11. **Choice preview glow** (Reigns) → event modals: stat chips light up for the stats a choice will touch, before commit.
12. **One shared 3D library, one rig, one hero per screen; product UI monochrome plus one accent** (Revolut/Robinhood) → Bank, Luxury, Business, Real estate heroes; rows stay flat.
