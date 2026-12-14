# IM2: 3D world coverage

Auditor IM2, 13 Dec 2026, HEAD 809c8733. This is a read-only audit. Evidence comes from the s3 capture
(`/home/claude/swarm/design/shots/s3/`, 466 shots, 173 first frames; I looked at all of them on contact
sheets and opened the key ones at full size), from the source, and from `art/studio-night/`.
No repo file was edited except this report.

## 0. The short version

- **The world reaches about half the app, and the half it reaches is good.** Home, Work, Health, Bank,
  Real Estate, Education, Crypto, Garage, Luxury, Pets, Family, Prestige, the Store, the Legacy Pass,
  Hustle and the events all have a lit object or scene, and most of them already tie light to state:
  occupied windows, an employed screen, a heart monitor in the health hue, a gem pile per pack.
- **What is missing is mostly free to fix.** 20 Stage 9 objects already ship (gift box, stroller,
  suitcase, kettlebell, dice, hourglass, frame, safe, rent sign, stethoscope and others), but outside
  onboarding and the store almost nothing uses them. Events funnel 365 templates into 10 objects and fall
  back to a phone. Two scenes and five props are baked, QA-passed and sitting unshipped in
  `art/studio-night/out/`. Spouse, children and cars already have art that could stand on the Home
  stage, and they do not appear there.
- **The richest life shows the least world.** A fresh renter's room lights three regions (window, screen,
  lamp). Once you own any house, the exterior bake has a `window` part only, so the job light and the
  close-bond light vanish (`HOME_SCENE_PARTS`, `lib/home/homeScene.ts:43`). The late-game Home shot is
  a married $13.7M life shown as one person next to a lone tower (`home__home-tab__late.png`).
- **Emoji and flat icons still stand in for objects** in the Pets shop, the ambition crests, the weekly
  challenge and live event crests, elder activities, luxury collection medals, dynasty heirlooms, 44
  notification titles, the Market possessions (guitar, bike, suit, passport, and a grey card for the gym),
  and the Streaming and YouVideo gear lists.
- **Budget.** The shipped payload is 12.81 MB of the 24 MB ratchet, so 11.2 MB of headroom. The
  studio-night family is 1,550 KB of the 1,800 KB ceiling, which leaves about 250 KB, or roughly 11
  heroes with a mask each. My recommended top 10 costs about 210 KB of new studio-night art, which fits
  under today's ceiling. Anything beyond that (heirlooms, season strips, room variants, turntables)
  means raising the ceiling, which is a plan item.

## 1. Measurements

| Thing | Value | How |
|---|---|---|
| Shipped image payload | 12.81 MB, 432 files | `measureAssets('.')` from `scripts/lib/assetBudget.js` |
| Payload ratchet | 24 MB (`ASSET_BUDGET_MB`), headroom 11.2 MB | same file, line 65 |
| Studio-night family on disk | 1,550 KB, 133 files (71 bases at 1,480 KB, average 20.9 KB; 62 masks at 70 KB, average 1.15 KB) | `assets/images/studio-night` |
| Family ceiling | 1,800 KB, headroom about 250 KB | `scripts/lib/studioNightBudget.js` |
| Typical new cost | hero 15-29 KB, scene 23-28 KB, mask 0.7-2 KB; the card slab is 5 KB | measured per file |
| Baked but not shipped (QA passed, in `out/`) | destination-cafe 25 KB (+window mask), destination-lounge 27 KB (+window mask), sofa 19, chair 19, plant 21, coffee-table 22, cold-wallet 6 (+led). About 140 KB | `art/studio-night/out` |
| Dead weight the ratchet counts | `components/ui/SceneCard.tsx` requires 26 files (`scenes/` and `home/`, 388 KB). Only three tests import it, and no screen does | grep |
| Biggest family | achievement-v2: 159 files, 8.4 MB, 66% of the payload, 384 px still lifes (about 53 KB each) | referenced-asset walk |
| Art-bible misfits (mean HSV saturation of opaque pixels; the QA gate is 0.55) | travel 0.62 (17 files, 249 KB, opaque squares), luxury-v2 0.59 (12, 569 KB, opaque), media-v2 0.59 (5, 309 KB, opaque), pets 0.52 (19, 151 KB, opaque squares cropped round). Studio-night is 0.27 | PIL over each family |

