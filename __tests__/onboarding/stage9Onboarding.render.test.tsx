/**
 * Immersive Stage 9, onboarding (S1 O1, O3, O5, O7, O8): the behaviour the
 * redesign added, pinned on what the screens render.
 *
 *   O1  the main menu's stage: the starter room, window lit ~400 ms after the
 *       stage lands (instantly under Reduce Motion), one primary, a row of
 *       plain doors, the quiet news button
 *   O3  a save slot is a place: thumb / unlit room, no "Empty" pill, DepthCard
 *       selected, delete / restore handlers untouched
 *   O5  the portrait stage: avatar at PORTRAIT_SIZE, the age scrubber
 *       re-renders the face and never changes the starting age
 *   O7  the Intro's one stage across three chapters, no retired portraits,
 *       the small logo
 *   O8  the CTA sits on a bar surface (opaque under Reduce Transparency)
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { useRouter } from 'expo-router';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import MenuStage, { WINDOW_LIGHT_DELAY_MS, menuStageScene } from '@/components/onboarding/MenuStage';
import IntroStage, { introStageState, INTRO_FAMILY } from '@/components/onboarding/IntroStage';
import SaveSlotCard, { EMPTY_ROOM_OPACITY, slotCardModel, type SlotCardData } from '@/components/onboarding/SaveSlotCard';
import PortraitStage, { AGE_TICKS, PORTRAIT_SIZE, agePreviewLine } from '@/components/onboarding/PortraitStage';
import OnboardingFooterBar, { footerBarFill } from '@/components/onboarding/OnboardingFooterBar';
import GlowMask from '@/components/stage/GlowMask';
import { accent, glass, glassOpaque } from '@/lib/config/theme';
import { duration } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';
import MainMenu from '@/app/(onboarding)/MainMenu';
import Intro from '@/app/(onboarding)/Intro';
import Customize from '@/app/(onboarding)/Customize';

const ROOT = path.join(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  if (typeof style === 'function') return flat(style({ pressed: false }));
  return style && typeof style === 'object' ? (style as Style) : {};
};

/** The `active` flag of one GlowMask part, by part name. */
function partActive(mask: ReactTestInstance, part: string): boolean | undefined {
  const parts = mask.props.parts as { part: string; active: boolean }[];
  return parts.find((p) => p.part === part)?.active;
}

function byTestID(root: ReactTestInstance, id: string): ReactTestInstance {
  // The host element: composite wrappers (Button, the menu's door) carry the
  // same testID and onPress, but only the host carries the resolved style.
  const hits = root.findAll(
    (n) => typeof n.type === 'string' && n.props?.testID === id && typeof n.props?.onPress === 'function',
  );
  if (hits.length === 0) throw new Error(`no pressable with testID ${id}`);
  return hits[0];
}

// ---------------------------------------------------------------------------
// O1 - the main menu
// ---------------------------------------------------------------------------

describe('O1: the menu stage lights its window after it lands', () => {
  afterEach(() => jest.useRealTimers());

  it('lands dark, then lights the window WINDOW_LIGHT_DELAY_MS later (~400 ms)', () => {
    jest.useFakeTimers();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<MenuStage reduced={false} />);
    });
    const mask = () => tree.root.findByType(GlowMask);
    expect(WINDOW_LIGHT_DELAY_MS).toBe(duration.reveal);
    expect(mask().props.testID).toBe('menu-stage-room-mask');
    expect(partActive(mask(), 'window')).toBe(false);
    act(() => {
      jest.advanceTimersByTime(WINDOW_LIGHT_DELAY_MS - 1);
    });
    expect(partActive(mask(), 'window')).toBe(false);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(partActive(mask(), 'window')).toBe(true);
    act(() => tree.unmount());
  });

  it('Reduce Motion: the end state from the first frame', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<MenuStage reduced />);
    });
    expect(partActive(tree.root.findByType(GlowMask), 'window')).toBe(true);
    act(() => tree.unmount());
  });

  it('shows the room for every save: the slot summary has no housing field', () => {
    expect(menuStageScene(null)).toBe('room');
    expect(menuStageScene({ name: 'A', age: 30, money: 5, weeksLived: 600, updatedAt: 1 })).toBe('room');
  });
});

