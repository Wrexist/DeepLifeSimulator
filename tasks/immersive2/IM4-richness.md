# IM4: Richness and real-app DNA

Auditor IM4, Immersive 2, 13 Dec 2026. Read-only pass on `main` (HEAD 809c8733) against the s3 capture
(`/home/claude/swarm/design/shots/s3/`, 466 shots). I opened every app, tab and HUD sheet shot by eye, as
contact sheets, and the key ones at full size. Every grade below names a shot. Code facts were checked in
source; file paths are given where a proposal depends on them.

The question for this auditor: where is the app thin? That means rows that all look alike, screens that
are mostly text, empty states, numbers with no history, numbers with no reason, and apps that are still
far from the real app they copy.

---

## 0. Read first: what the capture can and cannot show

- **Both fixtures are at week 1 to 6 with every vital at 100.** No shot shows a low or falling vital, a
  sick life or a falling market. Some of the gaps below (no trend, no "why") are partly hidden by that.
  The captures cannot judge how the app looks when things go wrong. That is the case where richness
  matters most.
- **The creator apps (YouVideo, Streaming, Pulse alerts, Travel trips, Politics) are empty in the late
  fixture.** I grade what a player at that point sees. I do not grade the populated state, which no
  shot shows.
- **Not reached by the capture:** the Net Worth breakdown (`hud__networth-breakdown__late*.png` shows
  Home), Achievements browse and Life Stats (`profile__achievements__late.png` and
  `profile__life-stats__late.png` show the Profile tab). Stage 10 §5 already lists these. They are not
  graded here.
- **A truth check before any chart.** `apps__statistics__late-scroll1.png` shows "0 Relationships" and
  "Career: 0 Roles, $0 Career $" for a life that `apps__contacts__late.png` shows with 5 people and
  `work__career__late.png` shows as an Engineering Manager on $3,750/wk. This may be the hand-made
  fixture and not a game bug, but someone must check it before those numbers get a chart (P-gate, see
  IM4-00).

### The data that exists for history (checked in `contexts/game/types.ts`)

| Series | Where | Granularity | Rendered today |
|---|---|---|---|
| Net worth | `lifetimeStatistics.netWorthHistory` | **one sample every 10 weeks**, cap 100 (`applyLifetimeStatistics.ts:89,130`) | Statistics, Bank (`WealthHistory`), only once there are 2+ samples |
| Weekly earnings | `lifetimeStatistics.weeklyEarningsHistory` | every 10 weeks | Statistics |
| Career runs | `lifetimeStatistics.careerHistory` (job, start, end, weeks, earnings, title) | per job | Life Timeline only |
| Career ladder salaries | `careers[].levels[].salary` | per level | no visual |
| Crypto prices | `coinMarkets[id].priceHistory` | weekly | Crypto rows and detail |
| Stock prices | none: `lib/stocks/illustrativeTrend.ts` is a seeded curve, labelled "Illustrative trend · not price history" | n/a | Stocks rows and detail |
| Credit score | `creditScore.history` (cap 100) | weekly | Bank Pro |
| Followers | `socialMedia.followerHistory` (52 points) | weekly | Pulse Insights |
| Streams | `streamHistory` (peak viewers, pay) | per stream | Streaming History |
| Travel | `travelHistory` (destinationId, week) | per trip | Passport tab |
| Relationship origin | `Relationship.metAt`, `lastInteractionWeek` | per person | barely |
| **Vitals (health, happiness, energy)** | **none** | n/a | nothing |
| **Relationship bond over time** | **none** | n/a | nothing |
| **Company revenue over time** | **none** | n/a | nothing |

So "add a chart" splits into two kinds of work. In one, the data exists and only presentation is
missing (no owner decision). In the other, the data does not exist, so a new save field is needed
(owner item, a carve-out migration under CLAUDE.md §7). Each proposal below says which kind it is.

### Byte headroom

The studio-night family measured **1,550 KB in 133 files** on disk today, against the 1,800 KB ceiling in
`scripts/lib/studioNightBudget.js`. That leaves **about 250 KB** for new bakes (about eight heroes at
the 30 KB class). Every proposal below states its cost. Section 5 adds up the ones I recommend.

### Native modules on hand (`package.json`)

`expo-haptics`, `expo-audio`, `react-native-svg` (22 files already import it),
`react-native-gesture-handler`, `expo-linear-gradient`, `expo-blur`. There is no Reanimated, no Skia, no
maps SDK and no sensors. Nothing below adds a native module.

---

## 1. App report card

Grades are for richness and real-app DNA only, today, from the shot named. "A" means a player would
take it for the real app's information design, in the game's own art, with no thin screens.

