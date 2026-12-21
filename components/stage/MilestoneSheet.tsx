/**
 * MilestoneSheet - the one moment frame (SYSTEM §4.1 `MilestoneSheet`,
 * audit/S2.md §6 "M-kit: one moment frame, three tones"). The visual design is
 * ported from `components/work/PromotionCelebrationModal.tsx` (its staged
 * reveal, the count-up with light haptic ticks, Reduce Motion honoured); that
 * modal keeps working untouched until Stage 8 migrates it.
 *
 *   tone       light                               motion                       cue (at the land)
 *   celebrate  `glow.ambient` in the identity hue,  stage enters 16 pt over      `levelUp` (default) /
 *              masks turn ON at 400 ms, one        `reveal`; the number counts  `purchase` / `moneyIn`
 *              glow breath at the land (1100 ms)   from `number.from` over
 *                                                  `celebrate` (400 -> 1100)
 *   solemn     `glow.ambientQuiet`, warm hue; lit  fades over `celebrate`, no   `death`: heavy haptic,
 *              regions turn OFF one by one         translate, no count          no sound
 *   decision   `glow.ambientQuiet`, brand hue; the a quiet fade; the choice     `select` per choice,
 *              chosen option's ring lights         lights over `reveal`         `commitCue` on the primary
 *
 * Motes (12, hue + white, one 900 ms shot) only for once-a-life celebrations
 * (`motes`). Layout, per S2: HeroStage (hero) -> kicker -> NumberHero (hero)
 * -> title -> accent line -> 3 stats -> one primary (+ one plain). Opaque
 * `e4` panel over `scrim.modal`. See `MomentSheet` for the timeline, the
 * Reduce Motion path and the double-tap latch.
 *
 * The interruption queue: a milestone the TICK produced (a birth, a legendary
 * achievement, the first $1M) claims `LIFE_MILESTONE` (85) with
 * `LIFE_MILESTONE_SLOT` (counts toward the weekly budget, not preemptible),
 * and shows only while it holds the slot. Over budget it waits, so `visible`
 * must come from game state, never from a one-shot flag. A moment the PLAYER
 * started (a promotion they tapped, a prestige they confirmed) is not an
 * interruption: pass `interrupt={false}` and it shows on `visible` alone
 * (S2 "Interrupt budget for moments").
 */
import React from 'react';
import type { ImageSourcePropType } from 'react-native';
import { accent } from '@/lib/config/theme';
import type { CueEvent } from '@/lib/config/motion';
import type { CueOptions } from '@/utils/cue';
import {
  INTERRUPTION_PRIORITY,
  LIFE_MILESTONE_SLOT,
  useInterruptionSlot,
} from '@/contexts/InterruptionContext';
import MomentSheet, {
  type MomentAction,
  type MomentChoice,
  type MomentNumber,
  type MomentStat,
} from './MomentSheet';
import type { GlowMaskPart } from './GlowMask';

export type MilestoneTone = 'celebrate' | 'solemn' | 'decision';
/** The celebrate tone's cues (SYSTEM §4.1). */
export type MilestoneCue = 'levelUp' | 'purchase' | 'moneyIn';

/** Default identity hue per tone: promotion gold, candle amber, the brand. */
export const MILESTONE_HUE: Record<MilestoneTone, string> = {
  celebrate: accent.gold,
  solemn: accent.amber,
  decision: accent.brand,
};

/** Default primary label per tone. */
export const MILESTONE_CTA: Record<MilestoneTone, string> = {
  celebrate: 'Done',
  solemn: 'Continue',
  decision: 'Confirm',
};

