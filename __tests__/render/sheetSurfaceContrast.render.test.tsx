/**
 * Stage 2 FIX3: every surface migrated onto `Sheet` is READABLE in both themes.
 *
 * In light mode the Sheet's `theme` panel is the near-white `elevationLight.e3`.
 * A surface whose content is hard-coded light-on-dark (it used to sit on its own
 * dark card) became white text on a white panel: Codex on #292 found the
 * must-answer WeeklyEventModal unreadable. Those surfaces pass
 * `surface="dark"`; content that follows the theme keeps `theme`.
 *
 * For each migrated surface, in light AND dark mode: mount it visible under a
 * game store carrying that `darkMode`, take the panel's resolved fill, and for
 * its primary title and body text compute the WCAG contrast of the text colour
 * against what it is actually painted on (the panel, with every translucent
 * ancestor fill between the text and the panel composited over it; a gradient
 * counts as each of its stops, worst case wins). Each must reach 4.5:1.
 */
import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Sheet from '@/components/ui/Sheet';
import BaseModal from '@/components/ui/BaseModal';
import { elevationLight, glassOpaque } from '@/lib/config/theme';
import { GameStoreContext, type GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState, type TestGameStateOverrides } from '../helpers/createTestGameState';
import { EDUCATION_PROGRAMS } from '@/lib/education/programs';

import ConfirmDialog from '@/components/ConfirmDialog';
import CureSuccessModal from '@/components/CureSuccessModal';
import LifeMomentModal from '@/components/LifeMomentModal';
import CommunityRewardPopup from '@/components/CommunityRewardPopup';
import HelpModal from '@/components/HelpModal';
import AchievementsModal from '@/components/AchievementsModal';
import WeeklyEventModal from '@/components/WeeklyEventModal';
import SicknessModal from '@/components/SicknessModal';
import HobbiesModal from '@/components/HobbiesModal';
import YouthPillModal from '@/components/YouthPillModal';
import FamilyTreeModal from '@/components/FamilyTreeModal';
import Journal from '@/components/Journal';
import LifeTimelineModal from '@/components/LifeTimelineModal';
import IdentityCard from '@/components/IdentityCard';
import PrestigeInfoModal from '@/components/PrestigeInfoModal';
import PrestigeHistoryModal from '@/components/PrestigeHistoryModal';
import SmartNotificationCenter from '@/components/SmartNotificationCenter';
import AddBillModal from '@/components/banking/AddBillModal';
import AmountInputModal from '@/components/banking/AmountInputModal';
import ApplyCardModal from '@/components/banking/ApplyCardModal';
import LoanQuoteModal from '@/components/banking/LoanQuoteModal';
import OpenAccountModal from '@/components/banking/OpenAccountModal';
import EnrollModal from '@/components/education/EnrollModal';
import EnactPolicyModal from '@/components/politics/EnactPolicyModal';
import LaunderModal from '@/components/darkweb/LaunderModal';
import StartJobModal from '@/components/darkweb/StartJobModal';
import DCAModal from '@/components/crypto/DCAModal';

let mockGameState: GameState;
const mockNoop = jest.fn();

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => true;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockGameState, setGameState: mockNoop, saveGame: mockNoop }),
  useGameState: () => ({ gameState: mockGameState, setGameState: mockNoop }),
  useGameActions: () => ({ resolveEvent: mockNoop, saveGame: mockNoop }),
}));
jest.mock('@/contexts/game', () => ({
  useGame: () => ({
    gameState: mockGameState,
    dismissCureSuccessModal: mockNoop,
    dismissSicknessModal: mockNoop,
  }),
  useItemActions: () => ({ performHealthActivity: mockNoop }),
}));
jest.mock('@/contexts/game/GameStateContext', () => ({
  useGameState: () => ({ gameState: mockGameState, setGameState: mockNoop }),
}));
jest.mock('@/contexts/game/GameActionsContext', () => ({
  useGameActions: () => ({ saveGame: mockNoop }),
}));
jest.mock('@/contexts/ToastContext', () => ({
  useToast: () => ({ showSuccess: jest.fn(), showInfo: jest.fn(), showError: jest.fn() }),
}));
jest.mock('@/utils/feedbackSystem', () => ({
  ...jest.requireActual('@/utils/feedbackSystem'),
  useFeedback: () => ({ buttonPress: jest.fn(), haptic: jest.fn() }),
}));
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

