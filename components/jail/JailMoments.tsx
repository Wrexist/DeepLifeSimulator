/**
 * Arrest and release as moments (Immersive 2 Stage C, IM3-06/"#7").
 *
 * Before this, an arrest was a red toast and then the Work tab became the
 * jail screen in one frame; a release on bail was a `gameAlert`.
 *
 *   ArrestMoment   the solemn frame (owner default: solemn, no red, no
 *                  celebration cue). The street job's own workplace stands on
 *                  the stage with its lights on, and they go off one by one
 *                  (the DeathHero mechanism). "Arrested", the sentence in weeks
 *                  as the number, cue `failure` (the cue map's "fired,
 *                  arrested, scam" row). One primary, "Continue", which is what
 *                  lets the jail view in.
 *   ReleaseMoment  quiet: the life's own home with its window light coming on
 *                  (the keys when there is no home to light), "Released", cue
 *                  `confirm` (IM3-10: release -> confirm). No motes, no money
 *                  count. A release the TICK produced (the last week served)
 *                  claims the interruption queue like any tick milestone; a
 *                  release the player bought (bail) does not.
 *
 * Reduce Motion: `MomentSheet`'s instant path (regions already off / already
 * lit, no fade), the cue still fires. Presentation only: both open after the
 * state committed and change nothing about the sentence, the bail or the jail.
 */
import React, { useSyncExternalStore } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { accent } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';
import { workArtwork, type WorkArtKey } from '@/lib/config/workArtwork';
import type { HomeSceneId } from '@/lib/home/homeScene';
import {
  INTERRUPTION_PRIORITY,
  LIFE_MILESTONE_SLOT,
  useInterruptionSlot,
} from '@/contexts/InterruptionContext';
import MomentSheet from '@/components/stage/MomentSheet';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { sceneWindowMasks, WINDOW_HUE } from '@/components/market/HousingCard';
import { isArrestSheetOpen, subscribeArrestSheet } from '@/lib/moments/jailMoments';

/** True while the app-level arrest sheet is up: the jail view waits behind it. */
export function useArrestSheetOpen(): boolean {
  return useSyncExternalStore(subscribeArrestSheet, isArrestSheetOpen, isArrestSheetOpen);
}

/** The candle-warm light every region carries before it goes dark. */
const LIGHT_HUE = accent.warning;

/** Where an arrest is drawn: the street job's own workplace, else the city at night. */
export function arrestArtKey(jobId: string | undefined): WorkArtKey {
  return workArtwork(jobId, '', false) ?? 'city';
}

/** Every light the bake has, all ON: the solemn timeline turns them off one by one. */
export function arrestLitParts(artKey: WorkArtKey): GlowMaskPart[] {
  const masks = studioNightArt[artKey].masks as Record<string, ImageSourcePropType>;
  return Object.keys(masks).map((part) => ({ part, source: masks[part], active: true, hue: LIGHT_HUE }));
}

export function sentenceLabel(weeks: number): string {
  const n = Math.max(0, Math.round(weeks));
  return `${n} week${n === 1 ? '' : 's'}`;
}

export interface ArrestMomentProps {
  visible: boolean;
  onContinue: () => void;
  jobId?: string;
  jobName?: string;
  /** The sentence as committed (`jailWeeks`). */
  weeks: number;
  /** What bail costs now (`computeBailCost`, the figure JailScreen shows). */
  bailCost?: number;
}

export function ArrestMoment({ visible, onContinue, jobId, jobName, weeks, bailCost }: ArrestMomentProps) {
  const artKey = arrestArtKey(jobId);
  const stats = [{ label: 'Sentence', value: sentenceLabel(weeks) }];
  if (typeof bailCost === 'number' && Number.isFinite(bailCost) && bailCost > 0) {
    stats.push({ label: 'Bail', value: formatMoney(bailCost) });
  }
  return (
    <MomentSheet
      shown={visible}
      mode="solemn"
      cue="failure"
      onPrimary={onContinue}
      primaryLabel="Continue"
      dismissible
      asset={studioNightArt[artKey].base}
      masks={arrestLitParts(artKey)}
      hue={accent.amber}
      kicker="Arrested"
      number={{ value: Math.max(0, Math.round(weeks)), format: (n) => sentenceLabel(n), label: 'Sentence' }}
      title={jobName ? `Caught on ${jobName.toLowerCase()}` : 'Caught by the police'}
      accentLine="Serve the time a week at a time, or post bail."
      stats={stats}
      testID="arrest-moment"
    />
  );
}

export type ReleaseVia = 'bail' | 'served';

export interface ReleaseMomentProps {
  visible: boolean;
  onClose: () => void;
  via: ReleaseVia;
  /** The life's home scene (`resolveHomeScene(state).sceneId`). The street has no window of yours to light. */
  sceneId?: HomeSceneId;
  /** Bail paid, when released on bail. */
  bailPaid?: number;
}

export function ReleaseMoment({ visible, onClose, via, sceneId, bailPaid }: ReleaseMomentProps) {
  // A release the tick produced is a tick milestone: it waits its turn in the
  // queue. A bail the player tapped is not an interruption.
  const granted = useInterruptionSlot(
    'jail:released',
    INTERRUPTION_PRIORITY.LIFE_MILESTONE,
    via === 'served' && visible,
    LIFE_MILESTONE_SLOT,
  );
  const shown = via === 'served' ? granted : visible;
  const home = sceneId && sceneId !== 'city' ? sceneId : null;
  const stats = via === 'bail' && typeof bailPaid === 'number' && Number.isFinite(bailPaid)
    ? [{ label: 'Bail paid', value: formatMoney(bailPaid) }]
    : [];
  return (
    <MomentSheet
      shown={shown}
      mode="celebrate"
      cue="confirm"
      onPrimary={onClose}
      primaryLabel="Done"
      dismissible
      asset={home ? studioNightArt[home].base : studioNightArt.keys.base}
      masks={home ? sceneWindowMasks(home, true) : undefined}
      hue={home ? WINDOW_HUE : accent.gold}
      kicker="Released"
      title={via === 'bail' ? 'Bail posted' : 'Sentence served'}
      accentLine="You are out. Work and the rest of the city are open again."
      stats={stats}
      testID="release-moment"
    />
  );
}
