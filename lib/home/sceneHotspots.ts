/**
 * Where Home's lit parts sit, and what tapping each one opens (Immersive 2
 * IM1-01, `components/stage/StageHotspots.tsx`).
 *
 * Hit boxes come from the masks themselves: `MASK_BOUNDS`
 * (`./sceneHotspots.generated.ts`, written by `node scripts/gen-mask-bounds.cjs`
 * and pinned by sha256 in `__tests__/tooling/maskBounds.test.ts`) holds the
 * alpha bounding box of every shipped glow mask, normalised 0-1 to the mask
 * canvas, which is registered pixel for pixel with the scene bake.
 *
 * Presentation only: nothing here reads or writes game state beyond the
 * three facts the caller passes in.
 */
import type { WeekGlowRegion } from '@/utils/weekPulse';
import { HOME_SCENE_PARTS, type HomeSceneId } from '@/lib/home/homeScene';
import { MASK_BOUNDS } from '@/lib/home/sceneHotspots.generated';

/** [left, top, right, bottom], 0-1 of the mask canvas. */
export type MaskBounds = readonly [number, number, number, number];

/**
 * Width / height of every Home scene: 4:3. The baked scenes were 720 x 540 and
 * the generated style-R scenes are 1080 x 810 (art reset); both are 4:3, and
 * every hotspot is normalised to the canvas, so the pixel size never matters
 * here. `__tests__/tooling/artQa.test.ts` pins the two size classes to one ratio.
 */
export const SCENE_ASPECT = 4 / 3;


/** The facts a hotspot's destination depends on. */
export interface HotspotFacts {
  /** The life lives in a home it owns. */
  ownsHome: boolean;
  /** A job is held. */
  employed: boolean;
  /** A course is under way. */
  studying: boolean;
  /**
   * A computer is owned. Real Estate is a computer-only app, so an owner
   * without one would land on the "needs a computer" sheet (jury B P2-5).
   * Optional: absent reads as owned, the earlier behaviour.
   */
  ownsComputer?: boolean;
}

export interface HotspotTarget {
  /** An expo-router destination (pathname plus optional params). */
  pathname: string;
  params?: Record<string, string>;
  /** The button's name and the stage's accessibility action label. */
  label: string;
}

/**
 * What each light opens. Each light already MEANS a system
 * (`lib/home/homeScene.ts`), so its tap opens that system:
 *   window  the home is fine: owners open Real Estate (their property), everyone
 *           else opens the Market, where the housing ladder lives;
 *   screen  a job or study: Work, or Education for a student with no job;
 *   lamp    somebody close: the Family segment of Life, where the people are.
 */
export function hotspotTarget(region: WeekGlowRegion, facts: HotspotFacts): HotspotTarget {
  switch (region) {
    case 'window':
      return facts.ownsHome && facts.ownsComputer !== false
        ? { pathname: '/(tabs)/apps', params: { app: 'realestate' }, label: 'Open your home' }
        : { pathname: '/(tabs)/life', params: { segment: 'shop' }, label: 'Open housing' };
    case 'screen':
      return !facts.employed && facts.studying
        ? { pathname: '/(tabs)/apps', params: { app: 'education' }, label: 'Open education' }
        : { pathname: '/(tabs)/work', label: 'Open work' };
    case 'lamp':
    default:
      return { pathname: '/(tabs)/life', params: { segment: 'family' }, label: 'Open family' };
  }
}

export interface SceneHotspot {
  region: WeekGlowRegion;
  /** The mask part that draws it (and whose bounds are the hit box). */
  part: string;
  bounds: MaskBounds;
}

const REGION_ORDER: readonly WeekGlowRegion[] = ['window', 'screen', 'lamp'];

/** The hotspots a scene can draw: one per region whose mask part has bounds. */
export function sceneHotspots(sceneId: HomeSceneId): SceneHotspot[] {
  const parts = HOME_SCENE_PARTS[sceneId] ?? {};
  const table = MASK_BOUNDS[sceneId] ?? {};
  const out: SceneHotspot[] = [];
  for (const region of REGION_ORDER) {
    const part = parts[region];
    const entry = part ? table[part] : undefined;
    if (part && entry && entry.w > 0 && entry.h > 0) {
      out.push({ region, part, bounds: [entry.x, entry.y, entry.x + entry.w, entry.y + entry.h] });
    }
  }
  return out;
}

// ---------------------------------------------------------------- layout

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The smallest hit box side, in points (HIG 44 pt). */
export const MIN_TARGET = 44;

/** Where a `contain`-fitted canvas of `aspect` lands inside a `width` x `height` box. */
export function containFrame(width: number, height: number, aspect: number): Rect {
  if (!(width > 0) || !(height > 0) || !(aspect > 0)) return { left: 0, top: 0, width: 0, height: 0 };
  if (width / height > aspect) {
    const w = height * aspect;
    return { left: (width - w) / 2, top: 0, width: w, height };
  }
  const h = width / aspect;
  return { left: 0, top: (height - h) / 2, width, height: h };
}