| App (real-app DNA) | Grade | Evidence shot | What is thin | Steps to A |
|---|---|---|---|---|
| **Bank / Bank Pro** (Apple Wallet, Revolut) | **B** | `apps__bank__late.png`, `apps__bank__account-statement.png`, `apps__bank__tab-budget.png` | The Wallet deck has shipped and reads right. The account page is a 6-cell stat grid with **"$9,282,..." truncated** (this breaks the "numbers never truncate" rule) and no transactions. A real bank's account page is a list of transactions. Budget "Weekly spend" is one bar plus five empty slots. | (1) Fix the truncation: the balance goes in `NumberHero`, the grid holds the rest. (2) Account page = transaction list built from data that exists: payslips and statements in `mail`, plus the weekly bills the budget ring buffer already totals. Group rows by game week ("Week 6: Payroll +$3,750, Rent −$950"). (3) Hide the spend chart until it has 3 weeks of data, and show "Builds as weeks pass" instead of empty bars. IM4-07. |
| **Stocks** (Apple Stocks) | **B−** | `apps__stocks__late.png`, `apps__stocks__stock-detail.png` | The rows are Apple Stocks now. The portfolio "chart" is a **flat straight line drawn from one point**, and every stock detail chart is a seeded curve labelled "not price history". So the app's charts are decoration, which breaks "light/visuals mean state". | (1) Today: remove the one-point portfolio line, and show the chart only at 2+ real points. (2) Owner item: give stocks the weekly `priceHistory` crypto already has (IM4-04). Then the rows, detail scrub and portfolio chart all become real. (3) Detail: range `SegmentedControl` (4W / 12W / 1Y / All) over the real series. |
| **Crypto** (Coinbase) | **B−** | `apps__crypto__late.png`, `apps__crypto__tab-mine.png` | Real sparklines from `priceHistory`, which is good. But **all 8 coins use the same gold coin**, so 8 rows look identical. The Mine tab's server rack is unlit at 0 rigs (correct) but does not change as rigs are added. The 6 miner cards are identical "+ Buy" rows. | (1) Coin face: draw the symbol ("BTC", "ETH") on the baked `coin` with an RN `Text` overlay in a fixed emboss style. No new art, and every row becomes distinct. (2) The rack's LED mask lights one bay per owned rig (light = state). The rack is baked; check whether it has an LED mask, and if not, add one 2 KB mask. (3) Portfolio: "Your coins at past prices" chart, derived from `priceHistory` × current holdings, labelled exactly that. |
| **Real Estate** (Zillow) | **B+** | `apps__real-estate__late.png`, `apps__real-estate__tab-rent-scroll1.png`, `apps__real-estate__tab-activity.png` | The house kit with windows is shipped and strong. The Rent tab is **5 text cards with 5 identical "Move in" buttons** and no art, while Browse next to it has the kit. Activity is an icon empty state. | (1) Rent rows reuse the house kit thumbs (`house-studio`, `house-condo`, ...), with windows lit on "You live here". No new art. (2) Activity empty state = the `rent-sign` bake on a `HeroStage size="thumb"`. (3) Property detail: "Bought $95K, week X → $95.47K now" as a two-point value line, both points real. |
| **Garage** (Carvana) | **B** | `apps__garage__late.png`, `apps__garage__vehicle-detail-scroll1.png`, `apps__garage__tab-insurance.png` | Cars on plinths are right. Fuel 0% and Uninsured show only as red text. The Insurance tab is a stat strip plus three plan tiles over an empty screen. | (1) Condition and fuel as two `ProgressRing`s beside the car. The plinth glow goes off when fuel is 0 or the car is uninsured (light = ready to drive). (2) Insurance tab: the car thumb on each plan row. (3) The loan block is a good list already; add "paid 5 of 260" as a `ProgressBar`. |
| **Luxury** (auction catalogue + cabinet) | **A−** | `apps__luxury__late.png`, `apps__luxury__tab-browse.png`, `apps__luxury__item-detail.png` | Owned items are lit and unowned ones are silhouettes on plinths. This is close to the target already. | (1) "Collections 0 of 7 complete" becomes visible sets in the cabinet: a set's shelf lights when all its items are owned. (2) Item detail: provenance line "Bought week N for $X, now $Y". |
| **Pets** (Tamagotchi) | **B** | `apps__pets__late.png` (full size checked) | The stage is right. But the dog is **grinning at Fullness 0 under a red "critical condition" banner**: the art says the opposite of the state. Shop and Vet are long lists of identical rows. Compete is 7 identical ring rows. | (1) IM4-05: low-state props (an empty bowl beside the pet when fullness < 20, plinth glow off when critical). No pet re-render needed. (2) Care log as a dated timeline ("Fed week 5, Vet never"). (3) Compete: the next eligible show first, with the rest folded. |
| **Education** (Coursera) | **B−** | `apps__education__tab-earned.png`, `apps__education__tab-enrolled.png` | The catalogue has subject props. The Earned "diploma wall" shows **7 identical scrolls** (High School, Business, CS, MBA, Medical, Law, PhD all look the same). Enrolled empty is one text card on a blank screen. | (1) One object per credential from existing bakes: `grad-cap` for degrees, `stethoscope` for Medical, `book-stack` for Law, `briefcase` for MBA, `frame` for a certificate, `id-badge` for Police Academy. **0 KB.** (2) Enrolled empty = `book-stack` on a thumb stage with one primary "Browse programs". (3) Enrolled card = `ProgressRing` weeks done / total (the S3 target). |
| **Spark** (Tinder / Hinge) | **B** | `apps__spark__late.png`, `apps__spark__tab-matches.png` (full size), `apps__spark__tab-profile.png` | The portrait card is right. The card's lower half is empty below a two-line bio. **Matches is one avatar in a card over a 75% empty screen.** It is not a chat list, even though rapport (v45) exists per match. | (1) Matches = Hinge conversation list: avatar, name, last line, a small rapport ring, "Your turn" marker. (2) The next profile peeks behind the card (scale 0.95, 8 pt). (3) Card lower half: two Hinge-style prompts, using the bio and chips already in the profile. |
| **Contacts** (iOS Contacts / personal CRM) | **B** | `apps__contacts__late.png`, `apps__contacts__tab-network.png` | Stage and bond rings shipped. Every row reads "Stressed · No recent contact", so 5 rows look the same. Network and Favors are icon empty states. | (1) Section the list by the closeness ladder word (Trusted / Close / Known / Estranged). The ladder becomes the structure. (2) Second line uses data that exists: `metAt` ("Met at the gym, week 12") and `lastInteractionWeek` ("Last talked 3 weeks ago"). (3) Empty tabs get a thumb stage (`key-tag` for favors, `briefcase` for network). |
| **DeepMail** (Gmail) | **A−** | `apps__deepmail__late.png`, `apps__deepmail__message-open.png` | Gmail DNA is strong. An open payslip is plain prose. Gmail shows a structured attachment. | (1) A payslip or statement opens with a document card (gross, tax, net in a two-column table, `KeyValueRow`). (2) Keep the rest flat. Mail is chrome. |
| **Pulse** (Instagram / X) | **B** | `apps__pulse__late.png`, `apps__pulse__tab-alerts.png` | Media cards and the stories rail work. **Every post says "now".** Alerts empty shows a pulse line and an ad CTA as its only action. The player's own profile and follower chart (`InsightsScreen`, `followerHistory`) are not in the tab bar. | (1) Timestamps relative to game weeks ("2w"). (2) Put Profile/Insights in the tab bar with the follower `TrendChart` (data exists). (3) Alerts empty: say what will appear. The ad row moves below the copy as a plain row. |
| **YouVideo** (YouTube Studio) | **C+** | `apps__youvideo__tab-studio.png`, `apps__youvideo__tab-videos.png` | The Studio tab is **14 identical icon rows** (5 kit + 9 PC parts). Videos and Channel are empty in a late life. | IM4-03: "Your setup" composited desk scene (shared with Streaming). Videos = thumbnail grid with views from `Video.views`. Channel: subscriber `TrendChart` once there is data (needs history, owner). |
| **Streaming** (Twitch) | **C+** | `apps__streaming__tab-shop.png`, `apps__streaming__tab-history.png` | The Shop **duplicates YouVideo's 14 rows** under different labels. History is empty. Dashboard is good (mic art, Go live). | (1) The same "Your setup" scene (IM4-03). (2) History = bar per stream of peak viewers (from `streamHistory.peakViewers`), newest right. (3) Revenue numbers in white. |
| **Dark Web** (terminal / Tor) | **B+** | `apps__dark-web__late.png`, `apps__dark-web__tab-wallet.png` | The strongest committed DNA in the app. It is thin only where `cat ops.history [0]` and `jobs mixer [0]` are empty. | (1) Heat as an ASCII bar history (`heat ▁▂▄▆` over the last weeks). That needs heat history (owner) or should stay a single bar. (2) Nothing else: a terminal should stay sparse. |
| **Travel** (Airbnb / Google Flights) | **C+** | `apps__travel__late.png` vs `apps__travel__tab-my-trip.png`, `tab-passport.png`, `tab-business.png` | Destinations is rich (17 painted places). **3 of 5 tabs are identical icon empty states** for a late, rich life. There is no map anywhere, though travel is the one app where a map is the expected view. | IM4-02: a destination map on Destinations (pins lit when visited), a passport stamp book (17 stamps, silhouettes until visited, drawn in code), and a boarding-pass My Trip. |
| **Hustle HQ** (Shopify / Stripe) | **B−** | `apps__hustle__late.png`, `apps__hustle__tab-milestones.png`, `apps__hustle__company-detail.png` | The HQ stage is in. Milestones is a **2x4 grid of eight "0" tiles**. Company detail opens with a 9-line paragraph about hiring math. | (1) Milestones = one next-milestone row with progress, and the earned ones as a short list. Zeros fold away. (2) The hiring explainer goes behind a "How hiring works" disclosure. (3) A revenue chart needs history (owner, IM4-04). |
| **Politics** (campaign HQ) | **C** | `apps__political-office__late.png`, `tab-career.png`, `tab-policies.png`, `tab-influence.png` | The hero is a **briefcase stand-in** (Stage 10 names it). Every tab is zero cards: "No lobbyists", "No alliances", "No policies", "0 bills". Approval says "No rating yet". | (1) Bake the lectern (one 30 KB hero, IM4-09). (2) The career ladder as a vertical staircase of offices (Citizen → President), salaries and costs as numbers, you-are-here lit. The data exists in the ladder. (3) Fold the empty tabs' cards into one "Win an office to unlock" line per tab. |
| **Statistics** (Apple Health) | **B−** | `apps__statistics__late-scroll1.png` (full size), `apps__statistics__tab-milestones.png` | The design is right (white numbers, rings). But at week 6 the net-worth chart cannot exist (10-week sampling), and weekly earnings shows "–" over a flat line. The app whose whole job is history shows the least of it. | (1) Owner item IM4-04: sample net worth and earnings weekly for the most recent 52 weeks. (2) Never draw the flat line: show "First chart after 2 weeks of data". (3) Resolve the "0 Relationships / 0 Roles" mismatch first (IM4-00). |
| **Launcher** (iOS home screen) | **B+** | `apps__launcher__late.png`, `apps__launcher__fresh.png` | 4-column grid, desk stage, badges. Fresh life: a glowing phone over 3 icons and two "unlock" lines is fine. | Only (1): the "6 more apps unlock as you play" line could show the 6 icons as dim silhouettes (a real home screen has slots). |

