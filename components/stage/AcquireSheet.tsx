/**
 * AcquireSheet - "watch it light up": the moment you own something
 * (audit/S3.md §1.3, SYSTEM §3.7 `purchase`).
 *
 * The `MilestoneSheet` frame on the purchase timeline (`MomentSheet` mode
 * `acquire`):
 *
 *   80 ms     the object enters its stage (translateY 24 -> 0 + opacity,
 *             `duration.reveal`, `easing.emphasized`);
 *   480 ms    its `GlowMask` regions light (windows, headlights, screen,
 *             seal) over `duration.reveal`;
 *   880 ms    the glow lands: the `purchase` cue fires ONCE (haptic `success`
 *             + sound `success`, when the glow lands, not on the tap), and the
 *             cash counts DOWN from `cash.before` to `cash.after` over
 *             `duration.celebrate` (S2's 700 ms moment count; lands 1580).
 *
 * One noun line ("Keys are yours"), up to three stats, one "Done". Reduce
 * Motion: the end state at once, no count, the cue still fires.
 *
 * Not an interruption: the player asked for this (S2 "New home ... not an
 * interruption"), so it claims no queue slot and spends no weekly budget.
 * Per S3, only a purchase worth `MONEY_OUT_LARGE_SHARE` of cash or more
 * gets the sheet; smaller buys keep the inline row and the `moneyOut` cue.
 * That choice is the caller's; this component only presents.
 *
 * Cue decision: the sheet fires `purchase` alone, not `purchase` plus
 * `moneyOut`. Both carry a haptic (success, medium) and they would land within
 * a frame of each other; the cash count-down IS the `moneyOut` motion.
 */
import React from 'react';
import type { ImageSourcePropType } from 'react-native';
import { accent } from '@/lib/config/theme';
import { formatMoney } from '@/utils/moneyFormatting';
import MomentSheet, { type MomentStat } from './MomentSheet';
import type { GlowMaskPart } from './GlowMask';

export interface AcquireCash {
  /** Cash before the purchase. */
  before: number;
  /** Cash after it. */
  after: number;
  /** Kicker over the number. Default "Cash". */
  label?: string;
}

export interface AcquireSheetProps {
  visible: boolean;
  /** "Done". Called once per open. */
  onDone: () => void;
  /** The baked object (`<id>.webp`). */
  asset: ImageSourcePropType;
  /** The regions that light when it is yours (all with `active: true` to light). */
  masks?: readonly GlowMaskPart[];
  /** Set when the object is content ("A two-bedroom house"); decorative otherwise. */
  assetLabel?: string;
  /** Identity hue of the object's stage. Default `accent.brand`. */
  hue?: string;
  /** What happened, small ("New home"). */
  kicker?: string;
  /** One noun line ("Keys are yours"). */
  title: string;
  /** Where / what, one line. */
  accentLine?: string;
  /** The cash count-down. Omitted: no number. */
  cash?: AcquireCash;
  /** Up to three stats. */
  stats?: readonly MomentStat[];
  /** Default "Done". */
  doneLabel?: string;
  testID?: string;
}

export default function AcquireSheet({
  visible,
  onDone,
  asset,
  masks,
  assetLabel,
  hue = accent.brand,
  kicker,
  title,
  accentLine,
  cash,
  stats,
  doneLabel = 'Done',
  testID = 'acquire-sheet',
}: AcquireSheetProps) {
  return (
    <MomentSheet
      shown={visible}
      mode="acquire"
      onPrimary={onDone}
      primaryLabel={doneLabel}
      dismissible
      asset={asset}
      masks={masks}
      assetLabel={assetLabel}
      hue={hue}
      kicker={kicker}
      number={
        cash
          ? { value: cash.after, from: cash.before, format: formatMoney, label: cash.label ?? 'Cash' }
          : undefined
      }
      title={title}
      accentLine={accentLine}
      stats={stats}
      cue="purchase"
      testID={testID}
    />
  );
}
