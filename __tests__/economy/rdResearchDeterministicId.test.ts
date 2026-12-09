/**
 * RACE-3 (swarm pass 2): the research project id feeds the breakthrough roll
 * key (`research:${company.id}:${project.id}:breakthrough`). It was
 * `research_${technologyId}_${Date.now()}`, so reloading a save and starting
 * the same project in the same week drew a fresh roll at a permanent 2x/3x
 * company income multiplier. The id is now a function of the technology and
 * the week, so the same start replays the same outcome.
 */
import { startResearch } from '@/contexts/game/actions/RDActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { TECHNOLOGIES } from '@/lib/rd/technologyTree';
import { createTestGameState } from '../helpers/createTestGameState';
import type { Company, GameState } from '@/contexts/game/types';

const COMPANY_ID = 'co-1';
const tech = TECHNOLOGIES.find((t) => t.prerequisites.length === 0)!;

function withLab(): GameState {
  const base = createTestGameState();
  return createTestGameState({
    weeksLived: 640,
    stats: { ...base.stats, money: 50_000_000 },
    companies: [{
      id: COMPANY_ID,
      name: 'Acme',
      type: tech.companyTypes?.[0] ?? 'factory',
      unlockedTechnologies: [],
      rdLab: { type: 'cutting_edge', builtWeek: 600, researchProjects: [], completedResearch: [] },
    } as unknown as Company],
  });
}

function startUnderClock(nowMs: number): string {
  const snapshot = withLab();
  let state = snapshot;
  const setState = ((update: React.SetStateAction<GameState>) => {
    if (typeof update !== 'function') throw new Error('non-functional updater');
    state = update(state);
  }) as React.Dispatch<React.SetStateAction<GameState>>;
  const spy = jest.spyOn(Date, 'now').mockReturnValue(nowMs);
  try {
    const r = startResearch(snapshot, setState, COMPANY_ID, tech.id, { updateMoney });
    expect(r.success).toBe(true);
  } finally {
    spy.mockRestore();
  }
  const projects = state.companies?.find((c) => c.id === COMPANY_ID)?.rdLab?.researchProjects ?? [];
  expect(projects).toHaveLength(1);
  return projects[0].id;
}

describe('RACE-3 - a research project id does not depend on the wall clock', () => {
  it('the same start in the same week yields the same id under two clocks', () => {
    const a = startUnderClock(1_700_000_000_000);
    const b = startUnderClock(1_800_000_000_123);
    expect(a).toBe(b);
    expect(a).toBe(`research_${tech.id}_640`);
  });
});
