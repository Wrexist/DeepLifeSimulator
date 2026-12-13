import { uiPalette, typography, withAlpha, colors, accent } from '@/lib/config/theme';
/**
 * AmbitionCard - the in-game front door for the Life Ambition chosen at
 * character creation.
 *
 * READ-ONLY. Milestone progress is evaluated from the live state on every render
 * via the pure helpers in lib/ambitions, and that is all this card does: it
 * neither persists progress nor grants the payoff.
 *
 * The week tick owns both (`contexts/game/actions/weekly/applyAmbitionPayout.ts`).
 * It used to be the other way round - this card held the ONLY call to
 * `grantAmbitionPayout` anywhere in the app, behind a button, so the largest
 * reward in the game ($60k–$300k + gems + prestige points) went unpaid for any
 * player who never scrolled to it, and prestiging without tapping it burned the
 * ambition for every future life. Leaving the button in place as a second
 * granting path would just be two ways for the same one-time payoff to disagree,
 * so it is gone.
 *
 * Renders nothing when the life has no chosen ambition (old saves + freeform
 * lives) - so it is safe on every existing save.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Check, Gem, Star, Target, Trophy } from 'lucide-react-native';
import { useGameSelector, deepEqual } from '@/contexts/game/useGameSelector';
import { Card } from '@/components/ui/Card';
import { formatMoney } from '@/utils/moneyFormatting';
import { getAmbitionCompletion } from '@/lib/ambitions';
import { fontScale, scale, responsiveBorderRadius } from '@/utils/scaling';
import { getGoalRowAccessibilityProps } from '@/utils/accessibility';

function AmbitionCard() {
  // Ambition milestones read arbitrary state fields, so select the whole
  // snapshot for this one card (same approach as LifeChapterCard).

  // swarm 3 PERF-1: derived inside the selector and compared by value, so
  // the card re-renders when its view changes, not on every commit.
  const completion = useGameSelector((s) => (s ? getAmbitionCompletion(s) : null), deepEqual);

  if (!completion) return null;
  const { ambition, milestones, reachedCount, totalCount, alreadyClaimed, readyToClaim } = completion;
  const { payoff } = ambition;

  const rewardParts: string[] = [];
  if (payoff.money) rewardParts.push(formatMoney(payoff.money));
  if (payoff.gems) rewardParts.push(`${payoff.gems} gems`);
  if (payoff.prestigePoints) rewardParts.push(`${payoff.prestigePoints} prestige`);
  const rewardLine = rewardParts.join(' · ');

  return (
    <Card style={alreadyClaimed && styles.cardDone}>
      <View style={styles.header}>
        <View style={[styles.crest, { backgroundColor: withAlpha(ambition.color, 0.13), borderColor: withAlpha(ambition.color, 0.4) }]}>
          <Text style={styles.crestEmoji}>{ambition.emoji}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Target size={scale(13)} color={accent.brand} />
            <Text style={styles.kicker}>Life ambition</Text>
          </View>
          <Text style={styles.title}>{ambition.name}</Text>
          <Text style={styles.sub}>
            {alreadyClaimed ? 'Fulfilled' : `${reachedCount}/${totalCount} milestones`}
          </Text>
        </View>
        {alreadyClaimed ? (
          <View style={styles.doneBadge}>
            <Trophy size={scale(16)} color={accent.brand} />
          </View>
        ) : null}
      </View>

      <View style={styles.list}>
        {milestones.map((m) => (
          <View key={m.id} style={styles.row} {...getGoalRowAccessibilityProps({ title: m.title, complete: m.complete, progress: m.progress, detail: m.description })}>
            <View style={[styles.checkBubble, m.complete && styles.checkBubbleDone]}>
              {m.complete ? <Check size={scale(12)} color={uiPalette.navy} /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, m.complete && styles.rowTitleDone]} numberOfLines={1}>
                {m.title}
              </Text>
              {!m.complete && (
                <>
                  <View style={styles.barBg}>
                    <View style={[styles.barFill, { width: `${Math.round(m.progress * 100)}%` }]} />
                  </View>
                  {!!m.description && (
                    <Text style={styles.rowDesc} numberOfLines={1}>
                      {m.description}
                    </Text>
                  )}
                </>
              )}
            </View>
          </View>
        ))}
      </View>

      {alreadyClaimed ? (
        <View style={styles.rewardHint}>
          <Trophy size={scale(13)} color={accent.brand} />
          <Text style={styles.doneText}>Ambition fulfilled - reward claimed</Text>
        </View>
      ) : readyToClaim ? (
        // Every milestone is reached and the tick has not run yet. No button:
        // the payout lands on the next week advance without being asked for.
        //
        // And it must not LOOK like one either. This rendered as a full-width
        // solid-amber bar with bold dark text - the app's primary CTA - on a
        // `View` with no handler, which is the defect a player reported on the
        // sibling LifeChapterCard as "can't claim reward" (2026-08-14). Same
        // pattern, same screen, one card down, and this one carries the biggest
        // reward in the game. Adding a handler is not the fix: the week tick
        // owns the payout precisely because this card used to hold the only
        // call to `grantAmbitionPayout` in the app.
        <View style={styles.completeBanner}>
          <Trophy size={scale(15)} color={accent.brand} />
          <Text style={styles.completeText}>
            Fulfilled - {rewardLine} arrives when you end the week.
          </Text>
        </View>
      ) : (
        <View style={styles.rewardHint}>
          <View style={styles.rewardChips}>
            {payoff.gems ? (
              <View style={styles.rewardChip}>
                <Gem size={scale(12)} color={accent.brand} />
                <Text style={styles.rewardChipText}>{payoff.gems}</Text>
              </View>
            ) : null}
            {payoff.money ? (
              <View style={styles.rewardChip}>
                <Text style={styles.rewardChipText}>{formatMoney(payoff.money)}</Text>
              </View>
            ) : null}
            {payoff.prestigePoints ? (
              <View style={styles.rewardChip}>
                <Star size={scale(12)} color={accent.brand} />
                <Text style={styles.rewardChipText}>{payoff.prestigePoints}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.rewardHintText}>on fulfillment</Text>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  // Container comes from components/ui/Card. This override is a STATE, not an
  // identity hue: the border turns amber only when the ambition is fulfilled.
  cardDone: {
    borderColor: withAlpha(colors.palette.warningLight, 0.45),
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  crest: {
    width: scale(44),
    height: scale(44),
    borderRadius: scale(12),
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  crestEmoji: { fontSize: fontScale(24) },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: scale(4) },
  kicker: { fontSize: fontScale(12), fontWeight: typography.weight.bold, color: colors.dark.textMuted },
  title: { fontSize: fontScale(16), fontWeight: typography.weight.bold, color: uiPalette.paper, marginTop: scale(1) },
  sub: { fontSize: fontScale(12), color: uiPalette.muted, marginTop: scale(2) },
  doneBadge: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.palette.warningLight, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.warningLight, 0.5),
  },
  list: { gap: scale(9) },
  row: { flexDirection: 'row', alignItems: 'center', gap: scale(10) },
  checkBubble: {
    width: scale(20),
    height: scale(20),
    borderRadius: scale(10),
    borderWidth: 1.5,
    borderColor: withAlpha(uiPalette.muted, 0.5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBubbleDone: { backgroundColor: colors.palette.successLight, borderColor: colors.palette.successLight },
  rowTitle: { fontSize: fontScale(13), fontWeight: '600', color: uiPalette.line },
  rowTitleDone: { color: colors.palette.successLight },
  rowDesc: { fontSize: fontScale(12), color: uiPalette.muted, marginTop: scale(1) },
  barBg: {
    height: scale(4),
    borderRadius: scale(2),
    marginTop: scale(4),
    backgroundColor: withAlpha(uiPalette.muted, 0.2),
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: scale(2), backgroundColor: accent.brand },
  // Status, not a call to action - see the comment at the render site. Matches
  // LifeChapterCard's banner exactly: the two sit together on the home screen,
  // and the amber tint is the same value `doneBadge` above already uses. Copy
  // is `title`'s `#F8FAFC` rather than amber, because this card paints its own
  // background at 0.75 alpha and amber-on-tint falls under AA over a light page.
  completeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(8),
    paddingVertical: scale(10),
    paddingHorizontal: scale(11),
    borderRadius: responsiveBorderRadius.md,
    backgroundColor: withAlpha(colors.palette.warningLight, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.warningLight, 0.4),
  },
  completeText: { flex: 1, fontSize: fontScale(13), fontWeight: typography.weight.bold, color: uiPalette.paper },
  rewardHint: { flexDirection: 'row', alignItems: 'center', gap: scale(8) },
  rewardChips: { flexDirection: 'row', alignItems: 'center', gap: scale(6), flexWrap: 'wrap' },
  rewardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
    backgroundColor: withAlpha(uiPalette.white, 0.08),
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    borderColor: withAlpha(uiPalette.white, 0.12),
    paddingHorizontal: scale(8),
    paddingVertical: scale(3),
  },
  rewardChipText: { fontSize: fontScale(12), fontWeight: typography.weight.bold, color: uiPalette.paper },
  rewardHintText: { fontSize: fontScale(12), color: uiPalette.muted, fontWeight: '600' },
  doneText: { fontSize: fontScale(12), color: colors.palette.warningLight, fontWeight: typography.weight.bold },
});

export default React.memo(AmbitionCard);
