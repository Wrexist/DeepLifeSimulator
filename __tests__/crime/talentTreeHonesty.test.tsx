/**
 * UX-2: crime talent nodes promised "+10%" … "+50%" while the job math adds a
 * flat +5% per talent, and "2 pt"/"3 pt" nodes took 1 point because the budget
 * counted nodes. Node copy and point costs now come from JobActions.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Pressable } from 'react-native';
import {
  CRIME_TALENT_POINT_COSTS,
  TALENT_SUCCESS_BONUS_PCT,
  availableCrimeTalentPoints,
  crimeTalentMoneyCost,
  crimeTalentPointCost,
  resolveCrimeTalentUnlock,
  spentCrimeTalentPoints,
} from '@/contexts/game/actions/JobActions';
import SkillTalentTree, { TALENT_TREES } from '@/components/SkillTalentTree';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

const mockUnlock = jest.fn(() => ({ success: true, message: 'Talent unlocked.' }));
const mockSave = jest.fn();
const mockShowWarning = jest.fn();
const mockShowSuccess = jest.fn();
let mockState = createTestGameState();
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState, unlockCrimeSkillUpgrade: mockUnlock, saveGame: mockSave }),
}));
jest.mock('@/contexts/ToastContext', () => ({
  useToast: () => ({ showSuccess: mockShowSuccess, showWarning: mockShowWarning, showError: jest.fn(), showInfo: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const allNodes = Object.values(TALENT_TREES).flatMap((t) => t.nodes);

/** The Pressable whose subtree carries exactly this text. */
const pressableWithText = (root: ReactTestRenderer['root'], text: string) =>
  root.findAll((n) => n.type === Pressable && typeof n.props.onPress === 'function'
    && n.findAll((c) => [].concat(c.props?.children ?? []).join('') === text).length > 0)
    .pop();

describe('talent node copy matches the job math', () => {
  it.each(allNodes.map((n) => [n.id, n]))('%s', (_id, node) => {
    const pcts = [...node.effect.matchAll(/\+(\d+)% \w+ success/g)].map((m) => Number(m[1]));
    expect(pcts).toEqual([TALENT_SUCCESS_BONUS_PCT]);
  });

  it('every tree node has a cost in the shared table, and the label uses it', () => {
    for (const node of allNodes) {
      expect(CRIME_TALENT_POINT_COSTS[node.id]).toBeDefined();
      expect(node.pointsCost).toBe(crimeTalentPointCost(node.id));
    }
  });
});

describe('the points budget sums point costs', () => {
  it('a 3 pt node takes 3 points', () => {
    const before = spentCrimeTalentPoints(['silentStep', 'shadowBlend', 'ghost', 'nightMaster']);
    const after = spentCrimeTalentPoints(['silentStep', 'shadowBlend', 'ghost', 'nightMaster', 'shadowLord']);
    expect(after - before).toBe(3);
  });
  it('a full tree costs exactly the points a level-9 skill has', () => {
    for (const tree of Object.values(TALENT_TREES)) {
      expect(spentCrimeTalentPoints(tree.nodes.map((n) => n.id))).toBe(availableCrimeTalentPoints(9));
    }
  });
  it('a duplicated id counts once', () => {
    expect(spentCrimeTalentPoints(['silentStep', 'silentStep'])).toBe(1);
  });
});

describe('SkillTalentTree close button', () => {
  it('has a hitSlop that takes the 32pt button to at least 44pt', () => {
    mockState = createTestGameState();
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(<SkillTalentTree skillId="stealth" visible onClose={() => {}} />);
    });
    const close = tree!.root.findAll(
      (n) => n.type === Pressable && n.props.accessibilityLabel === 'Close',
    )[0];
    expect(close).toBeDefined();
    const slop = close.props.hitSlop as { top: number; bottom: number; left: number; right: number };
    expect(32 + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    expect(32 + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    act(() => tree!.unmount());
  });
});

