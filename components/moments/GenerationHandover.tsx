/**
 * GenerationHandover - the next generation lands (immersive Stage 8,
 * audit/S2.md §6 M2 "On commit" and M3 "Land"). One visual for every
 * handover between lives: the heir path (death -> "Continue as Maya", or the
 * prestige child path) and a fresh prestige.
 *
 * Presentation only. The handover itself (`continueAsChild`, `executePrestige`)
 * is unchanged and is not called from here. This watches the life key and,
 * for a generation step that THIS app session watched happen
 * (`observeGeneration` in `lib/moments/sessionMoments.ts`: same slot, the step
 * kind, and the new life's `previousLives` naming the life we last saw), shows
 * one celebrate moment:
 *
 *   stage    the NEW life's home scene (`resolveHomeScene`), its window lit
 *            at the land when the scene's own window light is on
 *   kicker   "Generation"; the number counts N-1 -> N (label "Generation")
 *   title    the new character's name
 *   accent   "Heir of {previous name}" (heir path, only when the session saw
 *            the name) or "A new life" (fresh prestige)
 *   stats    age, net worth, mindset (when the life has one)
 *   cue      `prestige` when the step went through `executePrestige`,
 *            `levelUp` for the death -> heir path; motes once
 *
 * The player started this (they confirmed the heir or the prestige), so it is
 * not an interruption: it does not claim the queue (`interrupt={false}` in
 * MilestoneSheet terms). It renders `MomentSheet` directly because
 * `MilestoneSheet`'s celebrate cues do not include `prestige`; with
 * `interrupt={false}` MilestoneSheet is exactly this pass-through
 * (`shown = visible`, celebrate hue and primary). It waits `MODAL_HANDOFF_MS`
 * after the step is seen, and while `held` (the death popup or the wedding is
 * up or still dismissing) or the prestige sheet is up (`utils/prestigeSheetGate`,
 * plus one handoff gap), so iOS never presents during another Modal's exit.
 * Reads through `useGameSelector`; writes nothing to game state.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState } from '@/contexts/game/types';
import {
  shallowEqual,
  useCurrentSlotGetter,
  useGameSelector,
  useGameStateGetter,
} from '@/contexts/game/useGameSelector';
import {
  markGenerationHandoverSeen,
  observeGeneration,
  pendingGenerationHandover,
  type GenerationHandover as Handover,
  type GenerationSighting,
} from '@/lib/moments/sessionMoments';
import { resolveHomeScene, type HomeSceneId } from '@/lib/home/homeScene';
import { getAge } from '@/lib/progress/lifeChapters';
import { netWorth } from '@/lib/progress/achievements';
import { activeMindsetIds } from '@/lib/mindset/effects';
import { MINDSET_TRAITS } from '@/lib/mindset/config';
import { weeksSinceLifeStart } from '@/utils/weekCounters';
import { formatMoneyCompact } from '@/utils/moneyFormatting';
import { accent } from '@/lib/config/theme';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { logger } from '@/utils/logger';
import { usePrestigeSheetOpen } from '@/utils/prestigeSheetGate';
import { useTrailingFlag } from '@/hooks/useTrailingFlag';
import MomentSheet, { type MomentNumber, type MomentStat } from '@/components/stage/MomentSheet';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';

export const GENERATION_HANDOVER_ID = 'milestone:generation';
export const GENERATION_KICKER = 'Generation';
export const NEW_LIFE_LINE = 'A new life';

interface HandoverSlice {
  lineageId: string;
  generationNumber: number;
  totalPrestiges: number;
  name: string;
  weeksPlayed: number;
  prevName: string | undefined;
  prevGeneration: number | undefined;
  prevWeeks: number | undefined;
}

function finite(n: unknown): number | undefined {
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

function nameOf(s: Pick<GameState, 'userProfile'> | null | undefined): string {
  const p = s?.userProfile;
  return [p?.firstName, p?.lastName].filter(Boolean).join(' ') || p?.name || '';
}

function selectHandover(s: GameState): HandoverSlice {
  const lives = Array.isArray(s?.previousLives) ? s.previousLives : [];
  const last = lives.length > 0 ? lives[lives.length - 1] : undefined;
  return {
    lineageId: typeof s?.lineageId === 'string' && s.lineageId ? s.lineageId : 'unknown-lineage',
    generationNumber: finite(s?.generationNumber) ?? 1,
    totalPrestiges: finite(s?.prestige?.totalPrestiges) ?? 0,
    name: nameOf(s),
    weeksPlayed: weeksSinceLifeStart(s?.weeksLived, s?.lifeStartWeek),
    prevName: typeof last?.name === 'string' ? last.name : undefined,
    prevGeneration: finite(last?.generation),
    prevWeeks: finite(last?.weeksLivedAtEnd),
  };
}

function sightingOf(v: HandoverSlice, slot: number | null): GenerationSighting {
  const hasPrev = v.prevGeneration !== undefined || v.prevWeeks !== undefined || v.prevName !== undefined;
  return {
    lineageId: v.lineageId,
    generationNumber: v.generationNumber,
    totalPrestiges: v.totalPrestiges,
    slot,
    ...(v.name ? { name: v.name } : {}),
    weeksPlayed: v.weeksPlayed,
    lastPreviousLife: hasPrev
      ? { name: v.prevName, generation: v.prevGeneration, weeksLivedAtEnd: v.prevWeeks }
      : null,
  };
}

/** The sighting the component records for a state (exported for the transition tests). */
export function generationSightingOf(state: GameState, slot: number | null): GenerationSighting {
  return sightingOf(selectHandover(state), slot);
}

