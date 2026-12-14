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
import { possessionVisual, type PossessionArtId } from './possessions';

/**
 * The studio-night object a possession stands as in its moment. Items with
 * their own bake use it (the phone, the laptop, the gym card). Items with no
 * bake yet use the closest object that has shipped: the passport is a travel
 * document, so the suitcase; everything else is a new thing in a box.
 * No new art in this stage (PLAN Stage C, 0 KB).
 */
export type AcquireArtId = PossessionArtId | 'suitcase' | 'giftBox';

export const ACQUIRE_FALLBACK_ART: Readonly<Record<string, AcquireArtId>> = {
  passport: 'suitcase',
};
export const ACQUIRE_DEFAULT_ART: AcquireArtId = 'giftBox';

export function acquireArtFor(itemId: string): AcquireArtId {
  const visual = possessionVisual(itemId);
  if (visual.kind === 'art') return visual.art;
  return ACQUIRE_FALLBACK_ART[itemId] ?? ACQUIRE_DEFAULT_ART;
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