describe('the unlock gate checks the same budget', () => {
  it('resolveCrimeTalentUnlock re-checks summed points on prev', () => {
    // Level 3 stealth has 2 points; silentStep (1) + shadowBlend (1) spend them.
    const base = createTestGameState();
    const s = createTestGameState({
      stats: { ...base.stats, money: 10_000 },
      crimeSkills: { ...base.crimeSkills, stealth: { ...base.crimeSkills.stealth, level: 3, upgrades: ['silentStep', 'shadowBlend'] } },
    });
    const r = resolveCrimeTalentUnlock(s, 'stealth', 'ghost');
    expect(r.success).toBe(false);
    expect(r.state).toBe(s);
  });
});

describe('WLP-6: unlocking with too little cash', () => {
  const lowCash = () => {
    const base = createTestGameState();
    return createTestGameState({
      stats: { ...base.stats, money: 50 },
      crimeSkills: { ...base.crimeSkills, stealth: { ...base.crimeSkills.stealth, level: 3, upgrades: [] } },
    });
  };

  it('the gate refuses with a message that names the cash, and charges nothing', () => {
    const s = lowCash();
    const r = resolveCrimeTalentUnlock(s, 'stealth', 'silentStep');
    expect(r.success).toBe(false);
    expect(r.message).toMatch(/\$50 more/);
    expect(r.state).toBe(s);
  });

  it('the gate re-checks the requires chain, not only the UI', () => {
    const base = createTestGameState();
    const s = createTestGameState({
      stats: { ...base.stats, money: 10_000 },
      crimeSkills: { ...base.crimeSkills, stealth: { ...base.crimeSkills.stealth, level: 3, upgrades: [] } },
    });
    expect(resolveCrimeTalentUnlock(s, 'stealth', 'ghost').success).toBe(false);
    const ok = resolveCrimeTalentUnlock(s, 'stealth', 'silentStep');
    expect(ok.success).toBe(true);
    expect(ok.state.stats.money).toBe(10_000 - crimeTalentMoneyCost('silentStep'));
    expect(ok.state.crimeSkills.stealth.upgrades).toEqual(['silentStep']);
    // A second commit of the same node (a same-batch double tap) changes nothing.
    expect(resolveCrimeTalentUnlock(ok.state, 'stealth', 'silentStep').state).toBe(ok.state);
  });

  it('the tree offers no Unlock CTA and says how much cash is missing', () => {
    mockState = lowCash();
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(<SkillTalentTree skillId="stealth" visible onClose={() => {}} />);
    });
    const node = pressableWithText(tree!.root, 'Silent Step')!;
    expect(node).toBeDefined();
    act(() => node.props.onPress());
    expect(pressableWithText(tree!.root, 'Unlock Silent Step')).toBeUndefined();
    expect(JSON.stringify(tree!.toJSON())).toContain('Need $50 more');
    act(() => tree!.unmount());
  });

  it('a successful unlock toasts and saves', () => {
    const base = createTestGameState();
    mockState = createTestGameState({
      stats: { ...base.stats, money: 10_000 },
      crimeSkills: { ...base.crimeSkills, stealth: { ...base.crimeSkills.stealth, level: 3, upgrades: [] } },
    });
    mockSave.mockClear();
    let tree: ReactTestRenderer | undefined;
    act(() => {
      tree = create(<SkillTalentTree skillId="stealth" visible onClose={() => {}} />);
    });
    const node = pressableWithText(tree!.root, 'Silent Step')!;
    act(() => node.props.onPress());
    const cta = pressableWithText(tree!.root, 'Unlock Silent Step');
    expect(cta).toBeDefined();
    act(() => cta!.props.onPress());
    expect(mockUnlock).toHaveBeenCalledWith('stealth', 'silentStep');
    expect(mockSave).toHaveBeenCalled();
    act(() => tree!.unmount());
  });
});
