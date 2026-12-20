/**
 * Stage 4 world primitives (SYSTEM §4.1, audit/S3.md §1.2): Glow, GlowMask,
 * HeroStage, AppStage, AppScaffold.
 *
 * For each: it renders; decorative layers are hidden from screen readers while
 * the content slots are not; the Reduce Motion path takes no motion; the
 * Reduce Transparency path drops to the quiet / halo-less reading; the ambient
 * gate is honoured (no `Animated.loop` starts unless `useAmbientActive` is
 * true - the REAL hook, driven through Reduce Motion and AppState); and the
 * hue / intensity / tint props reach the SVG stops and the `Image`s.
 *
 * react-native is the repo's string-tag mock (jest.setup.js): `Animated.*`
 * are jest.fns whose `start(cb)` completes synchronously.
 */
import React from 'react';
import fs from 'fs';
import path from 'path';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, AppState, Text } from 'react-native';
import Glow, { BREATH_LOW, glowStop, tokenAlpha } from '@/components/stage/Glow';
import GlowMask, {
  HALO_BLUR_RADIUS,
  HALO_SHARE,
  LIT_SHARE,
  PART_INTENSITY,
  type GlowMaskPart,
} from '@/components/stage/GlowMask';
import HeroStage, { PARALLAX_GLOW, PARALLAX_OBJECT, STAGE_HEIGHT } from '@/components/stage/HeroStage';
import AppStage from '@/components/stage/AppStage';
import AppScaffold from '@/components/stage/AppScaffold';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { STUDIO_NIGHT_BUDGET_KB, evaluateStudioNight } from '../../scripts/lib/studioNightBudget';
import NumberHero from '@/components/ui/NumberHero';
import SceneHeader from '@/components/ui/SceneHeader';
import { accent, elevation, glow } from '@/lib/config/theme';
import { duration } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useReduceTransparency } from '@/hooks/useReduceTransparency';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});

jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});

const reducedMock = useReducedMotion as jest.Mock;
const transparencyMock = useReduceTransparency as jest.Mock;
const loopMock = Animated.loop as unknown as jest.Mock;
const timingMock = Animated.timing as unknown as jest.Mock;
const eventMock = Animated.event as unknown as jest.Mock;
const appState = AppState as unknown as { currentState: string };

const HUE = '#C5A363';

function isHost(n: ReactTestInstance, tag: string): boolean {
  return (n.type as unknown) === tag;
}

function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

type StyleLike = Record<string, unknown> | StyleLike[] | null | undefined | false;
function flat(style: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (s: StyleLike) => {
    if (!s) return;
    if (Array.isArray(s)) {
      s.forEach((x) => walk(x as StyleLike));
      return;
    }
    Object.assign(out, s);
  };
  walk(style as StyleLike);
  return out;
}

function stops(r: ReactTestRenderer | ReactTestInstance): ReactTestInstance[] {
  const root = 'root' in r ? r.root : r;
  return root.findAll((n) => isHost(n, 'Stop'));
}

/** Centre stop (offset 0 of a radial pool). */
function centreStop(r: ReactTestRenderer | ReactTestInstance): ReactTestInstance {
  const s = stops(r).find((n) => n.props.offset === '0');
  if (!s) throw new Error('no centre stop');
  return s;
}

/** The HOST element carrying a testID (findByProps also matches the composite that received it). */
function byId(r: ReactTestRenderer | ReactTestInstance, id: string): ReactTestInstance {
  const root = 'root' in r ? r.root : r;
  return root.find((n) => typeof n.type === 'string' && n.props.testID === id);
}

/** True when `node` or an ancestor hides its subtree from screen readers. */
function hiddenFromA11y(node: ReactTestInstance): boolean {
  let n: ReactTestInstance | null = node;
  while (n) {
    if (n.props?.accessibilityElementsHidden === true) return true;
    if (n.props?.importantForAccessibility === 'no-hide-descendants') return true;
    n = n.parent;
  }
  return false;
}

beforeEach(() => {
  jest.clearAllMocks();
  reducedMock.mockReturnValue(false);
  transparencyMock.mockReturnValue(false);
  appState.currentState = 'active';
});

// ---------------------------------------------------------------------------
// Glow
// ---------------------------------------------------------------------------

