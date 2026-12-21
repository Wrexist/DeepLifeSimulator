import { responsiveSpacing, scale } from '@/utils/scaling';
import { colors, radius } from '@/lib/config/theme';
import { tier2, tier3, tier4 } from '@/lib/config/hierarchy';
/**
 * GymCard - the $50 gym session, on the Health screen with the other
 * activities.
 *
 * Moved from the Market screen (UI overhaul, Phase 5): a workout is an
 * activity, not shopping - it lived on Market only because the membership
 * ITEM is sold there. The membership stays purchasable in the Market's Items
 * section; this card is the thing the membership unlocks.
 *
 * The gate/label/charge logic is carried over EXACTLY - the zero-gain guard,
 * the gym-timer staleness escape, the membership requirement, and the
 * charge-inside-one-updater discipline that __tests__/economy/gymAtomicity
 * pins (it reads this file's source).
 */
import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Dumbbell, Lock } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import { STAT_IDENTITY } from '@/lib/config/statIdentity';
import { useGame } from '@/contexts/GameContext';
import { useToast } from '@/contexts/ToastContext';
import { useTranslation } from '@/hooks/useTranslation';
import StatEffectChips from '@/components/market/StatEffectChips';
import { clampStat, clampStatByKey } from '@/utils/statUtils';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import { fitnessGainAfterSkills } from '@/lib/skillTrees/lifeSkillEffects';

/** A session's base fitness gain, before the Peak Performance life skill. */
const GYM_FITNESS_GAIN = 5;



