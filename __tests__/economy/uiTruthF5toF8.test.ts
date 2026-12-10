/**
 * F5-F8 — four places the interface said something the game did not do.
 *
 * F5. Food was the only purchasable in the app charged at its RAW price.
 * `market.tsx` printed `${food.price}` raw and `buyFood` charged raw — but the
 * button's disabled state ran through `canAfford`, which inflates. All three
 * disagreed, and the player-visible symptom was a greyed-out button on food
 * they could plainly afford at the price printed next to it. Resolved by
 * inflating rather than by dropping the gate: every other row on that screen is
 * inflated at display, gate and charge, `JailScreen` already inflates food
 * explicitly, and leaving food alone was an economy hole that widens all game
 * (inflation compounds at up to 50% annually).
 *
 * F6. Three Help answers described a hacks system that is not the one that
 * shipped: "purchase VPNs, exploits and other tools", "running hacks can earn
 * untraceable money". `buyHack`, `performHack` and `buyDarkWebItem` exist in
 * `ItemActionsContext` and have NO UI caller. What shipped is `OnionApp` —
 * Market/Jobs/Wallet, multi-stage contracts rolled against four dark-web
 * skills, heat instead of wanted level, and crypto laundering. The Help now
 * describes that.
 *
 * F7. Verified Pro sold "No ads in feed" for $20/week in-game. Pulse has no
 * in-feed ad — no ad unit, no sponsored row, no promoted post. The only ad in
 * Pulse is the opt-in rewarded video, which Verified Pro does not remove; it
 * triples the reward, and THAT perk is real. The line is removed rather than
 * delivered, because adding an in-feed ad so a subscription could take it away
 * would be inventing an ad placement to justify the copy.
 *
 * F8. Evicting a tenant fired on one tap of an icon-only button with no
 * confirmation, and it is not reversible — `kickTenant` clears the tenant and
 * resets `weeksVacant`, so rent stops and the unit re-lets from scratch.
 *
 * 2026-08-01 audit round 4.
 */
