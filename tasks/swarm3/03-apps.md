# Swarm 3 / 03: in-phone and in-computer apps (APP-)

## Summary
- Area: launcher (`components/launcher/*`, `app/(tabs)/apps|mobile|computer.tsx`) and all 19 hosted apps plus their sheets and modals. I checked 199 `apps__*` shots (393 pt) and the 15 `_se` shots, then traced each finding to source.
- No P0 or P1. **9 P2, 13 P3.** Several items in `acceptance-gaps.md` are fixed in the a10c capture (Statistics $0/wk, Hustle payroll line, the Bank collapse, the Politics label). Two are not: the Stocks holding row (APP-5) and the Pulse DMs screen, which was never listed (APP-6).
- The main classes: absolute `weeksLived` printed as "Week 104" in seven apps (APP-1), no Android back handling inside any app (APP-2), and two parity gaps. Bank Pro has no weekly ad bonus (APP-3), and a phone-only player who follows a deep link to a computer-only app gets a silent no-op (APP-8).
- Money paths I re-read (wedding deposit, DM clue cash, bank ad bonus, vehicle sale, milestone gems, property and rental purchase moments) are atomic. Nothing new there.
- Note: a10c is a web export, so `adjustsFontSizeToFit` does not run in it. Some "truncated" values in the shots (for example the Bank Pro account Balance "$9,280,…") shrink to fit on a device. I left those out.

## Findings

| ID | Sev | Title |
|---|---|---|
| APP-1 | P2 | Absolute `weeksLived` shown as the week number in 7 apps |
| APP-2 | P2 | Android back closes the whole app from any nested screen |
| APP-3 | P2 | Buying a computer removes the Bank's weekly ad cash bonus |
| APP-4 | P2 | YouVideo channel is named "Player" for every player |
| APP-5 | P2 | Stocks holding row clips avg cost and P/L, and never shows the position's value |
| APP-6 | P2 | Pulse DMs: two stacked headers, blank avatars, placeholder previews, wall-clock times |
| APP-7 | P2 | Luxury Collection tab shows two denominators for the same count (1 / 12 and 1/6) |
| APP-8 | P2 | `?app=` deep link to a computer-only app does nothing on the phone launcher |
| APP-9 | P2 | Dark Web listings use real brands ("Netflix Premium x10", "Spotify Family x5") |
| APP-10 | P3 | Reporting genuine mail as phishing counts toward the vigilance discount |
| APP-11 | P3 | Bank Pro Tax shows "Tax year 3" in a character's first weeks |
| APP-12 | P3 | Hustle prints large money as "$2500K annual" / "Beat $12000K" |
| APP-13 | P3 | Plural errors: "1 positions", "1 swipes", "1 employees", "1 offers", "1 candidates" |
| APP-14 | P3 | Signed zero "+$0" on the Contacts favours strip |
| APP-15 | P3 | Two compact money styles side by side ("-$398.5k" vs "$90.16K") |
| APP-16 | P3 | Pulse stories rail shows the baby and the young child as story posters |
| APP-17 | P3 | Luxury cabinet: objects float above empty plinths |
| APP-18 | P3 | Garage opens titled "Vehicles" |
| APP-19 | P3 | Streaming "Drains ~1.6/s live" does not say what drains |
| APP-20 | P3 | Pulse Alerts empty state, Spark/Pulse boost modals: "Not enough gems" disabled button pattern the store retired |
| APP-21 | P3 | Dark Web "Open Onion Browser" (Discovery) vs app name "Dark Web" |
| APP-22 | P3 | DM inbox seeds with `Math.random()` / `Date.now()` into saved state |