describe('Glow', () => {
  it('draws ONE svg radial pool in the hue at the glow.ambient alpha', () => {
    const r = render(<Glow size={200} hue={HUE} testID="g" />);
    expect(r.root.findAll((n) => isHost(n, 'Svg'))).toHaveLength(1);
    expect(r.root.findAll((n) => isHost(n, 'RadialGradient'))).toHaveLength(1);
    const c = centreStop(r);
    expect(c.props.stopColor).toBe(HUE);
    expect(c.props.stopOpacity).toBeCloseTo(tokenAlpha(glow.ambient(HUE).center));
    expect(c.props.stopOpacity).toBeCloseTo(0.1);
    const box = flat(byId(r, 'g').props.style);
    expect(box.width).toBe(200);
    expect(box.height).toBe(200);
  });

  it.each([
    ['quiet', HUE, 0.05],
    ['active', HUE, 0.22],
    ['critical', accent.danger, 0.35],
  ] as const)('intensity %s reads its token (colour %s, alpha %s)', (intensity, color, alpha) => {
    expect(glowStop(intensity, HUE)).toEqual({ color, alpha });
    const r = render(<Glow size={100} hue={HUE} intensity={intensity} />);
    const all = stops(r);
    const peak = Math.max(...all.map((s) => s.props.stopOpacity as number));
    expect(peak).toBeCloseTo(alpha);
    all.forEach((s) => expect(s.props.stopColor).toBe(color));
  });

  it('a ring is dark at the centre and peaks on the rim', () => {
    const r = render(<Glow size={100} shape="ring" intensity="active" />);
    expect(centreStop(r).props.stopOpacity).toBe(0);
    expect(Math.max(...stops(r).map((s) => s.props.stopOpacity as number))).toBeCloseTo(0.22);
  });

  it('is decorative: hidden from screen readers and never a touch target', () => {
    const r = render(<Glow size={100} testID="g" />);
    const root = byId(r, 'g');
    expect(root.props.accessibilityElementsHidden).toBe(true);
    expect(root.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(root.props.pointerEvents).toBe('none');
  });

  it('Reduce Transparency drops ambient to quiet but keeps a state glow', () => {
    transparencyMock.mockReturnValue(true);
    const r = render(<Glow size={100} hue={HUE} />);
    expect(centreStop(r).props.stopOpacity).toBeCloseTo(0.05);
    const a = render(<Glow size={100} hue={HUE} intensity="active" shape="radial" />);
    expect(centreStop(a).props.stopOpacity).toBeCloseTo(0.22);
  });

  it('renders nothing at size 0', () => {
    expect(render(<Glow size={0} />).toJSON()).toBeNull();
  });

  describe('breath (ambient gate)', () => {
    it('starts ONE native loop between quiet and ambient when ambient is active', () => {
      const r = render(<Glow size={100} animated="breath" />);
      expect(loopMock).toHaveBeenCalledTimes(1);
      const legs = timingMock.mock.calls.map((c) => c[1]);
      expect(legs).toHaveLength(2);
      legs.forEach((cfg) => {
        expect(cfg.useNativeDriver).toBe(true);
        expect(cfg.duration).toBe(duration.ambientCycle);
      });
      expect(legs[0].toValue).toBeCloseTo(BREATH_LOW);
      expect(BREATH_LOW).toBeCloseTo(0.05 / 0.1);
      const loop = loopMock.mock.results[0].value;
      act(() => r.unmount());
      expect(loop.stop).toHaveBeenCalled();
    });

    it('starts no loop under Reduce Motion (static glow)', () => {
      reducedMock.mockReturnValue(true);
      render(<Glow size={100} animated="breath" />);
      expect(loopMock).not.toHaveBeenCalled();
    });

    it('starts no loop while the app is backgrounded', () => {
      appState.currentState = 'background';
      render(<Glow size={100} animated="breath" />);
      expect(loopMock).not.toHaveBeenCalled();
    });

    it('a static glow never loops', () => {
      render(<Glow size={100} />);
      expect(loopMock).not.toHaveBeenCalled();
    });
  });
});

// ---------------------------------------------------------------------------
// GlowMask
// ---------------------------------------------------------------------------

const room = studioNightArt.room;
const roomParts = (over: Partial<Record<'window' | 'screen' | 'lamp', boolean>> = {}): GlowMaskPart[] => [
  { part: 'window', source: room.masks.window, active: over.window ?? true },
  { part: 'screen', source: room.masks.screen, active: over.screen ?? false, hue: HUE, intensity: 0.5 },
  { part: 'lamp', source: room.masks.lamp, active: over.lamp ?? false },
];

describe('GlowMask', () => {
  it('stacks base, then per part a blurred halo and a tinted lit layer', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} testID="m" />);
    const base = byId(r, 'm-base');
    expect(base.props.resizeMethod).toBe('resize');
    expect(base.props.tintColor).toBeUndefined();

    const lit = byId(r, 'm-window-lit');
    expect(lit.props.tintColor).toBe(accent.brand);
    // A window is a surface: with no intensity it takes its kind's wash
    // (PART_INTENSITY), not full strength (owner screenshot 2026-12-20).
    expect(flat(lit.props.style).opacity).toBeCloseTo(PART_INTENSITY.window.default * LIT_SHARE);
    const halo = byId(r, 'm-window-halo');
    expect(halo.props.tintColor).toBe(accent.brand);
    expect(halo.props.blurRadius).toBe(HALO_BLUR_RADIUS);
    expect(halo.props.resizeMethod).toBe('resize');
    expect(flat(halo.props.style).opacity).toBeCloseTo(PART_INTENSITY.window.default * HALO_SHARE);
    // A point light keeps full strength.
    expect(flat(byId(r, 'm-lamp-lit').props.style).opacity).toBeCloseTo(LIT_SHARE);
    expect(flat(halo.props.style).width).toBe('25%');
  });

  it('a part hue and intensity reach its Images', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} hue="#5BA8D6" testID="m" />);
    const lit = byId(r, 'm-screen-lit');
    expect(lit.props.tintColor).toBe(HUE);
    // An explicit intensity is kept, within the screen kind's bound.
    expect(flat(lit.props.style).opacity).toBeCloseTo(Math.min(0.5, PART_INTENSITY.screen.max) * LIT_SHARE);
    expect(byId(r, 'm-lamp-lit').props.tintColor).toBe('#5BA8D6');
  });

  it('each part wrapper carries its on/off state (opacity value) and is not a target', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} testID="m" />);
    const valueCalls = (Animated.Value as unknown as jest.Mock).mock.calls.map((c) => c[0]);
    // window lit, screen and lamp dark: mounted at their final state.
    expect(valueCalls).toEqual(expect.arrayContaining([1, 0, 0]));
    expect(byId(r, 'm-window').props.pointerEvents).toBe('none');
  });

  it('is decorative by default; a label makes the frame one image', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} testID="m" />);
    expect(hiddenFromA11y(byId(r, 'm-base'))).toBe(true);
    const labelled = render(
      <GlowMask base={room.base} parts={[]} accessibilityLabel="Your room, lights on" testID="l" />,
    );
    const root = byId(labelled, 'l');
    expect(root.props.accessible).toBe(true);
    expect(root.props.accessibilityRole).toBe('image');
    expect(root.props.accessibilityLabel).toBe('Your room, lights on');
  });

  it('mounts with no animation, then reveals a part on the native driver', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} />);
    expect(timingMock).not.toHaveBeenCalled();
    act(() => r.update(<GlowMask base={room.base} parts={roomParts({ lamp: true })} />));
    expect(timingMock).toHaveBeenCalledTimes(1);
    const cfg = timingMock.mock.calls[0][1];
    expect(cfg).toMatchObject({ toValue: 1, duration: duration.reveal, useNativeDriver: true });
    act(() => r.update(<GlowMask base={room.base} parts={roomParts({ lamp: false })} />));
    expect(timingMock.mock.calls[1][1]).toMatchObject({ toValue: 0, duration: duration.fast, useNativeDriver: true });
  });

  it('Reduce Motion: a state change jumps, no timing', () => {
    reducedMock.mockReturnValue(true);
    const r = render(<GlowMask base={room.base} parts={roomParts()} />);
    act(() => r.update(<GlowMask base={room.base} parts={roomParts({ lamp: true })} />));
    expect(timingMock).not.toHaveBeenCalled();
  });

  it('transition="instant" jumps too', () => {
    const r = render(<GlowMask base={room.base} parts={roomParts()} transition="instant" />);
    act(() => r.update(<GlowMask base={room.base} parts={roomParts({ lamp: true })} transition="instant" />));
    expect(timingMock).not.toHaveBeenCalled();
  });

  it('Reduce Transparency: no blurred halo, the lit part stays', () => {
    transparencyMock.mockReturnValue(true);
    const r = render(<GlowMask base={room.base} parts={roomParts()} testID="m" />);
    expect(r.root.findAll((n) => n.props.blurRadius !== undefined)).toHaveLength(0);
    expect(byId(r, 'm-window-lit').props.tintColor).toBe(accent.brand);
  });

  it('never loops (no ambient animation of its own)', () => {
    render(<GlowMask base={room.base} parts={roomParts()} />);
    expect(loopMock).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// HeroStage
// ---------------------------------------------------------------------------

describe('HeroStage', () => {
  it('renders the baked art on an ambient pool with a hero-height art box', () => {
    const r = render(<HeroStage source={studioNightArt.laptop.base} hue={HUE} testID="s" />);
    const art = byId(r, 's-art');
    expect(art.props.resizeMode).toBe('contain');
    expect(art.props.resizeMethod).toBe('resize');
    expect(art.props.fadeDuration).toBe(0);
    const pool = r.root.findByType(Glow);
    expect(pool.props.intensity).toBe('ambient');
    expect(pool.props.hue).toBe(HUE);
    // 1.4 x the (mocked 390 pt) window width before layout.
    expect(pool.props.size).toBeCloseTo(390 * glow.ambient().diameter);
    expect(centreStop(pool).props.stopColor).toBe(HUE);
    expect(r.root.findAll((n) => flat(n.props.style).height === STAGE_HEIGHT.hero).length).toBeGreaterThan(0);
  });

  it('defaults: card = quiet pool and no drift; glow="none" = no pool', () => {
    const card = render(<HeroStage source={studioNightArt.laptop.base} size="card" />);
    expect(card.root.findByType(Glow).props.intensity).toBe('quiet');
    expect(loopMock).not.toHaveBeenCalled();
    const none = render(<HeroStage source={studioNightArt.laptop.base} glow="none" />);
    expect(none.root.findAllByType(Glow)).toHaveLength(0);
  });

  it('masks render a GlowMask over the art (Home: window / screen / lamp by state)', () => {
    const r = render(<HeroStage source={room.base} masks={roomParts()} hue={HUE} testID="s" />);
    const mask = r.root.findByType(GlowMask);
    expect(mask.props.hue).toBe(HUE);
    expect(mask.props.parts).toHaveLength(3);
    expect(byId(r, 's-mask-lamp-lit').props.tintColor).toBe(HUE);
  });

  it('active adds the glow.active ring', () => {
    const r = render(<HeroStage source={room.base} active testID="s" />);
    const ring = r.root.findAllByType(Glow).find((g) => g.props.shape === 'ring');
    expect(ring?.props.intensity).toBe('active');
  });

  it('scrimEdges (default) fades top and bottom; off removes both', () => {
    const on = render(<HeroStage source={room.base} />);
    expect(on.root.findAll((n) => isHost(n, 'LinearGradient'))).toHaveLength(2);
    const off = render(<HeroStage source={room.base} scrimEdges={false} />);
    expect(off.root.findAll((n) => isHost(n, 'LinearGradient'))).toHaveLength(0);
  });

  it('the edge scrims are decorative: every scrim gradient is hidden from screen readers', () => {
    const r = render(<HeroStage source={room.base} testID="s" />);
    const grads = r.root.findAll((n) => isHost(n, 'LinearGradient'));
    expect(grads).toHaveLength(2);
    grads.forEach((g) => expect(hiddenFromA11y(g)).toBe(true));
    const wrap = byId(r, 's-scrims');
    expect(wrap.props.accessibilityElementsHidden).toBe(true);
    expect(wrap.props.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('pool and art are hidden from screen readers; the header and overlay slots are not', () => {
    const r = render(
      <HeroStage
        source={room.base}
        testID="s"
        header={<NumberHero value={1500} label="Net worth" testID="hero-number" />}
      >
        <Text testID="overlay">Avatar</Text>
      </HeroStage>,
    );
    expect(hiddenFromA11y(byId(r, 's-art'))).toBe(true);
    expect(hiddenFromA11y(byId(r, 's-pool'))).toBe(true);
    expect(hiddenFromA11y(byId(r, 'hero-number'))).toBe(false);
    expect(hiddenFromA11y(byId(r, 'overlay'))).toBe(false);
  });

  it('a label makes the object one image element', () => {
    const r = render(<HeroStage source={room.base} accessibilityLabel="Your room" />);
    const img = r.root.find((n) => n.props.accessibilityRole === 'image');
    expect(img.props.accessibilityLabel).toBe('Your room');
    expect(img.props.accessible).toBe(true);
  });

  describe('motion', () => {
    it('hero drifts on ONE native loop while ambient is active', () => {
      const r = render(<HeroStage source={room.base} />);
      expect(loopMock).toHaveBeenCalledTimes(1);
      timingMock.mock.calls.forEach((c) => expect(c[1].useNativeDriver).toBe(true));
      const loop = loopMock.mock.results[0].value;
      act(() => r.unmount());
      expect(loop.stop).toHaveBeenCalled();
    });

    it('Reduce Motion: no drift loop and no parallax', () => {
      reducedMock.mockReturnValue(true);
      const scrollY = new Animated.Value(0);
      render(<HeroStage source={room.base} parallax={scrollY} />);
      expect(loopMock).not.toHaveBeenCalled();
      expect(scrollY.interpolate).not.toHaveBeenCalled();
    });

    it('backgrounded app: no drift loop', () => {
      appState.currentState = 'background';
      render(<HeroStage source={room.base} />);
      expect(loopMock).not.toHaveBeenCalled();
    });

    it('idle="none" never loops', () => {
      render(<HeroStage source={room.base} idle="none" />);
      expect(loopMock).not.toHaveBeenCalled();
    });

    it('parallax moves the object at 0.15x and the pool at 0.05x', () => {
      const scrollY = new Animated.Value(0);
      render(<HeroStage source={room.base} parallax={scrollY} />);
      const ranges = (scrollY.interpolate as jest.Mock).mock.calls.map((c) => c[0].outputRange);
      expect(ranges).toEqual(
        expect.arrayContaining([
          [-PARALLAX_OBJECT, 0, PARALLAX_OBJECT],
          [-PARALLAX_GLOW, 0, PARALLAX_GLOW],
        ]),
      );
    });
  });

  it('Reduce Transparency: the pool reads quiet', () => {
    transparencyMock.mockReturnValue(true);
    const r = render(<HeroStage source={room.base} testID="s" />);
    expect(centreStop(byId(r, 's-pool')).props.stopOpacity).toBeCloseTo(0.05);
  });
});

// ---------------------------------------------------------------------------
// AppStage / AppScaffold
// ---------------------------------------------------------------------------

describe('AppStage', () => {
  it('with an object: HeroStage size="card" in the identity hue, NumberHero large in the header slot', () => {
    const r = render(
      <AppStage source={studioNightArt.laptop.base} hue={HUE} number={{ value: 4820, label: 'Balance' }} testID="a" />,
    );
    const stage = r.root.findByType(HeroStage);
    expect(stage.props.size).toBe('card');
    expect(stage.props.hue).toBe(HUE);
    expect(r.root.findByType(NumberHero).props.size).toBe('large');
    expect(r.root.findByType(Glow).props.intensity).toBe('quiet');
  });

  it('without an object: the number and the code-drawn children, no HeroStage and no pool', () => {
    const r = render(
      <AppStage hue={HUE} number={{ value: 1200 }} testID="a">
        <Text testID="deck">deck</Text>
      </AppStage>,
    );
    expect(r.root.findAllByType(HeroStage)).toHaveLength(0);
    // Plain pass: a glow behind a number is decoration.
    expect(r.root.findAllByType(Glow)).toHaveLength(0);
    expect(byId(r, 'deck')).toBeTruthy();
    expect(r.root.findByType(NumberHero).props.size).toBe('large');
  });

  it('collapses on scroll (fade + half-speed slide); Reduce Motion keeps only the fade', () => {
    const scrollY = new Animated.Value(0);
    const r = render(<AppStage number={{ value: 1 }} scrollY={scrollY} testID="a" />);
    const style = flat(byId(r, 'a-collapse').props.style);
    expect(style.opacity).toBeDefined();
    expect(style.transform).toHaveLength(1);

    reducedMock.mockReturnValue(true);
    const reduced = render(<AppStage number={{ value: 1 }} scrollY={scrollY} testID="b" />);
    const rs = flat(byId(reduced, 'b-collapse').props.style);
    expect(rs.opacity).toBeDefined();
    expect(rs.transform).toHaveLength(0);
  });

  // Acceptance P1-6: the half-speed slide carried the stage below its own slot,
  // so the Bank's balance showed through the action row under it. The slide now
  // runs inside a clip the size of the slot, for the bare and the object stage.
  it('clips the collapse slide to its own slot, so nothing shows through the content below', () => {
    const scrollY = new Animated.Value(0);
    const bare = render(<AppStage number={{ value: 1 }} scrollY={scrollY} testID="c" />);
    expect(flat(byId(bare, 'c').props.style).overflow).toBe('hidden');
    expect(flat(byId(bare, 'c').props.style).transform).toBeUndefined();
    const withObject = render(
      <AppStage source={studioNightArt.laptop.base} number={{ value: 1 }} scrollY={scrollY} testID="d" />,
    );
    expect(flat(byId(withObject, 'd').props.style).overflow).toBe('hidden');
    expect(flat(byId(withObject, 'd-collapse').props.style).transform).toHaveLength(1);
  });
});

describe('AppScaffold', () => {
  it('canvas, fixed top bar, SceneHeader title, stage fed the native scroll value, body', () => {
    const r = render(
      <AppScaffold
        title="Bank"
        topBar={<Text testID="nav">Apps</Text>}
        stage={{ number: { value: 4820 }, hue: HUE }}
        testID="app"
      >
        <Text testID="row">Latest activity</Text>
      </AppScaffold>,
    );
    expect(flat(byId(r, 'app').props.style).backgroundColor).toBe(elevation.e0.fill);
    expect(byId(r, 'nav')).toBeTruthy();
    expect(r.root.findByType(SceneHeader).props.title).toBe('Bank');
    expect(r.root.find((n) => n.props.accessibilityRole === 'header')).toBeTruthy();
    expect(byId(r, 'row')).toBeTruthy();

    expect(eventMock).toHaveBeenCalledTimes(1);
    expect(eventMock.mock.calls[0][1]).toEqual({ useNativeDriver: true });
    const scrollY = eventMock.mock.calls[0][0][0].nativeEvent.contentOffset.y;
    expect(r.root.findByType(AppStage).props.scrollY).toBe(scrollY);

    // The nav row is outside the scroll; the title is inside it.
    const scroll = byId(r, 'app-scroll');
    expect(scroll.findAll((n) => n.props.testID === 'nav')).toHaveLength(0);
    expect(scroll.findAllByType(SceneHeader)).toHaveLength(1);
  });

  it('no stage prop, no stage', () => {
    const r = render(<AppScaffold title="Contacts" />);
    expect(r.root.findAllByType(AppStage)).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Shipped sample art
// ---------------------------------------------------------------------------

describe('studio-night sample art', () => {
  const dir = path.join(__dirname, '..', '..', 'assets', 'images', 'studio-night');
  const registry = fs.readFileSync(
    path.join(__dirname, '..', '..', 'components', 'stage', 'studioNightArt.ts'),
    'utf8',
  );
  const required = [...registry.matchAll(/require\('@\/assets\/images\/studio-night\/([^']+)'\)/g)].map((m) => m[1]);

  it('every shipped file is in the registry and every registry entry exists', () => {
    const onDisk = fs.readdirSync(dir).sort();
    expect([...required].sort()).toEqual(onDisk);
  });

  it('masks follow the bake format <id>.mask.<part>.webp and have a base', () => {
    required
      .filter((f) => f.includes('.mask.'))
      .forEach((f) => {
        const m = /^([a-z0-9-]+)\.mask\.([a-z]+)\.webp$/.exec(f);
        expect(m).not.toBeNull();
        expect(required).toContain(`${m?.[1]}.webp`);
      });
  });

  // The budget is per file against the art bible's size classes, plus a
  // family ceiling sized from the program plan (scripts/lib/studioNightBudget.js
  // has the derivation). It replaced a flat 100-file / 1,100 KB tripwire that
  // Stage 7D filled exactly, which blocked the art Stages 8-9 are planned on.
  it('every file fits its size class and the family fits the planned ceiling', async () => {
    const { SIZE_CLASSES } = await import('../../scripts/lib/artQa.mjs');
    // The manifest's class decides between classes of one pixel size (`hero`
    // and the generated `hero-r` are both 512x512).
    const manifest = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', '..', 'art', 'studio-night', 'manifest.json'), 'utf8'),
    ) as { assets: { id: string; class: string }[] };
    const declared = Object.fromEntries(manifest.assets.map((a) => [a.id, a.class]));
    const result = evaluateStudioNight(dir, required, SIZE_CLASSES, declared);
    expect(result.violations).toEqual([]);
    expect(result.totalBytes).toBeLessThanOrEqual(STUDIO_NIGHT_BUDGET_KB * 1024);
  });
});
