/**
 * The Apps launcher as a home screen, and the locked-app sheet on primitives
 * (immersive Stage 7 wave D, audit/S3.md §L1 + §L2).
 *
 *   - icons straight on the canvas (no card box), four columns, 60 pt
 *     squircles (radius 0.225 x size), a one-line name;
 *   - a locked icon is dimmed under a grey wash with a 14 pt padlock and no
 *     "Chapter N" pill, folded behind one plain row;
 *   - a header stage per host: the phone, or the laptop on the desk, whose
 *     screen turns on ONCE a session on the computer host and never on the
 *     phone host;
 *   - an app seen locked this session that opens "installs" (ring, then full
 *     colour, `levelUp` haptic with the sound off);
 *   - LockedAppSheet is a bottom Sheet with the icon hero on a quiet glow, the
 *     closest route on e2 with an accent.brand bar, and a secondary "Close".
 */
import React, { useEffect } from 'react';
import fs from 'fs';
import path from 'path';
import { Animated } from 'react-native';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import { LIFE_CHAPTERS } from '@/lib/progress/lifeChapters';
import { isFeatureUnlocked, unlockGuide } from '@/lib/progress/featureUnlocks';
import { responsivePadding } from '@/utils/scaling';
import { cue } from '@/utils/cue';
import { studioNightArt } from '@/components/stage/studioNightArt';
import HeroStage from '@/components/stage/HeroStage';
import Glow from '@/components/stage/Glow';
import Sheet from '@/components/ui/Sheet';
import MotionPressable from '@/components/ui/MotionPressable';
import Button from '@/components/ui/Button';
import DepthCard from '@/components/ui/DepthCard';
import ProgressBar from '@/components/ui/ProgressBar';
import AppLauncher, { launcherLabel, lockedFoldText } from '@/components/launcher/AppLauncher';
import LockedAppSheet, { HERO_ICON, lockedAppHue, routeDestination } from '@/components/launcher/LockedAppSheet';
import { ICON_RADIUS_RATIO, ICON_SIZE, INSTALL_SEGMENTS, LOCK_GLYPH } from '@/components/launcher/LauncherIcon';
import { APP_CATALOG, appsForHost } from '@/components/launcher/appCatalog';
import { hasLitComputerScreen, resetLauncherSession } from '@/components/launcher/launcherSession';

jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn(() => ({ duration: 0 })) };
});

// Record every `parts` list GlowMask is given, so the laptop screen's
// off -> on transition is visible (the RN Animated mock finishes instantly).
const maskHistory: { base: unknown; active: boolean[] }[] = [];
jest.mock('@/components/stage/GlowMask', () => {
  const ReactActual = jest.requireActual('react');
  function GlowMaskMock(props: { base: unknown; parts: { part: string; active: boolean }[] }) {
    maskHistory.push({ base: props.base, active: props.parts.map((p) => p.active) });
    return ReactActual.createElement('GlowMask', { parts: props.parts });
  }
  return { __esModule: true, default: GlowMaskMock };
});

const cueMock = cue as jest.MockedFunction<typeof cue>;
type Node = ReactTestInstance;

let setState: ((fn: (prev: GameState) => GameState) => void) | null = null;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  setState = set as unknown as typeof setState;
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function freshState(overrides: Partial<GameState> = {}): GameState {
  return createTestGameState({ completedChapters: [], weeksLived: 0, lifeStartWeek: 0, ...overrides });
}

/** Mounts its child only after Seed's state has landed, so the launcher never sees the provider's default state. */
function Later({ state, children }: { state: GameState; children: React.ReactNode }) {
  const want = JSON.stringify(state.completedChapters ?? []);
  const landed = useGameSelector((s) => JSON.stringify(s.completedChapters ?? []) === want);
  // Latch: a later state change must not unmount the launcher.
  const seen = React.useRef(false);
  if (landed) seen.current = true;
  return seen.current ? <>{children}</> : null;
}

function mount(host: 'phone' | 'computer', state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <Later state={state}>
        <AppLauncher host={host} />
      </Later>
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, json: () => JSON.stringify(r.renderer.toJSON()), unmount: r.unmount };
}

