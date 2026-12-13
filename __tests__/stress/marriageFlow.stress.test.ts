/**
 * Marriage Lifecycle Stress Test
 *
 * Drives the full romantic-relationship lifecycle through the real provider:
 *
 *   start  → goOnDate (multiple)  → giveGift (multiple)
 *          → proposeMarriage (engaged)
 *          → planWedding (with deposit)
 *          → advance weeks
 *          → executeWedding (spouse)
 *          → haveChild + nameChild
 *          → fileDivorce (settlement + cooldown)
 *
 * Plus branch coverage:
 *   - propose rejected (low relationship score)
 *   - propose without ring
 *   - planWedding while already planned
 *   - executeWedding before scheduled week
 *   - divorce cooldown enforcement
 *   - cancelEngagement
 *   - breakUpWithPartner
 *
 * Every action uses LIB-style deps (per the DatingActions Signature Trap in
 * CLAUDE.md) and asserts the resulting state stays JSON-safe + passes
 * validateGameState.
 */

import React from 'react';
import { GameProvider } from '@/contexts/game/GameProvider';
import {
  useGameState,
  useGameActions,
  useMoneyActions,
  useSocialActions,
} from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState, Relationship } from '@/contexts/game/types';
import { validateGameState } from '@/utils/saveValidation';