Native modules present (package.json): `expo-haptics`, `expo-audio`, `react-native-gesture-handler`,
`expo-blur`, `expo-linear-gradient`, `react-native-svg`. **`expo-sensors` is absent**, so gyro tilt or
parallax would mean adding a native module, which is an owner item under Hard Rule #4. Drag gestures
(PanResponder or gesture-handler) and haptics through `cue()` are available today.

A stale comment: `studioNightBudget.js` still says `ASSET_BUDGET_MB` is "30 MB, 18.3 MB used"; it is
24 MB with 12.8 MB used.

## 2. What the pipeline can build cheaply

- **Three.js (`art/game-assets-v1/source/models.mjs`)** builds low-poly props from boxes, cylinders and
  spheres in the house palette: furniture, rooms, business interiors, the house kit, cards, coins,
  bottles, books, devices, bags, signs, crown, dice and hourglass. Any node named `emit-<kind>-*` becomes a
  glow mask for free (about 1 KB). A bake takes 4-5 s for a hero and 8-9 s for a scene on the 2-CPU box.
  **Cheap to add:** passport, guitar, bike, garment bag, pet bowl, ball, bone, ring, journal, pen,
  microphone, webcam, green screen, studio light, gavel, podium, lectern, snow and leaf ground strips,
  room variants (two beds, a kitchenette), and extra lit windows on the houses.
- **What needs generated art** (README principle 5): pets, cars, luxury goods, travel landmarks, people.
  The cars are already transparent cutouts (opaque share 0.32), so they can be composited anywhere. The
  pets, luxury, travel and media art are opaque squares.
- **Multi-angle and turntable.** A manifest entry can override `camera`, and the lights are
  camera-relative (`rig.mjs:26`), so N azimuth entries give N consistently lit frames with no code
  change. The cost is N times the base: a 6-frame house is about 140 KB, a 6-frame card about 30 KB.
- **Layers.** `stage.mjs` already renders per-part passes for masks. A "layer" pass (beauty with some
  groups hidden, alpha kept) is a small bake change, about M effort once, and it unlocks real parallax
  planes from one model.
- **Multi-state from one bake** already works through masks (GlowMask lights a part). Owned/unowned is
  solved by dim silhouettes (Luxury, `apps__luxury__late-scroll2`). Condition or damage would need extra
  bakes or overlay props, not masks.

## 3. Coverage map

Legend: **LIT** = studio-night bake with state glow, **BAKE** = studio-night bake without state,
**GEN** = generated art, **AV** = avatar only, **ICON** = flat line icon standing in for an object,
**EMOJI**, **NONE** = no world. A verdict of "fine" means no world is needed, because the screen is
chrome or data.