const hostByTestID = (root: Node, id: string) => root.findAll((n) => n.props.testID === id);
type FlatStyle = Record<string, unknown>;
function flat(style: unknown): FlatStyle {
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, x) => ({ ...acc, ...flat(x) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
}
const press = (node: Node) => act(() => { node.props.onPress(); });
const tiles = (root: Node) =>
  root.findAllByType(MotionPressable).filter((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('launcher-tile-'));

beforeEach(() => {
  resetLauncherSession();
  maskHistory.length = 0;
  cueMock.mockClear();
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('L1 the grid is a home screen', () => {
  // Acceptance §4: "Political Office" cut to "Political Of…" under its icon.
  it('every tile label fits a quarter-width tile; the full name stays in the a11y label', () => {
    expect(launcherLabel('political', 'Political Office')).toBe('Politics');
    expect(launcherLabel('bank', 'Bank')).toBe('Bank');
    for (const app of APP_CATALOG) {
      expect(launcherLabel(app.id, app.name).length).toBeLessThanOrEqual(11);
    }
  });

  it('draws no card box behind an icon', () => {
    const { root, unmount } = mount('phone', freshState());
    const all = tiles(root);
    expect(all.length).toBeGreaterThan(0);
    for (const tile of all) {
      const s = flat(tile.props.style);
      expect(s.backgroundColor).toBeUndefined();
      expect(s.borderWidth).toBeUndefined();
      expect(s.shadowColor).toBeUndefined();
      expect(s.elevation).toBeUndefined();
    }
    const src = fs.readFileSync(path.join(process.cwd(), 'components/launcher/AppLauncher.tsx'), 'utf8');
    expect(src).not.toMatch(/appCardInner|appCard:/);
    unmount();
  });

  it('lays the icons out in four columns', () => {
    const { root, unmount } = mount('phone', freshState());
    const width = (390 - responsivePadding.horizontal * 2) / 4;
    for (const tile of tiles(root)) expect(flat(tile.props.style).width).toBeCloseTo(width, 5);
    unmount();
  });

  it('draws 60 pt squircles (radius 0.225 x size) with a one-line name', () => {
    const { root, unmount } = mount('phone', freshState());
    const mail = hostByTestID(root, 'launcher-icon-mail')[0];
    expect(mail).toBeDefined();
    expect(flat(mail.props.style).width).toBe(ICON_SIZE);
    // An app with no icon art draws its brand-tinted fallback at the same footprint.
    for (const fallback of root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('app-icon-fallback-'))) {
      expect(flat(fallback.props.style).borderRadius).toBeCloseTo(ICON_SIZE * ICON_RADIUS_RATIO, 5);
    }
    const art = root.findAll((n) => typeof n.props.testID === 'string' && n.props.testID.startsWith('launcher-icon-image-'));
    expect(art.length).toBeGreaterThan(0);
    for (const img of art) {
      const s = flat(img.props.style);
      expect(s.width).toBe(ICON_SIZE);
      expect(s.borderRadius).toBeCloseTo(ICON_SIZE * ICON_RADIUS_RATIO, 5);
    }
    const names = root.findAll((n) => (n.type as unknown) === 'Text' && n.props.numberOfLines !== undefined && n.parent?.props?.testID?.startsWith?.('launcher-tile-'));
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) {
      expect(n.props.numberOfLines).toBe(1);
      expect(n.props.adjustsFontSizeToFit).toBeUndefined();
    }
    unmount();
  });

  it('drops the filler subtitle', () => {
    const { json, unmount } = mount('phone', freshState());
    expect(json()).not.toContain('Your digital world, one tap away');
    unmount();
  });
});

describe('L1 locked apps', () => {
  const state = freshState();
  const lockedPhone = appsForHost('phone').filter((a) => !isFeatureUnlocked(state, `app:${a.id}`));

  it('fold into one plain row that says how many unlock as you play', () => {
    expect(lockedPhone.length).toBeGreaterThan(1);
    const { root, json, unmount } = mount('phone', state);
    expect(json()).toContain(`${lockedPhone.length} more apps unlock as you play`);
    const fold = hostByTestID(root, 'launcher-fold-phone').find((n) => typeof n.props.onPress === 'function')!;
    const s = flat(fold.props.style);
    expect(s.backgroundColor).toBeUndefined();
    expect(s.borderWidth).toBeUndefined();
    // Folded until tapped.
    expect(hostByTestID(root, `launcher-icon-${lockedPhone[0].id}`)).toHaveLength(0);
    press(fold);
    expect(hostByTestID(root, `launcher-icon-${lockedPhone[0].id}`).length).toBeGreaterThan(0);
    unmount();
  });

  it('the phone preview of computer apps says they come with a computer', () => {
    const { json, unmount } = mount('phone', state);
    const pcOnly = APP_CATALOG.filter((a) => !a.onPhone).length;
    expect(json()).toContain(lockedFoldText(pcOnly, true));
    expect(json()).not.toContain('Needs PC');
    unmount();
  });

  it('a locked icon is dimmed with a 14 pt padlock and carries no pill', () => {
    const { root, json, unmount } = mount('phone', state);
    press(hostByTestID(root, 'launcher-fold-phone').find((n) => typeof n.props.onPress === 'function')!);
    const id = lockedPhone[0].id;
    expect(hostByTestID(root, `launcher-icon-dim-${id}`).length).toBeGreaterThan(0);
    const lock = hostByTestID(root, `launcher-lock-${id}`)[0];
    expect(lock).toBeDefined();
    const glyph = lock.findAll((n) => n.props.size === LOCK_GLYPH);
    expect(glyph.length).toBeGreaterThan(0);
    // The old pill said "Chapter N" on every locked tile.
    expect(json()).not.toMatch(/"Chapter \d"/);
    // An open app is not dimmed.
    expect(hostByTestID(root, 'launcher-icon-dim-mail')).toHaveLength(0);
    unmount();
  });

  it('a tap on a locked icon still opens the locked-app sheet', () => {
    const { root, unmount } = mount('phone', state);
    press(hostByTestID(root, 'launcher-fold-phone').find((n) => typeof n.props.onPress === 'function')!);
    const tile = tiles(root).find((t) => t.props.testID === `launcher-tile-${lockedPhone[0].id}`)!;
    press(tile);
    expect(root.findAllByType(LockedAppSheet)[0].props.app?.name).toBeTruthy();
    unmount();
  });
});

describe('L1 header stage', () => {
  it('the phone host stands the phone, its screen lit, and never touches the laptop moment', () => {
    const { root, unmount } = mount('phone', freshState());
    const stage = root.findAllByType(HeroStage)[0];
    expect(stage.props.source).toBe(studioNightArt.phone.base);
    expect(stage.props.masks[0]).toEqual(expect.objectContaining({ part: 'screen', active: true }));
    expect(hasLitComputerScreen()).toBe(false);
    unmount();
  });

  it('the computer host lights the laptop screen once per session', () => {
    const first = mount('computer', freshState());
    const stage = first.root.findAllByType(HeroStage)[0];
    expect(stage.props.source).toBe(studioNightArt.desk.base);
    const desk = maskHistory.filter((m) => m.base === studioNightArt.desk.base).map((m) => m.active[0]);
    // Mounted dark, then turned on (GlowMask's reveal is the 400 ms turn-on).
    expect(desk[0]).toBe(false);
    expect(desk[desk.length - 1]).toBe(true);
    expect(hasLitComputerScreen()).toBe(true);
    first.unmount();

    maskHistory.length = 0;
    const second = mount('computer', freshState());
    const again = maskHistory.filter((m) => m.base === studioNightArt.desk.base).map((m) => m.active[0]);
    expect(again.length).toBeGreaterThan(0);
    expect(again.every(Boolean)).toBe(true);
    second.unmount();
  });
});

describe('L1 the install moment', () => {
  const chapter1 = LIFE_CHAPTERS[0].id;

  it('an app seen locked this session installs once when it opens', () => {
    const { root, unmount } = mount('phone', freshState());
    expect(isFeatureUnlocked(freshState(), 'app:contacts')).toBe(false);
    // Hold the moment mid-way to see the ring (the mock finishes instantly).
    const seq = Animated.sequence as unknown as jest.Mock;
    const realSeq = seq.getMockImplementation();
    seq.mockImplementation(() => ({ start: jest.fn(), stop: jest.fn(), reset: jest.fn() }));
    act(() => { setState!((prev) => ({ ...prev, completedChapters: [chapter1] })); });
    act(() => {});
    const ring = hostByTestID(root, 'launcher-install-ring-contacts');
    expect(ring.length).toBeGreaterThan(0);
    expect(ring[0].findAll((n) => typeof n.props.style !== 'undefined' && n.props.children === undefined).length).toBeGreaterThanOrEqual(INSTALL_SEGMENTS);
    expect(hostByTestID(root, 'launcher-icon-dim-contacts').length).toBeGreaterThan(0);
    expect(cueMock).not.toHaveBeenCalledWith('levelUp', expect.anything());
    seq.mockImplementation(realSeq);
    unmount();
  });

  it('lands in full colour with the success haptic and the sound off', () => {
    const { root, unmount } = mount('phone', freshState());
    act(() => { setState!((prev) => ({ ...prev, completedChapters: [chapter1] })); });
    act(() => {});
    expect(cueMock).toHaveBeenCalledWith('levelUp', expect.objectContaining({ soundEnabled: false, key: 'install-contacts' }));
    expect(hostByTestID(root, 'launcher-install-ring-contacts')).toHaveLength(0);
    expect(hostByTestID(root, 'launcher-icon-dim-contacts')).toHaveLength(0);
    unmount();
  });

  it('an app never seen locked this session opens without a ring', () => {
    const { root, unmount } = mount('phone', freshState({ completedChapters: [chapter1] }));
    expect(hostByTestID(root, 'launcher-install-ring-contacts')).toHaveLength(0);
    expect(cueMock).not.toHaveBeenCalledWith('levelUp', expect.anything());
    unmount();
  });
});

describe('L2 LockedAppSheet on primitives', () => {
  const guide = unlockGuide(freshState(), 'app:bitcoin')!;

  function renderSheet(onShowRoute = jest.fn()) {
    const r = renderWithProviders(
      <LockedAppSheet
        app={{ name: 'Crypto', guide, hue: lockedAppHue('bitcoin') }}
        onClose={() => undefined}
        onShowRoute={onShowRoute}
      />,
    );
    act(() => {});
    return { root: r.renderer.root, toJSON: () => r.renderer.toJSON(), unmount: r.unmount };
  }

  it('is a bottom Sheet with a plain icon hero (no glow)', () => {
    const tree = renderSheet();
    const sheet = tree.root.findByType(Sheet);
    expect(sheet.props.variant).toBe('bottom');
    expect(sheet.props.hero).toBeTruthy();
    expect(tree.root.findAllByType(Glow).find((g) => g.props.testID === 'locked-app-hero-glow')).toBeUndefined();
    expect(HERO_ICON).toBeGreaterThan(0);
    tree.unmount();
  });

  it('puts the closest route on e2 with an accent.brand bar, the rest muted on e1', () => {
    const tree = renderSheet();
    const cards = tree.root.findAllByType(DepthCard);
    expect(cards).toHaveLength(guide.routes.length);
    const closest = cards.filter((c) => c.props.testID === 'locked-route-closest');
    expect(closest).toHaveLength(1);
    expect(closest[0].props.level).toBe('e2');
    expect(closest[0].findByType(ProgressBar).props.color).toBe(accent.brand);
    for (const other of cards.filter((c) => c !== closest[0])) {
      expect(other.props.level).toBe('e1');
      expect(other.findByType(ProgressBar).props.color).not.toBe(accent.brand);
    }
    expect(JSON.stringify(tree.toJSON())).toContain('Closest');
    tree.unmount();
  });

  it('"Close" is a secondary Button; "Show me" is plain, on the closest route only, and goes to its place', () => {
    const onShowRoute = jest.fn();
    const tree = renderSheet(onShowRoute);
    const buttons = tree.root.findAllByType(Button);
    const gotIt = buttons.find((b) => b.props.label === 'Close')!;
    expect(gotIt.props.emphasis).toBe('secondary');
    const showMe = buttons.filter((b) => b.props.label === 'Show me');
    let best = 0;
    guide.routes.forEach((r, i) => { if (r.progress > guide.routes[best].progress) best = i; });
    if (routeDestination(best)) {
      expect(showMe).toHaveLength(1);
      expect(showMe[0].props.emphasis).toBe('plain');
      act(() => { showMe[0].props.onPress(); });
      expect(onShowRoute).toHaveBeenCalledWith(routeDestination(best));
    } else {
      expect(showMe).toHaveLength(0);
    }
    tree.unmount();
  });

  it('routes map to places that exist: chapter -> Home, net worth -> Work, weeks -> none', () => {
    expect(routeDestination(0)).toBe('/(tabs)/home');
    expect(routeDestination(1)).toBe('/(tabs)/work');
    expect(routeDestination(2)).toBeNull();
    for (const p of ['app/(tabs)/home.tsx', 'app/(tabs)/work.tsx']) {
      expect(fs.existsSync(path.join(process.cwd(), p))).toBe(true);
    }
  });

  it('a branded app pools on its brand tint or the one accent', () => {
    expect(lockedAppHue('mail', '#1A73E8')).toBe('#1A73E8');
    expect(lockedAppHue('onion')).toBe(accent.brand);
    expect(lockedAppHue('realestate')).toBe(appStageHue('realestate'));
  });
});
