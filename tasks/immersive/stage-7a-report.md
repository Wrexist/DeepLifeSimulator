# Stage 7 wave A report: the identity rule and the finance apps

11 December 2026. Branch `claude/immersive-stage-7a`. Spec: `audit/S3.md` §1 (all), A5, A6, B1, B2.
Presentation only: no change to game logic, save format, economy, purchases or GameState.

## What changed

**The rule.** `lib/config/appIdentity.ts` holds one hue per launcher app (`APP_IDENTITY`,
`appStageHue`). System apps show the hue in three places only: the launcher icon, the `AppStage`
glow pool and the active segment icon. Branded apps (Spark, Pulse, DeepMail, YouVideo, Streaming,
Dark Web) keep their brand colour in their own theme files. A test holds every system hue at or
under 0.55 saturation and away from the semantic tokens. Travel's hue was desaturated from S3's
`#5BA8D6` to `#64A6CE` to pass.

**Recipe B is gone** from all 17 files that had it. Every app now opens on an `AppStage`: a baked
object where one fits (house scene in Real Estate, grad cap and diploma in Education, coin and server
rack in Crypto, business interiors in Hustle's company page) or a number on a quiet glow. Identity
colours borrowed from success/warning/info are out of buttons, chips, borders and text.

**Bank and Bank Pro** open on a Wallet deck (`components/bank/WalletDeck.tsx`): one card per
account, credit card and owing loan, the front card in full, the rest peeking. Card face = muted
per-type gradient on the baked card slab, chip lit, balance as a white `NumberHero`. Tap a peek to
bring it forward. Under it: equal secondary buttons (no filled primary), then grouped rows with net
worth and credit score moved in, the wealth-history fold kept, and the ad bonus as a plain row that
still says "Watch ad". The deck opens on the first account money can move in (savings on a fresh
life), not the read-only cash mirror.

**Stocks**: Apple Stocks rows (neutral rows, grey flat sparkline, green/red only on a move, tappable
% / price pill), zero counts uncoloured, neutral trade sheet with Execute as the one primary.

**Crypto**: Coinbase rows with the baked coin glyph and each coin's own regime word, coin detail on
a coin stage with Place Order as the global-accent primary, the Mine tab on the server rack with its
LED lit while rigs run, and `AcquireSheet` after a rig buy worth 5% of cash or more. Order fills are a
toast instead of an alert.

**Shared fix found by screenshots**: `AppStage`'s number-only pool was a round glow wider than the
stage is tall, clipped into a band with hard edges. It is squashed to an ellipse that fades out
inside the box (test added).

## Shell per app

`AppScaffold`: phone Bank, Hustle company page. `AppStage` inside the app's own scroll (own tab bar
or sub-views): Bank Pro, Stocks, Crypto, Real Estate, Garage, Luxury, Travel, Pets, Education, Dark
Web, YouVideo, Streaming, Politics, Statistics.

## Measurements

- Full suite in-band: 1,237 suites, 13,668 passed, 33 skipped, exit 0 (after review fixes).
- Both type-checks clean. Gates: check:routes, lint:errors, lint:ratchet, ui:ratchet,
  check:content, check:liveops, audit:save all pass.
- Ratchets lowered, none raised: heavyWeights 589 → 566, rgbaLiterals 1132 → 1099,
  alphaSuffixHacks 61 → 57, rawTouchables 590 → 572, durationLiterals 135 → 134,
  rawBorderRadius 202 → 201, heavyLiteralWeights 161 → 153, lint warnings 628 → 627.
- Art: +coin, +server rack (LED mask), 97 files, ~1,040 KB, inside the 1,100 KB budget.
- Independent review: 0 blockers, 5 should-fix (all fixed), 11 nits (N1 documented, N2 and N5 fixed,
  rest below).
- Evidence: `evidence/stage-7a/01..12` (375x667, before | after).

## Left for later

- Coin tints per symbol (S3 wants 8 metal tints; every row uses the one gold coin).
- Wallet moments: a new card sliding into the deck, a paid-off loan fading out.
- Stocks chart drag-to-scrub; StockRow's pill toggle is not reachable by VoiceOver.
- Rig AcquireSheet previews from render-time state (the updater still buys once).
- Travel category hues, Statistics money glyphs, `AccountRow` bubbles, `CreditScoreGauge` band
  colours, `EmptyState`'s info-blue CTA, `BuyPropertyModal` chips, Luxury tier chips, GPA band colours.
- Company page: doubled title ("Company" bar over the company name).
- 393x852 shots not taken this wave (375x667 only).

## Owner

1. The `APP_IDENTITY` hues (S3 §8.1), including the Travel desaturation.
2. Dark Web as a one-hue phosphor terminal (S3 §8.2). Its stage uses the purple brand hue today.
3. A teal art-palette token, so WalletDeck's savings `#346862` literal can go.
4. Factory company has no baked interior (number-only stage).
5. Streaming "Go live" is the global accent; the branded rule would allow the brand purple.
6. Bank: the ad bonus stays on the front screen as a row (S3 §8.5).