describe('O1: the menu is one primary and a row of plain doors', () => {
  const push = jest.fn();
  beforeEach(() => {
    push.mockReset();
    (useRouter as jest.Mock).mockReturnValue({ push, replace: jest.fn(), back: jest.fn(), canGoBack: () => true });
  });
  afterEach(() => {
    // Back to the jest.setup default (a fresh router per call), so the other
    // screens in this file still get a router.
    (useRouter as jest.Mock).mockImplementation(() => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      canGoBack: jest.fn(() => true),
    }));
  });

  it('renders the stage, Play as the one primary, and plain doors with no icon tiles', () => {
    const { renderer, unmount } = renderWithProviders(<MainMenu />);
    const root = renderer.root;
    expect(root.findAll((n) => n.props?.testID === 'menu-stage').length).toBeGreaterThan(0);
    // No save in the test store: Play, not Continue.
    expect(byTestID(root, 'menu-play')).toBeTruthy();
    expect(root.findAll((n) => n.props?.testID === 'menu-continue')).toHaveLength(0);
    // Exactly one filled (primary) button on the screen.
    const primaries = root.findAll(
      (n) =>
        typeof n.props?.onPress === 'function' &&
        typeof n.props?.style === 'function' &&
        flat(n.props.style).backgroundColor === accent.fill,
    );
    expect(primaries).toHaveLength(1);
    for (const id of ['menu-custom-life', 'menu-save-slots', 'menu-settings']) {
      expect(flat(byTestID(root, id).props.style).backgroundColor).toBe('transparent');
    }
    unmount();
  });

  it('keeps every door wired: Save Slots still pushes its route', () => {
    const { renderer, unmount } = renderWithProviders(<MainMenu />);
    act(() => {
      byTestID(renderer.root, 'menu-save-slots').props.onPress();
    });
    expect(push).toHaveBeenCalledWith('/(onboarding)/SaveSlots');
    unmount();
  });

  it('keeps the news button reachable, labelled and quiet (no filled disc)', () => {
    const { renderer, unmount } = renderWithProviders(<MainMenu />);
    const news = byTestID(renderer.root, 'menu-whats-new');
    expect(news.props.accessibilityLabel).toBe("What's New");
    expect(flat(news.props.style).backgroundColor).toBeUndefined();
    unmount();
  });

  it('drops the line drawing and the icon-tile cards from the source', () => {
    const src = read('app/(onboarding)/MainMenu.tsx');
    expect(src).not.toMatch(/<LifeLine/);
    expect(src).not.toMatch(/ChevronRight|primaryIconChip|secondaryIconChip|TertiaryTile/);
  });
});

// ---------------------------------------------------------------------------
// O3 - save slots
// ---------------------------------------------------------------------------

const filled: SlotCardData = {
  id: 1,
  hasData: true,
  userProfile: { firstName: 'Alex Doe' },
  stats: { money: 12500 },
  date: { age: 31 },
  weeksLived: 700,
  lifeStartWeek: 676,
};
const empty: SlotCardData = { id: 2, hasData: false };
const broken: SlotCardData = { id: 3, hasData: false, error: true };

function renderCard(slot: SlotCardData, selected = false, handlers: Partial<Record<string, jest.Mock>> = {}) {
  let tree!: TestRenderer.ReactTestRenderer;
  const h = {
    onSelect: jest.fn(),
    onRestore: jest.fn(),
    onRestoreCloud: jest.fn(),
    onDelete: jest.fn(),
    ...handlers,
  };
  act(() => {
    tree = TestRenderer.create(<SaveSlotCard slot={slot} selected={selected} busy={false} {...h} />);
  });
  return { tree, ...h };
}

