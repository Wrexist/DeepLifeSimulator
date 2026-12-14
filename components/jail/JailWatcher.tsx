/**
 * JailWatcher - the one place an arrest or a release is announced
 * (Immersive 2 Stage C cleanup, IM3-06).
 *
 * Mounted at app level in `app/_layout.tsx` beside the other moments, so an
 * arrest from anywhere (a street job, a dark web buy, an event in the tick)
 * shows the solemn ArrestMoment before the jail view, and any release shows
 * the quiet ReleaseMoment. Exactly once each: the transition is read from
 * committed state through `lib/moments/jailMoments`, and a load, a rewind, a
 * jump of weeks or a new life only re-baselines. The Work tab keeps the jail
 * view behind the arrest sheet through `useArrestSheetOpen`, which is true
 * only while the sheet is actually on screen. A tick arrest (the week advanced
 * into it) claims the interruption queue and waits for the week's event Modal;
 * a player-initiated one (street job, dark web, same week) shows at once.
 *
 * Presentation only: reads state, writes nothing to game state. The cues are
 * the sheets' own (`failure` for the arrest, `confirm` for the release).
 */
import React, { useEffect, useRef, useState } from 'react';
import { useGameSelector, useGameStateGetter } from '@/contexts/game/useGameSelector';
import { computeBailCost } from '@/lib/config/gameConstants';
import { calculateNetWorth } from '@/lib/statistics/statisticsTracker';
import { resolveHomeScene, type HomeSceneId } from '@/lib/home/homeScene';
import { logger } from '@/utils/logger';
import {
  jailSnapshot,
  jailTransition,
  sameJailSnapshot,
  setArrestSheetOpen,
  takeArrestCause,
  takeBailPosted,
  type JailSnapshot,
} from '@/lib/moments/jailMoments';
import { ArrestMoment, ReleaseMoment, type ReleaseVia } from './JailMoments';

interface ArrestView {
  jobId?: string;
  jobName?: string;
  weeks: number;
  bailCost?: number;
  /** The week advanced into the arrest (it waits in the queue), not a tap. */
  fromTick: boolean;
}

interface ReleaseView {
  via: ReleaseVia;
  bailPaid?: number;
  sceneId?: HomeSceneId;
}

export default function JailWatcher() {
  const snap = useGameSelector(jailSnapshot, sameJailSnapshot);
  const getState = useGameStateGetter();
  const prevRef = useRef<JailSnapshot | null>(null);
  const [arrest, setArrest] = useState<ArrestView | null>(null);
  const [arrestOpen, setArrestOpen] = useState(false);
  const [release, setRelease] = useState<ReleaseView | null>(null);
  const [releaseOpen, setReleaseOpen] = useState(false);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = snap;
    // The first sighting is the baseline: a loaded save in jail is not an arrest.
    if (!prev) return;
    const t = jailTransition(prev, snap);
    if (!t) return;
    try {
      const state = getState();
      if (t === 'arrest') {
        const cause = takeArrestCause(snap.lifeKey, snap.weeksLived);
        let bailCost: number | undefined;
        try {
          bailCost = computeBailCost(snap.jailWeeks, calculateNetWorth(state));
        } catch {
          bailCost = undefined;
        }
        setReleaseOpen(false);
        setArrest({
          jobId: cause?.jobId,
          jobName: cause?.jobName,
          weeks: snap.jailWeeks,
          bailCost,
          fromTick: snap.weeksLived !== prev.weeksLived,
        });
        // The Work tab's flag follows the sheet actually being on screen
        // (`onShownChange` below), not this request: a tick arrest may wait in
        // the queue, and a flag set here with no sheet up would hide the jail
        // view (and bail) for the whole sentence.
        setArrestOpen(true);
      } else {
        const bail = takeBailPosted(snap.lifeKey, snap.weeksLived);
        let sceneId: HomeSceneId | undefined;
        try {
          sceneId = resolveHomeScene(state).sceneId;
        } catch {
          sceneId = undefined;
        }
        setArrestOpen(false);
        setRelease(bail !== null && snap.weeksLived === prev.weeksLived ? { via: 'bail', bailPaid: bail, sceneId } : { via: 'served', sceneId });
        setReleaseOpen(true);
      }
    } catch (error) {
      logger.error('[JailWatcher] transition failed:', { error: (error as Error)?.message });
    }
  }, [snap, getState]);

  // Never leave the Work tab's jail view hidden behind a sheet that is gone.
  useEffect(() => () => setArrestSheetOpen(false), []);

  return (
    <>
      {arrest ? (
        <ArrestMoment
          visible={arrestOpen}
          onContinue={() => setArrestOpen(false)}
          onShownChange={setArrestSheetOpen}
          fromTick={arrest.fromTick}
          jobId={arrest.jobId}
          jobName={arrest.jobName}
          weeks={arrest.weeks}
          bailCost={arrest.bailCost}
        />
      ) : null}
      {release ? (
        <ReleaseMoment
          visible={releaseOpen}
          onClose={() => setReleaseOpen(false)}
          via={release.via}
          bailPaid={release.bailPaid}
          sceneId={release.sceneId}
        />
      ) : null}
    </>
  );
}