export interface MilestoneSheetProps {
  /** Queue id, unique per moment kind (`milestone:birth`). */
  id: string;
  /** The moment wants to show. Drives the queue claim. */
  visible: boolean;
  /** The primary action. Called once per open. */
  onClose: () => void;
  /** Default `celebrate`. */
  tone?: MilestoneTone;
  /** Default true: claim `LIFE_MILESTONE`. False for a moment the player started. */
  interrupt?: boolean;
  /** The baked hero object. */
  /** `null`: no object, only the figures stand on the stage (people never stand on a plinth). */
  asset: ImageSourcePropType | null;
  /** Its maskable parts (celebrate: they light at 400 ms; solemn: lit ones go dark). */
  masks?: readonly GlowMaskPart[];
  /** Set when the object is content; decorative otherwise. */
  assetLabel?: string;
  /** People standing on the stage art (the couple, the newborn). See `MomentSheet`. */
  figures?: React.ReactNode;
  /** Celebrate: the art starts as its silhouette and lights at 400 ms (S2 M8). */
  silhouette?: boolean;
  /** Identity hue. Default per tone (`MILESTONE_HUE`). */
  hue?: string;
  /** What kind of moment ("PROMOTED"). */
  kicker?: string;
  /** Ordinal or amount. `from` makes it count (celebrate only). */
  number?: MomentNumber;
  /** One noun line, the person's name where there is one. */
  title: string;
  /** Where and when, from the life's own records. */
  accentLine?: string;
  /** Up to three real numbers. */
  stats?: readonly MomentStat[];
  /** Default per tone (`MILESTONE_CTA`). */
  ctaLabel?: string;
  /** At most one plain action. */
  secondary?: MomentAction;
  /** Celebrate: the cue at the land. Default `levelUp`. */
  cue?: MilestoneCue;
  /** Money cue thresholds (`amount` + `netWorth`), for `cue="moneyIn"`. */
  cueOptions?: CueOptions;
  /** Once-a-life celebrations only (wedding, first child, prestige). */
  motes?: boolean;
  /** Decision tone: the options, the chosen id, and the choose handler. */
  choices?: readonly MomentChoice[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  /** Decision tone: the outcome's cue, fired on the primary. */
  commitCue?: CueEvent | null;
  /**
   * Back / escape close. Default: celebrate and solemn yes (same as the
   * primary), decision no (it must be answered).
   */
  dismissible?: boolean;
  testID?: string;
}

/** The cue each tone fires at its land. */
function landCue(tone: MilestoneTone, cue: MilestoneCue | undefined): CueEvent | null {
  if (tone === 'celebrate') return cue ?? 'levelUp';
  if (tone === 'solemn') return 'death';
  return null;
}

export default function MilestoneSheet({
  id,
  visible,
  onClose,
  tone = 'celebrate',
  interrupt = true,
  asset,
  masks,
  assetLabel,
  figures,
  silhouette,
  hue,
  kicker,
  number,
  title,
  accentLine,
  stats,
  ctaLabel,
  secondary,
  cue,
  cueOptions,
  motes = false,
  choices,
  selectedId,
  onSelect,
  commitCue,
  dismissible,
  testID,
}: MilestoneSheetProps) {
  // Claimed only while the moment wants to show (and only when it is an
  // interruption): a closed sheet never holds the queue.
  const granted = useInterruptionSlot(
    id,
    INTERRUPTION_PRIORITY.LIFE_MILESTONE,
    interrupt && visible,
    LIFE_MILESTONE_SLOT,
  );
  const shown = interrupt ? granted : visible;

  return (
    <MomentSheet
      shown={shown}
      mode={tone}
      onPrimary={onClose}
      primaryLabel={ctaLabel ?? MILESTONE_CTA[tone]}
      dismissible={dismissible ?? tone !== 'decision'}
      secondary={secondary}
      asset={asset}
      masks={masks}
      assetLabel={assetLabel}
      figures={figures}
      silhouette={silhouette}
      hue={hue ?? MILESTONE_HUE[tone]}
      kicker={kicker}
      number={number}
      title={title}
      accentLine={accentLine}
      stats={stats}
      cue={landCue(tone, cue)}
      cueOptions={cueOptions}
      motes={tone === 'celebrate' && motes}
      choices={tone === 'decision' ? choices : undefined}
      selectedId={selectedId}
      onSelect={onSelect}
      commitCue={commitCue}
      testID={testID ?? `milestone-${id}`}
    />
  );
}