jest.mock('@/utils/saveQueue', () => ({
  saveQueue: {
    addToQueue: jest.fn().mockResolvedValue(undefined),
    forceSave: jest.fn().mockResolvedValue(undefined),
    flushQueue: jest.fn().mockResolvedValue(undefined),
    restoreOnStartup: jest.fn().mockResolvedValue(undefined),
    setToastCallback: jest.fn(),
    getStatus: jest.fn(() => ({ queueLength: 0, isProcessing: false })),
  },
  queueSave: jest.fn().mockResolvedValue(undefined),
  forceSave: jest.fn().mockResolvedValue(undefined),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');

const { act } = TestRenderer;
const h = React.createElement;

// ──────────────────── Probe ────────────────────────────────────────────────

type Probe = {
  state: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  money: ReturnType<typeof useMoneyActions>;
  social: ReturnType<typeof useSocialActions>;
  game: ReturnType<typeof useGameActions>;
};

let captured: Probe | null = null;

function ProbeComponent() {
  const { gameState, setGameState } = useGameState();
  const money = useMoneyActions();
  const social = useSocialActions();
  const game = useGameActions();
  captured = { state: gameState, setGameState, money, social, game };
  return null;
}

function mountGame() {
  captured = null;
  let root: any;
  act(() => {
    root = TestRenderer.create(
      h(UIUXProvider as any, null, h(GameProvider as any, null, h(ProbeComponent)))
    );
  });
  return { root };
}

function deepCheck(state: unknown, path = 'root'): string[] {
  const issues: string[] = [];
  const seen = new WeakSet();
  const walk = (v: unknown, p: string) => {
    if (v === null || v === undefined) return;
    if (typeof v === 'number') {
      if (Number.isNaN(v)) issues.push(`NaN at ${p}`);
      if (!Number.isFinite(v)) issues.push(`Infinity at ${p}`);
      return;
    }
    if (typeof v === 'function') { issues.push(`function at ${p}`); return; }
    if (typeof v === 'object') {
      const obj = v as object;
      if (seen.has(obj)) return; // structural sharing OK
      seen.add(obj);
      if (Array.isArray(obj)) obj.forEach((x, i) => walk(x, `${p}[${i}]`));
      else for (const k of Object.keys(obj)) walk((obj as Record<string, unknown>)[k], `${p}.${k}`);
    }
  };
  walk(state, path);
  return issues;
}

function assertClean(stage: string) {
  const issues = deepCheck(captured!.state);
  if (issues.length) throw new Error(`[${stage}] corruption: ${issues.slice(0, 5).join('; ')}`);
  const v = validateGameState(captured!.state);
  if (!v.valid) throw new Error(`[${stage}] validateGameState: ${v.errors.join('; ')}`);
}

/** Inject a fresh romantic partner into state and seed money + good relationship score. */
function seedPartner(id = 'lover_alex', score = 80) {
  act(() => {
    captured!.setGameState(prev => ({
      ...prev,
      stats: {
        ...prev.stats,
        money: 2_000_000,
        gems: 100_000,
        happiness: 100,
        energy: 100,
        reputation: 100,
      },
      weeksLived: 200,
      date: { ...prev.date, age: 25, year: 2030 },
      relationships: [
        ...(prev.relationships || []).filter(r => r.id !== id),
        {
          id,
          name: 'Alex',
          type: 'partner',
          relationshipScore: score,
          personality: 'caring',
          gender: 'female',
          age: 24,
          datesCount: 15,
          giftsReceived: 5,
        } as Relationship,
      ],
    }));
  });
}

// ──────────────────── Tests ────────────────────────────────────────────────

describe('Marriage Lifecycle - full dating → wedding → divorce flow', () => {
  jest.setTimeout(120_000);
  let mounted: { root: any } | null = null;

  afterEach(() => {
    if (mounted) {
      act(() => mounted!.root.unmount());
      mounted = null;
    }
    captured = null;
  });

  it('Dating: goOnDate updates dates count and relationship score', async () => {
    mounted = mountGame();
    seedPartner();
    const { goOnDate } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    const before = captured!.state.relationships?.find(r => r.id === 'lover_alex')!;
    act(() => { goOnDate(captured!.state, captured!.setGameState, 'lover_alex', 'dinner', deps); });
    const after = captured!.state.relationships?.find(r => r.id === 'lover_alex')!;
    expect(after.relationshipScore).toBeGreaterThanOrEqual(before.relationshipScore);
    expect((after.datesCount || 0)).toBeGreaterThan((before.datesCount || 0));
    assertClean('goOnDate');
  });

  it('Dating: giveGift caps at 2 per week per partner', async () => {
    mounted = mountGame();
    seedPartner();
    const { giveGift } = await import('@/contexts/game/actions/DatingActions');

    let r1: { success: boolean; message: string } = { success: false, message: '' };
    let r2: { success: boolean; message: string } = { success: false, message: '' };
    let r3: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { r1 = giveGift(captured!.state, captured!.setGameState, 'lover_alex', 'flowers'); });
    act(() => { r2 = giveGift(captured!.state, captured!.setGameState, 'lover_alex', 'flowers'); });
    act(() => { r3 = giveGift(captured!.state, captured!.setGameState, 'lover_alex', 'flowers'); });
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(r3.success).toBe(false); // 3rd gift this week - rejected
    assertClean('giveGift cap');
  });

  it('Engagement: propose with ring - accepts at high score', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95); // high score → guaranteed success
    const { proposeMarriage } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    let result: { success: boolean; message: string; accepted: boolean } = { success: false, message: '', accepted: false };
    act(() => { result = proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    expect(result.success).toBe(true);
    expect(result.accepted).toBe(true);

    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex')!;
    expect(partner.engagementWeek).toBeDefined();
    expect(partner.engagementRing).toBeDefined();
    assertClean('proposeMarriage accepted');
  });

  it('Engagement: propose at low score is rejected by gating (relationshipScore < 60)', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 40);
    const { proposeMarriage } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    let result: { success: boolean; message: string; accepted: boolean } = { success: false, message: '', accepted: false };
    act(() => { result = proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    expect(result.success).toBe(false);
    expect(result.accepted).toBe(false);
    // Partner should NOT be engaged
    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(partner?.engagementWeek).toBeUndefined();
    assertClean('proposeMarriage low score');
  });

  it('Engagement: propose with unknown ring returns structured error', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    let result: { success: boolean; message: string; accepted: boolean } = { success: false, message: '', accepted: false };
    act(() => { result = proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'nonexistent_ring' as never, deps); });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Ring not found/i);
    assertClean('proposeMarriage unknown ring');
  });

  // ── FULL MARRIAGE LIFECYCLE ───────────────────────────────────────────
  it('Full lifecycle: propose → plan wedding → execute wedding → spouse', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding, executeWedding } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    // 1. Propose.
    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.engagementWeek).toBeDefined();
    assertClean('after propose');

    // 2. Plan wedding 4 weeks out.
    let planResult: { success: boolean; message: string; plan?: unknown } = { success: false, message: '' };
    act(() => {
      planResult = planWedding(
        captured!.state, captured!.setGameState, 'lover_alex', 'courthouse',
        8, 4, { catering: false, photography: false, music: false, decorations: false }
      );
    });
    expect(planResult.success).toBe(true);
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.weddingPlanned).toBeDefined();
    assertClean('after planWedding');

    // 3. Try to execute before scheduled week - must reject.
    let earlyResult: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { earlyResult = executeWedding(captured!.state, captured!.setGameState, 'lover_alex', deps); });
    expect(earlyResult.success).toBe(false);
    expect(earlyResult.message).toMatch(/until week/i);

    // 4. Advance the clock past scheduled week.
    act(() => captured!.setGameState(prev => ({ ...prev, weeksLived: (prev.weeksLived || 0) + 10 })));

    // 5. Execute wedding.
    let result: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { result = executeWedding(captured!.state, captured!.setGameState, 'lover_alex', deps); });
    expect(result.success).toBe(true);
    const spouse = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(spouse?.type).toBe('spouse');
    expect(spouse?.marriageWeek).toBeDefined();
    expect(spouse?.engagementWeek).toBeUndefined(); // cleared
    expect(spouse?.weddingPlanned).toBeUndefined(); // cleared
    expect(spouse?.livingTogether).toBe(true);
    expect(captured!.state.family?.spouse?.id).toBe('lover_alex');
    assertClean('after executeWedding');
  });

  it('Wedding: cannot plan two weddings for the same partner', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    act(() => { planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'courthouse', 8, 4, {}); });

    let second: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { second = planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'beach_sunset', 30, 6, {}); });
    expect(second.success).toBe(false);
    expect(second.message).toMatch(/already planned/i);
    assertClean('duplicate planWedding rejected');
  });

  it('Wedding: planWedding rejects unknown venue', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });

    let result: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { result = planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'nonexistent_venue' as never, 20, 4, {}); });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Venue not found/i);
  });

  it('Wedding: planWedding rejects guest count over venue capacity', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });

    let result: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { result = planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'courthouse', 999999, 4, {}); });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/accommodate/i);
  });

  // ── DIVORCE ───────────────────────────────────────────────────────────
  it('Divorce: fileDivorce on spouse removes spouse and applies settlement', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding, executeWedding, fileDivorce, calculateDivorceCosts } =
      await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    act(() => { planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'courthouse', 8, 1, {}); });
    act(() => captured!.setGameState(prev => ({ ...prev, weeksLived: (prev.weeksLived || 0) + 5 })));
    act(() => { executeWedding(captured!.state, captured!.setGameState, 'lover_alex', deps); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.type).toBe('spouse');

    // Preview divorce costs.
    const costs = calculateDivorceCosts(captured!.state, 'lover_alex');
    expect(costs).not.toBeNull();
    expect(costs!.settlement).toBeGreaterThanOrEqual(0);
    expect(costs!.netWorth).toBeGreaterThanOrEqual(0);

    // Advance past divorce cooldown if previously divorced (fresh state has none).
    let divorceResult: { success: boolean; message: string; settlement?: number } = { success: false, message: '' };
    act(() => { divorceResult = fileDivorce(captured!.state, captured!.setGameState, 'lover_alex', deps); });
    expect(divorceResult.success).toBe(true);

    // Spouse is gone from family.
    expect(captured!.state.family?.spouse).toBeUndefined();
    // Player keeps a sane money state.
    expect(captured!.state.stats.money).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(captured!.state.stats.money)).toBe(true);
    assertClean('after fileDivorce');
  });

  it('Divorce: cooldown blocks repeated divorces within 26 weeks', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding, executeWedding, fileDivorce } =
      await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    act(() => { planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'courthouse', 8, 1, {}); });
    act(() => captured!.setGameState(prev => ({ ...prev, weeksLived: (prev.weeksLived || 0) + 5 })));
    act(() => { executeWedding(captured!.state, captured!.setGameState, 'lover_alex', deps); });
    act(() => { fileDivorce(captured!.state, captured!.setGameState, 'lover_alex', deps); });

    // Manually re-add a spouse - would only happen via remarry in real gameplay.
    act(() => {
      captured!.setGameState(prev => ({
        ...prev,
        relationships: [
          ...(prev.relationships || []),
          { id: 'rebound', name: 'Robin', type: 'spouse', relationshipScore: 80, personality: 'cool', gender: 'male', age: 30, marriageWeek: prev.weeksLived || 0 } as Relationship,
        ],
        family: { ...prev.family, spouse: { id: 'rebound', name: 'Robin', type: 'spouse', relationshipScore: 80, personality: 'cool', gender: 'male', age: 30 } as Relationship, children: prev.family?.children || [] },
      }));
    });

    let result: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { result = fileDivorce(captured!.state, captured!.setGameState, 'rebound', deps); });
    expect(result.success).toBe(false);
    expect(result.message).toMatch(/wait/i);
  });

  // ── ENGAGEMENT CANCEL ─────────────────────────────────────────────────
  it('Engagement: cancelEngagement clears engagement state', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, cancelEngagement } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.engagementWeek).toBeDefined();

    const { updateStats: libUpdateStatsForCancel } = await import('@/contexts/game/actions/StatsActions');
    act(() => { cancelEngagement(captured!.state, captured!.setGameState, 'lover_alex', { updateStats: libUpdateStatsForCancel }); });
    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(partner?.engagementWeek).toBeUndefined();
    expect(partner?.engagementRing).toBeUndefined();
    assertClean('after cancelEngagement');
  });

  // ── HOOK SURFACE: useSocialActions ────────────────────────────────────
  it('Hook surface: useSocialActions.executeWedding routes through real lib correctly', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    const { proposeMarriage, planWedding } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });

    let planResult: { success: boolean; message: string } = { success: false, message: '' };
    act(() => { planResult = planWedding(captured!.state, captured!.setGameState, 'lover_alex', 'courthouse', 8, 1, {}); });
    expect(planResult.success).toBe(true);

    act(() => captured!.setGameState(prev => ({ ...prev, weeksLived: (prev.weeksLived || 0) + 5 })));

    // Now route through the hook (mirrors what the UI button does).
    act(() => { captured!.social.executeWedding('lover_alex'); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.type).toBe('spouse');
    expect(captured!.state.family?.spouse?.id).toBe('lover_alex');
    assertClean('hook executeWedding');
  });

  // ── PREGNANCY / CHILDREN ───────────────────────────────────────────────
  it('haveChild: starts pregnancy on a partner with high relationship score', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    act(() => { captured!.setGameState(prev => ({ ...prev, relationships: prev.relationships.map(r => r.id === 'lover_alex' ? { ...r, livingTogether: true } : r) })); });
    let result: { success: boolean; title: string; message: string } | undefined;
    act(() => { result = captured!.social.haveChild('lover_alex'); });

    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(partner?.isPregnant).toBe(true);
    // WLP-7 / TXT-5: the outcome is RETURNED for the screen to show in the game
    // alert - plain copy, no emoji, no "!", the due date from the constant.
    expect(result?.success).toBe(true);
    expect(result?.title).toBe('Baby on the way');
    expect(result?.message).toMatch(/is due in about 10 weeks\.$/);
    expect(`${result?.title} ${result?.message}`).not.toMatch(/[!\p{Extended_Pictographic}]/u);
    expect(partner?.pregnancyChildName).toBeDefined();
    expect(['male', 'female']).toContain(partner?.pregnancyChildGender);
    expect(partner?.pregnancyStartWeek).toBeDefined();
    assertClean('haveChild started');
  });

  it('haveChild: the child conceived is a function of the life, not of Math.random (SOC2-3)', () => {
    const conceive = (randomValue: number) => {
      const spy = jest.spyOn(Math, 'random').mockReturnValue(randomValue);
      try {
        mounted = mountGame();
        seedPartner('lover_alex', 90);
        act(() => { captured!.setGameState(prev => ({ ...prev, relationships: prev.relationships.map(r => r.id === 'lover_alex' ? { ...r, livingTogether: true } : r) })); });
        act(() => { captured!.social.haveChild('lover_alex'); });
        const p = captured!.state.relationships?.find(r => r.id === 'lover_alex');
        return { name: p?.pregnancyChildName, gender: p?.pregnancyChildGender };
      } finally {
        spy.mockRestore();
        if (mounted) act(() => mounted!.root.unmount());
        mounted = null;
      }
    };
    const first = conceive(0.01);
    const second = conceive(0.99);
    expect(first.name).toBeDefined();
    expect(second).toEqual(first);
  });

  it('haveChild: refuses when relationship score < 70', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 60);
    act(() => { captured!.social.haveChild('lover_alex'); });
    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(partner?.isPregnant).toBeFalsy();
    assertClean('haveChild rejected low score');
  });

  it('haveChild: refuses when money < $5000', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    act(() => { captured!.setGameState(prev => ({ ...prev, relationships: prev.relationships.map(r => r.id === 'lover_alex' ? { ...r, livingTogether: true } : r) })); });
    act(() => captured!.setGameState(prev => ({ ...prev, stats: { ...prev.stats, money: 1000 } })));
    let result: { success: boolean; title: string; message: string } | undefined;
    act(() => { result = captured!.social.haveChild('lover_alex'); });
    const partner = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    expect(partner?.isPregnant).toBeFalsy();
    // The refusal comes back with the production gate's reason, for the game alert.
    expect(result?.success).toBe(false);
    expect(result?.title).toBe('Family planning');
    expect(result?.message.length).toBeGreaterThan(0);
    assertClean('haveChild rejected low money');
  });

  it('haveChild: refuses second pregnancy while already pregnant', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    act(() => { captured!.setGameState(prev => ({ ...prev, relationships: prev.relationships.map(r => r.id === 'lover_alex' ? { ...r, livingTogether: true } : r) })); });
    act(() => { captured!.social.haveChild('lover_alex'); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.isPregnant).toBe(true);

    // Try again immediately - must not start a second pregnancy.
    const beforeCount = captured!.state.relationships?.find(r => r.id === 'lover_alex')?.pregnancyStartWeek;
    act(() => { captured!.social.haveChild('lover_alex'); });
    const afterCount = captured!.state.relationships?.find(r => r.id === 'lover_alex')?.pregnancyStartWeek;
    expect(afterCount).toBe(beforeCount);
    assertClean('haveChild double-attempt blocked');
  });

  // ── ANNIVERSARY ────────────────────────────────────────────────────────
  // checkAnniversary is currently exported but unused anywhere in the codebase.
  // We pin its signature + return shape so any future caller has a known
  // contract, and so dead-code-removal stays a deliberate choice.
  it('checkAnniversary: fires on exact-year boundary, no-ops otherwise', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    const { checkAnniversary } = await import('@/contexts/game/actions/DatingActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateStats: libUpdateStats };

    // Mark partner as married 52 weeks ago - exact 1-year anniversary.
    act(() => captured!.setGameState(prev => ({
      ...prev,
      weeksLived: 252,
      week: 4,
      relationships: (prev.relationships || []).map(r =>
        r.id === 'lover_alex'
          ? { ...r, type: 'spouse' as const, marriageWeek: 200, anniversaryWeek: 200 }
          : r
      ),
    })));

    let result: { isAnniversary: boolean; yearsMarried?: number } | undefined;
    act(() => { result = checkAnniversary(captured!.state, captured!.setGameState, deps); });
    expect(result).toBeDefined();
    expect(result!.isAnniversary).toBe(true);
    expect(result!.yearsMarried).toBe(1);
    assertClean('checkAnniversary anniversary week');

    // Move 1 week off the anniversary - must NOT fire.
    act(() => captured!.setGameState(prev => ({ ...prev, weeksLived: (prev.weeksLived || 0) + 1 })));
    let nonResult: { isAnniversary: boolean; yearsMarried?: number } | undefined;
    act(() => { nonResult = checkAnniversary(captured!.state, captured!.setGameState, deps); });
    expect(nonResult!.isAnniversary).toBe(false);
  });

  // ── MULTI-PARTNER EXPLOITS ─────────────────────────────────────────────
  it('Engagement: existing engagement blocks engaging a second partner (anti-bigamy)', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    // Add a second potential partner.
    act(() => captured!.setGameState(prev => ({
      ...prev,
      relationships: [
        ...(prev.relationships || []),
        { id: 'lover_bob', name: 'Bob', type: 'partner', relationshipScore: 95, personality: 'kind', gender: 'male', age: 26, datesCount: 15 } as Relationship,
      ],
    })));

    const { proposeMarriage } = await import('@/contexts/game/actions/DatingActions');
    const { updateMoney: libUpdateMoney } = await import('@/contexts/game/actions/MoneyActions');
    const { updateStats: libUpdateStats } = await import('@/contexts/game/actions/StatsActions');
    const deps = { updateMoney: libUpdateMoney, updateStats: libUpdateStats };

    // Engage Alex.
    act(() => { proposeMarriage(captured!.state, captured!.setGameState, 'lover_alex', 'classic_solitaire', deps); });
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.engagementWeek).toBeDefined();

    // Try to also engage Bob - the anti-bigamy guard must reject the second
    // proposal outright: no engagement, no ring charge.
    const moneyBefore = captured!.state.stats.money;
    let second: { success: boolean; message: string; accepted: boolean } | undefined;
    act(() => { second = proposeMarriage(captured!.state, captured!.setGameState, 'lover_bob', 'classic_solitaire', deps); });
    const alex = captured!.state.relationships?.find(r => r.id === 'lover_alex');
    const bob = captured!.state.relationships?.find(r => r.id === 'lover_bob');
    expect(second!.success).toBe(false);
    expect(second!.accepted).toBe(false);
    expect(second!.message).toContain('already with Alex');
    expect(alex?.engagementWeek).toBeDefined(); // first engagement intact
    expect(bob?.engagementWeek).toBeUndefined(); // second proposal rejected
    expect(captured!.state.stats.money).toBe(moneyBefore); // no ring charge
    assertClean('multi-engagement blocked');
  });

  it('Move-in: cannot move in with a second partner while living with one (anti-bigamy)', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 95);
    // Alex already lives with the player; Bob is a second high-score partner.
    act(() => captured!.setGameState(prev => ({
      ...prev,
      relationships: [
        ...(prev.relationships || []).map(r =>
          r.id === 'lover_alex' ? { ...r, livingTogether: true } : r
        ),
        { id: 'lover_bob', name: 'Bob', type: 'partner', relationshipScore: 95, personality: 'kind', gender: 'male', age: 26, datesCount: 15 } as Relationship,
      ],
    })));

    // `!` because the assignment happens inside an `act()` callback, which
    // TypeScript's control-flow analysis cannot see through - `act` runs its
    // callback synchronously, so the variable really is assigned before it is
    // read, and the `expect(...).toBeDefined()` below is the runtime proof.
    // (Initialising to `undefined` instead narrows the variable to `void` and
    // breaks every downstream cast - measured, not guessed.)
    let result!: { success: boolean; message: string } | void;
    act(() => { result = captured!.game.moveInTogether('lover_bob'); });
    expect(result).toBeDefined();
    expect((result as { success: boolean; message: string }).success).toBe(false);
    expect((result as { success: boolean; message: string }).message).toContain('already with Alex');
    const bob = captured!.state.relationships?.find(r => r.id === 'lover_bob');
    expect(bob?.livingTogether).toBeFalsy();
    assertClean('second move-in blocked');
  });

  it('Spark promote: refuses a second partner while already with someone (anti-bigamy)', async () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);

    const { promoteMatchToRelationship } = await import('@/contexts/game/actions/SparkActions');
    // The exclusivity guard fires before the profile lookup, so a minimal
    // match stub is enough - state is never mutated on the refusal path.
    const stateWithMatch = {
      ...captured!.state,
      sparkApp: {
        ...captured!.state.sparkApp!,
        // A COMPLETE SparkMatch. The literal used to carry 3 of its 5 required
        // fields behind a whole-state cast; the guard under test
        // fires before the profile lookup, so the missing fields never
        // mattered - but the cast is what made that invisible.
        matches: [{
          id: 'match_1', profileId: 'profile_x', promoted: false,
          matchedWeek: 0, superLiked: false,
        }],
      },
    };

    const relCountBefore = captured!.state.relationships?.length ?? 0;
    let promote: { success: boolean; message: string; relationshipId?: string } | undefined;
    act(() => { promote = promoteMatchToRelationship(captured!.setGameState, stateWithMatch, 'match_1'); });
    expect(promote!.success).toBe(false);
    expect(promote!.message).toBe('You are already with Alex.');
    expect(promote!.relationshipId).toBeUndefined();
    expect(captured!.state.relationships?.length ?? 0).toBe(relCountBefore); // no partner appended
    assertClean('second promote blocked');
  });

  it('Hook surface: useSocialActions no longer exposes the unguarded breakUp (SOC2-4)', () => {
    // `breakUp` was a zero-caller twin of `breakUpWithPartner` with none of its
    // guards (pregnancy hold, single updater, Spark un-promote). Breaking up
    // goes through `breakUpWithPartner` only - covered by the M1 tests below.
    mounted = mountGame();
    expect('breakUp' in captured!.social).toBe(false);
    expect('startDating' in captured!.social).toBe(false);
    expect(typeof captured!.game.breakUpWithPartner).toBe('function');
  });

  // ── M1 (§4.4 gate→grant), 2026-08-16 architecture audit ──────────────────
  //
  // `breakUpWithPartner` and `moveInTogether` each applied their relationship
  // change in one updater and then fired `updateStats({ happiness: ±N })` as a
  // SECOND, unconditional dispatch. The relationship write is idempotent - the
  // partner is already gone / already moved in on the second pass - but the
  // stat dispatch is not, and the outer guard reads `gameStateRef`, which lags
  // by one commit. So a double-tap inside one React batch moved happiness twice
  // for one breakup / one move-in. Both stat deltas now live inside the same
  // updater, re-checked against `prev`, the way `proposeToPartner` does it.
  //
  // Both calls go in ONE `act()` on purpose: that is what keeps `gameStateRef`
  // stale between them, which is the whole mechanism being tested.
  it('M1: a same-batch double breakUpWithPartner costs happiness only once', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90); // seedPartner sets happiness to 100
    const happinessBefore = captured!.state.stats.happiness;
    expect(happinessBefore).toBe(100);

    act(() => {
      captured!.game.breakUpWithPartner('lover_alex');
      captured!.game.breakUpWithPartner('lover_alex');
    });

    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')).toBeUndefined();
    expect(captured!.state.stats.happiness).toBe(happinessBefore - 20); // not -40
    assertClean('double breakup');
  });

  it('M1: a same-batch double moveInTogether pays happiness only once', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    // Give the player a home to move into, and leave headroom under the
    // happiness clamp so a doubled +10 would actually be visible.
    //
    // `currentResidence: true` is load-bearing since Program 11: the move-in
    // gate reads `computeHousingWellbeing`, the same function the Chapter 2
    // housing goal reads, and that asks whether the player LIVES somewhere -
    // not merely whether they hold a deed. A property owned and let out is not
    // somewhere to move in together. (The gate used to walk `realEstate` for
    // `owned && status === 'owner'`, which also missed every v32 tenancy, so a
    // renting player was refused with "you need to ... rent a property".)
    act(() => {
      captured!.setGameState(prev => ({
        ...prev,
        stats: { ...prev.stats, happiness: 50 },
        realEstate: [
          ...(prev.realEstate || []),
          { id: 'home_1', name: 'Starter Home', owned: true, status: 'owner', currentResidence: true, purchasePrice: 100000, currentValue: 100000 } as unknown as NonNullable<GameState['realEstate']>[number],
        ],
      }));
    });
    const happinessBefore = captured!.state.stats.happiness;
    expect(happinessBefore).toBe(50);

    act(() => {
      captured!.game.moveInTogether('lover_alex');
      captured!.game.moveInTogether('lover_alex');
    });

    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')?.livingTogether).toBe(true);
    expect(captured!.state.stats.happiness).toBe(happinessBefore + 10); // not +20
    assertClean('double move-in');
  });

  it('M1: the single-tap happiness effects are unchanged', () => {
    mounted = mountGame();
    seedPartner('lover_alex', 90);
    act(() => {
      captured!.setGameState(prev => ({ ...prev, stats: { ...prev.stats, happiness: 50 } }));
    });

    act(() => { captured!.game.breakUpWithPartner('lover_alex'); });
    expect(captured!.state.stats.happiness).toBe(30);
    expect(captured!.state.relationships?.find(r => r.id === 'lover_alex')).toBeUndefined();
    assertClean('single breakup');
  });
});