// ---------------------------------------------------------------------------
// WCAG helper
// ---------------------------------------------------------------------------

type RGBA = [number, number, number, number];

const NAMED: Record<string, RGBA> = {
  white: [255, 255, 255, 1],
  black: [0, 0, 0, 1],
  transparent: [0, 0, 0, 0],
};

/** Parses the colour forms this codebase writes: #rgb, #rrggbb, #rrggbbaa, rgb(), rgba(), names. */
function parseColor(input: string): RGBA {
  const c = input.trim().toLowerCase();
  if (NAMED[c]) return NAMED[c];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(c);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
  }
  const fn = /^rgba?\(([^)]+)\)$/.exec(c);
  if (fn) {
    const parts = fn[1].split(',').map((p) => parseFloat(p.trim()));
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  }
  throw new Error(`unparseable colour: ${input}`);
}

/** `top` painted over an opaque `bottom`. */
function over(top: RGBA, bottom: RGBA): RGBA {
  const a = top[3];
  return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1) as RGBA;
}

function luminance([r, g, b]: RGBA): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(fg: RGBA, bg: RGBA): number {
  const solidBg = bg[3] < 1 ? over(bg, [0, 0, 0, 1]) : bg;
  const solidFg = fg[3] < 1 ? over(fg, solidBg) : fg;
  const [hi, lo] = [luminance(solidFg), luminance(solidBg)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------------------
// Tree helpers
// ---------------------------------------------------------------------------

const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;

const flat = (style: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const walk = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') Object.assign(out, s);
  };
  walk(style);
  return out;
};

const ownText = (n: ReactTestInstance): string =>
  n.children.map((c) => (typeof c === 'string' ? c : '')).join('');

/** The visible Sheet's panel (the modal Animated.View) and its resolved fill. */
function panelOf(r: ReactTestRenderer) {
  const sheets = r.root.findAllByType(Sheet).filter((s) => s.props.visible);
  expect(sheets).toHaveLength(1);
  const panel = sheets[0].find((n) => isHost(n, 'Animated.View') && n.props.accessibilityViewIsModal === true);
  const fill = flat(panel.props.style).backgroundColor;
  if (typeof fill !== 'string') throw new Error('panel has no fill');
  return { sheet: sheets[0], panel, fill };
}

/** The first host Text inside `root` (in render order) whose own text contains `needle`. */
function textNode(root: ReactTestInstance, needle: string): ReactTestInstance {
  const hits = root.findAll((n) => isHost(n, 'Text') && ownText(n).includes(needle));
  if (hits.length === 0) throw new Error(`no text containing "${needle}"`);
  return hits[0];
}

/** A Text's colour: its own, else the nearest ancestor Text's (RN inherits), else black. */
function textColor(node: ReactTestInstance): RGBA {
  for (let n: ReactTestInstance | null = node; n; n = n.parent) {
    if (isHost(n, 'Text')) {
      const c = flat(n.props.style).color;
      if (typeof c === 'string') return parseColor(c);
    }
  }
  return NAMED.black;
}

/**
 * Every colour the text could be painted on: the panel fill with each fill
 * between the text and the panel composited over it, outermost first. A
 * gradient (a `colors` array prop) forks the candidates, one per stop.
 */
function backgroundsUnder(node: ReactTestInstance, panel: ReactTestInstance, panelFill: string): RGBA[] {
  const layers: string[][] = [];
  for (let n: ReactTestInstance | null = node.parent; n && n !== panel; n = n.parent) {
    if (typeof n.type === 'string') {
      const bg = flat(n.props.style).backgroundColor;
      if (typeof bg === 'string') layers.push([bg]);
    } else if (Array.isArray(n.props.colors) && n.props.colors.every((x: unknown) => typeof x === 'string')) {
      layers.push(n.props.colors as string[]);
    }
  }
  let out: RGBA[] = [parseColor(panelFill)];
  for (const layer of layers.reverse()) {
    out = out.flatMap((base) => layer.map((c) => over(parseColor(c), base)));
  }
  return out;
}

function worstContrast(r: ReactTestRenderer, needle: string): number {
  const { sheet, panel, fill } = panelOf(r);
  const node = textNode(sheet, needle);
  const fg = textColor(node);
  return Math.min(...backgroundsUnder(node, panel, fill).map((bg) => contrastRatio(fg, bg)));
}

// ---------------------------------------------------------------------------
// Mounting
// ---------------------------------------------------------------------------

function storeOf(state: GameState): GameStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
}