function area(r: Rect): number {
  return r.width * r.height;
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

function contains(outer: Rect, inner: Rect): boolean {
  return (
    inner.left >= outer.left &&
    inner.top >= outer.top &&
    inner.left + inner.width <= outer.left + outer.width &&
    inner.top + inner.height <= outer.top + outer.height
  );
}

/** Share of the smaller mask box that must lie inside the larger for the pair to count as nested. */
export const NESTED_SHARE = 0.8;

/** The mask boxes `a` and `b` are nested: most of the smaller lies inside the larger. */
function nested(a: Rect, b: Rect): boolean {
  const [small, big] = area(a) <= area(b) ? [a, b] : [b, a];
  if (area(small) <= 0) return false;
  const w = Math.min(small.left + small.width, big.left + big.width) - Math.max(small.left, big.left);
  const h = Math.min(small.top + small.height, big.top + big.height) - Math.max(small.top, big.top);
  return w > 0 && h > 0 && (w * h) / area(small) >= NESTED_SHARE;
}

/**
 * Hit boxes in points for `boxes` (mask bounds) drawn `contain` into a
 * `width` x `height` art box. Each grows to `MIN_TARGET` a side around its
 * centre and is clamped inside the box. Two grown boxes that then overlap are
 * cut so no point answers to both: across the widest gap between the two
 * MASKS (the cut sits in the middle of the empty space between the parts, so
 * each keeps the side it is drawn on), or between their centres when the
 * masks themselves overlap. The exception is a part whose mask lies mostly
 * inside another's (the mansion's study and living-room windows inside its
 * window band, the room's lamp inside its window's spill): both are kept
 * whole and the small one is drawn on top, so it wins its own area. Callers
 * render the returned rects in `paintOrder` (largest first).
 */
export function layoutHotspots(
  boxes: readonly MaskBounds[],
  width: number,
  height: number,
  aspect: number = SCENE_ASPECT,
): Rect[] {
  const frame = containFrame(width, height, aspect);
  const raws: Rect[] = boxes.map(([x0, y0, x1, y1]) => ({
    left: frame.left + x0 * frame.width,
    top: frame.top + y0 * frame.height,
    width: Math.max(0, (x1 - x0) * frame.width),
    height: Math.max(0, (y1 - y0) * frame.height),
  }));
  const grown: Rect[] = raws.map((raw) => {
    const w = Math.min(width, Math.max(MIN_TARGET, raw.width));
    const h = Math.min(height, Math.max(MIN_TARGET, raw.height));
    const cx = raw.left + raw.width / 2;
    const cy = raw.top + raw.height / 2;
    return {
      left: Math.min(Math.max(0, cx - w / 2), Math.max(0, width - w)),
      top: Math.min(Math.max(0, cy - h / 2), Math.max(0, height - h)),
      width: w,
      height: h,
    };
  });
  const rects: Rect[] = grown.map((r) => ({ ...r }));
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      if (!overlaps(a, b) || nested(raws[i], raws[j]) || contains(a, b) || contains(b, a)) continue;
      const ra = raws[i];
      const rb = raws[j];
      const [lRaw, rRaw] = ra.left <= rb.left ? [ra, rb] : [rb, ra];
      const [tRaw, bRaw] = ra.top <= rb.top ? [ra, rb] : [rb, ra];
      const gapX = rRaw.left - (lRaw.left + lRaw.width);
      const gapY = bRaw.top - (tRaw.top + tRaw.height);
      let alongX: boolean;
      let cut: number;
      if (gapX > 0 || gapY > 0) {
        alongX = gapX >= gapY;
        cut = alongX ? lRaw.left + lRaw.width + gapX / 2 : tRaw.top + tRaw.height + gapY / 2;
      } else {
        const ca = { x: ra.left + ra.width / 2, y: ra.top + ra.height / 2 };
        const cb = { x: rb.left + rb.width / 2, y: rb.top + rb.height / 2 };
        alongX = Math.abs(ca.x - cb.x) >= Math.abs(ca.y - cb.y);
        cut = alongX ? (ca.x + cb.x) / 2 : (ca.y + cb.y) / 2;
      }
      const first = alongX ? (ra.left <= rb.left ? a : b) : (ra.top <= rb.top ? a : b);
      const second = first === a ? b : a;
      if (alongX) {
        const secondRight = second.left + second.width;
        first.width = Math.max(0, Math.min(first.left + first.width, cut) - first.left);
        second.left = Math.max(second.left, cut);
        second.width = Math.max(0, secondRight - second.left);
      } else {
        const secondBottom = second.top + second.height;
        first.height = Math.max(0, Math.min(first.top + first.height, cut) - first.top);
        second.top = Math.max(second.top, cut);
        second.height = Math.max(0, secondBottom - second.top);
      }
    }
  }
  // 44 pt floor (jury B P2-2), but never at a neighbour's expense: a part the
  // cut left under MIN_TARGET gets its whole grown box back only when that box
  // covers no other part's mask centre. Where two parts sit closer than 44 pt
  // (the small rooms' lamp and screen), the cut stands: a smaller target that
  // always opens the right part beats a 44 pt one that opens its neighbour.
  // Every part stays reachable through the scene's accessibility actions.
  const centres = raws.map((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }));
  const inside = (r: Rect, p: { x: number; y: number }) =>
    p.x >= r.left && p.x <= r.left + r.width && p.y >= r.top && p.y <= r.top + r.height;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    const g = grown[i];
    if (r.width >= MIN_TARGET && r.height >= MIN_TARGET) continue;
    const stealsCentre = centres.some((c, j) => j !== i && !nested(raws[i], raws[j]) && inside(g, c));
    if (!stealsCentre) rects[i] = { ...g };
  }
  return rects;
}

/** Render order for `layoutHotspots`' rects: largest first, so a part nested in another's box is on top. */
export function paintOrder(rects: readonly Rect[]): number[] {
  return rects.map((r, i) => ({ i, a: area(r) })).sort((x, y) => y.a - x.a || x.i - y.i).map((e) => e.i);
}