describe('O3: a save slot is a place', () => {
  it('a filled slot: the room thumb, name, age and played weeks, cash as a number token', () => {
    const model = slotCardModel(filled, false);
    expect(model).toEqual(
      expect.objectContaining({ kind: 'filled', title: 'Alex Doe', line: 'Age 31 · Week 24', cash: 12500, status: null }),
    );
    const { tree } = renderCard(filled);
    expect(tree.root.findAll((n) => n.props?.testID === 'slot-thumb').length).toBeGreaterThan(0);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain(formatMoney(12500));
    expect(json).not.toContain('Playable');
    act(() => tree.unmount());
  });

  it('an empty slot: the unlit room at 40% (no bare plinth), "New life", and no "Empty" pill', () => {
    expect(EMPTY_ROOM_OPACITY).toBe(0.4);
    const { tree } = renderCard(empty);
    expect(tree.root.findAll((n) => n.props?.testID === 'slot-plinth')).toHaveLength(0);
    const room = tree.root
      .findAll((n) => n.props?.testID === 'slot-empty-thumb')[0]
      .findAll((n) => String(n.type) === 'Image');
    expect(room).toHaveLength(1);
    expect(flat(room[0].props.style).opacity).toBe(0.4);
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('New life');
    expect(json).not.toContain('"Empty"');
    act(() => tree.unmount());
  });

  it('an unreadable slot reads as recovery, never as empty', () => {
    const model = slotCardModel(broken, false);
    expect(model.kind).toBe('recovery');
    expect(model.title).toBe('Recovery Needed');
    expect(model.accessibilityLabel).toBe('Save slot 3, needs recovery');
  });

  it('an ended life says so; the label keeps its old words', () => {
    expect(slotCardModel({ ...filled, isDead: true }, true)).toEqual(
      expect.objectContaining({ status: 'Died at 31', accessibilityLabel: 'Save slot 1, Alex Doe, selected' }),
    );
  });

  it('selected is the DepthCard selected state', () => {
    const { tree } = renderCard(filled, true);
    const card = tree.root.findAll((n) => n.props?.testID === 'save-slot-1' && typeof n.props?.style === 'function')[0];
    expect(flat(card.props.style).borderColor).toBe(accent.tintBorder);
    expect(card.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    act(() => tree.unmount());
  });

  it('routes select / restore / delete to the screen handlers unchanged', () => {
    const { tree, onSelect, onRestore, onDelete } = renderCard(filled);
    const press = (label: string) =>
      act(() => {
        tree.root.findAll((n) => n.props?.accessibilityLabel === label && typeof n.props?.onPress === 'function')[0].props.onPress();
      });
    press('Save slot 1, Alex Doe');
    press('Restore slot 1 from an earlier point');
    press('Delete slot 1');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onRestore).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it('SaveSlots renders through the card and keeps its delete and load logic in the screen', () => {
    const src = read('app/(onboarding)/SaveSlots.tsx');
    expect(src).toMatch(/<SaveSlotCard/);
    expect(src).toMatch(/onDelete=\{\(\) => setShowDeleteConfirm\(slot\.id\)\}/);
    expect(src).toMatch(/onRestore=\{\(\) => setRestoreSlot\(slot\.id\)\}/);
    expect(src).toMatch(/deleteSlot\(showDeleteConfirm\)/);
    expect(src).not.toMatch(/statusChip/);
  });
});

// ---------------------------------------------------------------------------
// O5 - the portrait stage
// ---------------------------------------------------------------------------

describe('O5: the portrait stage and its age scrubber', () => {
  it('says the preview never changes the starting age', () => {
    expect(AGE_TICKS).toEqual([18, 30, 45, 65, 80]);
    expect(agePreviewLine(null, 22)).toBe('You start at 22.');
    expect(agePreviewLine(65, 22)).toBe('Preview at 65. You start at 22.');
  });

  it('PortraitStage: tapping the active tick returns to the starting age', () => {
    const onPreviewAge = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <PortraitStage
          avatar={null}
          name="Alex Doe"
          onShuffleName={jest.fn()}
          onRandomize={jest.fn()}
          previewAge={45}
          startAge={22}
          onPreviewAge={onPreviewAge}
        />,
      );
    });
    act(() => byTestID(tree.root, 'age-tick-45').props.onPress());
    act(() => byTestID(tree.root, 'age-tick-80').props.onPress());
    expect(onPreviewAge.mock.calls).toEqual([[null], [80]]);
    // No plinth under the avatar: with no avatar passed, no image at all.
    expect(tree.root.findAll((n) => String(n.type) === 'Image')).toHaveLength(0);
    act(() => tree.unmount());
  });

  it('Customize: the hero is PORTRAIT_SIZE and re-renders at the scrubbed age', () => {
    const { renderer, unmount } = renderWithProviders(<Customize />);
    const hero = () =>
      // CharacterAvatar is React.memo'd, so match its props rather than its type.
      renderer.root.findAll(
        (n) => n.props?.size === PORTRAIT_SIZE && n.props?.alive === true && 'source' in (n.props ?? {}),
      )[0];
    const startAge = hero().props.age as number;
    act(() => byTestID(renderer.root, 'age-tick-65').props.onPress());
    expect(hero().props.age).toBe(65);
    expect(JSON.stringify(renderer.toJSON())).toContain(`Preview at 65. You start at ${startAge}.`);
    act(() => byTestID(renderer.root, 'age-tick-65').props.onPress());
    expect(hero().props.age).toBe(startAge);
    unmount();
  });

  it('Customize: Randomize is a labelled icon button on the stage, sex and sexuality are segmented', () => {
    const { renderer, unmount } = renderWithProviders(<Customize />);
    expect(byTestID(renderer.root, 'portrait-randomize').props.accessibilityLabel).toBe('Randomize appearance');
    expect(byTestID(renderer.root, 'portrait-shuffle-name').props.accessibilityLabel).toBe('Shuffle name');
    const tabs = renderer.root.findAll((n) => n.props?.accessibilityRole === 'tab' && typeof n.props?.onPress === 'function');
    const labels = tabs.map((t) => t.props.accessibilityLabel);
    expect(labels).toEqual(expect.arrayContaining(['Portraits', 'Custom', 'Male', 'Female', 'Straight', 'Gay', 'Bisexual']));
    expect(read('app/(onboarding)/Customize.tsx')).not.toMatch(/creator\.aging|Preview aging/);
    unmount();
  });
});