export default function GymCard() {
  const { t } = useTranslation();
  const { gameState, setGameState, saveGame } = useGame();
  const { settings } = gameState;
  const { showSuccess } = useToast();
  const router = useRouter();

  const hasMembership = useMemo(() => {
    return gameState.items.find(item => item.id === 'gym_membership')?.owned || false;
  }, [gameState.items]);

  // Zero-gain guard: the $50 session grants +5 fitness / +3 health / +2 happiness.
  // When all three already sit at the cap every gain clamps to zero, so the visit
  // would charge money + energy for nothing. Compute the clamped deltas and treat
  // "all zero" as "already in top shape".
  const gymGains = useMemo(() => {
    // Normalize first: a NaN/undefined stat on a corrupted save makes every
    // delta NaN, and `NaN <= 0` is false - the guard's answer would flip on
    // garbage input instead of being computed from a real baseline.
    const fitness = Number.isFinite(gameState.stats.fitness) ? gameState.stats.fitness : 0;
    const health = Number.isFinite(gameState.stats.health) ? gameState.stats.health : 0;
    const happiness = Number.isFinite(gameState.stats.happiness) ? gameState.stats.happiness : 0;
    // Peak Performance ("+15% gym efficiency") - the same figure the updater adds.
    const fitnessGain = clampStat(fitness + fitnessGainAfterSkills(gameState, GYM_FITNESS_GAIN)) - fitness;
    const healthGain = clampStat(health + 3) - health;
    const happinessGain = clampStat(happiness + 2) - happiness;
    return { fitness: fitnessGain, health: healthGain, happiness: happinessGain };
  }, [gameState]);
  const gymGainsAllZero = gymGains.fitness <= 0 && gymGains.health <= 0 && gymGains.happiness <= 0;

  // A gym session also refreshes the gym-visit timer the weekly tick reads to
  // scale fitness decay. When that timer is stale (behind the current week) a
  // workout is still worth doing even at capped stats, so the card must stay
  // tappable - otherwise a peak-shape player silently suffers accelerated decay.
  const gymTimerStale = useMemo(
    () => (gameState.lastGymVisitWeek || 0) !== (gameState.weeksLived || 0),
    [gameState.lastGymVisitWeek, gameState.weeksLived]
  );

  const canUseGym = useMemo(() => {
    return hasMembership && gameState.stats.money >= 50 && gameState.stats.energy >= 20 && (!gymGainsAllZero || gymTimerStale);
  }, [hasMembership, gameState.stats.money, gameState.stats.energy, gymGainsAllZero, gymTimerStale]);

  const handleGym = useCallback(() => {
    const cost = 50;
    const energyCost = 20;

    if (!hasMembership) return;

    // Refuse only when nothing would change: every stat gain clamps to zero AND
    // the gym-visit timer is already current. When the timer is stale the workout
    // still refreshes it (staving off accelerated fitness decay), so allow it.
    if (gymGainsAllZero && !gymTimerStale) return;

    // The gate the PLAYER is told about, read from the committed snapshot. It is
    // a fast path for messaging only - the authoritative check is against `prev`
    // inside the updater below.
    if (gameState.stats.money < cost) return;
    if (gameState.stats.energy < energyCost) return;

    // Charge, grant and stamp the timer in ONE updater, re-checked against
    // `prev`. Two taps in the same React batch both read the same stale
    // `gameState` above and both pass, and `disabled={!canUseGym}` cannot help
    // because it is derived from that same render. What made that a real
    // exploit rather than a harmless overdraw is the clamping: `updateStats`
    // routes money through `sanitizeAmount`, which turns anything <= 0 into 0,
    // and energy through `clampStat`, which floors at 0. So the second workout
    // charged NOTHING and still paid out +5 fitness / +3 health / +2 happiness.
    // Charging against `prev` refuses it instead of forgiving the debt and
    // granting anyway. Same discipline as the quick actions in TopStatsBar.
    setGameState(prev => {
      const st = prev.stats;
      if ((st?.money ?? 0) < cost || (st?.energy ?? 0) < energyCost) return prev;
      return {
        ...prev,
        // Refresh the gym-visit timer so consistent sessions stave off the
        // accelerated fitness decay the weekly tick applies the longer you skip it.
        lastGymVisitWeek: prev.weeksLived || 0,
        stats: {
          ...st,
          money: clampStatByKey('money', (st.money ?? 0) - cost),
          energy: clampStatByKey('energy', (st.energy ?? 0) - energyCost),
          fitness: clampStatByKey('fitness', (st.fitness ?? 0) + fitnessGainAfterSkills(prev, GYM_FITNESS_GAIN)),
          health: clampStatByKey('health', (st.health ?? 0) + 3),
          // Through the happiness taper (CLAUDE.md 4.3) like every other gain:
          // a raw +2 per $50 session was an uncapped way to buy happiness.
          happiness: clampStatByKey('happiness', (st.happiness ?? 0) + scaledHappinessGain(st.happiness ?? 0, 2)),
        },
      };
    });
    // Persist the session. SaveGame waits for the pending commit itself (waitForPendingCommit),
    // so an inline call saves the post-commit state.
    void saveGame?.();
    // Effort → reward feedback, matching the food/buy paths on the Market. When
    // stats are already capped the session still counts - it keeps the routine up.
    // The toast names every stat the updater grants, at its clamped size (the
    // same deltas the guard above computes), so it never claims +5 at 98.
    const gained = [
      gymGains.fitness > 0 ? `+${Math.round(gymGains.fitness)} fitness` : null,
      gymGains.health > 0 ? `+${Math.round(gymGains.health)} health` : null,
      gymGains.happiness > 0 ? `+${Math.round(gymGains.happiness)} happiness` : null,
    ].filter(Boolean).join(', ');
    showSuccess(gymGainsAllZero
      ? 'Workout done. Fitness routine maintained.'
      : `Workout done: ${gained}`);
  }, [hasMembership, gymGains, gymGainsAllZero, gymTimerStale, gameState.stats.money, gameState.stats.energy, setGameState, saveGame, showSuccess]);

  const buttonLabel = gymGainsAllZero && !gymTimerStale ? "You're in top shape" :
    gameState.stats.money < 50 ? t('market.notEnoughMoney') :
      gameState.stats.energy < 20 ? t('market.notEnoughEnergy') :
        t('market.startWorkout');

  return (
    <DepthCard level="e1" style={styles.card} testID="gym-card">
      {/* The same header as the Health activity and diet sections beside it:
          a quiet glyph well, the title, the one number on the right. */}
      <View style={styles.header}>
        <View style={styles.glyphWell}>
          <Dumbbell size={scale(16)} color={STAT_IDENTITY.fitness.color} />
        </View>
        <Text style={styles.title} accessibilityRole="header">{t('market.gymSession')}</Text>
        <Text style={styles.meta}>Fitness {Math.floor(gameState.stats.fitness)}</Text>
      </View>

      {!hasMembership ? (
        // A next step, not a warning: nothing is wrong, the player just has
        // not bought it yet. The amber box read as an error (owner, 2026-12-20).
        <View style={styles.lockedRow} testID="gym-membership-needed">
          <Lock size={scale(14)} color={colors.dark.textSecondary} accessible={false} />
          <Text style={styles.lockedText}>Needs a gym membership from the Market.</Text>
          <Button
            label="Market"
            emphasis="secondary"
            onPress={() => router.navigate({ pathname: '/(tabs)/life', params: { segment: 'shop', ts: String(Date.now()) } })}
            accessibilityLabel="Open the Market to buy a gym membership"
          />
        </View>
      ) : (
        <>
          {/* Same chip row as the food cards. */}
          <StatEffectChips
            caption="Per session"
            darkMode={settings.darkMode}
            effects={[
              { key: 'fitness', value: Math.round(fitnessGainAfterSkills(gameState, GYM_FITNESS_GAIN)) },
              { key: 'health', value: 3 },
              { key: 'happiness', value: 2 },
            ]}
          />

          <View style={styles.costRow}>
            <Text style={styles.costLabel}>Session cost</Text>
            <Text style={styles.costValue}>$50 · 20 {t('game.energy')}</Text>
          </View>

          <Button
            label={buttonLabel}
            emphasis="secondary"
            onPress={handleGym}
            disabled={!canUseGym}
            fullWidth
          />

          <Text style={styles.tip}>Regular sessions raise fitness, which better jobs ask for.</Text>
        </>
      )}
    </DepthCard>
  );
}

const styles = StyleSheet.create({
  card: { gap: responsiveSpacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  glyphWell: {
    width: scale(32),
    height: scale(32),
    borderRadius: radius.control,
    backgroundColor: colors.dark.surfaceInset,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...tier2, color: colors.dark.text, flex: 1 },
  meta: { ...tier3, color: colors.dark.textSecondary, fontVariant: ['tabular-nums'] },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  lockedText: { ...tier3, color: colors.dark.textSecondary, flex: 1 },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: responsiveSpacing.sm,
    // A row divider (structural, Hard Rule #7's allowed case).
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
  },
  costLabel: { ...tier3, color: colors.dark.textSecondary },
  costValue: { ...tier3, fontWeight: '600', color: colors.dark.text, fontVariant: ['tabular-nums'] },
  tip: { ...tier4, color: colors.dark.textMuted },
});