import fs from 'fs';
import path from 'path';
import { getInflatedPrice } from '@/lib/economy/inflation';
import { scaledFoodRestore } from '@/lib/economy/foodSatiety';
import { resolveFoodPurchase } from '@/lib/economy/foodPurchase';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('F5 - food is priced like everything else', () => {
  it('inflation actually moves a price (the premise)', () => {
    // If getInflatedPrice were a no-op, none of this would be observable.
    expect(getInflatedPrice(100, 1.5)).toBeGreaterThan(100);
    expect(getInflatedPrice(100, 1)).toBe(100);
  });

  it('the charge is inflated, not raw', () => {
    // v48 moved the whole purchase into the pure resolver
    // (lib/economy/foodPurchase.ts — the C-9 sound shape); what F5 asserts is
    // unchanged: the deducted amount is the inflated `price`, never the raw
    // catalogue figure, and the action charges through that one resolver.
    const resolver = read('lib/economy/foodPurchase.ts');
    // Through `getFoodPurchasePrice` (inflation x the life's Mindset market
    // multiplier, 2026-10-17), which is itself the inflated price.
    expect(resolver).toMatch(/const price = getFoodPurchasePrice\(food\.price, state\.economy\?\.priceIndex \?\? 1, mindsetEffects\(state\)\.marketPrice\)/);
    expect(read('lib/economy/itemPricing.ts')).toMatch(/return getInflatedPrice\(basePrice, priceIndex\) \* safeMindsetMult\(mindsetMult\)/);
    expect(resolver).toMatch(/money: \(state\.stats\.money \?\? 0\) - price/);
    expect(resolver).not.toMatch(/- food\.price\b/);

    const action = read('contexts/game/ItemActionsContext.tsx');
    expect(action).toMatch(/setGameState\(prev => resolveFoodPurchase\(prev, foodId\)\.next\)/);
  });

  it('the displayed price is inflated too', () => {
    const src = read('app/(tabs)/market.tsx');

    // The row now renders `{formatMoney(getInflatedPrice(food.price, …))}`
    // rather than `${getInflatedPrice(…).toFixed(2)}` — every money figure on
    // this screen goes through the shared formatter. What F5 is about is
    // unchanged and still asserted: the number the label shows is the INFLATED
    // one, the same value `canAfford` gates on and `buyFood` charges.
    expect(src).toMatch(
      /formatMoney\(getFoodPurchasePrice\(food\.price, gameState\.economy\?\.priceIndex \?\? 1, marketMindsetMult\)\)/,
    );
    expect(src).not.toMatch(/\$\{food\.price\}/);
  });

  it('so the label, the gate and the charge finally agree', () => {
    // The bug was that these three used two different prices. `canAfford`
    // already inflated; it is the one that was right.
    const market = read('app/(tabs)/market.tsx');

    expect(market).toMatch(/const canAfford = useCallback\(\(price: number\) => gameState\.stats\.money >= getFoodPurchasePrice/);
    expect(market).toMatch(/canAfford\(food\.price\)/);
  });

  it('the affordability check is not the real gate (the control)', () => {
    // `updateMoney` rejects an overdraw against `prev`, so the stale outer read
    // is a fast path. Removing that guarantee would reintroduce a worse bug.
    expect(read('contexts/game/MoneyActionsContext.tsx'))
      .toMatch(/Rejected purchase: insufficient funds/);
  });
});

/**
 * F5b - the same card, the same class of defect, three months later.
 *
 * F5 made the PRICE agree across the label, the gate and the charge. v48 then
 * added food satiety (meals 1-3 full strength, 4-6 half, 7+ a quarter) and
 * routed the toast and the section hint through the satiety helpers - but not
 * the restore chips on the card itself. So past the third meal of a game week,
 * Instant Ramen advertised "+4 Health / +8 Energy" and delivered +1 / +2
 * (screenshot report, 2026-09-04). The one surface a player reads BEFORE
 * deciding to spend was the one still quoting pre-satiety numbers.
 *
 * This asserts the CONTRACT (the advertised value equals the applied value at
 * every satiety tier) rather than only the wiring, which is pinned separately
 * in __tests__/render/layoutRegressions.test.ts.
 */
describe('F5b - the food card advertises what the meal pays', () => {
  const FOOD = { id: 'ramen', name: 'Instant Ramen', price: 8, healthRestore: 4, energyRestore: 8 };

  const stateWith = (eaten: number): GameState =>
    createTestGameState({
      weeklyFoodPurchases: eaten,
      foods: [FOOD],
      stats: { money: 100_000, health: 10, energy: 10, happiness: 10 },
    } as Partial<GameState>);

  // What the card renders, transcribed from renderFood in app/(tabs)/market.tsx.
  const advertised = (eaten: number) => ({
    health: scaledFoodRestore(FOOD.healthRestore, eaten),
    energy: scaledFoodRestore(FOOD.energyRestore, eaten),
    happiness: scaledFoodRestore(Math.max(1, Math.round(FOOD.healthRestore / 2)), eaten),
  });

  it('satiety actually bites (the premise)', () => {
    // Without this, every assertion below would pass on a no-op curve.
    expect(advertised(0).energy).toBeGreaterThan(advertised(3).energy);
    expect(advertised(3).energy).toBeGreaterThan(advertised(6).energy);
  });

  it.each([0, 1, 2, 3, 4, 5, 6, 7, 12])(
    'matches what the purchase applies after %i meals',
    (eaten) => {
      const result = resolveFoodPurchase(stateWith(eaten), FOOD.id);
      expect(result.ok).toBe(true);
      expect(result.applied).toEqual(advertised(eaten));
    }
  );

  it('and what the state actually moves by', () => {
    // The end of the chain: the numbers on the card are the numbers the bars
    // gain. Health and energy start at 10 so nothing clips at the 100 ceiling.
    const before = stateWith(5);
    const result = resolveFoodPurchase(before, FOOD.id);
    expect(result.next.stats.health - before.stats.health).toBe(advertised(5).health);
    expect(result.next.stats.energy - before.stats.energy).toBe(advertised(5).energy);
  });
});

describe('F6 - the Help describes the dark web that shipped', () => {
  // Comments stripped for the same reason as F7 below.
  const HELP = read('components/HelpModal.tsx')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  /**
   * PREMISE UPDATED 2026-08-11: `buyDarkWebItem` now has a caller, on purpose.
   *
   * This test used to assert that `performHack`, `buyHack` AND `buyDarkWebItem`
   * had no UI caller anywhere — the state of the world when F6 was written, and
   * the justification for stripping the "buy VPNs and exploits" answers out of
   * the Help. It was accurate then and it pinned the right thing: don't describe
   * a store that does not exist.
   *
   * The store exists now. `buyDarkWebItem` is wired to the Onion app's Gear tab,
   * which is what BBQ's "Crime tools were removed" report was about — 18 of the
   * 19 illegal street jobs gate on items that had no way to be bought. So the
   * assertion inverts for that one action: it must have a caller, and the Help
   * must describe it again.
   *
   * `performHack` / `buyHack` are untouched and still callerless, so the rest of
   * the F6 premise stands.
   */
  const uiCallersOf = (re: RegExp): string[] => {
    const walk = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

    return ['components', 'app']
      .flatMap((d) => walk(path.join(ROOT, d)))
      .filter((f) => /\.tsx$/.test(f))
      .filter((f) => re.test(fs.readFileSync(f, 'utf8')))
      // Normalised to forward slashes: `path.relative` yields backslashes on
      // Windows, and the assertions below compare against posix-style paths.
      .map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
  };

  it('the callerless hack actions are gone, not just unwired (ECON-7b)', () => {
    // `performHack` paid cash with a raw add outside `applyMoneyDelta`. With no
    // caller it was one wiring away from an unaccounted income path, so the
    // context copies were deleted. Nothing may define or call them again.
    expect(uiCallersOf(/\b(performHack|buyHack)\s*\(/)).toEqual([]);
    const ctx = fs.readFileSync(path.join(ROOT, 'contexts/game/ItemActionsContext.tsx'), 'utf8');
    expect(ctx).not.toMatch(/\b(performHack|buyHack)\b/);
  });

  it('but buyDarkWebItem DOES - the gear store is wired', () => {
    // The inverse of the original assertion, and the reason the Help answers
    // below were rewritten to describe the Gear tab again.
    expect(uiCallersOf(/\bbuyDarkWebItem\s*\(/)).toContain('components/computer/OnionApp.tsx');
  });

  it('no answer describes the HACK system, which still has no UI', () => {
    // These three strings described the old per-hack flow driven by `buyHack` /
    // `performHack` — still callerless, so still fiction.
    expect(HELP).not.toMatch(/Purchase VPNs, exploits/);
    expect(HELP).not.toMatch(/VPNs reduce trace chance/);
    expect(HELP).not.toMatch(/Use VPNs and exploits to reduce detection/);
  });

  it('and the answers name the systems that do exist', () => {
    expect(HELP).toMatch(/Market, Gear, Jobs and Wallet/);
    expect(HELP).toMatch(/Hacking, Social Eng, OPSEC and Laundering/);
    expect(HELP).toMatch(/heat/);
  });

  it('the Help describes the Gear tab now that there is one', () => {
    // The other half of F6: the Help must not UNDERSTATE what shipped either.
    // A player who cannot find the tool store concludes the tools were removed —
    // which is precisely the report this change answers.
    expect(HELP).toMatch(/Gear is the tool store/);
  });

  it('those systems are really there (the control)', () => {
    // The new copy must not be a second fiction.
    const onion = read('components/computer/OnionApp.tsx');
    expect(onion).toMatch(/id: 'market'/);
    expect(onion).toMatch(/id: 'gear'/);
    expect(onion).toMatch(/id: 'jobs'/);
    expect(onion).toMatch(/id: 'wallet'/);

    const jobs = read('lib/darkweb/jobs.ts');
    expect(jobs).toMatch(/'hacking' \| 'social' \| 'opsec' \| 'laundering'/);
    expect(jobs).toMatch(/heatOnFail/);
  });
});

describe('F7 - Verified Pro only advertises what it delivers', () => {
  const RAW = read('components/mobile/Pulse/modals/VerifiedProUpsellModal.tsx');
  /**
   * Comments STRIPPED. The first version of this test asserted against the raw
   * file and failed on the fix's own explanatory comment, which necessarily
   * quotes the removed strings to explain why they were removed. Asserting on
   * live copy is the point; a comment mentioning "No ads in feed" is not a
   * player-facing promise.
   */
  const MODAL = RAW
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('Pulse really has no in-feed ad (the premise)', () => {
    const feed = read('components/mobile/Pulse/PulseApp.tsx')
      + read('components/mobile/Pulse/components/PostCard.tsx');

    expect(feed).not.toMatch(/BannerAd|AdUnit|sponsoredPost|PromotedPost/);
  });

  it('the no-ads perk is gone from the sell copy', () => {
    expect(MODAL).not.toMatch(/No ads in feed/);
  });

  it('and from the cancellation copy', () => {
    expect(MODAL).not.toMatch(/ad-free feed/);
  });

  it('the remaining perks are all real (the control)', () => {
    // Removing a false perk must not have left the list padded with another.
    expect(MODAL).toMatch(/Blue checkmark/);
    expect(MODAL).toMatch(/\+25% post boost/);
    expect(MODAL).toMatch(/Slower follower decay/);
    expect(MODAL).toMatch(/500-character limit/);

    const tick = read('lib/social/pulseTick.ts');
    expect(tick).toMatch(/verifiedProActive \? 1\.25 : 1\.0/);
    expect(read('lib/social/socialMedia.ts'))
      .toMatch(/verifiedProActive \? 0\.0095 : 0\.01/);
  });

  it('the rewarded-ad perk is untouched - it was never the false one', () => {
    expect(read('components/mobile/Pulse/modals/RewardedAdModal.tsx'))
      .toMatch(/Verified Pro: ×3 reward/);
  });
});

describe('F8 - eviction asks first', () => {
  const APP = read('components/computer/RealEstateApp.tsx');

  it('eviction is irreversible (the premise)', () => {
    expect(read('lib/realEstate/operations.ts'))
      .toMatch(/tenant: undefined, weeksVacant: 0/);
  });

  it('the handler confirms before evicting', () => {
    // Channel note: these asserted the OS `Alert.alert`. The game's alerts are
    // now `gameAlert` (themed, in-app) - see
    // __tests__/tooling/noNativeAlertInGameUI.test.ts.
    expect(APP).toMatch(/gameAlert\(\s*'Evict tenant\?'/);
    expect(APP).toMatch(/\{ text: 'Cancel', style: 'cancel' \}/);
    expect(APP).toMatch(/style: 'destructive'/);
  });

  it('and the eviction only happens from the confirm branch', () => {
    // The whole point: `evictTenant` must not still be reachable from the
    // bare tap.
    const handler = APP.slice(APP.indexOf('onEvict={()'), APP.indexOf('onMaintain={()'));

    expect(handler).toMatch(/onPress: \(\) => \{\s*evictTenant\(setGameState, manageTarget\.id\);/);
    expect(handler.match(/evictTenant\(/g)).toHaveLength(1);
  });

  it('the message names what is lost', () => {
    expect(APP).toMatch(/the rent stops immediately/);
  });

  it('the non-destructive actions did NOT gain a CONFIRMATION prompt (the control)', () => {
    // Confirmation is for the irreversible one; adding it everywhere would be
    // its own UX regression.
    //
    // Narrowed 2026-08-15 from "no Alert at all". `maintainProperty` used to
    // return `void` and refuse silently inside its updater, so a player who
    // could not afford maintenance tapped the button and got nothing. It now
    // reports, and the handler surfaces that the same way `onInstallDecor`,
    // `onAddRoom` and `onUpgrade` already do — a failure alert. What this
    // control is actually about is the extra tap a CONFIRM dialog costs, so it
    // now tests for that shape rather than for the word "Alert".
    const maintain = APP.slice(APP.indexOf('onMaintain={()'), APP.indexOf('onSell={()'));

    expect(maintain).not.toMatch(/text: 'Cancel'/);
    expect(maintain).not.toMatch(/style: 'destructive'/);
    // And it still does not gate the action behind an onPress callback.
    expect(maintain).not.toMatch(/onPress:/);
  });

  it('but maintain DOES report a refusal it used to swallow', () => {
    const maintain = APP.slice(APP.indexOf('onMaintain={()'), APP.indexOf('onSell={()'));
    expect(maintain).toMatch(/if \(!r\.success\)/);
  });
});
