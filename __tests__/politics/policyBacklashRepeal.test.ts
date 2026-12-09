/**
 * LIFE-5: "Repeal the policy" must repeal the policy.
 *
 * `policy_backlash`'s repeal choice paid +10 reputation / +5 approval and left
 * the law in `politics.policiesEnacted`, with its `activePolicyEffects` still
 * applying and the same backlash free to fire for it again. The choice now
 * carries `effects.repealPolicy`, the mirror of the `effects.policy` enact.
 */

/* eslint-disable import/first -- jest.mock goes above the imports, matching the stress suites. */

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

import React from 'react';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const TestRenderer = require('react-test-renderer');
import { GameProvider } from '@/contexts/game/GameProvider';
import { useGameState, useGameActions } from '@/contexts/game';
import { UIUXProvider } from '@/contexts/UIUXContext';
import type { GameState } from '@/contexts/game/types';
import { eventTemplates } from '@/lib/events/engine';
import { calculateActivePolicyEffects } from '@/contexts/game/actions/PoliticalActions';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';

const { act } = TestRenderer;
const h = React.createElement;

let captured: {
  state: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  game: ReturnType<typeof useGameActions>;
} | null = null;

function ProbeComponent() {
  const { gameState, setGameState } = useGameState();
  const game = useGameActions();
  captured = { state: gameState, setGameState, game };
  return null;
}

const ENACTED = ['community_garden', 'minimum_wage_increase'];
const template = eventTemplates.find((t) => t.id === 'policy_backlash')!;

function politicsWith(base: GameState): GameState['politics'] {
  return {
    ...base.politics!,
    careerLevel: 3,
    approvalRating: 50,
    policiesEnacted: [...ENACTED],
    activePolicies: ENACTED.map((policyId) => ({ policyId, enactedWeek: 100 })),
    activePolicyEffects: calculateActivePolicyEffects([...ENACTED]),
  };
}

describe('policy_backlash: the repeal choice names the policy it repeals', () => {
  it('carries effects.repealPolicy for the policy in the headline', () => {
    const base = createTestGameState({});
    const event = template.generate(createTestGameState({ weeksLived: 200, politics: politicsWith(base) }));
    const repeal = event.choices.find((c) => c.id === 'repeal')!;
    expect(ENACTED).toContain(repeal.effects.repealPolicy);
  });
});

describe('policy_backlash: resolving "repeal" through resolveEvent', () => {
  jest.setTimeout(60000);

  it('removes the policy from policiesEnacted, activePolicies and the aggregate', () => {
    let root: { unmount: () => void } | undefined;
    act(() => {
      root = TestRenderer.create(
        h(UIUXProvider as never, null, h(GameProvider as never, null, h(ProbeComponent))),
      );
    });
    try {
      const prepared = createTestGameState({ weeksLived: 200 });
      const politics = politicsWith(prepared);
      const event = template.generate(createTestGameState({ weeksLived: 200, politics }));
      const repealed = event.choices.find((c) => c.id === 'repeal')!.effects.repealPolicy!;
      const kept = ENACTED.filter((id) => id !== repealed);

      act(() => captured!.setGameState((prev) => ({
        ...prev,
        weeksLived: 200,
        politics,
        pendingEvents: [event as never],
      })));
      act(() => { captured!.game.resolveEvent('policy_backlash', 'repeal'); });

      const after = captured!.state.politics!;
      expect(after.policiesEnacted).toEqual(kept);
      expect((after.activePolicies ?? []).map((p) => p.policyId)).toEqual(kept);
      expect(after.activePolicyEffects).toEqual(calculateActivePolicyEffects(kept));
      expect(captured!.state.pendingEvents ?? []).toHaveLength(0);
    } finally {
      act(() => root?.unmount());
    }
  });
});
