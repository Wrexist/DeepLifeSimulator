import { colors, financeColors, typography, uiPalette, withAlpha } from '@/lib/config/theme';
/**
 * ScenarioChallengeCard - the run the player signed up for, finally visible.
 *
 * The 23 challenge scenarios carry authored win conditions and gem rewards,
 * evaluated in exactly one place: `executePrestige`, first prestige only. So a
 * player who chose "Rags to Riches" at onboarding played the whole life with
 * no view of the conditions, no progress, and no idea the reward existed -
 * the same built-but-invisible class as the weekly challenge before GP-1
 * (2026-08-25 retention audit).
 *
 * Deliberately read-only, the WeeklyChallengeCard contract: prestige owns the
 * grant, this only surfaces what it will pay. Both read the SAME projection
 * (`projectScenarioState`), so a condition shown met here is met at payout.
 * Renders null for lives without a challenge scenario and after the first
 * prestige (the payout is spent - advertising gems that can no longer be won
 * would be a lie).
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Check, Flag, Gem, Trophy } from 'lucide-react-native';
import { useGameSelector, deepEqual } from '@/contexts/game/useGameSelector';
import { Card } from '@/components/ui/Card';
import EntryObject from '@/components/onboarding/EntryObject';
import { challengeArt } from '@/components/onboarding/entryArt';
import { getActiveScenarioProgress } from '@/lib/scenarios/progress';
import { getDifficultyColor, getDifficultyLabel } from '@/lib/scenarios/scenarioDefinitions';
import { fontScale, scale } from '@/utils/scaling';
import { getGoalRowAccessibilityProps } from '@/utils/accessibility';

function ScenarioChallengeCard() {
  // Win conditions read money, careers, relationships, achievements, banking -
  // arbitrary state - so select the whole snapshot for this one card, the
  // WeeklyChallengeCard / AmbitionCard trade-off.
  // swarm 3 PERF-1: derived inside the selector and compared by value, so
  // the card re-renders when its view changes, not on every commit.
  const view = useGameSelector((s) => getActiveScenarioProgress(s), deepEqual);

  if (!view) return null;

  const difficultyColor = getDifficultyColor(view.difficulty);

  return (
    <Card style={view.complete && styles.cardDone}>
      <View style={styles.header}>
        {/* The challenge's own studio-night object (Stage 9, the same one
            Choose Scenario shows), lit once every condition is met. */}
        <EntryObject
          art={challengeArt(view.scenarioId)}
          size={scale(44)}
          lit={view.complete}
          testID="scenario-challenge-object"
        />
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Flag size={scale(13)} color="#38BDF8" />
            <Text style={styles.kicker}>Life challenge</Text>
            <View style={[styles.difficultyChip, { borderColor: difficultyColor }]}>
              <Text style={[styles.difficultyText, { color: difficultyColor }]}>
                {getDifficultyLabel(view.difficulty)}
              </Text>
            </View>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {view.name}
          </Text>
          <Text style={styles.sub}>
            {view.complete ? 'All conditions met' : `${view.metCount}/${view.total} conditions`}
          </Text>
        </View>
        {view.complete ? (
          <View style={styles.doneBadge}>
            <Trophy size={scale(16)} color="#FBBF24" />
          </View>
        ) : view.gems > 0 ? (
          <View style={styles.rewardChip}>
            <Gem size={scale(12)} color="#FBBF24" />
            <Text style={styles.rewardChipText}>{view.gems}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.list}>
        {view.rows.map((row) => (
          <View key={row.description} style={styles.row} {...getGoalRowAccessibilityProps({ title: row.description, complete: row.met, progress: row.progress })}>
            <View style={[styles.checkBubble, row.met && styles.checkBubbleDone]}>
              {row.met ? <Check size={scale(12)} color={uiPalette.navy} /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, row.met && styles.rowTitleDone]} numberOfLines={2}>
                {row.description}
              </Text>
              {!row.met && row.progress > 0 && (
                <View style={styles.barBg}>
                  <View
                    style={[styles.barFill, { width: `${Math.round(row.progress * 100)}%` }]}
                  />
                </View>
              )}
            </View>
          </View>
        ))}
      </View>

      <Text style={styles.footerText}>
        {/* Honest about WHEN it pays: the grant lives in executePrestige and
            fires on the first prestige only. */}
        {view.complete
          ? view.gems > 0
            ? `${view.gems} gems when you prestige`
            : 'Complete'
          : view.gems > 0
            ? `Pays ${view.gems} gems at your first prestige`
            : 'Scored at your first prestige'}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  // Container from components/ui/Card; crest = the challenge object. The amber
  // cardDone border is a STATE (all conditions met), not an identity hue.
  cardDone: { borderColor: withAlpha(colors.palette.warningLight, 0.35) },
  header: { flexDirection: 'row', alignItems: 'center', gap: scale(12) },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: scale(5) },
  kicker: { color: financeColors.business, fontSize: fontScale(12), fontWeight: typography.weight.bold },
  difficultyChip: {
    paddingHorizontal: scale(6),
    paddingVertical: scale(1),
    borderRadius: scale(6),
    borderWidth: 1,
  },
  difficultyText: { fontSize: fontScale(9), fontWeight: typography.weight.bold },
  title: { color: uiPalette.paper, fontSize: fontScale(15), fontWeight: typography.weight.bold, marginTop: scale(1) },
  sub: { color: uiPalette.muted, fontSize: fontScale(11), marginTop: scale(1) },
  doneBadge: {
    width: scale(30),
    height: scale(30),
    borderRadius: scale(10),
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(colors.palette.warningLight, 0.14),
  },
  rewardChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(4),
    paddingHorizontal: scale(9),
    paddingVertical: scale(5),
    borderRadius: scale(9),
    backgroundColor: withAlpha(colors.palette.warningLight, 0.12),
    borderWidth: 1,
    borderColor: withAlpha(colors.palette.warningLight, 0.3),
  },
  rewardChipText: { color: colors.palette.warningLight, fontSize: fontScale(12), fontWeight: typography.weight.bold },
  list: { gap: scale(9) },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: scale(10) },
  checkBubble: {
    width: scale(18),
    height: scale(18),
    borderRadius: scale(9),
    borderWidth: 1,
    borderColor: withAlpha(uiPalette.muted, 0.45),
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: scale(1),
  },
  checkBubbleDone: { backgroundColor: colors.palette.successLight, borderColor: colors.palette.successLight },
  rowTitle: { color: uiPalette.line, fontSize: fontScale(13), fontWeight: '600' },
  rowTitleDone: { color: uiPalette.muted, textDecorationLine: 'line-through' },
  barBg: {
    height: scale(4),
    borderRadius: scale(2),
    backgroundColor: withAlpha(uiPalette.muted, 0.2),
    marginTop: scale(5),
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: scale(2), backgroundColor: financeColors.business },
  footerText: { color: uiPalette.muted, fontSize: fontScale(11) },
});

export default React.memo(ScenarioChallengeCard);
