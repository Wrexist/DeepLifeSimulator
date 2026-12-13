/**
 * Home's lit parts as hit boxes (Immersive 2 IM1-01): where each box lands,
 * that boxes never share a point, the 44 pt minimum, and what each opens.
 */
import { HOME_SCENE_PARTS, type HomeSceneId } from '@/lib/home/homeScene';
import {
  MIN_TARGET,
  NESTED_SHARE,
  SCENE_ASPECT,
  containFrame,
  hotspotTarget,
  layoutHotspots,
  paintOrder,
  sceneHotspots,
  type MaskBounds,
  type Rect,
} from '@/lib/home/sceneHotspots';

const SCENES = Object.keys(HOME_SCENE_PARTS) as HomeSceneId[];

function overlap(a: Rect, b: Rect): boolean {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}
/** Most of the smaller mask lies inside the larger (the only case two boxes may share points). */
function masksNested(a: MaskBounds, b: MaskBounds): boolean {
  const areaOf = (m: MaskBounds) => (m[2] - m[0]) * (m[3] - m[1]);
  const [small, big] = areaOf(a) <= areaOf(b) ? [a, b] : [b, a];
  const w = Math.min(small[2], big[2]) - Math.max(small[0], big[0]);
  const h = Math.min(small[3], big[3]) - Math.max(small[1], big[1]);
  return w > 0 && h > 0 && (w * h) / areaOf(small) >= NESTED_SHARE;
}

describe('containFrame', () => {
  it('fits a 4:3 canvas into a wide box by height, centred', () => {
    const f = containFrame(400, 220, SCENE_ASPECT);
    expect(f.height).toBe(220);
    expect(f.width).toBeCloseTo(293.33, 1);
    expect(f.left).toBeCloseTo((400 - 293.33) / 2, 1);
    expect(f.top).toBe(0);
  });

  it('fits into a tall box by width', () => {
    const f = containFrame(200, 400, SCENE_ASPECT);
    expect(f.width).toBe(200);
    expect(f.top).toBeCloseTo((400 - 150) / 2, 5);
  });

  it('an empty box is an empty frame', () => {
    expect(containFrame(0, 220, SCENE_ASPECT).width).toBe(0);
  });
});

describe('layoutHotspots', () => {
  it('maps a mask box through the contain fit', () => {
    const [r] = layoutHotspots([[0.25, 0.25, 0.75, 0.75]], 400, 300, SCENE_ASPECT);
    expect(r).toEqual({ left: 100, top: 75, width: 200, height: 150 });
  });

  it('grows a small part to the 44 pt minimum around its centre, inside the box', () => {
    const [r] = layoutHotspots([[0.5, 0.5, 0.51, 0.51]], 400, 300, SCENE_ASPECT);
    expect(r.width).toBe(MIN_TARGET);
    expect(r.height).toBe(MIN_TARGET);
    expect(r.left + r.width / 2).toBeCloseTo(202, 0);
    const [edge] = layoutHotspots([[0.99, 0.99, 1, 1]], 400, 300, SCENE_ASPECT);
    expect(edge.left + edge.width).toBeLessThanOrEqual(400);
    expect(edge.top + edge.height).toBeLessThanOrEqual(300);
  });

  it('cuts two neighbours in the middle of the gap when both stay at least 44 pt', () => {
    const boxes: MaskBounds[] = [[0.40, 0.5, 0.45, 0.51], [0.60, 0.5, 0.65, 0.51]];
    const [a, b] = layoutHotspots(boxes, 400, 300, SCENE_ASPECT);
    expect(overlap(a, b)).toBe(false);
    expect(a.width).toBeGreaterThanOrEqual(MIN_TARGET);
    expect(b.width).toBeGreaterThanOrEqual(MIN_TARGET);
  });

  it('two parts closer than 44 pt keep the clean cut, so neither opens the other', () => {
    const boxes: MaskBounds[] = [[0.48, 0.5, 0.49, 0.51], [0.52, 0.5, 0.53, 0.51]];
    const [a, b] = layoutHotspots(boxes, 400, 300, SCENE_ASPECT);
    expect(overlap(a, b)).toBe(false);
    expect(a.left + a.width).toBeCloseTo(b.left, 5);
  });

  it('a part whose mask sits inside another keeps its whole box and paints on top', () => {
    const boxes: MaskBounds[] = [[0.4, 0.3, 0.7, 0.7], [0.5, 0.45, 0.52, 0.47]];
    const rects = layoutHotspots(boxes, 400, 300, SCENE_ASPECT);
    expect(rects[1].width).toBe(MIN_TARGET);
    expect(rects[0].width).toBeCloseTo(120, 5);
    expect(paintOrder(rects)).toEqual([0, 1]);
  });

  it.each(SCENES)('%s: every part gets a box, and a tap on any part\'s mask centre opens that part', (scene) => {
    for (const [w, h] of [[390, 220], [320, 180], [430, 242]]) {
      const spots = sceneHotspots(scene);
      const rects = layoutHotspots(spots.map((s) => s.bounds), w, h);
      for (const r of rects) {
        expect(r.width).toBeGreaterThan(0);
        expect(r.height).toBeGreaterThan(0);
        expect(r.left).toBeGreaterThanOrEqual(0);
        expect(r.left + r.width).toBeLessThanOrEqual(w + 1e-6);
      }
      // Touch resolves to the LAST painted box under the finger. The centre of
      // every part's own mask must resolve to that part, so overlaps the 44 pt
      // floor allows never steal a neighbour's own taps.
      const order = paintOrder(rects);
      const frame = containFrame(w, h, SCENE_ASPECT);
      spots.forEach((spot, i) => {
        // A part that holds another part's mask inside its own (a window
        // around its lamp) gives that area to the smaller part by design, so
        // its centre may belong to the nested one.
        if (spots.some((other, j) => j !== i && masksNested(spot.bounds, other.bounds))) return;
        const [x0, y0, x1, y1] = spot.bounds;
        const px = frame.left + ((x0 + x1) / 2) * frame.width;
        const py = frame.top + ((y0 + y1) / 2) * frame.height;
        const hit = [...order].reverse().find((k) => {
          const r = rects[k];
          return px >= r.left && px <= r.left + r.width && py >= r.top && py <= r.top + r.height;
        });
        expect(`${scene}:${spot.region}->${hit === undefined ? 'none' : spots[hit].region}`).toBe(`${scene}:${spot.region}->${spot.region}`);
      });
    }
  });

  it('paints largest first, so a nested part sits on top', () => {
    const rects: Rect[] = [
      { left: 0, top: 0, width: 10, height: 10 },
      { left: 0, top: 0, width: 100, height: 100 },
    ];
    expect(paintOrder(rects)).toEqual([1, 0]);
  });
});