| Area | Screen (shot) | World today | Verdict |
|---|---|---|---|
| Home | home tab (`home__home-tab__fresh`, `__late`) | LIT scene by housing (city, room, home, 6 house tiers) plus avatar on plinth plus lead-card object | Good. Missing: household, car, and lights on owned houses (F1, F2) |
| Home | goals, details, working-toward sheets | Inherit the stage | Fine |
| Home | ambition picker (`home__ambition-picker__late-scroll2`) | EMOJI crests (`AmbitionCard.tsx:54`, `AmbitionPickerCard.tsx:121`, 8 in `lib/ambitions/catalog.ts`) | Gap |
| Events | weekly event (`events__weekly-event-modal__decision`, `__second`) | BAKE hero from 10 objects. The envelope inheritance shows a **gem** | Gap: vocabulary (F3) |
| HUD | breakdowns, calendar, money, net worth | NONE | Fine (chrome) |
| HUD | gem wallet, store, offer center (`hud__shop-modal__*`, `hud__offer-center__late`) | LIT gem piles, safe, crown, gift box | Good |
| Work | career (`work__career__fresh`, `__late`) | LIT workplace, screen on while employed | Good. Same scene at L1 and L6 (F6) |
| Work | street hustle (`work__street-hustle__fresh`) | Mixed: a v1 bake on Delivery, briefcase ICON on Beg and Dumpster Dive | Gap |
| Work | crime jobs (`work__crime-jobs__fresh`, `__late-scroll1`) | City BAKE; skill chips are ICON | Partial |
| Life | Health (`life__health__fresh`) | LIT clinic, monitor in health hue | Good |
| Life | Market items (`life__market__fresh`) | Bed, laptop and phone are LIT. Gym is a grey **card slab**. Bike, passport, guitar and suit are ICON | Gap (F5) |
| Life | Market food (`life__market__late-scroll2`) | NONE (rows) | Fine (consumables) |
| Life | Market housing (`life__market__late-scroll3`, `-scroll4`) | BAKE per tier. Shared room, bedsit and rented studio show **the identical room** | Partial (F6) |
| Life | Family (`life__family__fresh`, `life__family-sheet__late`) | AV on plinth-wide | Good |
| Apps | launcher (`apps__launcher__fresh`, `__late`) | LIT phone, desk with laptop when a computer is owned | Good |
| Apps | Bank (`apps__bank__fresh`, `__late`) | Wallet deck (card slab with chip) | Good. Sub-tabs fine |
| Apps | Contacts (`apps__contacts__late`) | AV cluster, no plinth | Partial |
| Apps | Crypto (`apps__crypto__late`, `__tab-mine`) | Coin BAKE per row; one server rack LIT by running | Partial: one rack at 0 rigs (F6) |
| Apps | Dark Web (`apps__dark-web__*`) | NONE, a one-hue terminal | Fine (owner decision #11) |
| Apps | DeepMail (`apps__deepmail__fresh`) | Phone BAKE in the empty state | Fine |
| Apps | Education (`apps__education__late`, `__tab-earned`) | LIT course covers, diploma wall | Good |
| Apps | Garage (`apps__garage__late`) | GEN car cutout on plinth | Good (single angle) |
| Apps | Hustle (`apps__hustle__late`) | LIT business interior | Good |
| Apps | Luxury (`apps__luxury__late`, `-scroll2`) | GEN on plinths, unowned items dim | Good. Collection sets are EMOJI medals (`LuxuryApp.tsx:630`) |
| Apps | Pets (`apps__pets__late`, `__tab-shop`, `__tab-vet`) | GEN portrait on plinth; shop rows **EMOJI** (`PetApp.tsx:731,772,908`); vet ICON | Gap. Portrait ignores "critical" (F6) |
| Apps | Politics (`apps__political-office__late`) | Briefcase for citizen; desk with lit lamp for any office | Partial: council to president share one desk |
| Apps | Pulse (`apps__pulse__late`) | Posts use studio-night scenes as photos | Good |
| Apps | Real Estate (`apps__real-estate__late`, `__tab-browse`, `__property-manage`) | LIT house kit, windows lit when occupied | Good. **Rent tab NONE** (`apps__real-estate__tab-rent`) |
| Apps | Spark (`apps__spark__late`, `__tab-profile`) | AV only | Partial |
| Apps | Statistics, Stocks | NONE | Fine (Apple Stocks DNA) |
| Apps | Streaming (`apps__streaming__late`, `__tab-shop`) | GEN category tiles; gear rows ICON | Gap (F5) |
| Apps | YouVideo (`apps__youvideo__tab-studio`) | Gear rows ICON | Gap (F5) |
| Apps | Travel (`apps__travel__late`, `__tab-my-trip`, `__tab-passport`, `__tab-business`) | GEN destination dioramas (saturation 0.62); three empty tabs show a line ICON | Partial (F7) |
| Profile | profile tab (`profile__profile-tab__late`) | AV on plinth | Good |
| Profile | your look (`profile__your-look__late`) | AV in a rounded tile, no plinth | Partial |
| Profile | hobbies, skills, notifications, commitments, story | ICON rows | Fine (chrome) |
| Profile | legacy pass (`profile__legacy-pass__late`) | BAKE gem and pill road | Good |
| Prestige | modal, shop, new life (`prestige__*`) | LIT crown on plinth | Good |
| Settings, paywalls, legacy overview | NONE or store art | Fine |
| Onboarding | save slots (`onboarding__saveslots__with-save`) | Room thumbnail; empty slots show a plinth | Fine |
| Not captured | death, wedding, birth, promotion, life moment, Spark chat, elder card, dynasty board, live events | Checked in code only | See §4 |

## 4. Findings

**F1. Owned homes lose two of the three lights.** `HOME_SCENE_PARTS` gives houses and the city `window`
only. When a player buys any home, the stage stops saying "you have a job" and "someone is close",
although `describeLights` still writes both into the accessibility label. Evidence:
`home__home-tab__late.png` (penthouse, married, employed: only the top windows read).

**F2. Home shows one person.** HomeStage draws the player's avatar on the round plinth and nothing else
(`components/home/HomeStage.tsx:283-320`). The late life is "Married", and Family already draws the
spouse and children on `plinth-wide` (`life__family-sheet__late`). Owned cars are transparent cutouts
that already ship (`Vehicles/`, 470 KB). Stage 5 of the program promised "partner, pet and wealth
overlays", and they never landed.

**F3. Events have a 10-word vocabulary.** `lib/events/eventStage.ts` maps every event to coin stack,
wallet, pill bottle, memorial, phone, briefcase, grad cap, diploma, keys or gem. Phone is both the
default and the answer for every friend, family, wedding and child event. Of about 669 event and choice
ids, 348 match no token and fall through to money, health, rarity or the phone. Holidays (`new_year`,
`halloween`), politics (`constituent_petition`, `political_fundraiser`), `gym_invite` and
`grandchild_visit` have no fitting object, even though a gift box, stroller, kettlebell, suitcase,
dice, hourglass, frame, rent sign, safe and stethoscope all ship. In the decision shot the relative's
envelope is drawn as a gem.

**F4. Emoji as art** (render sites confirmed in code):

| Where | File | Count |
|---|---|---|
| Pet shop food, toys, adoption | `components/mobile/PetApp.tsx:731,772,908` (`lib/pets/catalog.ts`) | 44 |
| Ambition crest and picker | `AmbitionCard.tsx:54`, `AmbitionPickerCard.tsx:121` | 8 |
| Weekly challenge crest (falls back to a target emoji) | `WeeklyChallengeCard.tsx:85` | per definition |
| Live event crest (falls back to sparkles; the emoji comes from remote content) | `LiveEventsCard.tsx:197`, `lib/liveops/catalogue.ts` | per event |
| Elder activities | `ElderCard.tsx:257` | 11 |
| Luxury collection medals | `LuxuryApp.tsx:630` | 8 |
| Dynasty heirlooms in list titles | `prestige/DynastyBoard.tsx:186,213` | per heirloom |
| Notification titles with a leading emoji | 13 files under `lib/` and `contexts/game/actions/weekly/` | 44 |

The copy rule bans emoji, so this is a rule breach as well as a missing object.

**F5. Flat icons standing in for objects.** These are Market possessions (`POSSESSION_ICON` in
`lib/market/possessions.ts`: guitar, bike, suit, passport; and gym membership drawn as a blank card
slab, which reads as a grey rectangle in `life__market__fresh`), the Streaming and YouVideo gear lists
(microphone, webcam, gaming chair, green screen, studio lights, CPU, GPU), the street-hustle rows, the
crime skill chips, and the Travel empty tabs. These are the things a player buys or works toward, so
they are exactly where an object would mean ownership.

**F6. Scenes that do not follow the life's state:**
- **Pets.** "Golden Retriever is in critical condition" sits under the same happy portrait and warm
  pool (`apps__pets__late`).
- **Work.** A trainee and a level 6 Engineering Manager see the same office (`work__career__late`).
- **Crypto Mine.** It shows one lit rack at "0 rigs online" (`apps__crypto__tab-mine`). The LED does
  follow `running`, but the count does not.
- **Housing ladder.** Shared room, bedsit and rented studio are the same bake (`life__market__late-scroll3`),
  so moving up the first three rungs changes nothing visible, on Market or on Home.
- **Politics.** Council member through president share one desk (`components/politics/officeStage.ts:6-11`;
  its comment says the art budget was full).
- **Things that are already right:** Real Estate windows follow tenants, Hustle lights when the company
  out-earns its payroll, the Health monitor follows health, and the Home window darkens on arrears.

**F7. Generated families break the art bible.** Travel, luxury and media art are opaque squares with
mean saturation of 0.59-0.62, above the 0.55 gate. Pets is 0.52 and also opaque. They read as a second
visual language next to studio-night (compare `apps__travel__late` with `apps__real-estate__tab-browse`).
README Stage 9 lists the regeneration ("Generated art batch ... re-made to the art bible"), but on disk
it is not done.

**F8. Depth tricks not used yet.** HeroStage parallaxes one object plane (0.15x) and its pool (0.05x).
There is no back plane, so the house tiers float in a void. The plinth appears on Home, Profile, Pets,
Family, Heir, Luxury, Garage and Education, but not under the player in Spark, Contacts or Your Look,
or behind the politics desk. No object anywhere can be turned or tilted.

## 5. Proposals

Ranked by player impact per effort. "KB" is new studio-night bytes, assuming a hero at about 21 KB,
a scene at about 26 KB and a mask at about 1.2 KB, all measured averages.

### W1. Give events the shipped object vocabulary
- **Screens:** every weekly event and life moment (`events__weekly-event-modal__decision`, `__second`).
- **Today:** 10 objects; the phone for anything social; a gem for an inheritance envelope.
- **Change:** extend `ID_RULES` and `EventStageArt` in `lib/events/eventStage.ts` (and `lifeMomentStage`)
  with objects that already ship: `giftBox` (gift, inheritance, birthday, holiday, christmas, halloween,
  new_year, envelope), `stroller` (pregnancy, baby, birth, grandchild), `suitcase` (travel, vacation,
  trip, abroad), `kettlebell` (gym, fitness, marathon, sport), `headphones` (music, concert, band,
  podcast), `dice` (lottery, casino, gamble, bet, scratch; take these from `gem`), `hourglass`
  (retirement, aging, birthday milestone), `frame` (family, reunion, ancestor, anniversary, memory),
  `rentSign` (landlord, eviction, rent, lease), `safe` (burglary, savings, vault), `stethoscope`
  (doctor, checkup, hospital; keep the pill bottle for illness), `idBadge` (interview, hired, new job),
  `crown` (election, fame, award), `backpack` (school), `deliveryBag` (gig). Order the rules so that
  specific beats generic. Re-run the id scan to keep the default-phone share under about 10%.
- **Why:** the event sheet is the most frequent interruption in the game. Its object should say what
  happened before the copy does.
- **Effort:** S. **Art:** 0 KB, all objects already ship. **Risk:** low; mapping tests need updating, and
  a wrong token gives a wrong object (keep `memorial` first). **Owner:** no.

### W2. Light the job and the close bond on owned houses
- **Screens:** Home (`home__home-tab__late`), Market housing ladder, Real Estate rows.
- **Today:** a house tier has a `window` part only, so owning a home turns off two of the three lights.
- **Change:** in `house(type)` in models.mjs, name one ground-floor window `emit-screen-study` (cool) and
  one living-room window `emit-lamp-living` (warm) on all six tiers, keeping `window` for the rest, then
  re-bake the six houses. Add `screen` and `lamp` to `HOME_SCENE_PARTS` for the houses. For the condo
  and the walk-up, put both on the player's own lit floor.
- **Why:** it keeps the Home stage's one idea (three lights, three systems) true for the whole life,
  not just its first year.
- **Effort:** S-M (model edit, re-bake 6, adjust the tests). **Art:** about 12 masks, about 15 KB;
  bases change only by the window material. **Risk:** low. Check that the lit regions read at 393 pt
  width, and the 375x667 SE crop. **Owner:** no.

### W3. The household stands on the plinth
- **Screens:** Home stage (`home__home-tab__late`).
- **Today:** the player alone on a round plinth.
- **Change:** when a partner or spouse exists, swap to `plinthWide` (ships) and stand their
  `CharacterAvatar` beside the player, with children smaller in front. Reuse FamilyStage's layout
  helper (`components/family/FamilyStage.tsx`) so the two screens agree. When a vehicle is owned and
  in use, composite its cutout (from `lib/vehicles/vehicles.ts`, already shipped) at the right edge of
  the lot with a contact-shadow ellipse. Spell the people and the car out in the accessibility label.
  Cap it at partner plus two children plus "+N".
- **Why:** this is the single biggest "my life is in this place" upgrade, and it makes marriage and
  children visible on the screen you see every week.
- **Effort:** M. **Art:** 0 KB. **Risk:** crowding on SE, the cost of several SVG avatars (memoise and
  use the same sizes), and the plinth top-face offsets. **Owner:** no. Putting the pet there needs
  transparent pet art (W14).

### W4. Real objects for every possession
- **Screens:** Life, then Market items (`life__market__fresh`, `life__market__late-scroll1`).
- **Today:** bed, laptop and phone are lit objects. The gym membership is a grey card slab. Bike,
  passport, guitar and suit are line icons.
- **Change:** set `gym_membership` to `kettlebell` (ships). Bake `passport` (box, cover, embossed seal,
  `seal` part), `guitar` (body, neck, headstock), `bike` (two tori, frame tubes, saddle) and
  `garment-bag` for the suit (a duffel variant with hanger hook). Move them from `POSSESSION_ICON` to
  `POSSESSION_ART`. Unowned shows the dim silhouette (Luxury's rule); owned shows lit with a contact
  shadow. The passport also serves W8's Travel passport.
- **Why:** these are the purchases the player makes first, and today they look like settings rows.
- **Effort:** M. **Art:** 4 heroes and 1 mask, about 85 KB. **Risk:** the bike is the most complex
  primitive model, so check it at 64 pt. **Owner:** no (budget table row).

### W5. A creator desk that grows as you buy gear
- **Screens:** Streaming Shop and Dashboard (`apps__streaming__tab-shop`, `__late`), YouVideo Studio
  (`apps__youvideo__tab-studio`).
- **Today:** two gear lists with line icons; the hero is generated microphone art.
- **Change:** one studio-night scene, `creator-desk`: desk, monitor, chair, mic arm, webcam,
  ring light, green screen and studio light, built from existing pieces (desk, chair, ring-light and
  headphones are already in models.mjs). Give each gear item an `emit-<kind>` part (screen, lamp, led,
  plus a new `gear` kind if needed). An owned item's part is lit; the PC tier lights the monitor
  brighter as the tier rises. Use it as the AppStage hero in both apps; the list rows stay flat.
- **Why:** it is one place that visibly fills up, the Sims-style "your setup" pleasure. Light means
  owned.
- **Effort:** M. **Art:** 1 scene and about 6 masks, about 34 KB. **Risk:** low. Keep the generated
  category tiles for category choice. **Owner:** no.

### W6. Emoji out, objects in (zero-byte sweep)
- **Screens:** ambition picker (`home__ambition-picker__late-scroll2`), Pets shop
  (`apps__pets__tab-shop`), weekly challenge and live events cards, elder card, luxury collections
  (`apps__luxury__late-scroll2`), DynastyBoard, notification surfaces.
- **Change:**
  - Ambitions (8): map each to a shipped hero at 48 pt (crown, briefcase, safe, house-mansion,
    stroller, diploma, ring-light, gift-box), lit when the ambition is chosen.
  - Weekly challenge and live events: pick a compiled-in object by objective category and ignore the
    remote `emoji` field. Remote content stays data (`docs/LIVEOPS.md`).
  - Pet shop, elder activities and the luxury medal: these are list rows (chrome), so swap them to
    lucide glyphs in the row style, and spell the medal tier as "Bronze, Silver, Gold" text.
  - Notifications: strip a leading emoji at render in the notification and recap surfaces, with one
    helper. Do not edit the tick files: they sit under the determinism and audit guards, and a
    render-side strip also covers old saved notifications.
- **Why:** it closes a standing copy-rule breach, and the two crests become world objects.
- **Effort:** S. **Art:** 0 KB. **Risk:** low. **Owner:** no.

### W7. Stages that tell the truth about state (code only)
- **Pets** (`apps__pets__late`): drive the plinth pool and the portrait's opacity from the pet's state.
  Healthy gets the warm pool; hungry or critical gets no pool and a 0.6-opacity portrait; dead gets the
  memorial hero (ships). This is S, 0 KB.
- **Work** (`work__career__late`): light the workplace parts by level band: screen from L1, lamp from
  about 40% of the ladder, window or LED at the top level. The first light of a new band uses the
  promotion `cue('levelUp')`. This is S, 0 KB.
- **Crypto Mine** (`apps__crypto__tab-mine`): composite min(rigs, 4) rack copies, staggered in depth
  with contact shadows, each LED lit when that rig is online. Zero rigs gets one dim silhouette rack
  plus the empty copy. This is S, 0 KB.
- **Why:** each stage then answers "how am I doing" before you read a number.
- **Risk:** low. Keep one ambient loop: these are reveals, not loops. **Owner:** no.

### W8. Fill the empty tabs with world that already exists
- **Real Estate Rent** (`apps__real-estate__tab-rent`): each rental row gets the `rentalSceneId`
  thumbnail that Market's housing ladder already uses, and the current home's window is lit. S, 0 KB.
- **Travel My Trip, Business and Passport** (`apps__travel__tab-*`): use `EmptyStage` with the
  suitcase (ships), the briefcase, and the W4 passport. Passport stamps could later light the passport's
  `seal` part. S, 0 KB beyond W4.
- **Owner:** no.

### W9. Ship the cafe and the lounge: places to meet people
- **Screens:** Spark match and date flow (`apps__spark__match-chat`, `__late`), the Contacts
  "Meet someone" door.
- **Today:** avatars on navy. The two date venues are baked and unshipped.
- **Change:** register `destination-cafe` and `destination-lounge` (in `out/`, QA passed). Use the cafe
  as the hero of "Ask on a date" and first-date results, and the lounge for later dates and proposals.
  The venue's window lights when the date went well. Contacts' meet sheet shows the venue that
  `metAt.venue` (v51, already in the save) names. This is presentation only.
- **Why:** dating is the most social system, and it has no place in the world today.
- **Effort:** M. **Art:** about 52 KB (two scenes and two masks), no bake work. **Risk:** low.
  **Owner:** no.

### W10. The avatar plinth in four more places
- **Screens:** Spark profile (`apps__spark__tab-profile`), Contacts profile expanded
  (`apps__contacts__profile-expanded`), Your Look (`profile__your-look__late`), and Politics office
  (the player on the plinth beside the desk).
- **Change:** a `PlinthAvatar` small wrapper extracted from HomeStage's plinth block and reused.
  Your Look gets the round plinth under the live preview, and changing a feature relights nothing:
  it is a mirror, not a reward.
- **Why:** one consistent "this is a person standing somewhere" rule.
- **Effort:** S. **Art:** 0 KB. **Risk:** low. **Owner:** no.

### W11. A back plane: real parallax from one bake
- **Screens:** Home stage, Market housing ladder, Real Estate hero.
- **Today:** a house floats on a void; parallax is one plane.
- **Change:** bake one shared `skyline-back` (dark low-poly blocks with a few `pane` windows, no
  glow) at scene class. Add an optional `backdrop` prop to HeroStage at 0.05x scroll parallax behind the
  object (0.15x), with the plinth and avatar as the front plane at 0.25x. Reduce Motion: static.
  Optionally add a "layer" pass to `stage.mjs` so later scenes can split themselves.
- **Why:** it is a real sense of depth on the most-seen screen, without live 3D or a loop.
- **Effort:** M. **Art:** about 18 KB. **Risk:** the backdrop must stay below the saturation and
  brightness of the hero (QA), or it fights the "one hero" rule. **Owner:** no.

### W12. Room variants for the first three rungs
- **Screens:** Market housing (`life__market__late-scroll3`), Home for renters.
- **Change:** `room-shared` (two beds, a divider, the window unlit at night because it is not yours:
  a `pane`) and `room-bedsit` (bed and kettle counter, no desk), with `room` kept for the rented studio.
  Map them in `RENTAL_SCENE`.
- **Why:** every rung up becomes visible, which matters most in the early game where the player spends
  the most time.
- **Effort:** S-M. **Art:** 2 scenes and about 6 masks, about 60 KB. **Risk:** low. **Owner:** no
  (budget row), but it pushes the family past the ceiling together with W2 to W11. See §6.

### W13. Politics office tiers
- **Screens:** Politics Office (`apps__political-office__late`).
- **Change:** three heroes instead of one desk: a council gavel and nameplate, a governor's flag stand
  and desk, a presidential seal podium (`seal` part). Light them by the rank held.
- **Effort:** S-M. **Art:** about 66 KB. **Owner:** no, but the budget is the reason it was skipped.

### W14. Re-make the generated families to the art bible
- **Screens:** Travel (`apps__travel__late`), Luxury, Streaming categories, Pets.
- **Change:** regenerate as transparent cutouts on navy-neutral light at saturation of 0.55 or below,
  using the art bible prompt template, then run them through `npm run art:qa`. Transparent pets unlock
  the pet on the Home plinth (W3) and mood variants later.
- **Effort:** L. **Art:** payload-neutral or smaller (about 1.28 MB today across 53 files); it does not
  count toward the studio-night family. **Risk:** consistency across a batch. **Owner:** yes,
  decision #13 (generation vs Blender) and the budget for generation.

### W15. Seasonal ground strip on Home
- **Change:** four thin foreground bakes (snow drift, fallen leaves, blossom planter, summer grass),
  composited along the lot edge on Home, picked by the season the HUD already shows. The season is game
  state (season events exist), so this is information, not decoration. No animation.
- **Effort:** S-M. **Art:** about 48 KB. **Owner:** yes. It is art the plan did not foresee, and the
  owner should confirm that season counts as state under "light means state". Time of day: **do not do
  it.** The game has no clock below the week, so a day/night cycle would be pure decoration.

### W16. Tilt to turn: one object
- **Screens:** the Bank wallet card (`apps__bank__fresh`) as the pilot, then AcquireSheet heroes.
- **Change:** bake 5 azimuth frames (-30, -15, 0, 15, 30 degrees) through manifest `camera` overrides.
  A horizontal pan (PanResponder) swaps frames with `cue('select')` haptics at each detent, and the
  object springs back to the front on release. Reduce Motion: the front frame only. No gyro, since
  `expo-sensors` is absent.
- **Why:** it is the only genuinely "hold it in your hand" 3D available without live rendering.
- **Effort:** M. **Art:** the card is about 5 KB a frame, so about 25 KB. A house is about 23 KB a frame,
  about 115 KB each, so do not roll it out to the house tiers without raising the ceiling. **Risk:**
  frame popping at 5 frames, so test the feel. **Owner:** no for the card; yes for a wider rollout.

### W17. Dynasty heirlooms as objects
- **Screens:** DynastyBoard (not in the capture; seen in `lib/legacy/dynasty.ts:208-210`).
- **Change:** bake a ring (torus with a `gem` part), a journal (book with a clasp), a pen, and two or
  three more from the heirloom table. They show on the heir handover plinth, lit when inherited.
- **Effort:** M. **Art:** about 21 KB each, so 63-130 KB. **Owner:** budget only. Verify the screen on a
  device first, since it was not captured.

### W18. Payload hygiene that funds the above
- Delete `components/ui/SceneCard.tsx` and the three tests that import it (they assert it is gone).
  That frees 388 KB from the measured payload. **Owner:** no.
- achievement-v2 is 8.4 MB, 66% of the payload. They show at 96 pt or less, so 288 px at 3x would be
  enough; re-encoding 384 to 288 px saves an estimated 3.5-4 MB. **Owner:** yes, because it is the
  owner-facing trophy art. This is the payload, not the studio-night family.

## 6. Budget arithmetic

| Bundle | New studio-night KB | Family after |
|---|---|---|
| Today | 0 | 1,550 |
| W1, W3, W6, W7, W8, W10 (zero-byte) | 0 | 1,550 |
| plus W2 (15), W5 (34), W9 (52), W11 (18) | 119 | 1,669 |
| plus W4 (85) | 85 | **1,754, under 1,800** |
| plus W12 (60) or W13 (66) or W16 card (25) | 25-66 | 1,779-1,820, at or over the ceiling |
| plus W15 (48) and W17 (63-130) | 111-178 | about 1,930-2,000 |

The payload stays far inside 24 MB either way: +0.2 to 0.45 MB against 11.2 MB of headroom, and
-0.39 MB from W18. The constraint is the family ceiling. Its own rule is to raise it only in the commit
that adds unforeseen art, and to add that art to its table. A ceiling of 2,000 KB would cover
everything above.

## 7. Top 10 (impact per effort)

1. **W1** Event object vocabulary: S, 0 KB, touches every week.
2. **W3** The household on the plinth (partner, children, car): M, 0 KB, the biggest "my life" gain.
3. **W2** Screen and lamp lights on owned houses: S-M, 15 KB, keeps Home's three-light idea true.
4. **W7** State-true Pets, Work level and Crypto racks: S, 0 KB.
5. **W6** The emoji sweep, with ambitions and challenges as objects: S, 0 KB, fixes a rule breach.
6. **W8** Rent tab and Travel empty tabs from existing art: S, 0 KB.
7. **W4** Possessions as real objects: M, 85 KB.
8. **W5** The creator desk that fills with gear: M, 34 KB.
9. **W9** Ship the cafe and lounge as date places: M, 52 KB, no bake work.
10. **W11** The back plane for parallax: M, 18 KB.

These ten together come to about 204 KB, and the family lands at about 1,754 KB, under the ceiling.
W10 (S, 0 KB) is a free eleventh.

## 8. Owner decisions

1. **Raise the studio-night ceiling** from 1,800 to about 2,000 KB if W12, W13, W15, W16 at full scale
   or W17 are wanted. The top 10 do not need it.
2. **Season as state**: may the Home stage show the season (W15)? I recommend yes, static, with no
   time of day.
3. **Generated art re-make** (W14): regenerate travel, luxury, media and pets as transparent,
   bible-compliant cutouts (decision #13, generation vs Blender). This also unlocks pets on the Home
   plinth.
4. **Achievement art re-encode** 384 to 288 px (W18, about 4 MB of payload).
5. **Turntable beyond the card pilot** (W16): only with a budget raise.
6. **Gyro parallax** needs `expo-sensors`, a new native module (Hard Rule #4, iOS 26 TurboModule
   history). I recommend **no**, since drag tilt covers it.
7. **Crime visuals**: the dark web stays a terminal (decision #11). Confirm that the crime skill chips
   and street-hustle rows should get objects (lockpick, gloves, laptop) rather than staying icons.

Nothing proposed here touches game logic, the save format, the economy or purchases. W9 reads
`Relationship.metAt` and W3 reads existing relationships and vehicles, both of which are read-only.
