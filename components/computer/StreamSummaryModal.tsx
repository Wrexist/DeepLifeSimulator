/**
 * StreamSummaryModal - the end-of-broadcast recap.
 *
 * Ending a stream used to be a plain two-line alert (tester request,
 * 2026-10-11). This maps a finished broadcast onto the shared
 * `CreatorRecapModal` card: a verdict line, the earnings, and the numbers
 * a broadcast moved, with confetti only for a hype train, a new best or a
 * level up. The peak viewer count is the sheet's headline number and counts
 * up from 0 (S3 §B6: "viewer count counts up through the stream summary").
 * Brand purple fills only the primary; every number is white.
 */
import React, { useMemo } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { Clock, Gift, Heart, Star } from 'lucide-react-native';
import CreatorRecapModal, { type CreatorRecap } from './CreatorRecapModal';
import { formatMoney } from '@/utils/moneyFormatting';
import { creatorBrand } from '@/lib/config/theme';

export interface StreamSummary {
  game: string;
  art: ImageSourcePropType;
  /** Real seconds the broadcast ran. */
  seconds: number;
  viewers: number;
  newFollowers: number;
  newSubs: number;
  donations: number;
  earnings: number;
  hypeTrain: boolean;
  autoStopped: boolean;
  /** Beat the channel's previous best peak. */
  newBest: boolean;
  levelBefore: number;
  levelAfter: number;
}

interface Props {
  summary: StreamSummary | null;
  onClose: () => void;
  /** Offered only when another stream is actually possible right now. */
  onGoAgain?: () => void;
}

const fmt = (n: number) => formatMoney(Math.round(n || 0), false);

function fmtDuration(secs: number): string {
  const s = Math.max(0, Math.floor(secs));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${(s % 60).toString().padStart(2, '0')}s` : `${s}s`;
}

/** One line that tells the player how it went, in the order that matters most. */
function verdict(s: StreamSummary): { title: string; line: string } {
  if (s.hypeTrain) return { title: 'Hype train', line: 'Chat went wild - the subs kept rolling in.' };
  if (s.levelAfter > s.levelBefore) return { title: 'Channel level up', line: `Your channel reached level ${s.levelAfter}.` };
  if (s.newBest) return { title: 'New personal best', line: 'Your biggest audience yet.' };
  if (s.autoStopped) return { title: 'Out of energy', line: 'You streamed until you dropped. Rest up and go again.' };
  if (s.viewers === 0) return { title: 'Quiet one', line: 'Nobody showed up this time - better gear and longer streams help.' };
  return { title: 'Stream complete', line: 'Every broadcast grows the channel a little more.' };
}

export default function StreamSummaryModal({ summary, onClose, onGoAgain }: Props) {
  const recap = useMemo<CreatorRecap | null>(() => {
    if (!summary) return null;
    const v = verdict(summary);
    return {
      art: summary.art,
      subject: summary.game,
      badge: summary.hypeTrain ? 'Hype train' : 'Stream ended',
      tint: creatorBrand.stream.action,
      hot: summary.hypeTrain,
      newBest: summary.newBest,
      title: v.title,
      line: v.line,
      hero: { value: summary.viewers, label: 'Peak viewers', format: fmt },
      earnings: summary.earnings,
      levelBefore: summary.levelBefore,
      levelAfter: summary.levelAfter,
      celebrate: summary.hypeTrain || summary.newBest || summary.levelAfter > summary.levelBefore,
      stats: [
        { icon: Clock, label: 'Time live', value: fmtDuration(summary.seconds) },
        { icon: Heart, label: 'New followers', value: `+${fmt(summary.newFollowers)}` },
        { icon: Star, label: 'New subs', value: `+${fmt(summary.newSubs)}` },
        { icon: Gift, label: 'Donations', value: formatMoney(summary.donations) },
      ],
    };
  }, [summary]);
  return (
    <CreatorRecapModal
      recap={recap}
      onClose={onClose}
      secondaryLabel={onGoAgain ? 'Go live again' : undefined}
      onSecondary={onGoAgain}
    />
  );
}
