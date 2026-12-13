/**
 * Swarm 3, fix agent U3: the in-phone and in-computer apps.
 *
 * One file per wave so the findings and their guards sit together. Every block
 * names the finding it pins (tasks/swarm3/03-apps.md, 08 CEM-4/7, 09 A11Y-3/6/7).
 */
import React, { useEffect } from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import type { BankAccount, Company, CryptoOrder, DMConversation, GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { responsiveFontSize, touchTargets } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { AppBackContext, createAppBackRegistry, useAppBack } from '@/hooks/useAppBack';
import AccountRow, { unlockLabel } from '@/components/banking/AccountRow';
import OrderRow from '@/components/crypto/OrderRow';
import StockRow from '@/components/stocks/StockRow';
import StocksApp from '@/components/mobile/StocksApp';
import AppLauncher from '@/components/launcher/AppLauncher';
import LockedAppSheet from '@/components/launcher/LockedAppSheet';
import { resetLauncherSession } from '@/components/launcher/launcherSession';
import MessagesScreen from '@/components/mobile/Pulse/screens/MessagesScreen';
import { dmConversationPreview, dmTemplateIndex, dmPreviewText } from '@/components/mobile/social/DMSystem';
import { isTooYoungForStories } from '@/components/mobile/Pulse/components/StoriesRail';
import BoostModal from '@/components/mobile/Spark/modals/BoostModal';
import CompanyTile from '@/components/mobile/Hustle/components/CompanyTile';
import BuyPropertyModal from '@/components/realEstate/BuyPropertyModal';
import PoliticalApp, { rungCurrentLabel } from '@/components/computer/PoliticalApp';
import GamingApp from '@/components/computer/GamingApp';
import { mixerPct, rateWithBase } from '@/components/computer/OnionApp';
import { TITLES_BY_CATEGORY } from '@/lib/darkweb/marketplace';
import { SYSTEM_ROUTES } from '@/lib/depth/systemRoutes';
import { createMemoryFromChoice } from '@/lib/lifeMoments/memoryIntegration';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

type Node = ReactTestInstance;
type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
/** All string content under a node, nested Text included. */
const deepText = (n: Node | string): string => {
  if (typeof n === 'string') return n;
  return n.children.map((c) => (typeof c === 'string' ? c : deepText(c))).join('');
};
const texts = (root: Node) => root.findAll((n) => (n.type as unknown) === 'Text').map((n) => deepText(n));

/** Seeds the provider with a state, then mounts the child once it has landed. */
function Seeded({ state, children }: { state: GameState; children: React.ReactNode }) {
  const set = useSetGameState();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  const landed = useGameSelector((s) => s.lineageId === state.lineageId && s.weeksLived === state.weeksLived);
  const seen = React.useRef(false);
  if (landed) seen.current = true;
  return seen.current ? <>{children}</> : null;
}

function mountWith(state: GameState, ui: React.ReactElement) {
  const r = renderWithProviders(<Seeded state={state}>{ui}</Seeded>);
  act(() => {});
  return r;
}

// ---------------------------------------------------------------------------
// APP-1: life weeks, not the absolute counter
// ---------------------------------------------------------------------------

describe('APP-1: weeks shown as weeks of this life', () => {
  const order: CryptoOrder = {
    id: 'o1',
    cryptoId: 'btc',
    side: 'buy',
    type: 'market',
    amount: 500,
    status: 'filled',
    placedWeek: 105,
  } as CryptoOrder;

  it('a crypto order placed in the second week of an age-20 life reads "Week 2"', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<OrderRow order={order} darkMode lifeStartWeek={104} />);
    });
    const shown = texts(r.root).join(' | ');
    expect(shown).toContain('Week 2');
    expect(shown).not.toContain('Week 105');
    act(() => r.unmount());
  });

  it('a CD lock says how many weeks are left, never the absolute week', () => {
    const base = createTestGameState();
    const cd: BankAccount = { ...base.banking!.accounts[0], id: 'cd-1', name: 'Rainy Day CD', type: 'cd', lockUntilWeek: 470 };
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<AccountRow account={cd} currentWeek={467} lifeStartWeek={364} darkMode />);
    });
    const shown = texts(r.root).join(' | ');
    expect(shown).toContain('Unlocks in 3 weeks');
    expect(shown).not.toMatch(/week 470/i);
    expect(unlockLabel(1)).toBe('Unlocks in 1 week');
    act(() => r.unmount());
  });
});

