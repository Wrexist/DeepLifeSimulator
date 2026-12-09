/**
 * UX-2: crime talent nodes promised "+10%" … "+50%" while the job math adds a
 * flat +5% per talent, and "2 pt"/"3 pt" nodes took 1 point because the budget
 * counted nodes. Node copy and point costs now come from JobActions.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';
import {
  CRIME_TALENT_POINT_COSTS,
  TALENT_SUCCESS_BONUS_PCT,
  availableCrimeTalentPoints,
  crimeTalentPointCost,
  spentCrimeTalentPoints,
} from '@/contexts/game/actions/JobActions';
import SkillTalentTree, { TALENT_TREES } from '@/components/SkillTalentTree';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

const mockUnlock = jest.fn();
let mockState = createTestGameState();
jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({ gameState: mockState, unlockCrimeSkillUpgrade: mockUnlock }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const allNodes = Object.values(TALENT_TREES).flatMap((t) => t.nodes);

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
      (n) => n.type === TouchableOpacity && n.props.accessibilityLabel === 'Close',
    )[0];
    expect(close).toBeDefined();
    const slop = close.props.hitSlop as { top: number; bottom: number; left: number; right: number };
    expect(32 + slop.top + slop.bottom).toBeGreaterThanOrEqual(44);
    expect(32 + slop.left + slop.right).toBeGreaterThanOrEqual(44);
    act(() => tree!.unmount());
  });
});

describe('the unlock gate checks the same budget', () => {
  it('unlockCrimeSkillUpgrade re-checks summed points on prev', () => {
    const source = fs.readFileSync(path.join(__dirname, '..', '..', 'contexts/game/JobActionsContext.tsx'), 'utf8');
    expect(source).toMatch(
      /availableCrimeTalentPoints\(skill\.level\)\s*\n\s*- JobActions\.spentCrimeTalentPoints\(skill\.upgrades\);\s*\n\s*if \(remainingPoints < JobActions\.crimeTalentPointCost\(upgradeId\)\) \{\s*\n\s*return prevState;/,
    );
  });
});
