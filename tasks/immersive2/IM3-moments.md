# IM3: Moments, motion and transitions

Auditor IM3, Immersive 2, 13 Dec 2026. Read-only pass over `main` (HEAD 809c8733) and the s3 capture
(`/home/claude/swarm/design/shots/s3/`). The owner ask: "gör allt mer interaktivt, immersive, 3d och rich".
This report covers how the world reacts when the life changes.

**Limits of the evidence.** Stills cannot show motion, and the s3 capture holds no shot of any moment sheet.
`prestige__new-life-begins__celebration.png` and `prestige__after-prestige__home.png` both show the prestige
sheet, not the GenerationHandover the names promise. So every motion claim below comes from reading the code,
with file:line. Shots are cited for what a screen shows at rest. For the sheets that were built, see
`tasks/immersive/evidence/stage-8/*.jpg` and `stage-8b/*.jpg`.

**Art budget used in this report.** The studio-night files on disk add up to about **1,550 KB**, against the
1,800 KB ceiling in `scripts/lib/studioNightBudget.js`. That leaves about **250 KB**. A hero object costs
20-30 KB plus a mask of about 1-2 KB (`scripts/lib/artQa.mjs`: hero 512 px, at most 30 KB), so there is room for
about 8 new objects. Most proposals below need **0 KB**: the objects they use are already baked (diploma,
grad-cap, id-badge, briefcase, keys, stroller, crown, hourglass, coin-stack, safe, pill-bottle, stethoscope,
plinth-wide, the business-* interiors, and the house kit).