### APP-1 (P2): absolute `weeksLived` printed as "Week N"
- **Evidence:** `apps__crypto__late-scroll1.png` ("Buy BTC … Week 104" on a character in week 5 of their life; the HUD says "wk 1", Statistics says "Week 6"). Source:
  - `components/crypto/OrderRow.tsx:74` (`Week {order.placedWeek}`)
  - `components/mobile/StocksApp.tsx:993` (`w${o.filledWeek}` / `placed w${o.placedWeek}`)
  - `components/mobile/Pulse/screens/BrandDealsScreen.tsx:321` (`week {entry.completedWeek}`)
  - `components/computer/RealEstateApp.tsx:1066` (`tenant since week {p.tenant.movedInWeek}`)
  - `components/computer/PoliticalApp.tsx:1775` (`Ally since week {ally.formedWeek}`)
  - `components/banking/AccountRow.tsx:251, 352` (`Locked until week {account.lockUntilWeek}`)
  - `components/computer/OnionApp.tsx:1002, 1235, 1682` (`w${evt.week}`)
- **Writers checked:** every field is a `weeksLived` stamp: `StockActions.ts:370/405`, `lib/crypto/operations.ts:251/352`, `lib/social/pulseTick.ts:468/489`, `lib/realEstate/tenancy.ts:227`, `lib/politics/lifeOperations.ts:186`.
- **Failure:** an age-25 start shows "Week 365" on its first trade. This is CLAUDE.md §4.2's week-vs-weeksLived class, in presentation.
- **Fix:** `formatLifeWeek(x, gameState.lifeStartWeek)` (`utils/formatLifeWeek.ts`). Bank Pro's account page already uses it. For the CD lock, "unlocks in N weeks" alone is enough. Pass `lifeStartWeek` into `OrderRow` / `AccountRow`.
- **Files:** the eight above.
- **Test:** yes. Render `OrderRow` and `AccountRow` with `lifeStartWeek: 104, placedWeek: 105` and assert "Week 2".

### APP-2 (P2): Android back closes the whole app from nested screens
- **Evidence:** `useHardwareBack` is registered only in `components/launcher/AppLauncher.tsx:191-197`, and it closes the app. `grep useHardwareBack|BackHandler components/mobile components/computer` finds nothing.
- **Apps with state-driven sub-screens:**
  - Bank and Bank Pro (`setSubView`: account page, credit report)
  - Mail (`open` message)
  - Hustle (company detail, create company)
  - Real Estate (`route`: property manage)
  - Garage (`detailVehicleId`)
  - Statistics (`detail`)
  - Stocks (stock detail)
  - Pulse (post detail, profile, live, brand deals, DMs)
  - Spark (chat, partner profile)
  - Travel (destination detail)
- **Repro:** Android → Mail → open a payslip → system back. You land on the launcher grid, not the inbox. The same happens from a Bank account page, a Hustle company, and so on.
- **Fix:** a small `useAppBack(handler)` registered by each app's root while a sub-view is open, returning `true` after popping one level. It must be registered after the launcher's handler: RN calls the most recently added listener first, so a child's effect wins as long as it mounts later, and it does. Alternatively, have each app report `canGoBack/goBack` to the launcher through a context.
- **Files:** the eleven app roots and a new hook in `hooks/`.
- **Test:** yes, per app. Mock `BackHandler`, open a sub-view, fire `hardwareBackPress`, and assert that the sub-view closed and `onBack` was not called.

### APP-3 (P2): Bank Pro has no weekly ad cash bonus
- **Evidence:**
  - `canClaimAdCashBonus` / `claimAdCashBonus` are used only by `components/mobile/BankApp.tsx:188, 842`.
  - `AdvancedBankApp.tsx` has no such row.
  - On the computer host, `resolveAppComponent` always returns `desktopComponent` for `bank` (`appCatalog.ts:165-168`).
  - The shot `apps__bank__fresh.png` (phone) shows "Watch ad → cash bonus, +$300 … once a week". No `apps__bank__late*` (Bank Pro) frame shows it.
