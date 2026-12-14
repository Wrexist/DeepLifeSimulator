/**
 * useLifeMilestones - the UI side of `lib/moments/lifeMilestones.ts`
 * (Immersive 2 Stage C, IM3-01).
 *
 * Subscribes to a small snapshot of the committed state, hands every new
 * snapshot to the session record, and returns the one moment waiting in the
 * current life. Never runs inside the tick or a state updater, and writes
 * nothing to game state.
 */
import { useCallback, useState } from 'react';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import {
  lifeMilestoneSnapshot,
  markLifeMilestoneSeen,
  observeLifeMilestones,
  pendingLifeMilestone,
  sameLifeMilestoneSnapshot,
  type LifeMilestoneCandidate,
} from '@/lib/moments/lifeMilestones';

export interface LifeMilestonesView {
  lifeKey: string;
  pending: LifeMilestoneCandidate | null;
  /** The player closed it: never shown again this session. */
  dismiss: (id: string) => void;
}

export function useLifeMilestones(): LifeMilestonesView {
  const snap = useGameSelector(lifeMilestoneSnapshot, sameLifeMilestoneSnapshot);
  // Bumped by a dismissal so the pending moment is read again.
  const [, setDismissals] = useState(0);
  // Idempotent for an unchanged snapshot, like `pendingBirths`: the record is
  // module memory, so reading it every render is what keeps it current.
  observeLifeMilestones(snap);
  const lifeKey = snap.lifeKey;
  const dismiss = useCallback(
    (id: string) => {
      markLifeMilestoneSeen(lifeKey, id);
      setDismissals((n) => n + 1);
    },
    [lifeKey],
  );
  return { lifeKey, pending: pendingLifeMilestone(lifeKey), dismiss };
}
