/**
 * Pulse presentation helpers (immersive Stage 7 wave C, S3 §A4).
 *
 * Pure functions only: nothing here reads the clock, rolls dice or writes
 * state. They decide how a post LOOKS, never what it does.
 *
 *   - One people style. Every author is a seeded avataaar. The trending
 *     generator hands out `ui-avatars.com` URLs, which are coloured initials
 *     discs (the "QM / RJ / CS" circles in the audit), so those URLs are
 *     treated as "no photo" and the generated face is drawn instead.
 *   - Media. About one post in four carries a studio-night picture, chosen by
 *     a hash of the post id, so the same post always shows the same picture.
 *   - The viral moment. A post that is viral now and was not viral (or did not
 *     exist) in the previous snapshot is the moment; whether it paid is read
 *     from the earnings counter the action already writes.
 */
import type { ImageSourcePropType } from 'react-native';
import { studioNightArt } from '@/components/stage/studioNightArt';

// ── People ───────────────────────────────────────────────────────────────────

/** Hosts that render a letter on a coloured disc rather than a photo. */
const INITIALS_HOSTS = /(^|\/\/|\.)(ui-avatars\.com)(\/|$)/i;

export function isGeneratedInitialsUri(uri: string | null | undefined): boolean {
  return typeof uri === 'string' && INITIALS_HOSTS.test(uri);
}

/** The photo to show for an author: a real photo, or nothing (= their face). */
export function pulseAuthorPhoto(uri: string | null | undefined): string | undefined {
  if (!uri || isGeneratedInitialsUri(uri)) return undefined;
  return uri;
}

/** `@Sam_Lee` and `sam_lee` are one author. */
export function normalizePulseHandle(handle: string | null | undefined): string {
  return String(handle ?? '').trim().replace(/^@+/, '').toLowerCase();
}

/**
 * The seed an author's face is generated from.
 *
 * A known person (a relationship) posts under their relationship id, which is
 * what the stories rail and the profile sheet seed from, so their face is the
 * same in all three places. Trending strangers get an id with a running
 * counter in it (`random-<handle>-<n>`), which changes every week, so they are
 * seeded from the handle instead.
 */
export function pulseAuthorSeed(author: { authorId?: string | null; authorHandle?: string | null }): string {
  const id = author.authorId ?? '';
  if (id && !id.startsWith('random-')) return id;
  return normalizePulseHandle(author.authorHandle) || 'pulse-anon';
}

// ── Media ────────────────────────────────────────────────────────────────────

/**
 * The pictures a post may carry. Scenes (4:3: 1080x810 since the art reset) and two objects (512x512);
 * all are drawn at 4:3, `contain`, so a scene fills the card and an object
 * sits in the middle of it. No masks and no glow: in a feed the picture is
 * content, not a stage.
 */
export const PULSE_MEDIA_ART = [
  'city',
  'home',
  'room',
  'businessRestaurant',
  'destinationGym',
  'destinationStudio',
  'laptop',
  'gem',
] as const;

export type PulseMediaKey = (typeof PULSE_MEDIA_ART)[number];

/** One post in this many carries media. */
export const PULSE_MEDIA_EVERY = 4;

/** FNV-1a, 32 bit. Stable across platforms and runs. */
export function hashPulseId(value: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export interface PulseMediaInput {
  id: string;
  photo?: string | null;
  contentType?: string | null;
}

/**
 * Which picture a post carries, or `null`.
 *
 * Not for a post that already has its own photo (that photo is the media),
 * and not for a live broadcast, whose card is about being live now.
 */
export function pulsePostMedia(post: PulseMediaInput): PulseMediaKey | null {
  if (!post?.id) return null;
  if (post.photo) return null;
  if (post.contentType === 'live') return null;
  const h = hashPulseId(post.id);
  if (h % PULSE_MEDIA_EVERY !== 0) return null;
  return PULSE_MEDIA_ART[Math.floor(h / PULSE_MEDIA_EVERY) % PULSE_MEDIA_ART.length];
}

export function pulseMediaSource(key: PulseMediaKey): ImageSourcePropType {
  return studioNightArt[key].base;
}

// ── The viral moment ─────────────────────────────────────────────────────────

export interface PulseViralSnapshot {
  /** Every post id seen. */
  ids: ReadonlySet<string>;
  viralIds: ReadonlySet<string>;
  earnings: number;
}

interface ViralPostLike {
  id: string;
  isViral?: boolean;
  gameWeek?: number;
}

export function snapshotPulseViral(
  posts: readonly ViralPostLike[] | null | undefined,
  totalEarnings: number | null | undefined,
): PulseViralSnapshot {
  const ids = new Set<string>();
  const viralIds = new Set<string>();
  for (const p of posts ?? []) {
    if (!p?.id) continue;
    ids.add(p.id);
    if (p.isViral) viralIds.add(p.id);
  }
  return { ids, viralIds, earnings: Number.isFinite(totalEarnings) ? Number(totalEarnings) : 0 };
}

export interface PulseViralMoment {
  postId: string;
  /** Ad revenue the post paid, read off the earnings counter. 0 = no money cue. */
  paid: number;
}

/**
 * The viral moment between two snapshots, or `null`.
 *
 * `prev === null` is the first look at the app: nothing celebrates, so opening
 * Pulse on a save full of old viral posts is quiet. Two ways to be a moment:
 *
 *   - a post that was in `prev` and was not viral, and is now (a boost);
 *   - a post that was NOT in `prev`, is viral, and was posted this week
 *     (`gameWeek === weeksLived`: a fresh compose). A post from an earlier
 *     week appearing all at once is a save being loaded, not a moment.
 *
 * `posts` is newest first, as `recentPosts` is stored, so the newest wins.
 */
export function detectPulseViralMoment(
  prev: PulseViralSnapshot | null,
  posts: readonly ViralPostLike[] | null | undefined,
  totalEarnings: number | null | undefined,
  weeksLived: number,
): PulseViralMoment | null {
  if (!prev) return null;
  const next = snapshotPulseViral(posts, totalEarnings);
  const fresh = (posts ?? []).find((p) => {
    if (!p?.isViral || !p.id || prev.viralIds.has(p.id)) return false;
    return prev.ids.has(p.id) || p.gameWeek === weeksLived;
  });
  if (!fresh) return null;
  return { postId: fresh.id, paid: Math.max(0, next.earnings - prev.earnings) };
}