- **Failure:** the moment a player buys a computer, a weekly reward and an ad impression surface disappear with no explanation. Pass 2 cut this bonus deliberately and asked the owner to watch ad impressions per DAU, so losing the surface entirely skews that metric.
- **Fix:** render the same row in Bank Pro's Overview. Copy BankApp's block: same helpers, same `lastAdCashBonusWeek` marker, ad-free branch. If dropping it in Bank Pro is intended, say so in a comment and in the changelog.
- **Files:** `components/computer/AdvancedBankApp.tsx`.
- **Test:** yes. Render AdvancedBankApp with an unclaimed bonus and assert the row and its amount.

### APP-4 (P2): YouVideo channel named "Player"
- **Evidence:** `apps__youvideo__tab-channel.png` shows "Player · Subscribers 0". `components/computer/GamingApp.tsx:264` reads `gameState.userProfile?.name`, which is the handle field. It defaults to `'Player'` (`contexts/game/initialState.ts:1123`), and onboarding never overwrites it (`gameStateBuilder.ts:378-389` sets first/last/handle/displayName only).
- **Failure:** every channel in every save is called "Player". This is the same class pass 1 fixed for the obituary and death card (`lib/legacy/obituaryGenerator.ts:40`).
- **Fix:** `const channelName = characterName(gameState) || 'Your channel';` (`utils/characterName.ts`). The same `userProfile.name` fallback also feeds avatar seeds in Spark, Pulse and LiveStream. Those are not visible text, but they make every player's seeded face identical. Seed from `characterName(state)` too.
- **Files:** `components/computer/GamingApp.tsx`. Optionally `Pulse/screens/FeedScreen.tsx:158,221`, `PostDetailScreen.tsx:138`, `StoriesRail.tsx:99,110`, `Spark/SparkApp.tsx:221`.
- **Test:** yes. Render GamingApp with `firstName/lastName` set and `name: 'Player'`, and assert the full name is shown.
- **Outside my area, same bug:** `components/PrestigeModal.tsx:453` and `lib/lifeMoments/memoryIntegration.ts:21` also use `userProfile.name`.

### APP-5 (P2): Stocks holding row (not fixed; acceptance §2.11 listed it)
- **Evidence:** `apps__stocks__late.png` and `_se`: "Tech · 9108.87 sh · avg …" with the P/L clipped. The right column shows the share **price** ($130.27). The position's value ($1.19M) appears nowhere in the row. The header reads "1 positions".
- **Source:** `components/stocks/StockRow.tsx:219-247`. One `numberOfLines={1}` line carries sector, shares, avg and P/L. `rightCol` always shows `price`.
- **Fix:** for owned rows, put the position value (`shares * price`) on the right with the day-change chip under it, and move the price into the meta ("9,108.87 sh at $130.27"). Give P/L its own short line, or drop "avg" from the row (it is on the detail page). This matches the crypto holding fix in stage 10.
- **Files:** `components/stocks/StockRow.tsx`, `components/mobile/StocksApp.tsx:559` (plural).
- **Test:** yes. Render an owned `StockRow` and assert the value text and the P/L text are both present.

### APP-6 (P2): Pulse DMs screen
- **Evidence:** `apps__pulse__tab-dms.png`.
  - Two headers stacked: Pulse's own (back to apps) and DMSystem's "Messages" with a second back arrow (`components/mobile/social/DMSystem.tsx:586-600`). It is wrapped unchanged by `Pulse/screens/MessagesScreen.tsx:22`.
  - All three avatars are empty rings, because `senderAvatar: ''` for all seven contacts (`DMSystem.tsx:66-122`) and is rendered as emoji text (`:643`).
  - Every preview is the literal "New message..." (`:340`).
  - Times "2h / 11h / 13h" come from `Date.now() - Math.random() * MS_PER_DAY` (`:341`). That is wall-clock time in a week-based game, and it grows forever ("312h").
- **Fix:**
  - Hide DMSystem's header when it is hosted inside Pulse (add a `embedded` prop).
  - Seed a generated face from `senderHandle`, the way `pulseAuthorSeed` does.
  - Use the first line of the clue message as the preview.
  - Drop the clock time, or store `weeksLived` and show "this week".