// ---------------------------------------------------------------------------
// APP-2: Android back steps back one level
// ---------------------------------------------------------------------------

describe('APP-2: one back mechanism for every app', () => {
  it('the registry runs the newest handler first and reports when none is left', () => {
    const reg = createAppBackRegistry();
    const calls: string[] = [];
    const offOuter = reg.register(() => calls.push('outer'));
    const offInner = reg.register(() => calls.push('inner'));
    expect(reg.handle()).toBe(true);
    expect(calls).toEqual(['inner']);
    offInner();
    expect(reg.handle()).toBe(true);
    expect(calls).toEqual(['inner', 'outer']);
    offOuter();
    expect(reg.handle()).toBe(false);
  });

  it('useAppBack registers only while active, and runs the latest callback', () => {
    const reg = createAppBackRegistry();
    const seen: number[] = [];
    function Probe({ active, n }: { active: boolean; n: number }) {
      useAppBack(active, () => seen.push(n));
      return null;
    }
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <AppBackContext.Provider value={reg}>
          <Probe active={false} n={1} />
        </AppBackContext.Provider>,
      );
    });
    expect(reg.size()).toBe(0);
    act(() => {
      r.update(
        <AppBackContext.Provider value={reg}>
          <Probe active n={2} />
        </AppBackContext.Provider>,
      );
    });
    expect(reg.size()).toBe(1);
    act(() => {
      reg.handle();
    });
    expect(seen).toEqual([2]);
    act(() => r.unmount());
    expect(reg.size()).toBe(0);
  });

  it('Stocks: back from a stock page returns to the list and does not close the app', () => {
    const reg = createAppBackRegistry();
    const onBack = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <AppBackContext.Provider value={reg}>
        <StocksApp onBack={onBack} />
      </AppBackContext.Provider>,
    );
    const row = renderer.root.findAll(
      (n: Node) =>
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button' &&
        /^[A-Z.]+, /.test(String(n.props.accessibilityLabel ?? '')),
    )[0];
    act(() => row.props.onPress());
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'stock-detail-stage').length).toBeGreaterThan(0);
    expect(reg.size()).toBe(1);
    act(() => {
      expect(reg.handle()).toBe(true);
    });
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'stock-detail-stage').length).toBe(0);
    expect(onBack).not.toHaveBeenCalled();
    expect(reg.size()).toBe(0);
    unmount();
  });
});

// ---------------------------------------------------------------------------
// APP-4: the character's name, not the handle
// ---------------------------------------------------------------------------

describe('APP-4: names read the character, not the "Player" handle', () => {
  const named = () => {
    const s = createTestGameState();
    s.userProfile = { ...s.userProfile, name: 'Player', firstName: 'Thomas', lastName: 'White' };
    return s;
  };

  it('the YouVideo channel is named after the character', () => {
    const { renderer, unmount } = mountWith(named(), <GamingApp onBack={() => undefined} />);
    const tabs = renderer.root.findAll((n: Node) => Array.isArray(n.props.segments) && typeof n.props.onChange === 'function')[0];
    act(() => tabs.props.onChange('channel'));
    const withName = renderer.root.findAll((n: Node) => typeof n.props.channelName === 'string');
    expect(withName.length).toBeGreaterThan(0);
    expect(withName[0].props.channelName).toBe('Thomas White');
    unmount();
  });

  it('a life-choice memory is signed with the character name', () => {
    expect(createMemoryFromChoice(named(), 'e', 'c', 'text').ancestorName).toBe('Thomas White');
  });
});

