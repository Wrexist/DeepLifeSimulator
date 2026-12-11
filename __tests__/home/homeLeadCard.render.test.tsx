/**
 * Home zone 2, the lead card (immersive Stage 5, S1 §2 Home target, H2).
 *
 * One `DepthCard e2`; a lethal tip is the `danger` card with no dismiss; the
 * prestige lead is the lit gold gem with no gradient and no loop; and the
 * tip's button opens exactly the screen the ContextualTip banner opened, for
 * every tip type (the card restates the banner's route, so this pins them).
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import { useRouter } from 'expo-router';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState } from '@/contexts/game/types';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import HeroStage from '@/components/stage/HeroStage';
import { ContextualTip } from '@/components/ContextualTip';
import { accent } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import type { ContextualTipType } from '@/lib/goals/vitalAlerts';

let mockState: GameState = createTestGameState();
jest.mock('@/contexts/game/useGameSelector', () => ({
  useGameSelector: (sel: (s: GameState) => unknown) => sel(mockState),
}));

// eslint-disable-next-line import/first
import HomeLeadCard, { goalArt, tipLead } from '@/components/home/HomeLeadCard';

const ALL_TIPS: ContextualTipType[] = [
  'zero_health',
  'zero_happiness',
  'no_home',
  'low_health',
  'low_happiness',
  'low_energy',
  'low_money',
  'promotion_ready',
];

const mockPush = jest.fn();
beforeEach(() => {
  mockPush.mockReset();
  (useRouter as jest.Mock).mockReturnValue({ push: mockPush, replace: jest.fn(), back: jest.fn() });
});

function render(el: React.ReactElement): TestRenderer.ReactTestRenderer {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r;
}

const noop = () => {};
const pathOf = (url: string) => url.replace(/[?&]ts=\d+/, '');

describe('tip lead', () => {
  // Stage 5 review B1: the lead card replaced ContextualTip's lethal banner on
  // Home, so it must carry the same instruction - the free fix and, for a
  // homeless life, the $45 room that stops the drain (PLAY-1, week-15 death).
  it.each(['zero_health', 'zero_happiness'] as const)('%s while homeless names the free fix and the cheapest room', (type) => {
    const detail = { weeksLeft: 2, weeksToZero: 5, stat: 'happiness' as const, homeless: true };
    const card = render(<HomeLeadCard lead="tip" tip={type} tipDetail={detail} onPrestige={noop} onShowGoalDetails={noop} />);
    const text = JSON.stringify(card.toJSON());
    expect(text).toContain('$45/wk');
    expect(text).toMatch(/free/);
    // Never clipped: the room sentence is the instruction.
    const lines = card.root.findAll((n) => typeof n.props.children === 'string' && n.props.children.includes('$45/wk'));
    lines.forEach((n) => expect(n.props.numberOfLines).toBeUndefined());
    act(() => card.unmount());
  });

  it('a lethal tip with a home does not mention a room', () => {
    const card = render(<HomeLeadCard lead="tip" tip="zero_happiness" tipDetail={{ weeksLeft: 2, weeksToZero: 5, stat: 'happiness', homeless: false }} onPrestige={noop} onShowGoalDetails={noop} />);
    expect(JSON.stringify(card.toJSON())).not.toContain('$45/wk');
    act(() => card.unmount());
  });

  it.each(ALL_TIPS)('%s: the button opens the same screen as the banner', (type) => {
    const banner = render(<ContextualTip type={type} detail={{ weeksLeft: 2, weeksToZero: 5, stat: 'happiness' }} />);
    const body = banner.root.find((n) => n.props.accessibilityHint === 'Opens the screen this tip names' && typeof n.props.onPress === 'function');
    act(() => body.props.onPress());
    const bannerRoute = pathOf(mockPush.mock.calls[0][0]);
    act(() => banner.unmount());
    mockPush.mockReset();

    const card = render(<HomeLeadCard lead="tip" tip={type} tipDetail={{ weeksLeft: 2, weeksToZero: 5, stat: 'happiness' }} onPrestige={noop} onShowGoalDetails={noop} />);
    act(() => card.root.findByProps({ testID: 'home-lead-action' }).props.onPress());
    expect(pathOf(mockPush.mock.calls[0][0])).toBe(bannerRoute);
    act(() => card.unmount());
  });

  it('is the one e2 card; a lethal tip is the danger card and cannot be dismissed', () => {
    const onDismiss = jest.fn();
    const lethal = render(<HomeLeadCard lead="tip" tip="zero_health" tipDetail={{ weeksLeft: 3 }} onDismissTip={onDismiss} onPrestige={noop} onShowGoalDetails={noop} />);
    const cards = lethal.root.findAllByType(DepthCard);
    expect(cards).toHaveLength(1);
    expect(cards[0].props.level).toBe('e2');
    expect(cards[0].props.state).toBe('danger');
    expect(lethal.root.findAll((n) => n.props.accessibilityLabel === 'Dismiss tip')).toHaveLength(0);
    expect(JSON.stringify(lethal.toJSON())).toContain('Health is 0: 3 weeks to recover');
    act(() => lethal.unmount());

    const mild = render(<HomeLeadCard lead="tip" tip="low_money" onDismissTip={onDismiss} onPrestige={noop} onShowGoalDetails={noop} />);
    expect(mild.root.findByType(DepthCard).props.state).toBeUndefined();
    const dismiss = mild.root.find((n) => n.props.accessibilityLabel === 'Dismiss tip' && typeof n.props.onPress === 'function');
    act(() => dismiss.props.onPress());
    expect(onDismiss).toHaveBeenCalledTimes(1);
    act(() => mild.unmount());
  });

  it('picks the subject object by tip', () => {
    expect(tipLead('zero_happiness').art).toBe('pillBottle');
    expect(tipLead('low_health').art).toBe('pillBottle');
    expect(tipLead('no_home').art).toBe('keys');
    expect(tipLead('promotion_ready').art).toBe('briefcase');
  });
});

describe('prestige lead', () => {
  it('the gold gem, lit; one primary button; no loop, no gradient', () => {
    mockState = createTestGameState();
    const loop = jest.spyOn(Animated, 'loop');
    const onPrestige = jest.fn();
    const r = render(<HomeLeadCard lead="prestige" onPrestige={onPrestige} onShowGoalDetails={noop} />);
    const card = r.root.findByType(DepthCard);
    expect(card.props.level).toBe('e2');
    const stage = r.root.findByType(HeroStage);
    expect(stage.props.size).toBe('thumb');
    expect(stage.props.hue).toBe(accent.gold);
    expect(stage.props.active).toBe(true);
    expect(r.root.findByProps({ testID: 'home-lead-art-gem' })).toBeTruthy();
    expect(loop).not.toHaveBeenCalled();
    const json = JSON.stringify(r.toJSON());
    expect(json).not.toContain('LinearGradient');
    expect(json).not.toContain('PRESTIGE AVAILABLE!');
    expect(json).toContain(formatMoney(prestigeNetWorth(mockState)));
    const buttons = r.root.findAllByType(Button);
    expect(buttons).toHaveLength(1);
    act(() => buttons[0].props.onPress());
    expect(onPrestige).toHaveBeenCalledTimes(1);
    loop.mockRestore();
    act(() => r.unmount());
  });
});

describe('goal art', () => {
  it('names the work a goal points at', () => {
    expect(goalArt({ title: 'Get a job', route: '/(tabs)/work' })).toBe('briefcase');
    expect(goalArt({ title: 'Rent a room', route: '/(tabs)/life?segment=shop' })).toBe('keys');
    expect(goalArt({ title: 'Earn a degree', route: '/(tabs)/life' })).toBe('diploma');
    expect(goalArt({ title: 'Get your health back up', route: '/(tabs)/life?segment=health' })).toBe('pillBottle');
    expect(goalArt({ title: 'Earn $500' })).toBe('briefcase');
    expect(goalArt(undefined)).toBe('briefcase');
  });
});
