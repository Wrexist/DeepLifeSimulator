/**
 * JobCard - one job as an 88 pt row (immersive Stage 6, S2 §1 "Job row").
 *
 *   [56 pt workplace] title                       $1,400
 *                     one line                    [Apply]
 *
 * It replaces the 190 pt card (description, three chips, "+N more", a
 * full-width button). The row shows the three things a choice needs: WHERE
 * (the studio-night workplace from `workArtwork`, a 56 pt `HeroStage` thumb,
 * or the icon in a quiet well where a job has no place yet), the ONE line
 * that decides it (the gate when gated, with a lock in `textSecondary`, never
 * red; otherwise the ceiling or the odds) and the pay, white like every
 * number of money (never green/blue/red by type). Tapping the row opens the
 * rest: the description, the weekly costs and every other detail the card
 * used to show, so nothing is deleted, only deferred.
 *
 * The button reaches the same handler as before. `emphasis` is `secondary`
 * for every row except the board's single lead (`primary`).
 */
import React, { useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Briefcase, ChevronDown, ChevronUp, Lock } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { workArtwork, type WorkArtKey } from '@/lib/config/workArtwork';
import { accent, colors } from '@/lib/config/theme';
import { tier2, tier3, tier4, textCaps } from '@/lib/config/hierarchy';
import { fontScale, responsiveBorderRadius, responsiveSpacing, scale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

export type JobCardAccent = 'street' | 'career' | 'crime';

export interface JobCardMetadata {
  icon: React.ReactNode;
  value: string;
  tone?: 'default' | 'warn' | 'bad';
}

/** How the row's one line reads: a gate (lock, muted), plain meta, or an amber risk. */
export type JobCardLineTone = 'gate' | 'default' | 'warn';

interface JobCardProps {
  jobId?: string;
  title: string;
  description: string;
  /** The pay, already formatted ("$1,400/wk", "$63"). Always white. */
  reward: string;
  /** Everything else (costs, energy, rank...): shown when the row is opened. */
  metadata: JobCardMetadata[];
  buttonText: string;
  onPress?: () => void;
  /** Which art table the row reads (career vs street). No colour any more. */
  accent: JobCardAccent;
  locked?: boolean;
  lockReason?: string;
  /** The row's one line. Default: the lock reason when locked, else the description. */
  line?: string;
  /** Default: `gate` when the line is the lock reason, else `default`. */
  lineTone?: JobCardLineTone;
  feedback?: string;
  feedbackOpacity?: Animated.Value;
  footer?: React.ReactNode;
  /** One saturated button per board: the lead row is 'primary', the rest secondary. */
  emphasis?: 'primary' | 'secondary';
  testID?: string;
}

export const THUMB_SIZE = scale(56);

const META_TONE: Record<NonNullable<JobCardMetadata['tone']>, string> = {
  default: colors.dark.textSecondary,
  warn: accent.warning,
  // A weekly cost is a fact about the job, not a danger: named, not red.
  bad: colors.dark.textSecondary,
};

const LINE_TONE: Record<JobCardLineTone, string> = {
  gate: colors.dark.textSecondary,
  default: colors.dark.textSecondary,
  warn: accent.warning,
};

/** The workplace thumb, or the icon in a quiet well where a job has no place yet. */
export function JobThumb({ artKey, testID }: { artKey?: WorkArtKey; testID?: string }) {
  if (!artKey) {
    return (
      <View style={styles.well} testID={testID ? `${testID}-well` : undefined}>
        <Briefcase size={scale(20)} color={colors.dark.textMuted} />
      </View>
    );
  }
  return (
    <View style={styles.thumb}>
      <HeroStage
        testID={testID ? `${testID}-art` : undefined}
        source={studioNightArt[artKey].base}
        size="thumb"
        glow="none"
        scrimEdges={false}
        idle="none"
      />
    </View>
  );
}

export default function JobCard({
  jobId,
  title,
  description,
  reward,
  metadata,
  buttonText,
  onPress,
  accent: family,
  locked = false,
  lockReason,
  line,
  lineTone,
  feedback,
  feedbackOpacity,
  footer,
  emphasis = 'primary',
  testID,
}: JobCardProps) {
  const [expanded, setExpanded] = useState(false);
  const artKey = workArtwork(jobId, title, family === 'career');
  const rowLine = line ?? (locked && lockReason ? lockReason : description);
  const tone: JobCardLineTone = lineTone ?? (line === undefined && locked && lockReason ? 'gate' : 'default');
  const hasDetails = !!description || metadata.length > 0 || !!footer || (locked && !!lockReason && rowLine !== lockReason);
  const disabled = locked || !onPress;

  return (
    <DepthCard level="e1" inList padding="compact" style={styles.card} testID={testID}>
      <View style={styles.row}>
        <JobThumb artKey={artKey} testID={testID} />
        <Pressable
          style={({ pressed }) => [styles.middle, pressed && { opacity: PRESSED_OPACITY }]}
          onPress={hasDetails ? () => setExpanded((v) => !v) : undefined}
          disabled={!hasDetails}
          accessibilityRole={hasDetails ? 'button' : 'text'}
          accessibilityLabel={`${title}, ${reward}. ${rowLine}`}
          accessibilityHint={hasDetails ? (expanded ? 'Hides the details' : 'Shows the details') : undefined}
          accessibilityState={hasDetails ? { expanded } : undefined}
          testID={testID ? `${testID}-toggle` : undefined}
        >
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={textCaps.body}>
              {title}
            </Text>
            {hasDetails ? (
              expanded
                ? <ChevronUp size={scale(14)} color={colors.dark.textMuted} />
                : <ChevronDown size={scale(14)} color={colors.dark.textMuted} />
            ) : null}
          </View>
          {rowLine ? (
            <View style={styles.lineRow}>
              {tone === 'gate' ? <Lock size={scale(12)} color={LINE_TONE.gate} /> : null}
              {/* A gate line lists what the job needs, and a requirement cut
                  mid-clause ("Master's Degree and …", acceptance §4) is the
                  one fact the player needs: a gate may take three lines. */}
              <Text
                style={[styles.line, { color: LINE_TONE[tone] }]}
                numberOfLines={tone === 'gate' ? 3 : 2}
                maxFontSizeMultiplier={textCaps.body}
                testID={testID ? `${testID}-line` : undefined}
              >
                {rowLine}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <View style={styles.trailing}>
          <Text style={styles.pay} numberOfLines={1} maxFontSizeMultiplier={textCaps.number}>
            {reward}
          </Text>
          <Button
            label={buttonText}
            onPress={onPress ?? (() => undefined)}
            disabled={disabled}
            emphasis={emphasis}
            accessibilityLabel={`${buttonText}: ${title}`}
            accessibilityHint={disabled && lockReason ? lockReason : undefined}
            testID={testID ? `${testID}-action` : undefined}
          />
        </View>
      </View>

      {expanded ? (
        <View style={styles.details} testID={testID ? `${testID}-details` : undefined}>
          {locked && lockReason && rowLine !== lockReason ? (
            <View style={styles.lineRow}>
              <Lock size={scale(12)} color={LINE_TONE.gate} />
              <Text style={[styles.line, { color: LINE_TONE.gate }]}>{lockReason}</Text>
            </View>
          ) : null}
          {description && rowLine !== description ? (
            <Text style={styles.description}>{description}</Text>
          ) : null}
          {metadata.length > 0 ? (
            <View style={styles.metaRow}>
              {metadata.map((item, idx) => (
                <View key={idx} style={styles.metaCell}>
                  <View style={styles.metaIcon}>{item.icon}</View>
                  <Text style={[styles.metaText, { color: META_TONE[item.tone ?? 'default'] }]} numberOfLines={1}>
                    {item.value}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {footer ? <View>{footer}</View> : null}
        </View>
      ) : null}

      {feedback ? (
        <Animated.View style={[styles.feedback, feedbackOpacity ? { opacity: feedbackOpacity } : undefined]}>
          <Text style={styles.feedbackText}>{feedback}</Text>
        </Animated.View>
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: responsiveSpacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.compact,
    minHeight: THUMB_SIZE,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
  },
  well: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: responsiveBorderRadius.lg,
    backgroundColor: colors.dark.surfaceInset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    flex: 1,
    gap: responsiveSpacing.xs,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  title: {
    ...tier2,
    flexShrink: 1,
    color: colors.dark.text,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  line: {
    ...tier4,
    flexShrink: 1,
  },
  trailing: {
    alignItems: 'flex-end',
    gap: responsiveSpacing.xs,
  },
  // Money is white everywhere; `tabular-nums` so a column of rows aligns.
  pay: {
    ...tier2,
    color: colors.dark.text,
    fontVariant: ['tabular-nums'],
  },
  details: {
    marginTop: responsiveSpacing.sm,
    gap: responsiveSpacing.sm,
  },
  description: {
    ...tier3,
    color: colors.dark.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: responsiveSpacing.compact,
    rowGap: responsiveSpacing.xs,
  },
  metaCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
  },
  metaIcon: {
    width: scale(14),
    height: scale(14),
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaText: {
    fontSize: fontScale(12),
    lineHeight: fontScale(16),
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    alignSelf: 'center',
    backgroundColor: colors.dark.surfaceInset,
    paddingHorizontal: responsiveSpacing.compact,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    marginTop: responsiveSpacing.sm,
  },
  feedbackText: {
    ...tier4,
    color: colors.dark.text,
  },
});
