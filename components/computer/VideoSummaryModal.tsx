/**
 * VideoSummaryModal - the YouVideo upload recap.
 *
 * Uploading ended in a two-line alert ("Uploaded - 412 views"). This maps the
 * finished upload onto the shared `CreatorRecapModal` (a `Sheet`), the same
 * recap the Streaming app ends on, so both halves of the creator career
 * celebrate the same way (tester, 2026-10-11). The views are its headline
 * number and count up from 0.
 *
 * A VIRAL upload is a moment, not a recap (S3 §B5): it opens the shared
 * `MilestoneSheet` instead - the laptop on its stage with the screen lit, the
 * views counting up, the brand-red pool - and lands on `moneyIn` only when the
 * video actually paid (otherwise the default `levelUp`). The player started it
 * (they tapped upload), so it is not a queued interruption (`interrupt=false`).
 * "Record another" stays the one plain action in both frames.
 */
import React, { useMemo } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { Star, Tag, TrendingUp } from 'lucide-react-native';
import CreatorRecapModal, { type CreatorRecap } from './CreatorRecapModal';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { formatMoney } from '@/utils/moneyFormatting';
import { accent, creatorBrand } from '@/lib/config/theme';

export interface VideoSummary {
  title: string;
  topic: string;
  art: ImageSourcePropType;
  views: number;
  newSubs: number;
  earnings: number;
  viral: boolean;
  /** Most views of any earlier upload, for the NEW BEST pill. */
  priorBestViews: number;
  levelBefore: number;
  levelAfter: number;
  /** Was this topic trending when it was uploaded? */
  trending: boolean;
  /** Net worth before the upload paid: the `moneyIn` cue's threshold base. */
  netWorthBefore?: number;
}

interface Props {
  summary: VideoSummary | null;
  onClose: () => void;
  /** Offered only when another upload is actually possible right now. */
  onRecordAgain?: () => void;
}

const fmt = (n: number) => formatMoney(Math.round(n || 0), false);

/** The viral moment's lit screen keeps its own light colour (S3 visual rule). */
export const VIRAL_MASKS = [
  { part: 'screen', source: studioNightArt.laptop.masks.screen, active: true, hue: accent.brand },
] as const;

/** A viral video is a moment; it pays when it earned anything. */
export function viralMomentCue(summary: Pick<VideoSummary, 'earnings'>): 'moneyIn' | 'levelUp' {
  return summary.earnings > 0 ? 'moneyIn' : 'levelUp';
}

function verdict(s: VideoSummary, newBest: boolean): { title: string; line: string } {
  if (s.viral) return { title: 'Viral hit', line: 'The algorithm picked it up - it is everywhere.' };
  if (s.levelAfter > s.levelBefore) return { title: 'Channel level up', line: `Your channel reached level ${s.levelAfter}.` };
  if (newBest) return { title: 'Most-watched yet', line: 'Your biggest upload so far.' };
  if (s.trending) return { title: 'Rode the trend', line: 'Uploading what is hot gave it a push.' };
  return { title: 'Uploaded', line: 'It keeps earning as people find it.' };
}

export default function VideoSummaryModal({ summary, onClose, onRecordAgain }: Props) {
  const recap = useMemo<CreatorRecap | null>(() => {
    if (!summary || summary.viral) return null;
    const newBest = summary.views > summary.priorBestViews && summary.views > 0;
    const v = verdict(summary, newBest);
    return {
      art: summary.art,
      subject: summary.title,
      badge: 'Uploaded',
      tint: creatorBrand.video.action,
      hot: false,
      newBest,
      title: v.title,
      line: v.line,
      hero: { value: summary.views, label: 'Views', format: fmt },
      earnings: summary.earnings,
      levelBefore: summary.levelBefore,
      levelAfter: summary.levelAfter,
      celebrate: newBest || summary.levelAfter > summary.levelBefore,
      stats: [
        { icon: Star, label: 'New subs', value: `+${fmt(summary.newSubs)}` },
        { icon: Tag, label: 'Topic', value: summary.topic },
        ...(summary.trending ? [{ icon: TrendingUp, label: 'Trend boost', value: 'Yes' }] : []),
      ],
    };
  }, [summary]);

  if (summary?.viral) {
    const leveled = summary.levelAfter > summary.levelBefore;
    return (
      <MilestoneSheet
        id="youvideo:viral"
        visible
        interrupt={false}
        onClose={onClose}
        tone="celebrate"
        asset={studioNightArt.laptop.base}
        masks={VIRAL_MASKS}
        hue={creatorBrand.video.accent}
        kicker="Viral"
        number={{ value: summary.views, from: 0, format: fmt, label: 'Views' }}
        title={summary.title}
        accentLine={leveled ? `Your channel reached level ${summary.levelAfter}.` : 'The algorithm picked it up - it is everywhere.'}
        stats={[
          { label: 'New subs', value: `+${fmt(summary.newSubs)}` },
          { label: 'Earned', value: formatMoney(summary.earnings) },
          { label: 'Topic', value: summary.topic },
        ]}
        ctaLabel="Done"
        secondary={onRecordAgain ? { label: 'Record another', onPress: onRecordAgain } : undefined}
        cue={viralMomentCue(summary)}
        cueOptions={
          summary.earnings > 0
            ? { amount: summary.earnings, netWorth: summary.netWorthBefore, key: `viral:${summary.title}` }
            : undefined
        }
        testID="youvideo-viral-moment"
      />
    );
  }

  return (
    <CreatorRecapModal
      recap={recap}
      onClose={onClose}
      secondaryLabel={onRecordAgain ? 'Record another' : undefined}
      onSecondary={onRecordAgain}
    />
  );
}