export interface HandoverView {
  sceneId: HomeSceneId;
  sceneLabel: string;
  masks: GlowMaskPart[];
  title: string;
  accentLine?: string;
  number: MomentNumber;
  stats: MomentStat[];
}

/** Everything the sheet says, from the new life's state and the session record. */
export function buildHandoverView(state: GameState, handover: Handover): HandoverView {
  let sceneId: HomeSceneId = 'room';
  let sceneLabel = '';
  let windowOn = false;
  try {
    const scene = resolveHomeScene(state);
    sceneId = scene.sceneId;
    sceneLabel = scene.accessibilityLabel;
    windowOn = scene.lights.window;
  } catch (error) {
    logger.warn('[GenerationHandover] home scene unavailable', { error: (error as Error)?.message });
  }
  const art = studioNightArt[sceneId];
  const maskSet = art.masks as Record<string, GlowMaskPart['source'] | undefined>;
  const windowMask = maskSet.window;
  const masks: GlowMaskPart[] = windowMask ? [{ part: 'window', source: windowMask, active: windowOn }] : [];

  const accentLine =
    handover.kind === 'prestige'
      ? NEW_LIFE_LINE
      : handover.previousName
        ? `Heir of ${handover.previousName}`
        : undefined;

  const to = handover.toGeneration;
  const from = handover.fromGeneration;
  const number: MomentNumber = {
    value: to,
    ...(from !== to ? { from } : {}),
    label: 'Generation',
    format: (n: number) => String(Math.round(n)),
  };

  const stats: MomentStat[] = [{ label: 'Age', value: String(Math.floor(getAge(state))) }];
  let worth: number | undefined;
  try {
    worth = netWorth(state);
  } catch {
    worth = undefined;
  }
  if (typeof worth === 'number' && Number.isFinite(worth)) {
    stats.push({ label: 'Net worth', value: formatMoneyCompact(worth) });
  } else {
    const cash = finite(state?.stats?.money);
    if (cash !== undefined) stats.push({ label: 'Cash', value: formatMoneyCompact(cash) });
  }
  const mindsetId = activeMindsetIds(state)[0];
  const mindset = mindsetId ? MINDSET_TRAITS.find((t) => t.id === mindsetId) : undefined;
  if (mindset) stats.push({ label: 'Mindset', value: mindset.name });

  return {
    sceneId,
    sceneLabel,
    masks,
    title: nameOf(state) || 'Your heir',
    accentLine,
    number,
    stats,
  };
}

export interface GenerationHandoverProps {
  /** Another Modal is up or still dismissing (death popup, wedding). Wait it out. */
  held?: boolean;
}

export default function GenerationHandover({ held = false }: GenerationHandoverProps = {}) {
  const view = useGameSelector(selectHandover, shallowEqual);
  const getSlot = useCurrentSlotGetter();
  const getState = useGameStateGetter();
  const [, setDismissals] = useState(0);

  // Observe every render (idempotent): the record is module memory, and the
  // proof needs the latest weeks-played of the life that is about to end.
  observeGeneration(sightingOf(view, getSlot()));
  const pending = pendingGenerationHandover();
  const pendingId = pending?.id ?? null;

  // A step is seen while the modal that caused it (death, prestige) is still
  // closing: wait one handoff gap before presenting.
  const [readyId, setReadyId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingId || readyId === pendingId) return undefined;
    const id = setTimeout(() => setReadyId(pendingId), MODAL_HANDOFF_MS);
    return () => clearTimeout(id);
  }, [pendingId, readyId]);

  // `executePrestige` commits the new life before its save lands, and the
  // prestige sheet stays up until then (or on "Retry save"): hold while it is
  // open and for one handoff gap after it closes.
  const prestigeSheetHeld = useTrailingFlag(usePrestigeSheetOpen(), MODAL_HANDOFF_MS);

  const wants = !!pending && readyId === pending.id && !held && !prestigeSheetHeld;

  // While the sheet closes, keep drawing what it showed.
  const shown = useRef<{ handover: Handover; view: HandoverView } | null>(null);
  const built = useMemo(() => {
    if (!pending) return null;
    try {
      return { handover: pending, view: buildHandoverView(getState(), pending) };
    } catch (error) {
      logger.warn('[GenerationHandover] could not build the moment', { error: (error as Error)?.message });
      return null;
    }
    // pendingId stands for `pending`; the state is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingId]);
  if (built && wants) shown.current = built;
  const moment = wants ? built : shown.current;

  const onClose = useCallback(() => {
    if (pendingId) markGenerationHandoverSeen(pendingId);
    setDismissals((n) => n + 1);
  }, [pendingId]);

  if (!moment) return null;
  const { handover, view: m } = moment;
  const art = studioNightArt[m.sceneId];

  return (
    <MomentSheet
      key={handover.id}
      shown={wants}
      mode="celebrate"
      onPrimary={onClose}
      primaryLabel="Done"
      dismissible
      asset={art.base}
      masks={m.masks}
      assetLabel={m.sceneLabel || undefined}
      hue={accent.gold}
      kicker={GENERATION_KICKER}
      number={m.number}
      title={m.title}
      accentLine={m.accentLine}
      stats={m.stats}
      cue={handover.viaPrestige ? 'prestige' : 'levelUp'}
      motes
      testID="generation-handover"
    />
  );
}
