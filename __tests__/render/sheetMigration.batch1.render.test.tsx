/**
 * Stage 2 S2D batch 1: the raw Modals moved onto `Sheet`.
 *
 * For each migrated surface: mount it visible, assert its own content renders
 * INSIDE a Sheet (not beside it), and that each close path the surface had
 * before still calls the original handler exactly once - or, for the sheets
 * that must be answered, still does nothing. The close paths are driven on the
 * Sheet's RN Modal (`onRequestClose` = Android back) and its scrim, because
 * those are the paths the migration rewired.
 *
 * No GameProvider: Sheet reads dark mode from the store when there is one and
 * renders dark without it, so each surface's own hooks are mocked instead.
 */
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import Sheet from '@/components/ui/Sheet';
import { getThemeColors, scrim } from '@/lib/config/theme';
import type { GameState } from '@/contexts/game/types';
import { createTestGameState } from '../helpers/createTestGameState';

import ConfirmDialog from '@/components/ConfirmDialog';
import CureSuccessModal from '@/components/CureSuccessModal';
import LifeMomentModal from '@/components/LifeMomentModal';
import CommunityRewardPopup from '@/components/CommunityRewardPopup';
import HelpModal from '@/components/HelpModal';
import AchievementsModal from '@/components/AchievementsModal';
import WeeklyEventModal from '@/components/WeeklyEventModal';
import SicknessModal from '@/components/SicknessModal';
import HobbiesModal from '@/components/HobbiesModal';
import { InterruptionProvider, HANDOFF_SETTLE_MS } from '@/contexts/InterruptionContext';

let mockGameState: GameState;
const mockSetGameState = jest.fn();
const mockSaveGame = jest.fn();
const mockDismissCure = jest.fn();
const mockDismissSickness = jest.fn();

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = () => false;
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => {
    const { getThemeColors: themeFor, colors: all } = jest.requireActual('@/lib/config/theme');
    return { theme: themeFor(true), isDark: true, colors: all };
  },
}));
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockGameState, setGameState: mockSetGameState, saveGame: mockSaveGame }),
  useGameState: () => ({ gameState: mockGameState, setGameState: mockSetGameState }),
  useGameActions: () => ({ resolveEvent: jest.fn(), saveGame: mockSaveGame }),
}));
jest.mock('@/contexts/game', () => ({
  useGame: () => ({
    gameState: mockGameState,
    dismissCureSuccessModal: mockDismissCure,
    dismissSicknessModal: mockDismissSickness,
  }),
  useItemActions: () => ({ performHealthActivity: jest.fn() }),
}));
jest.mock('@/contexts/ToastContext', () => ({
  useToast: () => ({ showSuccess: jest.fn(), showInfo: jest.fn(), showError: jest.fn() }),
}));
jest.mock('@/utils/feedbackSystem', () => ({
  useFeedback: () => ({ buttonPress: jest.fn(), haptic: jest.fn() }),
}));
jest.mock('@/components/AchievementsProgress', () => {
  const { Text: T } = jest.requireMock('react-native');
  return { __esModule: true, default: () => <T>ACHIEVEMENTS LIST</T> };
});

/** Host elements are string tags under the RN mock; ElementType does not admit a string compare. */
const isHost = (n: ReactTestInstance, tag: string): boolean => (n.type as unknown) === tag;

function render(ui: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(ui);
  });
  if (!r) throw new Error('render failed');
  return r;
}

const flat = (style: unknown): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  const walk = (s: unknown) => {
    if (Array.isArray(s)) s.forEach(walk);
    else if (s && typeof s === 'object') Object.assign(out, s);
  };
  walk(style);
  return out;
};

const textIn = (node: ReactTestInstance): string =>
  node
    .findAll((n) => isHost(n, 'Text'))
    .map((n) => [].concat(n.props.children ?? []).join(''))
    .join(' | ');

/** The one Sheet the surface rendered, and the RN Modal it presents. */
function sheetOf(r: ReactTestRenderer) {
  const sheets = r.root.findAllByType(Sheet);
  expect(sheets).toHaveLength(1);
  const sheet = sheets[0];
  const modal = sheet.find((n) => isHost(n, 'Modal'));
  const scrimPress = sheet.find(
    (n) => isHost(n, 'Pressable') && flat(n.props.style).backgroundColor === scrim.modal,
  );
  return { sheet, modal, scrimPress };
}

