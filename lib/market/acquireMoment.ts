/**
 * What the purchase moment says for a Market possession (Immersive 2 Stage C,
 * IM3-04). Presentation only: the item, its price and the apps line are all
 * read from values the buy already used; nothing here prices, gates or grants.
 *
 * Whether a buy gets the moment at all is NOT decided here: that is the one
 * shared rule, `purchaseGetsMoment` (`lib/config/motion.ts`), so a sandwich
 * stays a toast and the computer that opens the Computer apps gets the sheet.
 *
 * `lib/` may not import component values, so the art is named by its
 * `studioNightArt` key, the `lib/market/possessions.ts` pattern;
 * `__tests__/market/acquireMoment.test.ts` pins every key against the art
 * table.
 */
import type { GameState } from '@/contexts/game/types';
import { purchaseGetsMoment } from '@/lib/config/motion';
import { getItemPurchasePrice } from '@/lib/economy/itemPricing';
import { mindsetEffects } from '@/lib/mindset/effects';
import { possessionVisual, type PossessionArtId } from './possessions';

/**
 * Whether buying `itemId` from `state` (the state BEFORE the buy) gets the
 * AcquireSheet. The same price `buyItem` charges (`getItemPurchasePrice` with
 * the same inputs) against the cash before the buy, through the one shared
 * rule. `buyItem` reads it to stay silent at the tap when the sheet will fire
 * its own `purchase` cue at the land, so a big buy is one beat, not two.
 * Read-only: it prices nothing the charge does not already price.
 */
export function itemPurchaseGetsMoment(state: GameState, itemId: string): boolean {
  const price = itemMomentPrice(state, itemId);
  if (price === null) return false;
  return purchaseGetsMoment(price, state.stats?.money ?? 0);
}

/**
 * The price the moment rule sizes a buy on (and the sheet shows): what
 * `getItemPurchasePrice` charges for `itemId` in `state`, with a missing or
 * invalid `priceIndex` read as 1. Null for an unknown item. The one place this
 * is computed, so the Market screen and `buyItem` cannot disagree on whether a
 * buy gets the sheet.
 */
export function itemMomentPrice(state: GameState, itemId: string): number | null {
  const item = (state.items || []).find(i => i.id === itemId);
  if (!item) return null;
  const base = typeof item.price === 'number' && Number.isFinite(item.price) && item.price >= 0 ? item.price : 0;
  const idx = state.economy?.priceIndex;
  const priceIndex = typeof idx === 'number' && Number.isFinite(idx) && idx > 0 ? idx : 1;
  return getItemPurchasePrice(base, priceIndex, state.prestige?.unlockedBonuses, mindsetEffects(state).marketPrice);
}

/**
 * The studio-night object a possession stands as in its moment. Every Market
 * item has its own bake since Immersive 2 Stage D (IM2 W4: the bike, guitar,
 * suit, passport and gym bag replaced the suitcase and gift-box stand-ins),
 * so the moment shows the thing itself. An item with no bake yet (one added
 * to the catalogue before its art) is a new thing in a box.
 */
export type AcquireArtId = PossessionArtId | 'giftBox';

/** Per-item overrides of the possession art. None today; kept for an item whose moment needs a different object than its shelf tile. */
export const ACQUIRE_FALLBACK_ART: Readonly<Record<string, AcquireArtId>> = {};
export const ACQUIRE_DEFAULT_ART: AcquireArtId = 'giftBox';

export function acquireArtFor(itemId: string): AcquireArtId {
  const override = ACQUIRE_FALLBACK_ART[itemId];
  if (override) return override;
  const visual = possessionVisual(itemId);
  if (visual.kind === 'art') return visual.art;
  return ACQUIRE_DEFAULT_ART;
}

export interface AcquireCopy {
  kicker: string;
  title: string;
  accentLine?: string;
}

function lower(name: string): string {
  return name.trim().toLowerCase();
}

/**
 * The words on the sheet. `appsLine` is `deviceAppsLine` for the phone and
 * the computer (what opens now, and what waits on which chapter), read from
 * the unlock registry so the moment never promises an app that is still
 * locked. `description` is the item's own line for everything else.
 */
export function acquireCopy(
  itemId: string,
  itemName: string,
  opts: { appsLine?: string; description?: string | null } = {},
): AcquireCopy {
  const name = itemName.trim() || 'Item';
  const kicker = `New ${lower(name)}`;
  switch (itemId) {
    case 'computer':
      return { kicker, title: 'Your computer is set up', accentLine: opts.appsLine || undefined };
    case 'smartphone':
      return { kicker, title: 'Your phone is set up', accentLine: opts.appsLine || undefined };
    case 'passport':
      return { kicker, title: 'Passport issued', accentLine: 'International destinations are open in Travel.' };
    case 'gym_membership':
      return { kicker, title: 'Membership active', accentLine: 'Train at the gym on the Health tab.' };
    default:
      return { kicker, title: `The ${lower(name)} is yours`, accentLine: opts.description?.trim() || undefined };
  }
}