function mount(ui: React.ReactElement, dark: boolean, overrides: TestGameStateOverrides = {}): ReactTestRenderer {
  const state = createTestGameState({ week: 3, weeksLived: 20, ...overrides, settings: { darkMode: dark } });
  mockGameState = state;
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(
      <GameStoreContext.Provider value={storeOf(state)}>{ui}</GameStoreContext.Provider>,
    );
  });
  if (!r) throw new Error('render failed');
  return r;
}

const tap = (node: ReactTestInstance) =>
  act(() => {
    node.props.onPress();
  });

const formState = createTestGameState({ stats: { money: 60_000 }, educations: [], loans: [] });
const program = EDUCATION_PROGRAMS.find((p) => p.id === 'business_degree') ?? EDUCATION_PROGRAMS[0];
const accounts = formState.banking?.accounts ?? [];

interface Case {
  name: string;
  /** The panel the surface asked for: content hard-coded light-on-dark -> 'dark'. */
  surface: 'theme' | 'dark';
  /** Build and mount it, opened; returns the renderer. */
  open: (dark: boolean) => ReactTestRenderer;
  /** Its primary title and body text (substrings of one Text node each). */
  texts: [string, string];
}

const CASES: Case[] = [
  // ---- batch 1 -------------------------------------------------------------
  {
    name: 'ConfirmDialog',
    surface: 'theme',
    open: (d) => mount(<ConfirmDialog visible title="Sell the car?" message="You get $9,000." onConfirm={jest.fn()} onCancel={jest.fn()} />, d),
    texts: ['Sell the car?', 'You get $9,000.'],
  },
  {
    name: 'CureSuccessModal',
    surface: 'dark',
    open: (d) => mount(<CureSuccessModal />, d, { showCureSuccessModal: true, curedDiseases: ['Flu'] }),
    texts: ['Treatment successful', 'Your condition has been cured.'],
  },
  {
    name: 'LifeMomentModal',
    // Stage 5 (S1 N6): the same dark sheet as the weekly event, for its
    // dark-designed stage.
    surface: 'dark',
    open: (d) =>
      mount(<LifeMomentModal />, d, {
        stats: { money: 10_000 },
        lifeMoments: {
          lastMomentWeek: 0,
          momentsThisWeek: 0,
          totalMoments: 0,
          pendingMoment: {
            id: 'm1',
            situation: 'A stranger asks for directions.',
            category: 'social',
            createdAt: 0,
            choices: [{ id: 'help', text: 'Walk them there', quickEffect: [{ stat: 'happiness', amount: 2, label: '+2' }] }],
          },
        },
      }),
    texts: ['Life Moment', 'A stranger asks for directions.'],
  },
  {
    name: 'CommunityRewardPopup',
    surface: 'theme',
    open: (d) => mount(<CommunityRewardPopup visible rewardAmount={5000} onJoin={jest.fn()} onDismiss={jest.fn()} />, d),
    texts: ['Join our Discord', 'Hang out with other players'],
  },
  {
    name: 'HelpModal',
    surface: 'theme',
    open: (d) => mount(<HelpModal visible onClose={jest.fn()} />, d),
    texts: ['Help', 'How do I play DeepLife Simulator?'],
  },
  {
    name: 'AchievementsModal',
    surface: 'dark',
    open: (d) => mount(<AchievementsModal visible onClose={jest.fn()} />, d),
    texts: ['Achievements', 'claimed'],
  },
  {
    name: 'WeeklyEventModal',
    surface: 'dark',
    open: (d) =>
      mount(<WeeklyEventModal />, d, {
        pendingEvents: [
          {
            id: 'friend_advice',
            description: 'Your friend needs advice about a big life decision.',
            choices: [{ id: 'support', text: 'Support them', effects: { stats: { happiness: 5 } } }],
          },
        ],
      }),
    texts: ['Good News', 'Your friend needs advice about a big life decision.'],
  },
  {
    name: 'SicknessModal',
    surface: 'theme',
    open: (d) =>
      mount(<SicknessModal />, d, {
        showSicknessModal: true,
        diseases: [{ id: 'flu', name: 'Flu', severity: 'mild', effects: {}, curable: true }],
      }),
    texts: ['Health Status', 'Quick Treatment'],
  },
  {
    name: 'HobbiesModal',
    surface: 'theme',
    open: (d) => mount(<HobbiesModal visible onClose={jest.fn()} />, d),
    texts: ['Hobbies', 'Build endurance and stay in shape.'],
  },
  // ---- batch 2 -------------------------------------------------------------
  {
    name: 'YouthPillModal',
    // Stage 9: the Youth Pill is drawn light-on-dark (studio-night stage), so
    // it takes the dark panel in both themes.
    surface: 'dark',
    open: (d) => mount(<YouthPillModal visible onClose={jest.fn()} />, d),
    texts: ['Youth Pill', 'Using a Youth Pill will instantly reset'],
  },
  {
    name: 'FamilyTreeModal',
    surface: 'theme',
    open: (d) => mount(<FamilyTreeModal visible onClose={jest.fn()} />, d),
    texts: ['Family Tree', 'No family history yet.'],
  },
  {
    name: 'Journal entry sheet',
    surface: 'theme',
    open: (d) => {
      const r = mount(<Journal compact />, d, {
        journal: [{ id: 'j1', atWeek: 3, title: 'First job', details: 'Started at the diner.', tags: [] }],
      });
      const row = r.root
        .findAllByType(TouchableOpacity)
        .find((n) => n.findAllByType(Text).some((t) => t.children.includes('First job')));
      if (!row) throw new Error('journal row not rendered');
      tap(row);
      return r;
    },
    // The title sits on the category-coloured header (white on the accent,
    // in both themes); what reads on the PANEL is the body and its label.
    texts: ['Started at the diner.', 'Category'],
  },
  {
    name: 'LifeTimelineModal',
    surface: 'theme',
    open: (d) => mount(<LifeTimelineModal visible onClose={jest.fn()} />, d),
    texts: ['This Life', 'Nothing on the record yet'],
  },
  {
    name: 'IdentityCard info sheet',
    surface: 'theme',
    open: (d) => {
      const r = mount(<IdentityCard />, d, { educations: [], loans: [], realEstate: [] });
      const details = r.root.findByProps({ accessibilityLabel: 'Details' });
      if (!details.props.accessibilityState.expanded) tap(details);
      const cash = r.root
        .findAllByType(TouchableOpacity)
        .find((n) => n.findAllByType(Text).some((t) => t.children.some((c) => typeof c === 'string' && /cash flow/i.test(c))));
      if (!cash) throw new Error('cash-flow row not reachable');
      tap(cash);
      return r;
    },
    texts: ['Cash Flow', 'Job Income'],
  },
  {
    name: 'PrestigeInfoModal',
    surface: 'theme',
    open: (d) => mount(<PrestigeInfoModal visible onClose={jest.fn()} />, d),
    texts: ['Prestige Bonuses', 'Total Bonuses'],
  },
  {
    name: 'PrestigeHistoryModal',
    surface: 'theme',
    open: (d) => mount(<PrestigeHistoryModal visible onClose={jest.fn()} />, d),
    texts: ['Prestige History', 'No prestige history yet'],
  },
  {
    name: 'SmartNotificationCenter',
    surface: 'theme',
    open: (d) => mount(<SmartNotificationCenter visible onClose={jest.fn()} />, d),
    texts: ['Smart Notifications', 'Perfect Week!'],
  },
  // ---- batch 3 (prop-driven forms: they take `darkMode` from their parent) --
  {
    name: 'AddBillModal',
    surface: 'theme',
    open: (d) => mount(<AddBillModal visible accounts={accounts} currentWeek={10} darkMode={d} onAdd={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Add Bill', 'Creates a separate recurring expense.'],
  },
  {
    name: 'AmountInputModal',
    surface: 'theme',
    open: (d) => mount(<AmountInputModal visible title="Deposit" darkMode={d} onConfirm={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Deposit', '$'],
  },
  {
    name: 'ApplyCardModal',
    surface: 'theme',
    open: (d) => mount(<ApplyCardModal visible creditScore={720} darkMode={d} onApply={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Apply for a Credit Card', 'Your credit score'],
  },
  {
    name: 'LoanQuoteModal',
    surface: 'theme',
    open: (d) => mount(<LoanQuoteModal visible gameState={formState} weeklyIncome={1000} darkMode={d} onAccept={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Apply for a Loan', 'Term'],
  },
  {
    name: 'OpenAccountModal',
    surface: 'theme',
    open: (d) => mount(<OpenAccountModal visible availableCash={5000} darkMode={d} currentWeek={10} onOpen={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Open Account', 'Savings'],
  },
  {
    name: 'EnrollModal',
    surface: 'theme',
    open: (d) => mount(<EnrollModal visible template={program} gameState={formState} darkMode={d} onConfirm={jest.fn()} onClose={jest.fn()} />, d),
    texts: [program.name, 'Business, banking, teaching and nursing.'],
  },
  {
    name: 'EnactPolicyModal',
    surface: 'theme',
    open: (d) => mount(<EnactPolicyModal visible darkMode={d} careerLevel={3} enactedIds={[]} cash={50_000} onEnact={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Enact a policy', 'Office level'],
  },
  {
    name: 'LaunderModal',
    surface: 'theme',
    open: (d) => mount(<LaunderModal visible dirtyBtc={1} launderingSkillLevel={1} darkMode={d} onSubmit={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Launder Dirty BTC', 'Dirty wallet'],
  },
  {
    name: 'StartJobModal',
    surface: 'theme',
    open: (d) => mount(<StartJobModal visible darkWeb={formState.darkWeb!} weeksLived={100} darkMode={d} onStart={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Start a Job', 'Ghost Data Entry'],
  },
  {
    name: 'DCAModal',
    surface: 'theme',
    open: (d) => mount(<DCAModal visible cryptos={formState.cryptos} accounts={accounts} cashAvailable={2000} darkMode={d} onSubmit={jest.fn()} onClose={jest.fn()} />, d),
    texts: ['Recurring buy', 'Invest a fixed cash amount'],
  },
];

const AA = 4.5;

describe.each(CASES)('$name reads in both themes (surface="$surface")', ({ surface, open, texts }) => {
  it.each([false, true])('darkMode=%s: title and body reach 4.5:1 on what they are painted on', (dark) => {
    const r = open(dark);
    // Readability first (reported as a list so a failure names the text and
    // its ratio), then the panel the surface chose.
    const below = texts
      .map((needle) => ({ needle, ratio: Number(worstContrast(r, needle).toFixed(2)) }))
      .filter(({ ratio }) => ratio < AA);
    expect(below).toEqual([]);
    const { sheet, fill } = panelOf(r);
    expect(sheet.props.surface ?? 'theme').toBe(surface);
    // The panel itself: dark everywhere except a `theme` sheet in light mode.
    expect(fill).toBe(!dark && surface === 'theme' ? elevationLight.e3.fill : glassOpaque.sheet);
    act(() => r.unmount());
  });
});

describe('Sheet surface prop', () => {
  const header = (r: ReactTestRenderer) =>
    r.root.find((n) => isHost(n, 'Text') && n.props.accessibilityRole === 'header');

  it.each([
    ['theme', false, elevationLight.e3.fill],
    ['theme', true, glassOpaque.sheet],
    ['dark', false, glassOpaque.sheet],
    ['dark', true, glassOpaque.sheet],
  ] as const)('surface=%s darkMode=%s: panel %s, header text reaches 4.5:1', (mode, dark, expected) => {
    const r = mount(
      <Sheet visible onClose={jest.fn()} title="Title" surface={mode}>
        <Text>body</Text>
      </Sheet>,
      dark,
    );
    const { panel, fill } = panelOf(r);
    expect(fill).toBe(expected);
    const ratio = Math.min(...backgroundsUnder(header(r), panel, fill).map((bg) => contrastRatio(textColor(header(r)), bg)));
    expect(ratio).toBeGreaterThanOrEqual(AA);
    act(() => r.unmount());
  });

  it('BaseModal follows the theme', () => {
    const r = mount(
      <BaseModal visible onClose={jest.fn()} title="Settings">
        <Text>body</Text>
      </BaseModal>,
      false,
    );
    expect(panelOf(r).sheet.props.surface).toBe('theme');
    expect(panelOf(r).fill).toBe(elevationLight.e3.fill);
    act(() => r.unmount());
  });

  it('the WCAG helper matches known ratios', () => {
    expect(contrastRatio(parseColor('#000'), parseColor('#fff'))).toBeCloseTo(21, 1);
    expect(contrastRatio(parseColor('#777777'), parseColor('#ffffff'))).toBeCloseTo(4.48, 1);
    expect(contrastRatio(parseColor('rgba(255,255,255,0.5)'), parseColor('#000000'))).toBeCloseTo(5.28, 1);
  });
});