// ---------------------------------------------------------------------------
// APP-5: the Stocks holding row
// ---------------------------------------------------------------------------

describe('APP-5: an owned stock row shows the position value, and avg/P&L on their own line', () => {
  it('value on the right, price in the meta, P/L never on a one-line clip', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <StockRow symbol="AMZN" price={130.27} changePct={0.01} shares={9108.87} averagePrice={115} darkMode grouped />,
      );
    });
    const shown = texts(r.root);
    expect(shown).toContain(formatMoney(9108.87 * 130.27));
    expect(shown.some((t) => t.includes('9,108.87 sh at $130.27'))).toBe(true);
    const pnl = r.root.findAll((n: Node) => n.props.testID === 'stock-pnl-AMZN')[0];
    expect(deepText(pnl)).toMatch(/avg \$115\.00 · P\/L \+13\.3%/);
    expect(pnl.props.numberOfLines).toBeUndefined();
    act(() => r.unmount());
  });

  it('an unowned row still shows the share price on the right', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<StockRow symbol="AMZN" price={120} darkMode grouped />);
    });
    expect(texts(r.root)).toContain('$120.00');
    act(() => r.unmount());
  });
});

// ---------------------------------------------------------------------------
// APP-6 / APP-22: Pulse DMs
// ---------------------------------------------------------------------------

