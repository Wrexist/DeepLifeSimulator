/**
 * The eleven Mindset identity hues (S1 O6), scoped to Choose Perks.
 *
 * A Mindset is a temperament, not an object, so it gets a light instead of a
 * prop: picking one tints the ambient light behind the player's own avatar on
 * `MindsetStage`. These are identity hues (SYSTEM §3.2), never accent: they
 * colour that one light and nothing else, not text, not buttons.
 *
 * Every hue is DERIVED from a colour the app already owns (the theme palette
 * or an app identity hue), then muted halfway toward the slate neutral, so the
 * light reads as a warmth or coolness and never as a neon wash. The glow is
 * drawn at `glow.active` strength (0.22 at the centre): the Mindset is the
 * player's selection, a state, and at `glow.ambient` (0.10) the capture
 * measured the relight at under one colour step, i.e. invisible.
 */
import { colors } from '@/lib/config/theme';
import { APP_IDENTITY } from '@/lib/config/appIdentity';
import type { MindsetId } from '@/lib/mindset/config';

const P = colors.palette;

/** How far each source hue is pulled toward the neutral (0 = source, 1 = neutral). */
export const MINDSET_HUE_MUTE = 0.35;
/** The neutral the hues are muted toward: the palette's slate. */
const NEUTRAL = P.light400;

function channels(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as [number, number, number];
}

/** Linear mix of two hex colours, returned as a 6-digit hex (Glow takes a hex). */
export function mixHex(from: string, to: string, t: number): string {
  const a = channels(from);
  const b = channels(to);
  const k = Math.max(0, Math.min(1, t));
  return `#${a
    .map((c, i) => Math.round(c + (b[i] - c) * k).toString(16).padStart(2, '0'))
    .join('')}`;
}

const mute = (hex: string) => mixHex(hex, NEUTRAL, MINDSET_HUE_MUTE);

/** Where each hue comes from, before muting. One per Mindset, all different. */
export const MINDSET_HUE_SOURCES: Readonly<Record<MindsetId, string>> = {
  frugal: P.success, // cool green
  workaholic: P.light200, // cold white
  socialite: P.warning, // warm amber
  optimist: P.warningLight, // morning gold
  perfectionist: APP_IDENTITY.contacts.hue, // lavender, precise
  adventurous: APP_IDENTITY.travel.hue, // sky
  gambler: mixHex(P.reputation, P.fitness, 0.4), // red-violet
  riskAverse: mixHex(P.dark500, P.info, 0.35), // slate blue
  investor: APP_IDENTITY.realestate.hue, // teal, slow growth
  spender: APP_IDENTITY.luxury.hue, // champagne
  hustler: APP_IDENTITY.vehicle.hue, // clay
};

/** The muted light per Mindset. */
export const MINDSET_HUES: Readonly<Record<MindsetId, string>> = Object.fromEntries(
  (Object.keys(MINDSET_HUE_SOURCES) as MindsetId[]).map((id) => [id, mute(MINDSET_HUE_SOURCES[id])]),
) as Record<MindsetId, string>;

export function mindsetHue(id: MindsetId | null | undefined): string | null {
  return id ? MINDSET_HUES[id] ?? null : null;
}