// ---------------------------------------------------------------------------
// O7 - the Intro
// ---------------------------------------------------------------------------

describe('O7: one Intro stage across three chapters', () => {
  it('the beats: room dark, room with the screen lit, home with the window lit and two people', () => {
    expect(introStageState(0)).toEqual({ scene: 'room', windowLit: false, screenLit: false, lampLit: false, family: false });
    // OSM-23: two lights change in ch2, so it reads as a new page.
    expect(introStageState(1)).toEqual({ scene: 'room', windowLit: false, screenLit: true, lampLit: true, family: false });
    expect(introStageState(2)).toEqual({ scene: 'home', windowLit: true, screenLit: false, lampLit: false, family: true });
  });

  it('renders each beat on the masks, and the pair standing in front in chapter 3', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    const masks = () => tree.root.findAllByType(GlowMask);
    // Every image is one jest file mock, so the scenes are told apart by testID.
    const room = () => masks().find((m) => m.props.testID === 'intro-stage-room-mask')!;
    const home = () => masks().find((m) => m.props.testID === 'intro-stage-home-mask')!;
    act(() => {
      tree = TestRenderer.create(<IntroStage chapter={0} />);
    });
    expect([partActive(room(), 'window'), partActive(room(), 'screen')]).toEqual([false, false]);
    act(() => tree.update(<IntroStage chapter={1} />));
    expect(partActive(room(), 'screen')).toBe(true);
    const people = () => tree.root.findAll((n) => typeof n.type === 'string' && /^intro-family-/.test(n.props?.testID ?? ''));
    expect(people()).toHaveLength(0);
    act(() => tree.update(<IntroStage chapter={2} />));
    expect(partActive(home(), 'window')).toBe(true);
    expect(people().map((n) => n.props.testID)).toEqual(INTRO_FAMILY.map((p) => `intro-family-${p.seed}`));
    const family = tree.root.findAll((n) => n.props?.testID === 'intro-stage-family')[0];
    expect(family.findAll((n) => String(n.type) === 'Image').length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });

  it('the screen steps the stage forward with the chapter button', () => {
    const { renderer, unmount } = renderWithProviders(<Intro />);
    const stage = () => renderer.root.findByType(IntroStage);
    expect(stage().props.chapter).toBe(0);
    act(() => byTestID(renderer.root, 'onboarding-cta').props.onPress());
    expect(stage().props.chapter).toBe(1);
    unmount();
  });

  it('draws its art from the studio-night table (jest mocks every image as one object)', () => {
    const stage = read('components/onboarding/IntroStage.tsx');
    expect(stage).toMatch(/source=\{studioNightArt\.room\.base\}/);
    expect(stage).toMatch(/source=\{studioNightArt\.home\.base\}/);
    // People stand on their own shadow, never on a plinth (owner 2026-12-20).
    expect(stage).not.toMatch(/studioNightArt\.plinth/);
    expect(read('components/onboarding/MenuStage.tsx')).toMatch(/source=\{studioNightArt\.room\.base\}/);
    const card = read('components/onboarding/SaveSlotCard.tsx');
    expect(card).toMatch(/source=\{studioNightArt\.room\.base\}/);
    expect(card).not.toMatch(/studioNightArt\.plinth/);
    expect(read('components/onboarding/PortraitStage.tsx')).not.toMatch(/studioNightArt\.plinth/);
  });

  it('ships no retired portraits and no 1.5 MB icon in the header', () => {
    const src = read('app/(onboarding)/Intro.tsx');
    expect(src).not.toMatch(/portraits\//);
    expect(src).not.toMatch(/icon\.png/);
    expect(src).toMatch(/assets\/images\/brand\/logo-64\.webp/);
    // 64 pt at 3x, and small.
    const logo = path.join(ROOT, 'assets/images/brand/logo-64.webp');
    expect(fs.statSync(logo).size).toBeLessThan(20 * 1024);
  });
});

// ---------------------------------------------------------------------------
// O8 - the CTA bar
// ---------------------------------------------------------------------------

describe('O8: the onboarding CTA sits on a bar surface', () => {
  it('glass.bar normally, opaque under Reduce Transparency', () => {
    expect(footerBarFill(false)).toBe(glass.bar);
    expect(footerBarFill(true)).toBe(glassOpaque.bar);
  });

  it('pins full width to the bottom edge when floating, in flow otherwise', () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<OnboardingFooterBar>{null}</OnboardingFooterBar>);
    });
    const bar = () => flat(tree.root.findAll((n) => n.props?.testID === 'onboarding-footer-bar' && n.props?.style)[0].props.style);
    expect(bar()).toEqual(expect.objectContaining({ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: glass.bar }));
    act(() => tree.update(<OnboardingFooterBar floating={false}>{null}</OnboardingFooterBar>));
    expect(bar().position).toBeUndefined();
    act(() => tree.unmount());
  });

  it('every onboarding CTA host uses the bar', () => {
    expect(read('components/onboarding/OnboardingScreenShellV2.tsx')).toMatch(/<OnboardingFooterBar/);
    expect(read('app/(onboarding)/SaveSlots.tsx')).toMatch(/<OnboardingFooterBar>/);
    expect(read('app/(onboarding)/Intro.tsx')).toMatch(/<OnboardingFooterBar/);
  });
});