- **Files:** `components/mobile/social/DMSystem.tsx`, `components/mobile/Pulse/screens/MessagesScreen.tsx`.
- **Test:** yes. Render MessagesScreen and assert one "Back" control and no "New message..." text.

### APP-7 (P2): Luxury Collection: two denominators on one tab
- **Evidence:** `apps__luxury__late.png` shows the hero "1 / 12" (`LUXURY_CATALOG.length`, `LuxuryApp.tsx:562`). `apps__luxury__late-scroll1.png` shows "Owned 1/6 +2 prestige" (`LUXURY_LIFE_MIN_ITEMS`, `:612`). Browse shows "1 / 6 collectibles".
- **Failure:** the player cannot tell whether there are 6 or 12 collectibles.
- **Fix:** relabel the strip tile "Luxury Life" with `1/6`, or show `owned.length` alone under "Owned". Keep "/ 12" for the cabinet only.
- **Files:** `components/computer/LuxuryApp.tsx:612`.
- **Test:** yes (render text).

### APP-8 (P2, needs check of reachability): deep link to a computer-only app on the phone host
- **Evidence:** `AppLauncher.tsx:139-149`. `requested = appsForHost(host).find(...)`. On the phone host, `travel`, `realestate`, `political`, `onion` and `streaming` are not in the list, so nothing opens and nothing is said.
- **Callers:** `lib/depth/systemRoutes.ts:60-69` routes Discovery cards there ("Open Travel", "Open Real Estate", "Open Politics", "Open Onion Browser", "Open Streaming") via `components/depth/DiscoveryIndicator.tsx:203-215`. The card closes the modal, then lands on the phone grid with no feedback.
- **Needs check:** whether those systems can be "discovered" without a computer. The fix is cheap either way.
- **Fix:** when `APP_CATALOG` has the id but the host does not, open `LockedAppSheet` with `needsComputer: true` (the same path the phone's computer-preview tiles use).
- **Files:** `components/launcher/AppLauncher.tsx`.
- **Test:** yes. Render `AppLauncher host="phone" initialApp="travel"` and assert `locked-app-sheet` is visible.

### APP-9 (P2, owner call): real brands in Dark Web stolen-goods listings
- **Evidence:** `lib/darkweb/marketplace.ts:155` (`'Netflix Premium x10', 'Spotify Family x5'`). Visible in `apps__dark-web__late-scroll1.png`.
- **Risk:** App Review 5.2.1 (third-party trademarks), made worse by the "stolen accounts" framing.
- **Fix:** generic names ("Streaming Premium x10", "Music Family x5").
- **Test:** content check, a grep test over the listings.

### APP-10 (P3): reporting genuine mail farms the vigilance discount
- **Evidence:** `contexts/game/actions/MailActions.ts:97-123` increments `reportsMade` for any message not already in spam. `lib/mail/security.ts:40-41,66` gives −15% scam risk at 3 reports. The genuine Welcome mail shows "Report phishing" (`apps__deepmail__message-open.png`), and so does every payslip (`MailDetail.tsx:242-253`).
- **Repro:** report three payslips in week 1. Vigilance is earned with no scam ever seen.
- **Fix:** count only `m.scam` reports toward `reportsMade` (still file the others to Spam). Optionally track false reports separately.
- **Test:** yes. Report a non-scam message and assert `reportsMade` is unchanged.

### APP-11 (P3): "Tax year 3" on a new life
- **Evidence:** `apps__bank__tab-tax.png` ("Tax year 3 … week 5 of 52 of tax year 3" on a 5-week-old age-20 life). `AdvancedBankApp.tsx:816` uses `taxYearOf(weeksLived)`, which is absolute.
- **Fix:** label only. Show the calendar year from `gameState.date`, or `taxYearOf(weeksLived) - taxYearOf(lifeStartWeek) + 1`. Leave the ledger's year boundary alone.
- **Test:** yes (render).

### APP-12 (P3): "$2500K" style money in Hustle
- **Evidence:**
  - `components/mobile/Hustle/modals/AcquireModal.tsx:109` (`(safeAnnualRevenue/1000).toFixed(0)}K annual`)
  - `CompanyDetailScreen.tsx:621` (`Beat $${Math.round(e.revenue/1000)}K`)
  - `DashboardScreen.tsx:310` (`$${cap/1000}K/wk ceiling`)
- **Failure:** pass 2 removed the "$1000K" class (LATE-9) elsewhere; these three still produce it.
- **Fix:** `formatMoney(...)`.
- **Test:** yes.

### APP-13 (P3): plurals
- `StocksApp.tsx:559` "1 positions"
- `Spark/SparkApp.tsx:369` "1 swipes" (seen on `apps__spark__tab-profile.png`)
- `Spark/screens/SwipeScreen.tsx:350` "1 swipes left"
- `Hustle/components/CompanyTile.tsx:110` and `CompanyDetailScreen.tsx:431` "1 employees"
- `CompanyDetailScreen.tsx:517` "1 candidates", `:582` "1 offers"

Use the existing `countOf` helper (`lib/statistics/milestones.ts`).

### APP-14 (P3): "+$0"
- `components/mobile/ContactsApp.tsx:1466` uses `net >= 0 ? '+' : '−'`, so a zero shows "+$0" (`apps__contacts__tab-favors.png`). Use `> 0`, the way the tint on the next line already does.

### APP-15 (P3): two compact money styles
- `formatMoneyCompact` (`utils/moneyFormatting.ts:83`) uses a lowercase "k" ("-$398.5k unrealized", `apps__crypto__tab-portfolio.png`, and Stocks "-$185.09K" vs crypto "$398.5k").
- `formatMoney` uses "K" ($90.16K in Bank Pro).
- Pick one case app-wide. Changing the suffix in `formatMoneyCompact` is one line plus its tests.

### APP-16 (P3): babies post stories
- `Pulse/components/StoriesRail.tsx:56-62` takes every relationship scoring 30 or more, including `child` records. `apps__pulse__late.png` shows "Baby" and "Kid" bubbles.
- Filter out children under ~13 (or all `type === 'child'`).
- The rail also reads the whole state through `useGame()`. That is a perf nit: it re-renders the feed header on every mutation.

### APP-17 (P3, check on device): Luxury objects float above their plinths
- `apps__luxury__late.png`: every object sits a clear gap above an empty plinth disc.
- `LuxuryApp.tsx:1070` positions the object slot at `bottom: BAY_PLINTH_H * 0.8`, above the plinth's top face.
- Lower the slot so the object's base sits on the disc (about `BAY_PLINTH_H * 0.45`). Confirm on device, since web paints positioned boxes differently (see the comment at `:1063`).

### APP-18 (P3): Garage is titled "Vehicles"
- The launcher tile is "Garage" (`appCatalog.ts`). The app header is "Vehicles" (`apps__garage__late.png`). Pick one.

### APP-19 (P3): "Drains ~1.6/s live"
- `GamingStreamingApp.tsx:806`. Say what drains: "Uses about 1.6 energy a second while live".

### APP-20 (P3): retired "Not enough gems" button pattern
- `Spark/modals/BoostModal.tsx:82-98` and `Pulse/modals/BoostPostModal.tsx:66-75` still show a disabled "Not enough gems" CTA.
- Stage 10 replaced that pattern in the store with "Need N more" and no button (P1-5).

### APP-21 (P3): "Open Onion Browser"
- `lib/depth/systemRoutes.ts:68`. The app is "Dark Web" everywhere else. Use "Open Dark Web".

### APP-22 (P3): DM inbox seeds from `Math.random()` / `Date.now()`
- `DMSystem.tsx:333-341, 359`. The template pick and the timestamp are persisted in `dmConversations`.
- This is not on the tick, so the determinism guard does not apply. But the same save opened twice before the first persist gets different clues.
- Use `makeLifeRoll`-style seeding on `lineageId` + handle if this matters to the owner. Folds into APP-6.

## Capture requests
These a10c names show the screen underneath, not the target:
- Spark chat: Spark → Matches → tap "Michael". `spark__match-chat` shows the matches list.
- Locked app / locked group: fresh life → Apps → tap "6 more apps unlock as you play" → tap any dimmed tile. Then tap a computer-only tile under "Computer apps".
- Contacts: Personal → tap "Mom" (profile-expanded), and the Attention filter.
- Education: Catalog → tap "Police Academy" → enroll sheet.
- Real Estate: Browse → "$180K City Apartment" → Buy (mortgage sheet).
- Travel: Destinations → "Paris" (destination detail).
- DMs: Pulse → DMs → "The Informant" (conversation and clue modal).
- Pulse post detail, Insights, Brand deals and Live stream screens.
- Hustle create company, IPO, Acquire, Hire and Launch-campaign modals.
- Mail: a scam message with its action, and a decision message.
- Crypto: tap Bitcoin (chart and trade sheet).
- Wedding planning, Ring selection, Divorce confirm: Life → Family → partner.
- The phone BankApp in the late state (the a10c `bank__late*` frames are Bank Pro).
- Empty states on a fresh life with a computer: Garage, Pets (no pet), Real Estate, Luxury, Crypto.
- APP-2 needs an Android device pass; web cannot show it.

## Checked and fine
- **Launcher:**
  - locked fold rows, padlock tiles, "Politics" short label
  - badges
  - deep link consume-once
  - `tabPress` reset
  - P2-15 null-component guard
  - fullscreen chrome claim scoped to focus
  - unlock "install" moment kept in session memory
- **Apps tab:** switches phone/computer launcher on ownership; NoDeviceState; jail redirect skipped when embedded.
- **Money paths re-read** (each charges or credits inside one updater that re-checks `prev`):
  - wedding deposit (`planWedding`, R3-F2 recheck)
  - DM clue cash
  - bank ad bonus (`claimAdCashBonus`)
  - vehicle sale quote (ECON-4)
  - Statistics milestone gems (carried across transitions, `lib/dynasty/transition.ts:81`)
  - DeepMail report (no double count)
  - Real Estate buy and rent (AcquireSheet is presentation only)
  - pet feed from inventory
- **Empty states seen and correct:** Bank goals and auto-pay, Contacts Network and Favors, Crypto orders and DCA, Dark Web jobs and history, DeepMail inbox, Education Enrolled, Pulse Alerts, Real Estate Activity, Streaming History, Travel My Trip, Business and Passport, YouVideo Videos and Channel, Politics lobbyists, alliances, scandals and policies.
- **Numbers checked:**
  - Luxury first-year cost ($600K + 52 × $200 = $610.4K)
  - auto loan payment ($14.4K at 11.5%, 260 wk ≈ $72/wk)
  - Bank Pro tax paid (5 × $3,164 = $15.82K)
  - Budget taxes (4 × $3,164 ≈ $12.65K)
  - pet show EV (0.4 × $180 − $40 = $32)
- **Statistics "Children 0 / Relationships 0" on the late fixture:** not a bug. `applyLifetimeStatistics.ts:183` counts births on the tick; the fixture's children were injected. `trackNewChild` has no callers, but the counter is maintained elsewhere.
- **Statistics "$0/wk" (acceptance §2.11):** fixed. It reads "No paid weeks yet".
- **Hustle "+$8,000 after payroll":** fixed.
- **Bank fresh collapse ("$0eposit"):** fixed. The stage clips.
- **SE (375 pt) app frames:** no new clipping beyond the items above.
