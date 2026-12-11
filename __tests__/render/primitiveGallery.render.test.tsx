/**
 * Stage 4 S4D: the Primitive Gallery dev screen renders every section, and
 * each of its open buttons opens what it names, without throwing.
 *
 * Whether the screen is reachable in a production build is the other half,
 * in `__tests__/tooling/primitiveGalleryDevOnly.test.ts`.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import PrimitiveGallery, {
  GALLERY_SECTIONS,
  PrimitiveGalleryContent,
  primitiveGalleryEnabled,
} from '@/components/dev/PrimitiveGallery';
import { cues, type CueEvent } from '@/lib/config/motion';
import { haptic } from '@/utils/haptics';
import { soundManager } from '@/utils/soundManager';
import { resetCueHistory } from '@/utils/cue';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));

const mockPlaySound = jest.mocked(soundManager.playSound);
const mockHaptic = jest.mocked(haptic);

const mounted: ReactTestRenderer[] = [];
function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  mounted.push(r);
  return r;
}
function byId(r: ReactTestRenderer, id: string): ReactTestInstance {
  return r.root.find((n) => typeof n.type === 'string' && n.props.testID === id);
}
function hasId(r: ReactTestRenderer, id: string): boolean {
  return r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id).length > 0;
}
function press(r: ReactTestRenderer, id: string) {
  act(() => {
    byId(r, id).props.onPress();
  });
}
function advance(ms: number) {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
}
/** A Sheet is open when its Modal host is visible. */
function sheetOpen(r: ReactTestRenderer, testID: string): boolean {
  return r.root
    .findAll((n) => typeof n.type === 'string' && n.props.testID === testID)
    .some((n) => {
      for (let p: ReactTestInstance | null = n; p; p = p.parent) {
        if (p.props?.visible === true) return true;
      }
      return false;
    });
}

/** jest.setup.js sets `__DEV__ = false` (a release build); flip it for one render. */
function asDevBuild<T>(fn: () => T): T {
  const g = globalThis as { __DEV__?: boolean };
  const prev = g.__DEV__;
  g.__DEV__ = true;
  try {
    return fn();
  } finally {
    g.__DEV__ = prev;
  }
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  resetCueHistory();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('PrimitiveGallery: every section renders', () => {
  it('renders every section, in order, with its numbered heading', () => {
    const r = render(<PrimitiveGalleryContent />);
    const ids = r.root
      .findAll((n) => typeof n.type === 'string' && typeof n.props.testID === 'string' && n.props.testID.startsWith('gallery-section-'))
      .map((n) => n.props.testID.replace('gallery-section-', ''));
    expect(ids).toEqual(GALLERY_SECTIONS.map((s) => s.id));
    const headers = r.root
      .findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'header')
      .map((n) => n.props.children);
    GALLERY_SECTIONS.forEach((s) => expect(headers).toContain(s.title));
  });

  it('covers the Stage 2 and Stage 4 primitives the brief names', () => {
    expect(GALLERY_SECTIONS.map((s) => s.title)).toEqual([
      'Button',
      'DepthCard',
      'NumberHero',
      'SceneHeader',
      'Sheet',
      'Glow',
      'GlowMask',
      'HeroStage',
      'AppStage + AppScaffold',
      'MilestoneSheet',
      'AcquireSheet',
      'Cue panel',
    ]);
  });

  it('the wrapper renders the page in a full-screen dark Sheet when visible (a dev build)', () => {
    const r = asDevBuild(() => render(<PrimitiveGallery visible onClose={jest.fn()} />));
    expect(hasId(r, 'primitive-gallery')).toBe(true);
    const sheet = r.root.find((n) => n.props.testID === 'primitive-gallery-sheet' && n.props.variant !== undefined);
    expect(sheet.props.variant).toBe('fullscreen');
    expect(sheet.props.surface).toBe('dark');
  });

  it('closed, it mounts no page', () => {
    const r = asDevBuild(() => render(<PrimitiveGallery visible={false} onClose={jest.fn()} />));
    expect(hasId(r, 'primitive-gallery')).toBe(false);
  });
});