describe('APP-6: Pulse DMs have one header, faces, real previews and no clock times', () => {
  it('embedded in Pulse: no second header, no placeholder previews, no wall-clock stamps', () => {
    const { renderer, unmount } = renderWithProviders(<MessagesScreen onBack={() => undefined} />);
    act(() => {});
    const shown = texts(renderer.root);
    expect(shown).not.toContain('Messages');
    expect(renderer.root.findAll((n: Node) => n.props.accessibilityLabel === 'Back').length).toBe(0);
    expect(shown.join(' ')).not.toContain('New message...');
    expect(shown.some((t) => /^\d+[hmd]$/.test(t))).toBe(false);
    unmount();
  });

  it('a legacy inbox row reads the real message instead of "New message..."', () => {
    const legacy = {
      id: 'dm_shadow_info',
      senderName: 'The Informant',
      senderHandle: 'shadow_info',
      senderAvatar: '',
      isVerified: false,
      isMysterious: true,
      clueType: 'money',
      lastMessage: 'New message...',
      timestamp: 0,
      unreadCount: 1,
      isPinned: false,
      clueData: { hint: 'Savings interest compounds weekly' },
    } as DMConversation;
    expect(dmConversationPreview(legacy)).toBe('Park spare cash in a Bank savings account - the interest compounds every week while you get on with your life.');
    expect(dmPreviewText('One. Two.')).toBe('One.');
  });

  it('APP-22: the clue a contact sends is a function of the life, not Math.random', () => {
    expect(dmTemplateIndex('lin-a:1', 'shadow_info', 4)).toBe(dmTemplateIndex('lin-a:1', 'shadow_info', 4));
    const spread = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((k) => dmTemplateIndex(`${k}:1`, 'shadow_info', 4)));
    expect(spread.size).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------
// APP-8: a deep link to a computer-only app on the phone
// ---------------------------------------------------------------------------

describe('APP-8: a phone deep link to a computer-only app explains itself', () => {
  beforeEach(() => resetLauncherSession());

  it('opens the needs-computer sheet instead of doing nothing', () => {
    const state = createTestGameState({ weeksLived: 0, lifeStartWeek: 0 });
    const { renderer, unmount } = mountWith(state, <AppLauncher host="phone" initialApp="travel" />);
    const sheet = renderer.root.findAllByType(LockedAppSheet)[0];
    expect(sheet.props.app).toMatchObject({ name: 'Travel', needsComputer: true });
    unmount();
  });
});

// ---------------------------------------------------------------------------
// APP-9 / APP-21: Dark Web names
// ---------------------------------------------------------------------------

describe('APP-9 / APP-21: Dark Web copy', () => {
  it('no real brand on a stolen-goods listing', () => {
    const all = Object.values(TITLES_BY_CATEGORY).flat().join(' | ');
    expect(all).not.toMatch(/netflix|spotify|hulu|disney|amazon|paypal|apple|google/i);
    expect(TITLES_BY_CATEGORY.stolenAccounts).toHaveLength(5);
  });

  it('the Discovery card names the app "Dark Web"', () => {
    expect(SYSTEM_ROUTES.darkWeb.label).toBe('Open Dark Web');
  });
});

// ---------------------------------------------------------------------------
// APP-13: plurals
// ---------------------------------------------------------------------------

describe('APP-13: a company with one employee says "1 employee"', () => {
  it('CompanyTile', () => {
    const company = { id: 'c1', name: 'Acme', type: 'tech', employees: 1, weeklyIncome: 100 } as unknown as Company;
    const { renderer, unmount } = renderWithProviders(
      <CompanyTile company={company} overlay={undefined} onPress={() => undefined} weekly={100} />,
    );
    const shown = texts(renderer.root).join(' | ');
    expect(shown).toContain('1 employee');
    expect(shown).not.toContain('1 employees');
    unmount();
  });
});

// ---------------------------------------------------------------------------
// APP-16: stories
// ---------------------------------------------------------------------------

describe('APP-16: babies and young children post no stories', () => {
  it('filters children under 13, keeps teenage children and everyone else', () => {
    expect(isTooYoungForStories({ type: 'child', age: 0 })).toBe(true);
    expect(isTooYoungForStories({ type: 'child', age: 6 })).toBe(true);
    expect(isTooYoungForStories({ type: 'child', age: 15 })).toBe(false);
    expect(isTooYoungForStories({ type: 'friend', age: 5 })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// APP-20: the boost modal's shortfall
// ---------------------------------------------------------------------------

describe('APP-20: short of gems shows "Need N more", not a dead button', () => {
  it('Spark boost', () => {
    const state = createTestGameState();
    state.stats = { ...state.stats, gems: 0 };
    const { renderer, unmount } = mountWith(state, <BoostModal visible onDismiss={() => undefined} />);
    const shortfall = renderer.root.findAll((n: Node) => n.props.testID === 'spark-boost-shortfall');
    expect(shortfall.length).toBeGreaterThan(0);
    expect(deepText(shortfall[0])).toMatch(/^Need [\d,]+ more gems$/);
    expect(texts(renderer.root).join(' ')).not.toContain('Not enough gems');
    unmount();
  });
});

// ---------------------------------------------------------------------------
// CEM-4 / CEM-7
// ---------------------------------------------------------------------------

describe('CEM-4: a private citizen is never "In office"', () => {
  it('rung 0 reads "Not in office"; a real office keeps its pay', () => {
    expect(rungCurrentLabel({ index: 0, salaryWeekly: 0 })).toBe('Not in office');
    expect(rungCurrentLabel({ index: 2, salaryWeekly: 1000 })).toBe(`In office · ${formatMoney(1000)}/wk`);
  });

  it('a fresh politics slice shows no "In office" and no approval percentage', () => {
    const { renderer, unmount } = renderWithProviders(<PoliticalApp onBack={() => undefined} />);
    act(() => {});
    const shown = texts(renderer.root).join(' | ');
    expect(shown).not.toContain('In office');
    const approval = renderer.root.findAll((n: Node) => n.props.testID === 'political-stage-approval');
    expect(approval.length).toBeGreaterThan(0);
    expect(shown).toContain('No rating yet');
    unmount();
  });
});

describe('CEM-7: the mixer rate reads as one figure, with its base only when different', () => {
  it('formats', () => {
    expect(mixerPct(0.02)).toBe('2%');
    expect(mixerPct(0.015)).toBe('1.5%');
    expect(rateWithBase(mixerPct(0.015), mixerPct(0.02))).toBe('1.5% (base 2%)');
    expect(rateWithBase('1w', '1w')).toBe('1w');
  });
});

// ---------------------------------------------------------------------------
// A11Y-3 / A11Y-6
// ---------------------------------------------------------------------------

describe('A11Y-3: bank account row actions', () => {
  it('44 pt targets, labels that name the account, readable Close', () => {
    const base = createTestGameState();
    const acct: BankAccount = { ...base.banking!.accounts[0], id: 'sav-2', name: 'Holiday Fund', type: 'savings' };
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <AccountRow account={acct} currentWeek={10} darkMode onPress={() => undefined} onWithdraw={() => undefined} onClose={() => undefined} />,
      );
    });
    for (const label of ['Deposit to Holiday Fund', 'Withdraw from Holiday Fund', 'Close Holiday Fund']) {
      const btn = r.root.findAll((n: Node) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
      expect(btn).toBeDefined();
      expect(flat(btn.props.style).minHeight).toBe(touchTargets.minimum);
    }
    const close = r.root.findAll((n: Node) => (n.type as unknown) === 'Text' && deepText(n) === 'Close')[0];
    expect(flat(close.props.style).color).toBe(accent.dangerText);
    // The label is the 12 pt scale the other bank buttons use, not 10 pt.
    expect(Number(flat(close.props.style).fontSize)).toBeGreaterThanOrEqual(responsiveFontSize.sm);
    act(() => r.unmount());
  });

  it('the card variant: 44 pt targets, labels that name the account, 12 pt labels', () => {
    const base = createTestGameState();
    const acct: BankAccount = { ...base.banking!.accounts[0], id: 'sav-3', name: 'Rainy Day', type: 'savings' };
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <AccountRow variant="card" account={acct} currentWeek={10} darkMode onPress={() => undefined} onWithdraw={() => undefined} onClose={() => undefined} />,
      );
    });
    for (const label of ['Deposit to Rainy Day', 'Withdraw from Rainy Day', 'Close Rainy Day']) {
      const btn = r.root.findAll((n: Node) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
      expect(btn).toBeDefined();
      expect(Number(flat(btn.props.style).minHeight)).toBeGreaterThanOrEqual(touchTargets.minimum);
    }
    for (const word of ['Deposit', 'Withdraw', 'Close']) {
      const t = r.root.findAll((n: Node) => (n.type as unknown) === 'Text' && deepText(n) === word)[0];
      expect(Number(flat(t.props.style).fontSize)).toBeGreaterThanOrEqual(responsiveFontSize.sm);
    }
    act(() => r.unmount());
  });
});

describe('A11Y-6: money-sheet chips say which option is selected', () => {
  it('BuyPropertyModal down payment and term are radios with checked state', () => {
    const state = createTestGameState();
    const property = { id: 'p1', name: 'City Apartment', price: 180000, weeklyHappiness: 0, weeklyEnergy: 0, owned: false } as unknown as GameState['realEstate'][number];
    const { renderer, unmount } = mountWith(
      state,
      <BuyPropertyModal visible property={property} gameState={state} weeklyIncome={2000} darkMode onClose={() => undefined} onConfirm={() => undefined} />,
    );
    const radios = renderer.root.findAll((n: Node) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
    const down = radios.filter((n) => String(n.props.accessibilityLabel).startsWith('Down payment'));
    expect(down.length).toBeGreaterThan(1);
    expect(down.filter((n) => n.props.accessibilityState?.checked === true)).toHaveLength(1);
    expect(renderer.root.findAll((n: Node) => n.props.accessibilityRole === 'radiogroup').length).toBeGreaterThan(0);
    unmount();
  });
});
