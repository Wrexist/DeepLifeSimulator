# Permanent unlocks: restorable successor SKUs (owner runbook)

Background: 2026-12 audit MON-1 / MON-2, jury decisions D1 and D2.

## The problem

Four products sold as **Consumable** grant something permanent:

| Consumable SKU | Permanent part it grants |
|---|---|
| `deeplife_gems_premium` (Premium Pack, $24.99) | Money Multiplier gold upgrade |
| `deeplife_gems_ultimate` (Ultimate Pack, $49.99) | All 9 gold upgrades |
| `deeplife_gems_mega` (Mega Pack, $99.99) | Everything Unlocked: lifetime DeepLife+, no ads, all gold upgrades, all perks, all four banking services, unlimited Youth Pills |
| `deeplife_work_boost` (Work Pay Boost, $1.99) | The Work Pay Boost perk |

The App Store and Google Play do not return consumables to Restore Purchases.
After a reinstall or on a new phone, Restore finds nothing and these unlocks are
gone. App Review can also reject non-consumable content sold under a consumable
type (guideline 3.1.1). A product's type can never be changed after it is
created, so the fix is a new Non-Consumable product for each permanent part.

## What the app already does (this release)

- The four new product ids below exist in `utils/iapConfig.ts`
  (`MONEY_MULTIPLIER_UNLOCK`, `ALL_GOLD_UPGRADES_UNLOCK`, `EVERYTHING_UNLOCK`,
  `WORK_BOOST_PERK`) and are classed as non-consumables, so Restore applies them
  like any other permanent purchase.
- `PERMANENT_UNLOCK_SUCCESSORS` maps each consumable above to its successor. A
  test (`__tests__/monetization/permanentUnlockSuccessors.test.ts`) fails if a
  consumable with a permanent unlock has no successor, or if a successor grants
  any quantity (gems, money, pills), since Restore re-applies a non-consumable
  in full.
- **They are inert until the store returns them.** The Gem Shop lists a
  successor only when that exact id loaded from the store with a price. Until
  you create the products, nothing on screen changes. Once Work Pay Boost's
  successor loads, its shop row switches to the new SKU (same perk, same price).
- Nothing about the old SKUs changed. They still grant everything they granted,
  and every past purchase keeps working.

Separately (D2): the four banking unlocks bought as non-consumables are now also
recorded for the whole install, so a New Game in another save slot starts with
them. That record lives on the device, so after a reinstall it comes back the
first time the player taps Restore Purchases.

## Step 1: create the products (App Store Connect and Play Console)

Create each as **Non-Consumable** in App Store Connect. Play Console has no
such type: create a one-time in-app product. On Android, whether a purchase is
consumed or only acknowledged is decided by the client, so in RevenueCat mark
these four (Play app) as **non-consumable** too, or Play will let them be
bought again and won't return them to Restore. Known gap: the non-RevenueCat
(expo-iap) path currently finishes every one-time purchase as consumed on
Android (`finishTransactionAsync(purchase, !isSubscriptionProduct(...))` in
`services/IAPService.ts`); fix that before relying on that path for Android. Product ids must match exactly. Prices are suggestions; the
app always shows the store's own localized price.

| Product ID | Type | Display name | Suggested price | Description (store copy) |
|---|---|---|---|---|
| `deeplife_money_multiplier_unlock` | Non-Consumable | Money Multiplier | $9.99 | +50% on all earnings. One-time purchase, restorable. |
| `deeplife_all_gold_upgrades_unlock` | Non-Consumable | All Gold Upgrades | $29.99 | Unlocks all 9 gold upgrades. One-time purchase, restorable. |
| `deeplife_everything_unlock` | Non-Consumable | Everything Unlocked | $99.99 | Every unlock in the game: DeepLife+ premium (no ads, 250 daily gems, +25% career income), all gold upgrades, all perks, all banking services and unlimited Youth Pills. One-time purchase, restorable. |
| `deeplife_work_boost_perk` | Non-Consumable | Work Pay Boost | $1.99 | +50% earnings on all jobs. One-time purchase, restorable. |

Pricing notes:

- `deeplife_everything_unlock` includes lifetime DeepLife+, which sells alone
  as `deeplife_lifetime_premium` at $79.99. Don't price it below that.
- The Money Multiplier is also a 5,000-gem gold upgrade in the shop. Price the
  SKU knowing a player can reach the same thing with gems.

For each product: one localization, a review screenshot (the in-game store is
fine), then Cleared for Sale. Submit them with the next app version so review
sees them together.

### RevenueCat (if `EXPO_PUBLIC_ENABLE_REVENUECAT=true`)

1. Products → import the four new ids.
2. Attach `deeplife_everything_unlock` to **both** entitlements, `premium` and
   `ads_removed`, the same as `deeplife_lifetime_premium`. The app also counts
   it as premium straight from purchase history (`readEntitlements`), so a
   missing attachment won't revoke anything, but attach it anyway.
3. The other three need no entitlement. Their grants are applied in-app.

### Check before release

- Sandbox / TestFlight: open the Gem Shop's Perks tab. A **Permanent unlocks**
  section appears with the store price on each row. If it doesn't, the product
  isn't returned yet (status, agreement or propagation).
- Buy each one, delete the app, reinstall, tap Restore Purchases, and confirm
  the unlock returns.

## Step 2: the switch (later, after Step 1 is live)

Not done in code yet, deliberately. Do it in one app release once the four
products are approved and live in both stores:

1. **Code** (`utils/iapConfig.ts`, `PRODUCT_CONFIGS`):
   - Premium Pack: remove `moneyMultiplier`.
   - Ultimate Pack: remove `allUpgrades`.
   - Mega Pack: remove `everythingUnlocked` and `unlimitedYouthPills`.
   - Update each pack's `description` and its `PRODUCT_DISPLAY_META` contents
     to list only what is left (gems, Youth Pills).
   - Work Pay Boost: stop listing `deeplife_work_boost` (the shop already shows
     the successor when it loads) and remove it from sale in both stores.
   - After the edit, `hasPermanentEntitlements` is false for all four, and the
     successor test still passes because only consumables WITH a permanent
     unlock need a successor.
2. **App Store Connect / Play Console**: change the three packs' display names
   and descriptions to match (no "Money Multiplier", "All Gold Upgrades" or
   "Everything Unlocked"). Reprice them if the gem amount alone no longer
   justifies the price (e.g. Mega Pack at $99.99 with 40,000 gems against the
   $99.99 50,000-gem pack).
3. **Release notes**: say the packs now contain gems and pills only, and the
   unlocks are sold separately as restorable one-time purchases.

What happens to players who already bought a pack: the unlock is already
written into their save (and carried across prestige, heir and rewind), so
nothing changes for them on that device. A pack bought before the switch still
can't come back through Restore on a new device, because the stores never
return consumables. That is the reason for the successors.

## Do not

- Don't change the type of any existing product. It can't be done, and
  deleting a product reserves its id forever on iOS.
- Don't add gems, money or Youth Pill counts to a successor. Restore applies a
  non-consumable in full on every tap, so a quantity in one is free currency.
- Don't list a successor anywhere that doesn't check the store returned it
  (`listedPermanentUnlockSuccessors`).
