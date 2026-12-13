import { accent, colors, typography, uiPalette, withAlpha } from '@/lib/config/theme';
/**
 * WeekAheadCard - "what is coming?"
 *
 * The tick has always known that a degree finishes in six weeks, that a loan
 * clears in three, that a baby is due, that a disease turns fatal. None of it
 * was visible until the week it landed, so every one arrived as a surprise -
 * including the ones that take money. This is the anticipation surface: it
 * schedules nothing and changes nothing, it only shows what other systems have
 * already committed to.
 *
 * Read-only and derived on render. Nothing here can be claimed.
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  AlertTriangle,
  Baby,
  Briefcase,
  CalendarClock,
  GraduationCap,
  Heart,
  Landmark,
  Mail,
  PiggyBank,
  TrendingUp,
  Vote,
} from 'lucide-react-native';
import { useGameSelector, deepEqual } from '@/contexts/game/useGameSelector';
import { Card, IconBubble } from '@/components/ui/Card';
import { track } from '@/lib/analytics';
import { upcomingEvents } from '@/lib/anticipation';
import type { UpcomingEvent, UpcomingKind, UpcomingTone } from '@/lib/anticipation';
import { fontScale, scale } from '@/utils/scaling';

/** Four is enough to feel like a week ahead without becoming a spreadsheet. */
const MAX_ROWS = 4;

const KIND_ICON: Record<UpcomingKind, typeof CalendarClock> = {
  education: GraduationCap,
  birth: Baby,
  wedding: Heart,
  loan: Landmark,
  debt: AlertTriangle,
  health: AlertTriangle,
  savings: PiggyBank,
  career: TrendingUp,
  election: Vote,
  letter: Mail,
  jobs: Briefcase,
};

const TONE_COLOR: Record<UpcomingTone, string> = {
  good: colors.palette.successLight,
  neutral: uiPalette.muted,
  caution: colors.palette.warningLight,
};

/** "Next week" / "in 3 weeks". `weeksAway: 0` means it is live right now - an
 *  arrears balance or a promotion in reach, neither of which has a date. */
export function horizonLabel(weeksAway: number): string {
  if (weeksAway <= 0) return 'Now';
  if (weeksAway === 1) return 'Next week';
  return `In ${weeksAway} weeks`;
}

function Row({ event }: { event: UpcomingEvent }) {
  const Icon = KIND_ICON[event.kind] ?? Briefcase;
  const color = TONE_COLOR[event.tone];
  return (
    <View style={styles.row} accessibilityRole="text">
      <View style={[styles.rowIcon, { borderColor: color }]}>
        <Icon size={scale(14)} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {event.title}
        </Text>
        <Text style={styles.rowDetail} numberOfLines={2}>
          {event.detail}
        </Text>
      </View>
      <Text style={[styles.rowWhen, { color }]}>{horizonLabel(event.weeksAway)}</Text>
    </View>
  );
}

function WeekAheadCard() {
  // Reads across education, relationships, loans, banking, diseases and
  // careers, so this card selects the whole snapshot rather than a slice -
  // the same trade-off `WeeklyChallengeCard`, `AmbitionCard` and
  // `LifeChapterCard` document. The derivation itself is a single pass over
  // eight small collectors, so the cost is the re-render, not the compute.
  // swarm 3 PERF-1: derived inside the selector and compared by value, so
  // the card re-renders when its view changes, not on every commit.
  const events = useGameSelector((s) => upcomingEvents(s, { limit: MAX_ROWS }), deepEqual);

  // One impression per GAME WEEK, not per render. Keyed on `weeksLived` because
  // that is the only counter that advances exactly once per tick - a render
  // count would report a player who scrolled the home screen twice as twice as
  // engaged. Hooks run before the early return so the order stays stable.
  const weeksLived = useGameSelector((s) => s?.weeksLived ?? 0);
  const lastTrackedWeek = useRef<number | null>(null);
  useEffect(() => {
    if (events.length === 0) return;
    if (lastTrackedWeek.current === weeksLived) return;
    lastTrackedWeek.current = weeksLived;
    track('week_ahead_shown', { rows: events.length, soonest: events[0].weeksAway });
  }, [weeksLived, events]);

  // A quiet life has nothing coming, and that is a legitimate state - a card
  // saying "nothing is scheduled" would be noise on every early week.
  if (events.length === 0) return null;

  return (
    <Card>
      <View style={styles.header}>
        <IconBubble color={accent.brand}>
          <CalendarClock size={scale(18)} color={accent.brand} />
        </IconBubble>
        <View style={{ flex: 1 }}>
          <Text style={styles.kicker}>Weeks ahead</Text>
          <Text style={styles.title}>What is coming</Text>
        </View>
      </View>
      <View style={styles.list}>
        {events.map((event) => (
          <Row key={event.id} event={event} />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  // Container from components/ui/Card; crest from IconBubble.
  header: { flexDirection: 'row', alignItems: 'center', gap: scale(12) },
  kicker: { color: colors.dark.textMuted, fontSize: fontScale(12), fontWeight: typography.weight.bold },
  title: { color: uiPalette.paper, fontSize: fontScale(15), fontWeight: typography.weight.bold, marginTop: scale(1) },
  list: { gap: scale(10) },
  row: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  rowIcon: {
    width: scale(28),
    height: scale(28),
    borderRadius: scale(9),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    backgroundColor: withAlpha(uiPalette.muted, 0.08),
  },
  rowTitle: { color: uiPalette.lightSurface, fontSize: fontScale(13), fontWeight: typography.weight.bold },
  rowDetail: { color: uiPalette.muted, fontSize: fontScale(12), marginTop: scale(2) },
  rowWhen: { fontSize: fontScale(12), fontWeight: typography.weight.bold },
});

export default React.memo(WeekAheadCard);
