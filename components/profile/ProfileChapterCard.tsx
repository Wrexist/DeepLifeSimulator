/**
 * ProfileChapterCard - Profile's tier-1 card when no prestige is waiting
 * (immersive Stage 6, S2 P1: "otherwise the next chapter goal").
 *
 * Reads the existing chapter helpers (`getActiveChapter`, `getChapterProgress`,
 * `getUpcomingChapter`) and names the next open goal, with the chapter's
 * done / total as the card's one number. Display only: claiming a chapter
 * stays where it is (Home's chapter surfaces), so this card has no button.
 * Renders nothing once every chapter is written.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import {
  LIFE_CHAPTERS,
  earnedThisLife,
  getActiveChapter,
  getChapterProgress,
  getUpcomingChapter,
} from '@/lib/progress/lifeChapters';
import { formatMoney } from '@/utils/moneyFormatting';
import { colors } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier4 } from '@/lib/config/hierarchy';
import { countOf } from '@/utils/grammar';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';

interface ChapterView {
  kind: 'active' | 'upcoming' | 'none';
  number: number;
  chapterTitle: string;
  goalTitle: string;
  goalLine: string;
  done: number;
  total: number;
  weeksUntil: number;
}

/**
 * The chapter's NAME for the kicker. Every chapter's `title` is literally
 * "Chapter N", so "Chapter 1 · {title}" read "Chapter 1 · Chapter 1"
 * (acceptance §4). The subtitle ("Fresh Start") is the name; the title is
 * kept only if it ever carries something other than the number.
 */
export function chapterName(chapter: { title: string; subtitle: string }): string {
  return /^chapter\s+\d+$/i.test(chapter.title.trim()) && chapter.subtitle ? chapter.subtitle : chapter.title;
}

/**
 * The card's line under the goal title. Usually the goal's description, but a
 * description that only restates the title gives the player nothing (WLP-14:
 * "Earn $500" over "Earn $500 of your own", beside $1,500 of starting cash that
 * does not count). Those goals say where the player stands instead.
 */
export function goalLineFor(goal: { id: string; description: string }, s: GameState): string {
  if (goal.id === 'ch1_earn_500') {
    const target = 500;
    const earned = Math.max(0, Math.min(target, earnedThisLife(s)));
    return `${formatMoney(earned)} of ${formatMoney(target)} earned. Starting cash does not count.`;
  }
  return goal.description;
}

export function selectChapter(s: GameState): ChapterView {
  const empty: ChapterView = { kind: 'none', number: 0, chapterTitle: '', goalTitle: '', goalLine: '', done: 0, total: 0, weeksUntil: 0 };
  try {
    const active = getActiveChapter(s);
    if (active) {
      const progress = getChapterProgress(active, s);
      const open = active.goals.find((g) => !progress.goals.find((p) => p.id === g.id)?.complete);
      return {
        kind: 'active',
        number: LIFE_CHAPTERS.indexOf(active) + 1,
        chapterTitle: chapterName(active),
        goalTitle: open?.title ?? 'Every goal done',
        goalLine: open ? goalLineFor(open, s) : 'Collect the chapter on Home.',
        done: progress.completedGoals,
        total: progress.totalGoals,
        weeksUntil: 0,
      };
    }
    const upcoming = getUpcomingChapter(s);
    if (upcoming) {
      return {
        ...empty,
        kind: 'upcoming',
        number: upcoming.number,
        chapterTitle: chapterName(upcoming.chapter),
        // The kicker already says "Chapter N opens in …": the title is the
        // chapter's name, the line its first goal, never the number twice.
        goalTitle: chapterName(upcoming.chapter),
        goalLine: upcoming.chapter.goals[0]?.description ?? '',
        total: upcoming.chapter.goals.length,
        weeksUntil: upcoming.weeksUntil,
      };
    }
  } catch {
    // A goal check reaching into a partial save must not blank the Profile tab.
  }
  return empty;
}

export default function ProfileChapterCard() {
  const view = useGameSelector(selectChapter, shallowEqual);
  if (view.kind === 'none') return null;
  const kickerText =
    view.kind === 'active'
      ? `Chapter ${view.number} · ${view.chapterTitle}`
      : `Chapter ${view.number} opens in ${countOf(view.weeksUntil, 'week')}`;
  return (
    <DepthCard level="e2" style={styles.card} testID="profile-chapter-card">
      <View style={styles.text}>
        <Text style={styles.kicker}>{kickerText}</Text>
        <Text style={styles.title} numberOfLines={2} accessibilityRole="header">
          {view.goalTitle}
        </Text>
        <Text style={styles.line} numberOfLines={3}>
          {view.goalLine}
        </Text>
      </View>
      {view.kind === 'active' ? (
        <NumberHero
          size="medium"
          label="Goals done"
          value={view.done}
          format={(n) => `${Math.round(n)} / ${view.total}`}
          accessibilityLabel={`${view.done} of ${view.total} goals done`}
        />
      ) : null}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: rhythm.tight },
  text: { gap: rhythm.micro },
  kicker: { ...kicker, color: colors.dark.textMuted },
  title: { ...tier2, color: colors.dark.text },
  line: { ...tier4, color: colors.dark.textSecondary },
});