describe('PrimitiveGallery: the open buttons', () => {
  it('opens every Sheet variant x level x surface, and closes it', () => {
    const r = render(<PrimitiveGalleryContent />);
    for (const surface of ['theme', 'dark']) {
      for (const variant of ['bottom', 'center', 'fullscreen']) {
        for (const level of ['e3', 'e4']) {
          press(r, `gallery-sheet-${surface}-${variant}-${level}`);
          const s = r.root.find((n) => n.props.testID === 'gallery-sheet' && n.props.variant !== undefined);
          expect([s.props.variant, s.props.level, s.props.surface, s.props.visible]).toEqual([variant, level, surface, true]);
          act(() => s.props.onClose());
          expect(r.root.find((n) => n.props.testID === 'gallery-sheet' && n.props.variant !== undefined).props.visible).toBe(false);
        }
      }
    }
  });

  it('opens each MilestoneSheet tone and the AcquireSheet', () => {
    const r = render(<PrimitiveGalleryContent />);
    for (const id of ['celebrate', 'motes', 'solemn', 'decision']) {
      press(r, `gallery-milestone-${id}`);
      expect(sheetOpen(r, 'gallery-milestone')).toBe(true);
      advance(2000);
      if (id === 'decision') press(r, 'gallery-milestone-choice-maya');
      press(r, 'gallery-milestone-primary');
      expect(hasId(r, 'gallery-milestone')).toBe(false);
    }
    press(r, 'gallery-acquire');
    expect(sheetOpen(r, 'gallery-acquire-sheet')).toBe(true);
    advance(2000);
    expect(sheetOpen(r, 'gallery-acquire-sheet')).toBe(true);
    press(r, 'gallery-acquire-sheet-primary');
  });

  it('GlowMask toggles flip the room regions', () => {
    const r = render(<PrimitiveGalleryContent />);
    const parts = () =>
      (r.root.find((n) => n.props.testID === 'gallery-glowmask' && n.props.parts !== undefined).props.parts as {
        part: string;
        active: boolean;
      }[]).map((p) => `${p.part}:${p.active}`);
    expect(parts()).toEqual(['window:true', 'screen:true', 'lamp:false', 'candle:false']);
    press(r, 'gallery-room-lamp');
    press(r, 'gallery-room-window');
    expect(parts()).toEqual(['window:false', 'screen:true', 'lamp:true', 'candle:false']);
  });

  it('the cue panel has one button per cue-map row, and each fires its row', () => {
    const r = render(<PrimitiveGalleryContent />);
    const events = Object.keys(cues) as CueEvent[];
    events.forEach((event) => {
      jest.clearAllMocks();
      press(r, `gallery-cue-${event}`);
      const spec = cues[event];
      if (spec.sound) expect(mockPlaySound).toHaveBeenCalledWith(spec.sound);
      else expect(mockPlaySound).not.toHaveBeenCalled();
      if (spec.haptic) expect(mockHaptic[spec.haptic]).toHaveBeenCalledTimes(1);
      expect(byId(r, 'gallery-last-cue').props.children).toContain(event);
    });
  });

  it('the count replay button re-runs the NumberHero count', () => {
    const r = render(<PrimitiveGalleryContent />);
    const counting = () =>
      r.root.findAll((n) => n.props.countUp === true && typeof n.props.value === 'number').map((n) => n.props.value);
    expect(counting()).toEqual([1450, 1450]);
    press(r, 'gallery-count');
    expect(counting()).toEqual([2000, 2000]);
  });
});

describe('primitiveGalleryEnabled (the same gate as DEV_TOOLS_ENABLED)', () => {
  it('on in a dev build; off in a release build unless the flag is exactly "true"', () => {
    expect(primitiveGalleryEnabled(true, undefined)).toBe(true);
    expect(primitiveGalleryEnabled(false, undefined)).toBe(false);
    expect(primitiveGalleryEnabled(false, 'false')).toBe(false);
    expect(primitiveGalleryEnabled(false, '1')).toBe(false);
    expect(primitiveGalleryEnabled(false, 'true')).toBe(true);
  });

  it('a release build (__DEV__ false, flag unset) renders nothing, even when asked to show', () => {
    const g = globalThis as { __DEV__?: boolean };
    const prevDev = g.__DEV__;
    const prevFlag = process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS;
    g.__DEV__ = false;
    delete process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS;
    try {
      const r = render(<PrimitiveGallery visible onClose={jest.fn()} />);
      expect(r.toJSON()).toBeNull();
    } finally {
      g.__DEV__ = prevDev;
      if (prevFlag === undefined) delete process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS;
      else process.env.EXPO_PUBLIC_ENABLE_DEVTOOLS = prevFlag;
    }
  });
});