function back(modal: ReactTestInstance) {
  act(() => {
    modal.props.onRequestClose();
  });
}
function tapScrim(scrimPress: ReactTestInstance) {
  act(() => {
    scrimPress.props.onPress();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGameState = createTestGameState({ week: 3, weeksLived: 20 });
});

describe('Stage 2 S2D batch 1: surfaces now present through Sheet', () => {
  it('ConfirmDialog: content in the Sheet; back cancels once; a scrim tap does nothing', () => {
    jest.useFakeTimers();
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    const r = render(
      <ConfirmDialog visible title="Sell the car?" message="You get $9,000." onConfirm={onConfirm} onCancel={onCancel} />,
    );
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(sheet.props.variant).toBe('center');
    expect(textIn(sheet)).toContain('Sell the car?');
    expect(textIn(sheet)).toContain('You get $9,000.');
    tapScrim(scrimPress);
    expect(onCancel).not.toHaveBeenCalled();
    back(modal);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => r.unmount());
    jest.useRealTimers();
  });

  it('CureSuccessModal: content in the Sheet; back dismisses once; scrim does nothing', () => {
    mockGameState = createTestGameState({ week: 3, showCureSuccessModal: true, curedDiseases: ['Flu'] });
    const r = render(<CureSuccessModal />);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(textIn(sheet)).toContain('Treatment Successful!');
    expect(textIn(sheet)).toContain('Flu');
    tapScrim(scrimPress);
    expect(mockDismissCure).not.toHaveBeenCalled();
    back(modal);
    expect(mockDismissCure).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });

  it('LifeMomentModal: with an affordable choice, back and scrim do nothing (CMP-2)', () => {
    mockGameState = createTestGameState({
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
    });
    const r = render(<LifeMomentModal />);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(sheet.props.dismissible).toBe(false);
    expect(textIn(sheet)).toContain('A stranger asks for directions.');
    back(modal);
    tapScrim(scrimPress);
    expect(mockSetGameState).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('LifeMomentModal: with no choices, back dismisses once', () => {
    mockGameState = createTestGameState({
      lifeMoments: {
        lastMomentWeek: 0,
        momentsThisWeek: 0,
        totalMoments: 0,
        pendingMoment: { id: 'm2', situation: 'Quiet week.', category: 'random', createdAt: 0, choices: [] },
      },
    });
    const r = render(<LifeMomentModal />);
    const { sheet, modal } = sheetOf(r);
    expect(sheet.props.dismissible).toBe(true);
    back(modal);
    expect(mockSetGameState).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });

  it('CommunityRewardPopup: a bottom Sheet; back and a scrim tap each dismiss once', () => {
    const onDismiss = jest.fn();
    const r = render(<CommunityRewardPopup visible rewardAmount={5000} onJoin={jest.fn()} onDismiss={onDismiss} />);
    const { sheet, modal } = sheetOf(r);
    expect(sheet.props.variant).toBe('bottom');
    expect(textIn(sheet)).toContain('Maybe later');
    back(modal);
    expect(onDismiss).toHaveBeenCalledTimes(1);
    act(() => r.unmount());

    const onDismiss2 = jest.fn();
    const r2 = render(<CommunityRewardPopup visible rewardAmount={5000} onJoin={jest.fn()} onDismiss={onDismiss2} />);
    tapScrim(sheetOf(r2).scrimPress);
    expect(onDismiss2).toHaveBeenCalledTimes(1);
    act(() => r2.unmount());
  });

  it('HelpModal: content in the Sheet; back and its own X close once each; scrim does nothing', () => {
    const onClose = jest.fn();
    const r = render(<HelpModal visible onClose={onClose} />);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(textIn(sheet)).toContain('Help');
    tapScrim(scrimPress);
    expect(onClose).not.toHaveBeenCalled();
    back(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
    const x = sheet.find((n) => n.props.accessibilityLabel === 'Close' && typeof n.props.onPress === 'function');
    act(() => {
      x.props.onPress();
    });
    expect(onClose).toHaveBeenCalledTimes(2);
    act(() => r.unmount());
  });

  it('AchievementsModal: a fullscreen Sheet; back closes once', () => {
    const onClose = jest.fn();
    const r = render(<AchievementsModal visible onClose={onClose} />);
    const { sheet, modal } = sheetOf(r);
    expect(sheet.props.variant).toBe('fullscreen');
    expect(textIn(sheet)).toContain('ACHIEVEMENTS LIST');
    back(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });

  it('WeeklyEventModal: content in the Sheet; back and scrim never skip a valid event (CMP-1)', () => {
    mockGameState = createTestGameState({
      weeksLived: 20,
      pendingEvents: [
        {
          id: 'friend_advice',
          description: 'Your friend needs advice about a big life decision.',
          choices: [{ id: 'support', text: 'Support them', effects: { stats: { happiness: 5 } } }],
        },
      ],
    });
    const r = render(<WeeklyEventModal />);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(sheet.props.dismissible).toBe(false);
    expect(textIn(sheet)).toContain('Your friend needs advice about a big life decision.');
    back(modal);
    tapScrim(scrimPress);
    expect(mockSetGameState).not.toHaveBeenCalled();
    act(() => r.unmount());
  });

  it('SicknessModal: content in the Sheet; a scrim tap closes through handleClose once', () => {
    jest.useFakeTimers();
    mockGameState = createTestGameState({
      week: 3,
      showSicknessModal: true,
      diseases: [{ id: 'flu', name: 'Flu', severity: 'mild', effects: {}, curable: true }],
    });
    const r = render(
      <InterruptionProvider>
        <SicknessModal />
      </InterruptionProvider>,
    );
    act(() => {
      jest.advanceTimersByTime(HANDOFF_SETTLE_MS + 1000);
    });
    const { sheet, scrimPress } = sheetOf(r);
    expect(textIn(sheet)).toContain('Flu');
    tapScrim(scrimPress);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(mockDismissSickness).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
    jest.useRealTimers();
  });

  it('HobbiesModal: a bottom Sheet; back closes once; scrim does nothing', () => {
    const onClose = jest.fn();
    const r = render(<HobbiesModal visible onClose={onClose} />);
    const { sheet, modal, scrimPress } = sheetOf(r);
    expect(sheet.props.variant).toBe('bottom');
    expect(textIn(sheet)).toContain('Hobbies');
    tapScrim(scrimPress);
    expect(onClose).not.toHaveBeenCalled();
    back(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });
});

describe('Sheet integration (S2D step 0)', () => {
  const panelOf = (r: ReactTestRenderer) =>
    r.root.find((n) => isHost(n, 'Animated.View') && n.props.accessibilityViewIsModal === true);

  it('the e3 shadow sits on a panel that never clips; an inner view clips the content', () => {
    const r = render(
      <Sheet visible onClose={jest.fn()} variant="center" title="T">
        <Text>body</Text>
      </Sheet>,
    );
    const panel = panelOf(r);
    const style = flat(panel.props.style);
    expect(style.overflow).not.toBe('hidden');
    expect(style.shadowOpacity ?? style.boxShadow).toBeTruthy();
    const clip = panel.find((n) => isHost(n, 'View') && flat(n.props.style).overflow === 'hidden');
    expect(textIn(clip)).toContain('body');
    act(() => r.unmount());
  });

  it('dismissOnScrim={false}: the scrim does nothing while back still closes', () => {
    const onClose = jest.fn();
    const r = render(
      <Sheet visible onClose={onClose} variant="center" dismissOnScrim={false}>
        <Text>body</Text>
      </Sheet>,
    );
    const { modal, scrimPress } = sheetOf(r);
    tapScrim(scrimPress);
    expect(onClose).not.toHaveBeenCalled();
    back(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => r.unmount());
  });

  it('flush drops the body padding', () => {
    const r = render(
      <Sheet visible onClose={jest.fn()} variant="center" flush>
        <Text>body</Text>
      </Sheet>,
    );
    const scroll = r.root.find((n) => isHost(n, 'ScrollView'));
    expect(scroll.props.contentContainerStyle).toBeUndefined();
    act(() => r.unmount());
  });

  it('outside a provider the Sheet reads dark (the designed sheet)', () => {
    const r = render(
      <Sheet visible onClose={jest.fn()} title="Dark">
        <Text>body</Text>
      </Sheet>,
    );
    const title = r.root.find((n) => isHost(n, 'Text') && n.props.accessibilityRole === 'header');
    expect(flat(title.props.style).color).toBe(getThemeColors(true).text);
    act(() => r.unmount());
  });
});