Grade spread: A− 2, B+ 3, B 6, B− 6, C+ 3, C 1. Nothing is below C. The DNA work from Stage 7 holds.
What pulls the grades down is mostly **thinness after the stage**: identical rows, zero-tiles,
empty tabs and charts with no data behind them. The art is not the problem.

---

## 2. Tabs and sheets the stage-10 report left behind

| Surface | Grade | Evidence | What is thin | Steps |
|---|---|---|---|---|
| **Life › Health** | **B** | `life__health__late.png`, `life__health__late-scroll1.png` | Lit bedroom hero, Health `NumberHero` and three rings, all at 100. There is no trend and no reason a vital moved. Activities are rows of four coloured deltas each (Yoga "+6 +2 +2 −6"), so the list is a wall of small numbers. | (1) IM4-01 "why it moved" line under the hero ("−3 next week: decay −1, Engineering Manager −1, ..."). The breakdown functions already compute it. (2) Activity rows show only the main effect plus the cost; the full delta set goes on press. (3) Vitals trend needs IM4-04 (owner). |
| **Life › Market** | **B−** | `life__market__late-scroll2.png`, `life__market__fresh-scroll3.png` | Housing uses the kit, which is good. **Items are flat glyphs in dark squares** (Bike, Passport, Guitar, Gym Membership as a blue rectangle), next to baked beds and laptops. Food is 12 rows of three deltas each. | (1) Items: use bakes that exist (`card` for Gym Membership, `headphones`, `duffel`). Bake the three missing objects (bike, guitar, passport, about 90 KB) or leave them as glyphs on a plinth (0 KB). (2) Food: the meal counter ("3 of 3 meals left") is the hero, and rows show one number each. |
| **Life › Family** | **B** | `life__family__fresh.png`, `life__family-sheet__child-profile.png` | Household plinth with faces, "Household mood 63%". The child sheet is 8+ identical activity rows, each with 3 to 5 coloured deltas. There is no growth record of the child. | (1) Child profile: the five parenting stats (`50 50 50 50 80`) as a small radar or five bars, with the activity list below in compact form. (2) A family tree strip (you, partner, children, and grandchildren from v34) on the Family tab. The data exists. |
| **Work** | **B** | `work__career__late.png`, `work__career__fresh.png`, `work__crime-jobs__late.png` | The workplace scene varies by career (`lib/config/workArtwork.ts`) and the job rows have thumbs. Missing: **the ladder itself** ("Top of the ladder" is a ring with a briefcase glyph) and any salary history. Crime shows two stages on one screen (already a Stage 10 item). | IM4-06: a career ladder strip (levels from `careers[].levels`, salaries, you-are-here lit, next step's requirement) and a career history ribbon from `careerHistory`. No owner item: the data exists. |
| **Profile tab** | **C+** | `profile__profile-tab__late.png`, `profile__profile-tab__late-scroll1.png`, `profile__your-story__late.png` | Avatar on a plinth, prestige card, then **10 menu rows** (Life Skills, Hobbies, Your Story, Commitments, Notifications, Life Goals, ...). The life's story, the most personal content in the game, is two taps deep behind "Your Story" › "Timeline". | IM4-08: the life ribbon on the Profile tab itself, below the avatar. Age axis; dots for jobs, partner met, marriage, children, homes and trips (all from saved data). Tap a dot for the moment. The menu rows stay below as a grouped list. |
| **Profile sheets** (Hobbies, Commitments, Notifications) | **C** | `profile__hobbies__late.png`, `profile__commitments__late.png`, `profile__notifications__late.png` | Hobbies: 12 identical cards with a full-width "Practice" button each (12 buttons on one sheet). Commitments: four old-style cards plus a 7-bullet "How it works" box. Notifications: a feed of the same tip cards. | (1) Hobbies: a 3-column shelf of hobby objects (guitar, book-stack, kettlebell, headphones from existing bakes), level as a ring. One Practice button on the detail sheet. (2) Commitments: two slots (Primary, Secondary) as the hero, the list below, the explainer behind a disclosure. |
| **HUD breakdown sheets** (Health, Happiness, Energy, Money) | **C−** | `hud__happiness-breakdown__fresh.png`, `hud__health-breakdown__late.png`, `hud__money-breakdown__late.png`, `hud__energy-breakdown__fresh.png` | Each sheet is a row list plus a **"How X works" essay of 6 to 8 bullets, open by default**. Money's hero is a large green "$9.28M" (Stage 10 P2). These are the game's only "why did this number move" surfaces, and they read as help text. | IM4-01: a waterfall bar (current → income rows up → drain rows down → projected), drawn with `react-native-svg` in one accent plus success and danger only for sign. The essay goes behind a disclosure. Money gets a cash-flow waterfall from the weekly forecast that Home already computes. |
| **Gem wallet / Store** | **B** | `hud__gem-wallet__late-spend.png`, `hud__shop-modal__late-featured.png` | Stage 9 objects shipped. Fine. Out of scope for richness. | none |

---

## 3. Proposals

Ranked by player impact per unit of effort. Every proposal is presentation-only unless its "Owner"
line says otherwise.

### IM4-00. Truth gate before any chart (S, no art)
- **Screens:** `apps__statistics__late-scroll1.png` ("0 Relationships", "0 Roles", "$0 Career $") vs
  `apps__contacts__late.png` (5 people) and `work__career__late.png` (EM, $3,750/wk).
- **Today:** two screens disagree about the same life.
- **Change:** reproduce on a played save. If it is the fixture, fix the fixture (`swarm/design/pw/st_late2.json`).
  If it is the game, it is a logic bug (`applyLifetimeStatistics`, `recordMetRelationship`) and goes to
  the owner queue.
- **Why:** a chart of a wrong number is worse than no chart. Every proposal below assumes the series are right.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** only if it is a game bug.

### IM4-01. "Why it moved": the breakdown sheets as waterfalls, plus one reason line on every vital hero (M, no art)
- **Screens:** the four `hud__*-breakdown__*.png` sheets; `life__health__late.png`.
- **Today:** a stack of rows ("Natural Decay −1", "No place to live −4", "Alex Rivera +2") above a
  bullet essay. A player has to add up the numbers in their head. Nowhere else does the game say why a
  vital will move.
- **Change:**
  - New chrome primitive `Waterfall` (`components/ui/Waterfall.tsx`, `react-native-svg`): a baseline bar
    at the current value, one step per row (up for income, down for drain), the projected value at the
    end. Hairline connectors, labels left-aligned under the chart. Sign colours `successText` and
    `dangerText` only. The accent marks the projected bar.
  - The sheet reads: hero `NumberHero` "100 → 95 next week", then the waterfall, then the existing
    rows (unchanged, they are the legend), then "How happiness works" collapsed.
  - The same numbers, as one line under each vital hero on Life › Health and in the HUD ring
    long-press: "−5 next week: no home −4, decay −1".
  - Money: the green hero goes. White `NumberHero` cash, then a weekly cash-flow waterfall (salary,
    rent, loans, tax) from the forecast Home's "Your week" already computes.
  - Motion: bars grow from the baseline left to right over `duration.reveal` (native-driver `scaleX`
    per bar), instant under Reduce Motion. No loop.
- **Why richer:** it turns the explanation into a picture of the cause. This is the "why a number
  moved" context the audit asked for, on the sheets players open most.
- **Data:** already computed. `lib/economy/statDecay.ts` and the breakdown modal's row builders, the
  same functions the tick calls (CLAUDE.md §4.3: "do not restate the formula").
- **Effort** M · **Art** 0 KB · **Risk** low (read-only, one shared primitive). Accessibility: the
  waterfall gets a text label of its rows. · **Owner** no.

### IM4-02. Travel: the map, the passport book and the boarding pass (M, 30 KB or 0 KB)
- **Screens:** `apps__travel__late.png`, `apps__travel__tab-my-trip.png`, `apps__travel__tab-passport.png`.
- **Today:** a fine grid of destinations, then three tabs that are icon empty states for most lives.
  There is no map in an app about places.
- **Change:**
  - Destinations hero: a world map plate as `HeroStage size="hero"`, with 17 pins placed from a static
    lon/lat table next to the destination data. Pins are small discs. **Visited pins are lit** with
    the accent (light = visited, from `travelHistory`). The current trip's pin carries a ring. Tapping a
    pin scrolls the grid to that card. Two options for the map: a baked studio-night map slab (a
    `PlaneGeometry` with an extruded land texture, 30 KB, one mask for the lit pins' glow), or a
    code-drawn simplified world outline as SVG path data (0 KB of images, about 15 KB of JS). The
    baked slab fits the art bible better. The SVG is cheaper. Recommend the slab.
  - Passport tab: a stamp book. A 3-column grid of 17 round stamps drawn in code (IATA code, country,
    a ring border). Unvisited stamps are 25% outlines. A visited stamp is filled, with its visit week
    underneath. Header "4 of 17 stamped". On return from a trip, the new stamp presses in (scale 1.15 → 1,
    `duration.fast`) with cue `confirm`.
  - My Trip: the boarding pass from S3 B7 (`NumberHero` "CDG", dates, a dotted route), built with no art.
- **Why richer:** a map is the one visual players expect in a travel app. The stamp book makes 17
  destinations a collection, which gives the app a goal and a record.
- **Effort** M · **Art** 30 KB (slab) or 0 · **Risk** low; pin positions are static data. · **Owner** no.

### IM4-03. "Your setup": the creator studio as a composited scene (M, 0 KB)
- **Screens:** `apps__youvideo__tab-studio.png`, `apps__streaming__tab-shop.png`.
- **Today:** two apps each list the same 14 gear rows with a "Buy" or "→ T1" pill. Gear score "0/100" is
  the only visual.
- **Change:** a shared `SetupStage` on `plinth-wide`, composited from bakes that **already exist**:
  `desk`, `chair`, `laptop`, `lamp`, `headphones`, `ring-light`, `frame`, `plant`. Each object is placed
  at a fixed offset on the plinth. **Unowned gear is drawn as a 20% silhouette (runtime `tintColor`),
  owned gear at full value.** The `ring-light` and `laptop` screen masks light when that gear is owned
  (light = owned). PC tiers show as a small tier number on the laptop's caption, not as nine rows. The
  14 rows shrink to one grouped list under the stage, and each row's object lights on the stage when
  tapped (a highlight, not a loop). Buying one item = `AcquireSheet`-lite: the object goes from
  silhouette to lit over `duration.reveal`, cue `purchase`.
- **Why richer:** every purchase visibly builds a room, so 14 abstract upgrades become a place that
  belongs to the player. The same composite works in YouVideo, Streaming and the Pulse creator studio.
- **Effort** M (layout offsets for about 8 objects at two sizes) · **Art** 0 KB · **Risk** low
  (composition only). Check the stacking order on SE. · **Owner** no.

### IM4-04. The history layer: data the game does not keep (owner item; M once approved)
- **Screens:** `apps__statistics__late-scroll1.png` (no net-worth chart at week 6),
  `apps__stocks__late.png` (one-point line), `life__health__late.png` (no vitals trend),
  `apps__contacts__late.png` (bond, no history), `apps__hustle__late.png` (revenue, no history).
- **Today:** the game samples net worth every 10 weeks, keeps no history of vitals, bonds, company
  revenue or stock prices, and so cannot draw the charts players expect from Apple Health, Stocks or Stripe.
- **Change (two halves):**
  - *Presentation, now:* one shared `TrendChart` (`components/ui/TrendChart.tsx`), replacing the four
    private `Sparkline`s (`StockRow.tsx:76`, `BitcoinMiningApp.tsx:1753`, `StatisticsApp.tsx:1057`,
    `CoinRow.tsx:82`). One stroke in the accent, up/down colour only at the end chip, an optional range
    `SegmentedControl` and a drag-to-scrub readout (`react-native-gesture-handler` pan, value in a
    `NumberHero`). **Rule: it renders only with 2+ real points; otherwise it shows "Chart after 2 weeks
    of data".** That rule removes today's flat line on Stocks and Statistics.
  - *Data, owner:* a `history` carve-out (one optional object, the v36 `dynasty` / v49 `liveOps`
    precedent): weekly ring buffers, 52 entries each, for `netWorth`, `cash`, `health`, `happiness`,
    `energy`, and per-symbol stock price; per-company revenue (cap 52 each). Default `undefined`, no
    backfill, absent = "no history yet". Writes happen in the tick inside the guarded block. Size: about
    7 series × 52 × ~12 bytes ≈ 4–5 KB per save, plus stocks (about 25 symbols × 52 ≈ 15 KB). The
    existing 10-week `netWorthHistory` stays as the long-range series.
- **Why richer:** history is the largest missing layer in the app. Once it exists, Statistics, Bank,
  Stocks, Health, Hustle and the HUD sheets all get real charts from one primitive.
- **Effort** S (primitive) + M (data, migration, tests) · **Art** 0 · **Risk** save format (a carve-out,
  low), a write on the tick (must be guarded). · **Owner: yes** (save format, CLAUDE.md §7).

### IM4-05. Pets: state you can see (S, about 15 KB)
- **Screen:** `apps__pets__late.png`: Fullness 0, "critical condition" banner, and a grinning
  retriever on a lit plinth.
- **Change:** no pet re-render. Bake one `bowl` object (studio-night, 15 KB hero, 1 KB mask for the food).
  It sits beside the pet on the stage: food mask lit when fullness ≥ 50, **dark and empty when fullness
  < 20**. The plinth glow goes off when the pet is critical (light = healthy and cared for). Feeding
  lights the bowl over `duration.reveal`, cue `confirm`. The pet's own image stays.
- **Why:** the stage stops contradicting the numbers, with one small asset. This is the Tamagotchi
  lesson: the creature's surroundings show its needs.
- **Effort** S · **Art** 15 KB · **Risk** none · **Owner** no.

### IM4-06. Work: the ladder you are climbing and the jobs you have had (S–M, 0 KB)
- **Screens:** `work__career__late.png` ("Top of the ladder" ring with a glyph), `work__career__fresh.png`.
- **Change:**
  - A `LadderStrip` under the workplace stage: the current career's levels from `careers[].levels`, as
    a horizontal step chart. Bar heights are salaries. The held level is lit with the accent, the next
    level's requirement sits in one muted line, and a reached top says "Top of the ladder · $3,750/wk"
    with the full ladder visible behind it.
  - "Career so far": a horizontal ribbon from `careerHistory` (job, weeks, earnings, `title` from v42).
    One segment per job, width proportional to weeks. Tap a segment for the job's totals.
  - Promotion: the next bar fills and becomes the lit one over `duration.reveal`, cue `levelUp` (the
    existing `PromotionCelebrationModal` stays the big moment).
- **Why:** the Work tab is about progress, and today progress is one sentence. The data is all there.
- **Effort** S–M · **Art** 0 · **Risk** low · **Owner** no.

### IM4-07. Bank: an account page with transactions (S–M, 0 KB)
- **Screens:** `apps__bank__account-statement.png` ("$9,282,..." truncated in the grid),
  `apps__bank__tab-budget.png` (one spend bar).
- **Change:** account hero `NumberHero` (full number, no truncation), then the 6-cell grid trimmed to 3
  (type, APR, opened), then a **transaction list grouped by game week**, built from the payslip,
  statement and invoice messages the `mail` system already writes (week-encoded ids, deterministic). A
  transaction is a row with sender, memo and a signed amount, with the sign as the only colour. The
  budget chart is hidden below 3 weeks of data.
- **Why:** Revolut and Wallet are lists of transactions. The game already writes them as mail. This
  gives the money app the texture a real bank has.
- **Effort** S–M · **Art** 0 · **Risk** low. Check that mail covers every cash movement before calling
  it a full ledger, and label it "From your statements" if it does not. · **Owner** no.

### IM4-08. Profile: the life ribbon as the tab's body (M, 0 KB)
- **Screens:** `profile__profile-tab__late.png`, `profile__your-story__late.png`.
- **Change:** below the avatar plinth, a horizontal, scrollable life ribbon (age 18 → now) with dots for
  jobs (`careerHistory.startWeek`), partner met (`metAt`), marriage, children (birth week from age),
  homes (property purchase), trips (`travelHistory`) and prestige generations. Dot glyphs come from the
  existing icon set. The latest dot is lit. Tap a dot to open the existing `LifeTimelineModal` scrolled
  to it. The 10 menu rows stay below as one grouped list. "Your Story" keeps Journal and Share.
- **Why:** the most personal screen becomes about this life and not a settings menu. It also sets up
  the death and heir sequence (Stage 8), which can replay the same ribbon.
- **Effort** M · **Art** 0 · **Risk** low; dots come from saved fields, and a missing field means
  no dot (never invent one, the v51 rule). · **Owner** no.

### IM4-09. Politics: replace the stand-in and show the climb (M, 30 KB)
- **Screens:** `apps__political-office__late.png` (briefcase hero), the four tabs of zero cards.
- **Change:** bake the `lectern` (with mic and flag, 30 KB hero, a 1 KB mask for the lamp/mic light).
  It is lit once the player has run for office. The career tab's ladder becomes a vertical staircase of
  7 offices with cost, salary and "you" lit. Empty tabs fold their cards into one line each until an
  office is held.
- **Effort** M · **Art** 30 KB · **Risk** low · **Owner** no.

### IM4-10. Education: one object per credential, a ring for the enrolled (S, 0 KB)
- **Screens:** `apps__education__tab-earned.png` (7 identical scrolls), `apps__education__tab-enrolled.png`.
- **Change:** map each credential to an existing bake (`grad-cap`, `stethoscope`, `book-stack`,
  `briefcase`, `frame`, `id-badge`). The Earned wall becomes a shelf of different objects with week
  earned and GPA. Enrolled: course card plus `ProgressRing` (weeks done of total). The empty state is
  `book-stack` on a thumb stage with "Browse programs".
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-11. Spark matches as a conversation list (S, 0 KB)
- **Screen:** `apps__spark__tab-matches.png`.
- **Change:** a Hinge list (avatar, name, last line from the conversation, rapport as a 24 pt ring from
  `readRapport`, "Your turn" in the accent when the cooldown allows a move). New matches stay as the top
  rail. The next profile peeks behind the swipe card.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-12. Contacts sectioned by the bond ladder, with how you met (S, 0 KB)
- **Screen:** `apps__contacts__late.png`.
- **Change:** section headers from `lib/social/closeness.ts` words; the row's second line becomes
  `metAt` ("Met at the gym, week 12") or "Family", and the third line "Last talked N weeks ago" from
  `lastInteractionWeek`. Mood ("Stressed") becomes a small glyph, not text on every row.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-13. Crypto coins you can tell apart, rigs that light (S, 0–2 KB)
- **Screens:** `apps__crypto__late.png`, `apps__crypto__tab-mine.png`.
- **Change:** a symbol overlay on the baked coin (RN `Text`, fixed size and weight, centred on the face
  at the size the row uses). The rack lights one LED bay per owned rig, with a 2 KB mask if the bake
  lacks one. Portfolio chart labelled "Your coins at past prices", from `priceHistory`.
- **Effort** S · **Art** ≤ 2 KB · **Risk** none · **Owner** no.

### IM4-14. Real Estate rent rows and activity in the kit (S, 0 KB)
- **Screens:** `apps__real-estate__tab-rent-scroll1.png`, `apps__real-estate__tab-activity.png`.
- **Change:** rent rows take a house-kit thumb, with windows lit on the home you live in. Activity empty
  state = `rent-sign` thumb stage. Property detail adds the two-point bought → now value line.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-15. Empty states as stages, app-wide (S, 0 KB)
- **Screens:** `apps__travel__tab-business.png`, `apps__youvideo__tab-videos.png`,
  `apps__streaming__tab-history.png`, `apps__pulse__tab-alerts.png`, `apps__contacts__tab-favors.png`,
  `apps__education__tab-enrolled.png`, `apps__political-office__tab-policies.png`.
- **Today:** 12+ empty states in the capture share one template: a 40 pt icon disc, a bold line, a body
  line and an outline button, top-aligned over an empty screen.
- **Change:** S3 §1.4's "empty stage". One `EmptyStage` variant of `EmptyState`: a thumb `HeroStage`
  with an existing bake (suitcase, headphones, ring-light, frame, book-stack, key-tag, briefcase,
  rent-sign), unlit (it lights only when the thing exists), then the existing copy, then one primary.
  No new art.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-16. Hustle milestones without the zero grid (S, 0 KB)
- **Screen:** `apps__hustle__tab-milestones.png`.
- **Change:** "Next: First IPO, company must be 26 weeks old (week 9 of 26)" as one progress row (the
  `IPO_MIN_WEEKS_OWNED` gate exists). Earned milestones as a short dated list. Zero tiles disappear. The
  company detail's hiring paragraph goes behind a disclosure.
- **Effort** S · **Art** 0 · **Risk** none · **Owner** no.

### IM4-17. Week deltas on the numbers that changed (S–M, 0 KB, session-only)
- **Screens:** every `NumberHero` that a week moves (Home net worth, Bank card, Stocks portfolio, Pet
  vitals, Company take-home).
- **Change:** a small delta chip ("+$12.3K this week") beside the hero, from a pre-tick snapshot held
  in memory by the week loop's caller (not persisted). After a relaunch the chip is absent until the
  next week lands, which is honest. Home already does this for cash ("+$12.32K cash this week"). Extend
  the same pattern via `StatChangeIndicator`.
- **Effort** S–M · **Art** 0 · **Risk** low; it must not create a second source of truth for the
  number. · **Owner** no (persisting it would be).

### IM4-18. Market items and hobbies on real objects (S, 0–90 KB)
- **Screens:** `life__market__late-scroll2.png`, `profile__hobbies__late.png`.
- **Change:** existing bakes first (`card` for the gym membership, `headphones`, `kettlebell`,
  `book-stack`, `duffel`). Bake only bike, guitar and passport if the budget allows (3 × 30 KB). Hobbies
  become a 3-column shelf with a level ring per object. There is one Practice button, on the detail sheet.
- **Effort** S · **Art** 0 (existing only) or 90 KB · **Risk** budget · **Owner** no (the budget call is
  in §5).

---

## 4. Already good (leave alone)

- **Luxury cabinet** (`apps__luxury__late.png`): owned lit, unowned silhouette. This is the model for
  IM4-03 and IM4-10.
- **Dark Web** (`apps__dark-web__late.png`): commit and keep it sparse.
- **DeepMail list** (`apps__deepmail__late.png`): Gmail DNA, flat on purpose.
- **Real Estate Browse** (`apps__real-estate__tab-browse.png`) and the **Wallet deck**
  (`apps__bank__late.png`): the Stage 7 targets met.
- **Life Skills graph** (`profile__life-skills__late.png`): a real node graph, readable.
- **Workplace scenes per career** (`lib/config/workArtwork.ts`): already varied; IM4-06 only adds to it.

---

## 5. Budget for what I recommend

| Item | KB |
|---|---|
| IM4-02 map slab (or 0 with SVG) | 30 |
| IM4-05 bowl hero + mask | 16 |
| IM4-09 lectern hero + mask | 31 |
| IM4-13 rack LED mask (if missing) | 2 |
| **Recommended total** | **79** |
| IM4-18 bike, guitar, passport (optional) | 90 |
| **With the optional set** | **169** |

1,550 KB today + 169 KB = 1,719 KB, under the 1,800 KB ceiling. Each new file must be added to the
plan table in `studioNightBudget.js`. Everything else above reuses bakes that ship today.

---

## 6. Top 10 (impact per effort)

1. **IM4-01** Waterfall breakdown sheets and the "why it moved" line. Fixes the weakest sheets in the
   app (C−) with no art, and answers "why did my number change" everywhere.
2. **IM4-03** "Your setup" studio scene. Turns 28 identical rows in two apps into a room the player
   builds, with 0 KB of new art.
3. **IM4-15** Empty states as unlit stages. S effort, touches a dozen screens, 0 KB.
4. **IM4-02** Travel map and passport stamp book. Takes the lowest-graded content app from C+ to A−.
5. **IM4-06** Work ladder strip and career ribbon. Shows progress on a main tab using data that exists.
6. **IM4-10** Education credential objects and enrolled ring. S, 0 KB, ends the 7-identical-scrolls wall.
7. **IM4-05** Pet bowl and plinth state. S, 15 KB, stops the art contradicting a critical pet.
8. **IM4-08** Life ribbon on Profile. Moves the life story from two taps deep to the tab itself.
9. **IM4-07** Bank transactions from the statements already in mail, and the truncation fix.
10. **IM4-04 (presentation half)** One `TrendChart` with the 2-point rule. Removes the fake flat lines
    today and is ready for the data half once the owner approves it.

IM4-00 (truth gate) is not ranked because it comes first: it is a check, not a feature.

---

## 7. Owner decisions

1. **A weekly history carve-out (IM4-04).** One optional `history` object with 52-week ring buffers for
   net worth, cash, health, happiness, energy, per-symbol stock prices and per-company revenue. About
   20 KB per save at most, absent = no history, written in the guarded tick. This is the only way to
   give Statistics, Stocks, Health and Hustle real charts in the first year of a life. The recommended
   default is yes, with stocks included, so the "illustrative trend" label can go.
2. **Is the "0 Relationships / 0 Roles" mismatch a fixture or a game bug (IM4-00)?** If it is the game,
   it is a logic fix outside this programme.
3. **Optional bakes (IM4-18):** spend 90 KB of the remaining studio-night headroom on bike, guitar and
   passport, or keep those three as glyphs on a plinth. The recommended default is to keep them as glyphs
   and save the headroom for the moments Stage 8 still plans.
4. **Map style for Travel (IM4-02):** a baked map slab (30 KB, matches the art bible) or a code-drawn
   outline (0 KB of images). The recommended default is the slab.
5. **Contacts and Spark use saved social data (`metAt`, rapport, last interaction) more visibly
   (IM4-11, IM4-12).** This shows the player more of the simulation's state. It changes no logic, but it
   is a product call whether rapport numbers should be visible as rings. The recommended default is yes:
   ring only, no number.
