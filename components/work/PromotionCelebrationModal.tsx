/**
 * PromotionCelebrationModal - the payoff moment for a career promotion
 * (immersive Stage 8, S2 W5 / M9: "the M-kit's first port and its regression
 * reference").
 *
 * A thin wrapper over `MilestoneSheet`, tone `celebrate`. The frame owns the
 * timeline (stage enters at 80 ms, the briefcase clasp lights at 400 ms, the
 * weekly pay counts from the old figure to the new one with six light haptic
 * ticks, the `levelUp` cue fires once at the land), Reduce Motion (the end
 * state at once, the cue still fires), the double-tap latch, and the
 * celebration gate that holds the review prompt back while it is up.
 *
 * Not an interruption: the player tapped Promote, so it shows on `visible`
 * alone (`interrupt={false}`). No motes: promotions repeat, and motes are for
 * once-a-life moments.
 *
 * Presentation only. Every figure is read off `PromotionDetails`, which the
 * promotion action already computed; nothing here writes game state.
 */
import React, { useRef } from 'react';
import { accent } from '@/lib/config/theme';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import { formatMoney } from '@/utils/moneyFormatting';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentStat } from '@/components/stage/MomentSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import type { PromotionDetails } from '@/contexts/game/types';

export interface PromotionCelebrationModalProps {
  visible: boolean;
  promotion: PromotionDetails | null;
  onClose: () => void;
}

/** The briefcase's clasp: it lights when the count lands (S2 W5). */
const BRIEFCASE_MASKS: readonly GlowMaskPart[] = [
  { part: 'clasp', source: studioNightArt.briefcase.masks.clasp, active: true },
];

/** The weekly raise in dollars (never negative on screen). */
export function promotionRaise(p: PromotionDetails): number {
  return Math.max(0, p.toSalary - p.fromSalary);
}

/** The three real numbers under the title: the raise, the rank, the year. */
export function promotionStats(p: PromotionDetails): MomentStat[] {
  return [
    { label: 'Raise', value: `+${formatMoney(promotionRaise(p))}/wk` },
    { label: 'Rank', value: `${p.level + 1} of ${p.topLevel + 1}` },
    { label: 'Per year', value: `${formatMoney(p.toSalary * WEEKS_PER_YEAR)}/yr` },
  ];
}

export default function PromotionCelebrationModal({
  visible,
  promotion,
  onClose,
}: PromotionCelebrationModalProps) {
  // The parent clears `promotion` in the same commit that hides the sheet.
  // Keep the last one so the sheet's exit has something to render.
  const last = useRef<PromotionDetails | null>(promotion);
  if (promotion) last.current = promotion;
  const details = promotion ?? last.current;
  if (!details) return null;

  return (
    <MilestoneSheet
      id="promotion"
      visible={visible && !!promotion}
      onClose={onClose}
      tone="celebrate"
      interrupt={false}
      asset={studioNightArt.briefcase.base}
      masks={BRIEFCASE_MASKS}
      hue={accent.gold}
      kicker={details.isTopRank ? 'TOP OF THE LADDER' : 'PROMOTED'}
      number={{
        value: details.toSalary,
        from: details.fromSalary,
        format: formatMoney,
        label: 'NEW WEEKLY PAY',
        ticks: true,
      }}
      title={details.toTitle}
      accentLine={`was ${details.fromTitle}`}
      stats={promotionStats(details)}
      // A rank gained, not money received: `levelUp` (success haptic + the
      // level-up sound), as the old modal played. `moneyIn` would scale by a
      // net worth this sheet does not know and fire at full strength.
      cue="levelUp"
      testID="promotion-celebration"
    />
  );
}
