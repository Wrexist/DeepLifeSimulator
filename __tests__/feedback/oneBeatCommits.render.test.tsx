/**
 * Immersive 2 Stage C cleanup: one beat per thing that happens.
 *
 * - A Market buy that gets the AcquireSheet (the shared `purchaseGetsMoment`
 *   rule) is announced by the sheet's `purchase` cue at the land, so `buyItem`
 *   stays silent at the tap. A small buy keeps its one `commit` cue.
 * - `haveChild` no longer cues: its one caller opens the 'expecting'
 *   FamilyStepMoment, which fires its own cue at the land.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import { useItemActions } from '@/contexts/game/ItemActionsContext';
import { useSocialActions } from '@/contexts/game/SocialActionsContext';
import type { GameState, Relationship } from '@/contexts/game/types';
import { itemPurchaseGetsMoment } from '@/lib/market/acquireMoment';
import { createTestGameState } from '../helpers/createTestGameState';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import { cue } from '@/utils/cue';

jest.mock('@/utils/cue', () => ({
  ...jest.requireActual('@/utils/cue'),
  cue: jest.fn(),
}));

type Api = { buyItem: (id: string) => boolean; haveChild: (id: string) => { success: boolean } };
let api: Api;
let getState: () => GameState;

function Probe({ mutate }: { mutate: (s: GameState) => GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  const { buyItem } = useItemActions();
  const { haveChild } = useSocialActions();
  api = { buyItem, haveChild };
  useEffect(() => { set(mutate); }, [mutate, set]);
  return null;
}

const withMoney = (money: number) => (s: GameState): GameState => ({
  ...s,
  stats: { ...s.stats, money },
  items: s.items.map((i) => ({ ...i, owned: false })),
});
const commitCalls = () => (cue as jest.Mock).mock.calls.filter(([e]) => e === 'commit').length;

beforeEach(() => { (cue as jest.Mock).mockClear(); });

describe('itemPurchaseGetsMoment', () => {
  it('reads the charged price against the cash before the buy', () => {
    const base = createTestGameState();
    expect(itemPurchaseGetsMoment(withMoney(6_000)(base), 'computer')).toBe(true);
    expect(itemPurchaseGetsMoment(withMoney(100_000)(base), 'bike')).toBe(false);
    expect(itemPurchaseGetsMoment(base, 'no-such-item')).toBe(false);
  });
});

describe('buyItem: one beat', () => {
  it('a buy that gets the AcquireSheet does not also cue at the tap', () => {
    const mutate = withMoney(6_000);
    const view = renderWithProviders(<Probe mutate={mutate} />);
    act(() => {});
    let ok = false;
    act(() => { ok = api.buyItem('computer'); });
    expect(ok).toBe(true);
    expect(getState().items.find((i) => i.id === 'computer')!.owned).toBe(true);
    expect(commitCalls()).toBe(0);
    view.unmount();
  });

  it('a small buy keeps its one commit cue', () => {
    const mutate = withMoney(100_000);
    const view = renderWithProviders(<Probe mutate={mutate} />);
    act(() => {});
    act(() => { api.buyItem('bike'); });
    expect(getState().items.find((i) => i.id === 'bike')!.owned).toBe(true);
    expect(commitCalls()).toBe(1);
    view.unmount();
  });
});

describe('haveChild: one beat', () => {
  const PARTNER: Relationship = {
    id: 'lover_alex',
    name: 'Alex',
    type: 'partner',
    relationshipScore: 90,
    personality: 'Warm',
    gender: 'male',
    age: 31,
    livingTogether: true,
  };
  const withPartner = (s: GameState): GameState => ({
    ...s,
    weeksLived: 200,
    date: { ...s.date, age: 30 },
    stats: { ...s.stats, money: 50_000 },
    relationships: [PARTNER],
    family: { ...s.family, spouse: undefined, children: [] },
  });

  it('a successful pregnancy starts without a tap cue (the moment fires its own)', () => {
    const view = renderWithProviders(<Probe mutate={withPartner} />);
    act(() => {});
    let result = { success: false };
    act(() => { result = api.haveChild(PARTNER.id); });
    expect(result.success).toBe(true);
    expect(getState().relationships.find((r) => r.id === PARTNER.id)?.isPregnant).toBe(true);
    expect(cue).not.toHaveBeenCalled();
    view.unmount();
  });
});