describe('sceneHotspots', () => {
  it.each(SCENES)('%s: one hotspot per region the scene draws, from the shipped mask bounds', (scene) => {
    const spots = sceneHotspots(scene);
    expect(spots.map((s) => s.region).sort()).toEqual(Object.keys(HOME_SCENE_PARTS[scene]).sort());
    for (const s of spots) {
      expect(s.part).toBe(HOME_SCENE_PARTS[scene][s.region]);
      const [x0, y0, x1, y1] = s.bounds;
      expect(x1).toBeGreaterThan(x0);
      expect(y1).toBeGreaterThan(y0);
      expect(x1).toBeLessThanOrEqual(1);
      expect(y1).toBeLessThanOrEqual(1);
    }
  });
});

describe('hotspotTarget', () => {
  const facts = { ownsHome: false, employed: false, studying: false };

  it('window: the Market housing ladder, or Real Estate for an owner', () => {
    expect(hotspotTarget('window', facts)).toEqual({ pathname: '/(tabs)/life', params: { segment: 'shop' }, label: 'Open housing' });
    expect(hotspotTarget('window', { ...facts, ownsHome: true })).toEqual({
      pathname: '/(tabs)/apps', params: { app: 'realestate' }, label: 'Open your home',
    });
  });

  it('screen: Work, or Education for a student with no job', () => {
    expect(hotspotTarget('screen', facts).pathname).toBe('/(tabs)/work');
    expect(hotspotTarget('screen', { ...facts, employed: true, studying: true }).pathname).toBe('/(tabs)/work');
    expect(hotspotTarget('screen', { ...facts, studying: true })).toEqual({
      pathname: '/(tabs)/apps', params: { app: 'education' }, label: 'Open education',
    });
  });

  it('lamp: the Family segment of Life', () => {
    expect(hotspotTarget('lamp', facts)).toEqual({ pathname: '/(tabs)/life', params: { segment: 'family' }, label: 'Open family' });
  });
});

describe('jury B fixes', () => {
  it('a cut part regains 44 pt when that covers no neighbour\'s centre', () => {
    // Lamp and screen masks about 5 pt apart, as in the room bakes.
    // A tiny part beside a wide one: the cut leaves the tiny one about 28 pt,
    // and its full 44 pt box still ends well short of the wide part's centre.
    const boxes: MaskBounds[] = [[0.40, 0.5, 0.41, 0.51], [0.43, 0.5, 0.60, 0.51]];
    const [a] = layoutHotspots(boxes, 400, 300, SCENE_ASPECT);
    expect(a.width).toBe(MIN_TARGET);
  });

  it('an owner without a computer is sent to housing, not a needs-computer sheet', () => {
    const facts = { ownsHome: true, employed: false, studying: false, ownsComputer: false };
    expect(hotspotTarget('window', facts).pathname).toBe('/(tabs)/life');
    expect(hotspotTarget('window', { ...facts, ownsComputer: true }).params).toEqual({ app: 'realestate' });
  });
});