**Native modules.** `expo-haptics`, `expo-audio`, `react-native-gesture-handler`, `react-native-screens`,
`expo-blur` and `react-native-svg` are installed. `expo-sensors` is not, so gyro parallax would need a new
native module, which is an owner item (Hard Rule #4) and is not proposed here. There are no new sound assets:
everything below reuses the 7 cue sounds in `assets/audio/`.

---

## 1. What is already good (keep it)

- **The ownership moment exists and is used.** `AcquireSheet` runs in nine flows: Real Estate buy and rent,
  Market housing, Luxury, Vehicles, Pets, Education, Travel, Bitcoin rigs, and founding a company in Hustle.
  All nine apply one size rule, `purchaseGetsMoment` (`lib/config/motion.ts`), so "big" means the same thing
  everywhere.
- **The big moments that were built are good.** Promotion, wedding, birth (`BirthMilestone`, queued,
  session-safe), election won/lost (`PoliticalApp.tsx:1575-1604`), legendary achievement, the viral video,
  the generation handover, and death (`DeathHero`: the life's own home goes dark one light at a time, then a
  heavy haptic). In `stage-8/02-birth-pro.jpg`, two parents and the baby stand on one plinth: the best pattern
  in the app, and nearly free to reuse.
- **Next Week follows SYSTEM 3.8 step by step.** A one-pass 2 pt sweep around the button (no spinner loop),
  vitals easing over `reveal`, cash counting up when the change is at least 1%, the toast, one Home pulse, and
  the land haptic. A new tap cancels a land that is still pending (`TopStatsBar.tsx:840-1035`).
- **Pressing an event choice lights the HUD rings it will touch** (`utils/ringPreview.ts`).
- **Loops behave.** The avatar breath, the HeroStage drift and the ambient pool are all gated by
  `useAmbientActive`. Moments never loop, and Reduce Motion has an instant path in every primitive I read.
- **No dead world primitives.** Every file in `components/stage`, `components/moments`, `components/home` and
  `components/anim`, plus `NumberHero`, has at least one production importer. The dead code is elsewhere
  (§4, IM3-18).

The gap is not the primitives. It is **coverage**: many moments the life produces still reach the player as a
banner, a toast, a `gameAlert`, a line of text, or nothing at all.

---

## 2. Coverage maps

### 2.1 Milestones: which life events get a moment

| Event | Today | Where | Moment? |
|---|---|---|---|
| Promotion | MilestoneSheet | `components/work/PromotionCelebrationModal.tsx` | Yes |
| Wedding | MilestoneSheet | `components/WeddingPopup.tsx:203` | Yes |
| Birth | MilestoneSheet (queued) | `components/moments/BirthMilestone.tsx` | Yes |
| Election won / lost | MilestoneSheet / solemn MomentSheet | `PoliticalApp.tsx:1575, 1600` | Yes |
| Legendary achievement | MilestoneSheet; other rarities get a toast card | `AchievementMilestone.tsx` | Yes |
| Death / heir / prestige | DeathHero, HeirPicker, GenerationHandover | `components/death`, `heir`, `moments` | Yes (gap in IM3-19) |
| New home (bought or rented) | AcquireSheet | RealEstate, Market | Yes |
| **Graduation** | Info banner; folded into a "This week" summary when the week had more than 2 messages | `applyEducationProgression.ts:309`, `GameActionsContext.tsx:4217-4248` | **No** |
| **Hired (new job)** | Info banner, same collapse | `GameActionsContext.tsx:1179` | **No** |
| **Ambition fulfilled, chapter complete** | Info banner, same collapse | `GameActionsContext.tsx:4071`, chapter title in the tick | **No** |
| **First $1M / $10M, first property, first company, elected, viral** | Nothing. `buildMilestones` lists them, but only the Statistics app reads it | `lib/statistics/milestones.ts`, `StatisticsApp.tsx:189` | **No** |
| **Engaged** | `gameAlert('Engaged', ...)` | `FamilyTab.tsx:407`, `ContactsApp.tsx:648` | **No** |
| **Partner (Spark "go steady")** | One haptic, plus a chat line | `Spark/screens/ChatScreen.tsx:150` | **No** |
| **Moved in together** | `gameAlert('New home', ...)` | `FamilyTab.tsx:479` | **No** |
| **Expecting a baby** | `gameAlert(result.title, ...)` | `FamilyTab.tsx:521` | **No** |
| **Retirement** | `showSuccess` toast / `gameAlert('Retired')` | `ElderCard.tsx:161`, `PoliticalApp.tsx:504` | **No** |
| **IPO** | A line of text inside the IPO sheet | `Hustle/modals/IPOModal.tsx:114` | **No** |
| **Acquisition accepted** | A line of text | `Hustle/modals/AcquireModal.tsx:47` | **No** |
| **Company sold** | Haptic, then back to the list | `Hustle/screens/CompanyDetailScreen.tsx:139-142` | **No** |
| **Arrested** | `showError` toast, then a hard cut to JailScreen | `app/(tabs)/work.tsx:301`, `:1125` | **No** |
| **Released (bail)** | `gameAlert('Bail posted')` | `components/jail/JailScreen.tsx:111` | **No** |
| **Dark web job complete** | `gameAlert('Job complete')` | `OnionApp.tsx:680` | **No** |
| **Diagnosed** | SicknessModal sheet with no stage; treatment results come back as `gameAlert` | `SicknessModal.tsx:418, 446` | Partly |
| **Recovered naturally** | Nothing | `weekly/applyDiseases.ts:364` | **No** |
| **Divorce, pet loss, car totaled** | Info banner | tick titles | No (solemn candidates, low priority) |
| **Birthday / new age band** | Nothing. The avatar's face changes silently | `VectorAvatar` age input | **No** |

### 2.2 Purchases: which ownership paths still end in a toast or an alert

| Path | Today | Where |
|---|---|---|
| Market items (phone, computer, bike, guitar, passport, gym) | Always `showSuccess('Purchased X.')`. `purchaseGetsMoment` is never consulted | `app/(tabs)/market.tsx:159` |
| Passport (Travel) | Silent on success: a confirm, then only `saveGame()` | `TravelApp.tsx:381-390` |
| Gem shop upgrade | `gameAlert('Purchase complete')` | `GemShopModal.tsx:470` (an IAP-adjacent surface: presentation only) |
| Scooter rental | `showSuccess` toast | `work.tsx:1273` |
| Dark web listing | Terminal print (fits the app's theme; keep it) | `OnionApp.tsx:662` |
| Small luxury, pet, trip, vehicle, rig | Toast or inline line plus the `moneyOut` cue, as designed | below the 5% rule |

The Market is the worst gap. In `life__market__fresh.png` a $1,500 life sees a $270 gym membership (18% of its
cash, well over the 5% rule), and buying the computer that unlocks the whole Computer half of the launcher ends
in the same toast as a sandwich.

### 2.3 The cue map: events with no caller, and callers with no event

- **Zero callers:** `refuse` (the 6 pt shake, `REFUSE_SHAKE`) and `warning` (the single critical pulse when a
  vital drops low). Both are specified in `lib/config/motion.ts` and never fired. `grep shake` finds no refuse
  animation anywhere.
- **Bypassing the map:** about 149 direct haptic calls (`haptic.success()`, `hustleHaptics.*`,
  `sparkHaptics.*`), against about 30 `cue()` calls. The worst files are Hustle `CompanyDetailScreen.tsx` (28),
  onboarding `Customize.tsx` (11) and Spark `SwipeScreen.tsx` (7). Those events fire a haptic with no sound
  decision, no de-dupe and no Reduce Motion pairing. The map is no longer "ONE table decides".
- **Moments with no row:** graduation, hired, arrest, release, engaged, retirement, company exit and recovery.
  Each one can map onto an existing row (§3), so the table needs no new sounds.

### 2.4 Transitions

| Transition | Today |
|---|---|
| Tab change | None. Bottom tabs default to `animation: 'none'` (`app/(tabs)/_layout.tsx:385` sets no `animation`). `@react-navigation/bottom-tabs` 7 supports `'fade'` / `'shift'` on the native driver (`BottomTabView.tsx:59`) |
| Open an app from the launcher | Hard cut. `activeApp` swaps the grid for the app in one render (`launcher/AppLauncher.tsx:315-337`) |
| Close an app | Hard cut back to the grid |
| Card to detail (listing to sheet, vehicle to detail, pet to profile) | The Sheet's own enter. The baked object does not carry over |
| Moving house (Home) | Crossfade over `reveal` (`HomeStage.tsx:197`). Good |
| New job (Work) | No crossfade. `WorkStage` swaps the bake; GlowMask lights the screen once if the tab is mounted |
| Arrest | Hard cut from the Work tab to `JailScreen`; the tab bar disappears |

### 2.5 Number count-ups

Count-ups already work in the HUD cash, MomentSheet, Bank's WalletDeck, Advanced Bank, WorkStage pay, Pulse and
CreatorRecap. **They snap:** Home's net worth, the screen's one hero number (`HomeStage.tsx:247`, `NumberHero`
with no `countUp`), and the HUD gem chip (`TopStatsBar.tsx:398`).

### 2.6 Home's stage when the life changes

`HomeStage` draws a scene chosen by housing, with three lights: window (home and rent are fine), screen (job or
study) and lamp (somebody close). Buying a car, adopting a pet, marrying, or having a child changes **nothing**
on Home, apart from the lamp, which is already on for anyone with one close bond.
`home__home-tab__late.png`: a married, $13.7M engineering manager who owns a car (`apps__garage__late.png`)
and has three children shows a tower with no partner, no child and no car. The Family tab already has the
pattern this needs (`life__family__fresh.png`: an avatar on a plinth with an empty dashed slot), and the birth
sheet puts two parents and a baby on one plinth.

---

## 3. Proposals, ranked by player impact per effort

Effort: S = under a day, M = a few days, L = about a week. "Owner" means the proposal needs a decision before
building (collected in §6).

### IM3-01: One watcher for the moments the tick produces (graduation, hired, first $1M, ambition, chapter)

- **Screens:** Home and every tab. Evidence: `GameActionsContext.tsx:4217-4248` (three or more messages
  collapse into one "This week" banner listing the first three, then "+N more"),
  `applyEducationProgression.ts:309`. No shot exists: a banner that has already scrolled away cannot be
  captured.
- **Today:** a 120-week degree ends in a banner, and in a busy week it is one line of a summary or hidden
  behind "+2 more". Landing a first job is the same banner. The first $1M is invisible unless you open
  Statistics.
- **Change:** add `components/moments/LifeMilestones.tsx`, mounted beside `BirthMilestone` in
  `app/_layout.tsx`. It follows BirthMilestone's session-memory pattern (`lib/moments/sessionMoments.ts`):
  record a baseline per life, diff committed state, never replay on load. Sources, all read-only:
  - `educations[].completed` flipping to true: **graduation**. Stage: `diploma` (with its seal mask) or
    `grad-cap`. Number: the GPA. Stats: degree, weeks studied, what it unlocks.
  - `currentJob` going from none to set, or changing career: **hired**. Stage: the new workplace bake
    (`workArtwork`), screen lighting at 400 ms. Number: weekly pay counting up from 0.
  - New ids in `buildMilestones(state)` (`first-million`, `first-ten-million`, `first-property`,
    `first-company`, `elected`, `viral`, `creator-100k`): stages `coin-stack`, `safe`, `keys`, `briefcase`,
    `crown`. Number: net worth counting up.
  - Ambition fulfilled and chapter complete: `crown` / `book-stack`. Number: the reward.
  Each is a `MilestoneSheet` in the `celebrate` tone, claiming `LIFE_MILESTONE`. The queue allows 2 budgeted
  grants per week (`InterruptionContext.tsx:138`); a moment over that budget waits. Once a moment shows as a
  sheet, its banner is dropped from the week's notification flush, so the news is not told twice. Motes only for
  once-a-life firsts (first $1M, first degree).
- **Why:** the biggest wins of a life stop reading as system messages. Each one becomes a lit object that
  appears and a number that counts.
- **Effort:** M. **Art:** 0 KB, every object exists. **Risk:** interruption pile-up in a busy week. Mitigation:
  at most one tick moment per week, ranked; the rest keep their banner. Presentation only: no save field (the
  session record lives in module memory, like births).
- **Owner:** yes. The weekly budget for tick moments (recommended: one per week, ranked first-ever, then
  degree, then job, then ambition, then chapter).

### IM3-02: Weekly reaction: light what changed, not what repeats

- **Screens:** Home (`home__home-tab__late.png`). Evidence: `lib/home/weekReaction.ts`, where
  `paydayLanded` is true in every week an employed player is paid.
- **Today:** for any employed player the Home "screen" region pulses **every** week, because payday outranks
  everything except arrears. The one pulse SYSTEM 3.8 reserves for "what the world reacts to" has become a
  weekly ritual, which is a loop by another name. It never shows a raise, a new job, the first rent or a new
  bond, unless the player happens to be unemployed.
- **Change:** rank changes above routine in `weekReaction`: arrears opened, then pay **changed** (a raise, a
  new job, a first payday), then the first rent of a new tenancy, then a bond rose. A routine payday, the same
  pay as last week, returns `null`, a quiet week. Pure function, same inputs (`careerHistory` deltas
  week-on-week).
- **Why:** light keeps meaning state. When the window glows, something happened.
- **Effort:** S. **Art:** 0. **Risk:** low; `weekReaction` is pure and tested. **Owner:** yes, it changes what
  Home does in most weeks (recommended).

### IM3-03: Family steps as moments (engaged, partner, moved in, expecting)

- **Screens:** Life › Family (`life__family__fresh.png`); Contacts; Spark chat. Evidence:
  `FamilyTab.tsx:407, 479, 521`, `ContactsApp.tsx:648`, `ChatScreen.tsx:150`.
- **Today:** four of the life's largest steps are native-style alert boxes, and "going steady" on Spark is one
  haptic.
- **Change:** one `MilestoneSheet` (`celebrate`, `interrupt={false}`, since the player tapped) reusing the
  birth sheet's stage: the player's and the partner's `VectorAvatar` on `plinth-wide`. For "expecting", the
  `stroller` bake appears beside them. For "moved in", the stage is the shared home scene (`resolveHomeScene`)
  with its window lighting, the AcquireSheet language without the cash. The number is the bond score counting
  up; stats are "Together N weeks", "Next step". The cue is `levelUp`; the wedding stays the only one with
  motes.
- **Why:** the family arc is the emotional spine of a life sim. Today it is the only arc with no light.
- **Effort:** S-M (the frame and the stage are built). **Art:** 0 KB. **Risk:** low; the alerts' refusal
  branches stay as they are. **Owner:** no.

### IM3-04: Market items get the AcquireSheet

- **Screens:** Life › Market (`life__market__fresh.png`, `life__market__late.png`). Evidence:
  `app/(tabs)/market.tsx:159`, `TravelApp.tsx:381-390`.
- **Today:** a `showSuccess` toast for every item, whatever its share of cash. The passport bought in Travel
  gives no feedback at all.
- **Change:** in `handleBuy`, take the cash before the buy, call `purchaseGetsMoment`, then open
  `AcquireSheet` (after `MODAL_HANDOFF_MS`, as Luxury does). Below the threshold: `cue('moneyOut')` plus the
  toast, like Luxury's small branch. Objects: `phone` and `laptop`/`desk` exist; the computer moment should say
  what it unlocks ("Computer apps are open"). Bake **bike, guitar and passport** (gym already uses `card`).
  Passport in Travel: the same sheet.
- **Why:** owning the computer is the second-largest unlock in the early game, and it deserves the same light as
  a car.
- **Effort:** S for the code. M for the art. **Art:** 3 hero bakes, about 75-90 KB (three objects at 25-30 KB
  plus masks: the bike's lamp, the passport's foil). **Risk:** low. **Owner:** no (the art is inside the
  ceiling).

### IM3-05: Business exits as moments (IPO, acquisition, company sale)

- **Screens:** Hustle (`apps__hustle__tab-milestones.png`). Evidence: `IPOModal.tsx:114`,
  `AcquireModal.tsx:47`, `CompanyDetailScreen.tsx:139`.
- **Today:** an IPO that raises millions is a sentence inside the sheet. Selling a company is a haptic and a
  jump back to the list. A player can make the most money of their life and see the screen go back.
- **Change:** a `MilestoneSheet` (`celebrate`, cue `moneyIn` with the amount) on the company's own
  business-* interior. All five bakes exist, with lamp and LED masks: the lights come on for an IPO and an
  acquisition. A sale uses the `solemn` timeline (the interior's lights go off one by one, the DeathHero
  mechanism), then the proceeds count up. Kicker: "Listed", "Acquired", "Sold".
- **Why:** cause and effect. The company you built lights up, or goes dark, as it changes hands.
- **Effort:** S-M. **Art:** 0 KB. **Risk:** low. The IPO sheet re-renders into its public branch on success; the
  moment should replace that branch, so the text line no longer needs to be visible. **Owner:** no.

### IM3-06: Arrest and release

- **Screens:** Work (`work__crime-jobs__late.png`); JailScreen (not in s3). Evidence: `work.tsx:301`
  (`showError`), `work.tsx:1125` (a hard swap to `JailScreen`), `JailScreen.tsx:111`.
- **Today:** a toast, then the Work tab becomes a jail screen in one frame and the tab bar disappears. Release
  on bail is a `gameAlert`.
- **Change:** arrest: a `solemn` `MomentSheet` with the `failure` cue, on the workplace stage (or Home's
  scene) with its lights turning off one by one. "Arrested", the sentence in weeks as the number. Primary:
  "Continue", which opens the jail view. Release: a quiet `celebrate` with `keys` (exists), the window light
  coming on, "Released".
- **Why:** losing your freedom is the largest negative turn outside death; it should feel like one, with the
  same solemn language as death and no new tone.
- **Effort:** M. **Art:** 0 KB. **Risk:** low; the jail logic is untouched. **Owner:** yes, the tone for crime
  (recommended: solemn, no red, `failure` cue).

### IM3-07: Home's net worth counts, and so do gems

- **Screens:** Home (`home__home-tab__late.png`), HUD.
- **Today:** the screen's one hero number snaps every week while the HUD cash beside it counts.
- **Change:** `countUp` on `HomeStage`'s `NumberHero` under the same rule as the HUD
  (`nextWeek.cash.countUpShare`, 1%); landing with the HUD cash, over `reveal`. Gems chip: count when gems
  change by at least 5 (claims, achievement mints); otherwise snap.
- **Why:** cause and effect at a glance; the two numbers land together.
- **Effort:** S. **Art:** 0. **Risk:** none (`NumberHero` reserves the final width). **Owner:** no.

### IM3-08: Home's stage shows the household

- **Screens:** Home (`home__home-tab__late.png` vs `apps__garage__late.png` and
  `life__family-sheet__late.png`).
- **Today:** the avatar stands alone on its plinth; spouse, children, car and pet never appear on Home.
- **Change:**
  - **Partner and children (0 KB):** swap the single plinth for `plinth-wide` when the life has a partner,
    with the partner's `VectorAvatar` beside the player and up to two children in front: the composition from
    `stage-8/02-birth-pro.jpg`. The newcomer fades in over `reveal` the first time Home sees them (a session
    diff, as in IM3-01). The lamp region then means what the household means.
  - **Car (0 KB option):** the `keys` object resting on the plinth edge while the life owns a vehicle.
    Alternatively, one new car bake for the driveway (about 25-30 KB).
  - **Pet:** owner item. Pets are painted art, not studio-night, and an organic animal is not something
    `models.mjs` can build.
  Reduce Motion: no fade, a static composition.
- **Why:** "the world reacts": the stage becomes a portrait of the life, and buying or marrying visibly changes
  the place you return to each week.
- **Effort:** M. **Art:** 0 KB (or about 30 KB with the car). **Risk:** crowding at SE width. Cap it at three
  figures and keep the net worth caption clear (check `home__home-tab__late_se.png`). **Owner:** yes for
  pet and car art.

### IM3-09: App open and close, and tab changes

- **Screens:** Apps launcher (`apps__launcher__late.png`) to any app, and the five tabs. Evidence:
  `AppLauncher.tsx:315`, `_layout.tsx:385`.
- **Today:** apps open and close with a hard cut; tabs swap with no transition.
- **Change:**
  - **App open:** on tile press, measure the tile (`measureInWindow`). The app's container enters from that
    rect: scale from about 0.2 to 1 and translate from the icon centre to 0, with opacity 0 to 1, over `base`
    (260 ms) on `emphasized`, native driver. Close reverses toward the same tile over `fast`. Reduce Motion:
    a cut. One `Animated.Value`, no loop.
  - **Tabs:** `animation: reduceMotion ? 'none' : 'fade'` in `screenOptions` (bottom-tabs 7's native-driver
    fade, about 150 ms). No `'shift'`: movement belongs to the world, not the chrome.
- **Why:** it is a phone, and on a phone an app grows out of its icon. Continuity makes the launcher feel like a
  real home screen (S3 §L1).
- **Effort:** S (tabs), M (app zoom, because of the measure-then-animate handoff and the Android back path).
  **Art:** 0. **Risk:** the `fullscreenApp` flag hides the tab bar in the same render as the open; the zoom must
  start after that layout. **Owner:** yes for the tab fade ("the chrome does not move": a fade is the mildest
  form, recommended).

### IM3-10: Finish the cue map

- **Evidence:** §2.3.
- **Change:**
  1. Map the new moments onto existing rows, with no new sounds: graduation, hired, engaged, partner,
     retired → `levelUp`; first $1M, IPO, sale → `moneyIn` with the amount; arrest → `failure`; release →
     `confirm`; recovered → `success` haptic only (a new row `recover`: `haptic: 'success', sound: null`).
  2. Route the Hustle and Spark local haptic maps (`hustleHaptics`, `sparkHaptics`) through `cue()` with
     their event names, keeping the same haptic strengths, so de-dupe and the settings switches apply.
  3. A tooling test: every `MilestoneSheet` / `MomentSheet` / `AcquireSheet` call site passes a `cue` that is a
     `CueEvent`, and direct `haptic.*` calls in `components/` may only go down (a ratchet like the others).
- **Why:** the map's promise ("ONE table decides motion, haptic and sound") is true for about 30 of about 180
  feedback points.
- **Effort:** M. **Art:** 0. **Risk:** feel changes in Hustle and Spark. **Owner:** yes, for whether Hustle
  and Spark keep their own haptic vocabulary.

### IM3-11: Fire `refuse` (the shake) where a gate says no

- **Evidence:** 10 refusal toasts and alerts ("Not enough money", "Insufficient gems") across `market.tsx` (3),
  `JailScreen` (2), Luxury, Bitcoin, SkillTree, GemShop and WeddingPlanning; `REFUSE_SHAKE` has no caller.
- **Change:** a `useRefuseShake()` hook returning an `Animated.Value` and a `refuse()` function: translateX
  6 pt, twice, over 240 ms on the native driver, plus `cue('refuse')`. Apply it to the pressed button. The
  toast stays (it is the accessible reason). Reduce Motion: haptic only.
- **Effort:** S. **Art:** 0. **Risk:** none. **Owner:** no.

### IM3-12: Fire `warning` once when a vital crosses low

- **Screens:** HUD (every shot).
- **Today:** a vital dropping under the danger line looks the same as any other ring change; `warning` has no
  caller.
- **Change:** in `TopStatsBar`, after a committed week, compare each vital before and after; on a downward
  crossing of 20, the ring gets one `glow.critical` pulse (0 → peak → 0 over `reveal`, native opacity), with
  `cue('warning')`. Once per crossing, never per week, never a loop. Reuse the `previewed` ring styling slot.
- **Effort:** S. **Art:** 0. **Risk:** none. **Owner:** no.

### IM3-13: Illness and recovery

- **Screens:** SicknessModal (not in s3); Life › Health (`life__health__fresh.png`, where the clinic stage
  is a bedroom with a cross). Evidence: `SicknessModal.tsx:418, 446`; `weekly/applyDiseases.ts:364`.
- **Today:** a diagnosis opens a text sheet with no stage; treatment results come back in `gameAlert`;
  recovering on your own is silent (the disease simply disappears from the list).
- **Change:** a `HeroStage` at the top of SicknessModal with `pill-bottle` or `stethoscope` (both exist),
  a warm lamp mask lit while treatment is active, off while untreated. Treatment results are shown inline under
  the stage instead of in an alert. Recovery: the IM3-01 watcher, keyed on `diseaseHistory.diseases[].curedWeek`
  being stamped, shows a quiet `celebrate` sheet only for a **serious or critical** illness ("Recovered", the
  health ring counting up). Minor recoveries get a week pulse on Home's window.
- **Effort:** M. **Art:** 0 KB. **Risk:** SicknessModal is in the interruption queue; keep its slot.
  **Owner:** no.

### IM3-14: Retirement

- **Evidence:** `ElderCard.tsx:161` (a toast: "You have retired. Time for the chapter you earned."),
  `PoliticalApp.tsx:504`.
- **Change:** a `MilestoneSheet` (`celebrate`, warm hue, no motes) with the `hourglass` (exists) on the life's
  home scene. Number: the weekly pension counting up. Stats: years worked, peak title (career history v42
  `title`).
- **Effort:** S. **Art:** 0. **Risk:** none. **Owner:** no.

### IM3-15: Birthday and aging

- **Today:** once a year the age goes up and the avatar's face (VectorAvatar's age input) changes silently on
  Home.
- **Change:** on the first Home render after the age increments, crossfade the plinth avatar from the old age to
  the new one over `reveal` (two `VectorAvatar`s, native opacity). No sheet, no sound, Reduce Motion instant.
  At decade birthdays (30, 40...), a light `select` haptic.
- **Effort:** S. **Art:** 0. **Risk:** none. **Owner:** no.

### IM3-16: WorkStage crossfades between workplaces

- **Today:** HomeStage crossfades a house move (`HomeStage.tsx:197`); WorkStage swaps the bake with a cut
  when the job changes.
- **Change:** the same crossfade (old bake out over `reveal`), then GlowMask's existing light-on. Lift the
  crossfade into `HeroStage` behind a `crossfade` prop so both stages share it.
- **Effort:** S. **Art:** 0. **Owner:** no.

### IM3-17: Card to detail continuity ("lift")

- **Screens:** Real Estate listings, Garage (`apps__garage__late.png` to `apps__garage__vehicle-detail.png`),
  Pets (`apps__pets__late.png` to `apps__pets__pet-profile.png`).
- **Today:** the detail sheet slides up and its hero object appears already placed, so the object the player
  tapped does not travel.
- **Change:** a small `LiftFrom` helper: the card passes its object's measured rect; the Sheet's `HeroStage`
  enters from that rect's scale and offset to rest over `base` on `emphasized`, native driver, with the sheet's
  own slide unchanged. Reduce Motion: the plain sheet.
- **Effort:** M (a measure per card type). **Art:** 0. **Risk:** low; the sheet enter and the lift must share
  one start frame. **Owner:** no. Lower priority than IM3-09.

### IM3-18: Consistency and cleanup

- `SkillTreeModal.tsx:982` fires `ConfettiBurst count={26}` with its own colours, and
  `CreatorRecapModal.tsx:147` uses 22. The rule is `MOTES` (12, hue plus white, 900 ms, once-a-life only).
  Unlocking a skill node is not once-a-life: drop it, or use `MOTES`.
- `AcquireSheet.tsx`'s doc says the cash counts over `celebrate` and lands at 1580 ms. `momentTimeline('acquire')`
  counts over `reveal` (880 → 1280 ms). The code is the owner's decision (Stage 4); fix the comment.
- Toast hold times differ: 1800 (`LegacyPassModal.tsx:141`), 2600 (`WeekChangeToast.tsx:118`), 2800
  (`ContactsApp.tsx:339, 399`), 6000 (`NextGoalsCard.tsx:124`). Add `toastHold` to `duration` (2600) and use it,
  apart from the goal banner, which is deliberately longer.
- Unused: `assets/lottie/confetti.json` (25 KB, no importer); `components/ui/GradientButton.tsx`,
  `SceneCard.tsx` and `SectionGroup.tsx` have no production importer.
- **Effort:** S. **Owner:** no.

### IM3-19: Death, heir, prestige: close the two gaps

- **Today:** death is done (`stage-8b/01-death-top-se.jpg`: the home dims, the plinth, the life numbers). The
  heir path and a fresh prestige both land in `GenerationHandover` on the **new** home. Two gaps:
  1. A fresh prestige never shows the old life ending. The confirm closes the sheet, and the next frame is the
     new life's home. The S2 target ("the home dims to one light ... crossfades to the heir's home") is half
     there.
  2. The capture never reaches the handover: `prestige__new-life-begins__celebration.png` is the prestige
     sheet, so this moment has no visual record at all.
- **Change:** (1) on "Prestige: fresh start", before the sheet closes, play the DeathHero light-off sequence on
  a small `HeroStage` of the current home inside the prestige sheet: lights off `reveal` apart, about 1.2 s,
  skippable by tap. Then the existing handover. Reduce Motion: skip. (2) Fix the capture job to wait out
  `MODAL_HANDOFF_MS` and shoot the handover sheet.
- **Effort:** S-M. **Art:** 0. **Risk:** the prestige confirm must not wait for the animation. The action runs
  on tap; only the close is delayed, and a tap skips it. **Owner:** no.

### IM3-20: Health activities preview the rings they touch

- **Screens:** Life › Health (`life__health__fresh.png`, `life__health-activity__done.png`).
- **Today:** event choices light the HUD rings they will move (`ringPreview`); the Health rows show the same
  numbers (+3 health, -5 energy) and light nothing.
- **Change:** `setRingPreview` on press-in of a Health activity row, cleared on press-out; the same for Market
  food. Rings ease when the action lands.
- **Effort:** S. **Art:** 0. **Owner:** no.

---

## 4. Dead or idle primitives

| Thing | Status |
|---|---|
| `cues.refuse`, `REFUSE_SHAKE` | Specified, never fired (IM3-11) |
| `cues.warning` | Specified, never fired (IM3-12) |
| `lib/statistics/milestones.ts` `buildMilestones` | Live, but only in Statistics; it is a ready-made moment feed (IM3-01) |
| `assets/lottie/confetti.json` | Shipped, unreferenced, 25 KB |
| `GradientButton`, `SceneCard`, `SectionGroup` | No production importer |
| `PrimitiveGallery` | Dev only, fine |

No world primitive (HeroStage, GlowMask, Glow, MilestoneSheet, AcquireSheet, AppStage, AppScaffold, NumberHero,
EmptyStage) is unmounted. `AppScaffold` has only two production users (Bank and Hustle CompanyDetail); that
belongs to IM-app auditors, not this report.

## 5. Top 10

| Rank | Id | What | Effort | Art |
|---|---|---|---|---|
| 1 | IM3-01 | Moments for graduation, hired, first $1M, ambition, chapter | M | 0 KB |
| 2 | IM3-02 | The weekly pulse lights changes, not the routine payday | S | 0 |
| 3 | IM3-03 | Engaged, partner, moved in, expecting as moments | S-M | 0 |
| 4 | IM3-04 | Market items and the passport get the AcquireSheet | S + art | ~75-90 KB |
| 5 | IM3-07 | Home net worth and gems count up | S | 0 |
| 6 | IM3-05 | IPO, acquisition and company sale as moments | S-M | 0 |
| 7 | IM3-06 | Arrest (solemn) and release | M | 0 |
| 8 | IM3-08 | Home's plinth shows partner and children (car optional) | M | 0 (or ~30 KB) |
| 9 | IM3-09 | App zoom from its icon, tab fade | S-M | 0 |
| 10 | IM3-11 + IM3-12 | Fire the two dead cues: refuse shake, low-vital warning | S | 0 |

Total new art in the top 10: about 75-120 KB of the about 250 KB headroom.

## 6. Owner decisions

1. **Weekly budget for tick moments (IM3-01).** Recommended: at most one tick-produced MilestoneSheet per game
   week, ranked first-ever > degree > job > ambition > chapter; the rest stay banners. (The queue's overall
   budget stays 2.)
2. **Routine payday goes quiet (IM3-02).** Recommended yes: Home pulses only when something changed.
3. **Crime tone (IM3-06).** Recommended: solemn, no red, `failure` cue; release as a quiet light-on.
4. **Pets and cars on Home (IM3-08).** Pets would need organic art made to the art bible (not buildable in
   `models.mjs`): yes or no. Car: `keys` prop (0 KB, recommended) or a new car bake (about 30 KB).
5. **Tab transition (IM3-09).** A 150 ms fade is chrome motion; recommended yes, with Reduce Motion as `none`.
   No `shift`.
6. **Hustle and Spark haptics (IM3-10).** Fold their local haptic vocabularies into the cue map (recommended),
   or keep them as branded feel.
7. **New bakes for IM3-04:** bike, guitar, passport (about 75-90 KB, inside the ceiling; needs a row in
   `studioNightBudget.js`'s plan).
8. Not an owner decision but flagged: the gem shop's `gameAlert('Purchase complete')` sits on an IAP path.
   Any moment there must stay presentation only, and IM3 does not propose one.

No proposal here changes game logic, the save format, the economy or a purchase path. Every watcher reads
committed state and keeps its record in session memory, the `sessionMoments` pattern.
