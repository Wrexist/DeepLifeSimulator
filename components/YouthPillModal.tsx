/**
 * YouthPillModal - spend one Youth Pill (immersive Stage 9, S2 G5).
 *
 * A centred Sheet with the pill capsule on a still stage, the two facts that
 * matter (pills left, current age), one primary Use. No gradients, no cartoon
 * art. The spend itself is unchanged: `applyYouthPill` in ONE updater, then a
 * save (CMP-10).
 *
 * After the spend lands, the sheet shows what it did instead of closing at
 * once: "-N years" as a NumberHero, where N is the current age minus
 * `youthPillTargetAge` (the age the handler resets to). The result is shown
 * only once the pill count has actually dropped, so a refused spend never
 * claims an effect it did not have. Done (or back, or the X) closes.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import Button from '@/components/ui/Button';
import NumberHero from '@/components/ui/NumberHero';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { useGameActions } from '@/contexts/game/GameActionsContext';
import {
  applyYouthPill,
  youthPillTargetAge,
  youthPillWouldChangeAge,
  youthPillCountLabel,
  YOUTH_PILL_AGE,
} from '@/lib/progress/youthPill';
import { colors } from '@/lib/config/theme';
import { textCaps, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import { responsiveSpacing, scale } from '@/utils/scaling';

interface YouthPillModalProps {
  visible: boolean;
  onClose: () => void;
}

/** Years a pill takes off: the current age down to the age the handler resets to. */
export function youthPillYearsBack(currentAge: number, targetAge: number): number {
  if (!Number.isFinite(currentAge) || !Number.isFinite(targetAge)) return 0;
  return Math.max(0, Math.floor(currentAge) - Math.floor(targetAge));
}

export default function YouthPillModal({ visible, onClose }: YouthPillModalProps) {
  const setGameState = useSetGameState();
  const { saveGame } = useGameActions();
  const youthPills = useGameSelector((s) => s.youthPills || 0);
  const currentAge = useGameSelector((s) => s.date?.age ?? 18);
  // 18, or 18 plus the years an active Long Road Trial holds (D8) - the age
  // `applyYouthPill` actually resets to.
  const targetAge = useGameSelector((s) => youthPillTargetAge(s));
  // OSM-2: at the target age a pill takes nothing off, but the reducer still
  // spends it. Use is disabled here and the reason is said plainly.
  const wouldChangeAge = useGameSelector((s) => youthPillWouldChangeAge(s));
  const unlimited = useGameSelector((s) => !!s.settings?.unlimitedYouthPills);
  // Set by a Use tap: the count before the spend and the years it takes off.
  const [spent, setSpent] = useState<{ pillsBefore: number; years: number } | null>(null);
  const landed = spent !== null && youthPills < spent.pillsBefore;

  const close = () => {
    setSpent(null);
    onClose();
  };

  const handleUseYouthPill = () => {
    if (youthPills <= 0 || !wouldChangeAge || spent !== null) return;
    setSpent({ pillsBefore: youthPills, years: youthPillYearsBack(currentAge, targetAge) });

    // One updater that re-checks the pill count against `prev` (see
    // `applyYouthPill`), then a save: spending a PAID consumable must not be
    // undone by a force-quit inside the autosave window (CMP-10). saveGame
    // waits for the pending commit itself, so it persists the post-pill state.
    setGameState(applyYouthPill);
    void saveGame();
  };

  const footer = landed ? (
    <Button label="Done" onPress={close} fullWidth testID="youth-pill-done" />
  ) : (
    <View style={styles.actions}>
      <Button label="Cancel" emphasis="plain" onPress={close} style={styles.action} fullWidth />
      <Button
        label="Use"
        onPress={handleUseYouthPill}
        disabled={youthPills <= 0 || !wouldChangeAge || spent !== null}
        style={styles.action}
        fullWidth
        accessibilityLabel={
          wouldChangeAge
            ? `Use a Youth Pill, reset your age to ${targetAge}`
            : `Use a Youth Pill. You are already ${targetAge}`
        }
        testID="youth-pill-use"
      />
    </View>
  );

  return (
    // Sheet owns scrim, surface and motion. Back and the X close; a tap
    // outside never did. Dark panel: the content is drawn light-on-dark.
    <Sheet
      visible={visible}
      onClose={close}
      variant="center"
      title="Youth Pill"
      subtitle={`Reset your age to ${targetAge}`}
      dismissOnScrim={false}
      surface="dark"
      footer={footer}
      testID="youth-pill-sheet"
      hero={
        <HeroStage
          source={studioNightArt.pill.base}
          size="card"
          glow="none"
          idle="none"
          scrimEdges={false}
          testID="youth-pill-stage"
        />
      }
    >
      {landed && spent ? (
        <View style={styles.result} testID="youth-pill-result">
          {spent.years > 0 ? (
            <NumberHero
              size="hero"
              label="Age"
              value={spent.years}
              format={(n) => `-${Math.round(n)} years`}
              accessibilityLabel={`${spent.years} years younger`}
            />
          ) : null}
          <Text style={styles.body} maxFontSizeMultiplier={textCaps.body}>
            {spent.years > 0 ? `You are ${targetAge} again.` : `You were already ${targetAge}, so your age stays the same.`}
          </Text>
        </View>
      ) : (
        <View style={styles.content}>
          <View style={styles.factRow}>
            <Text style={styles.factLabel} maxFontSizeMultiplier={textCaps.body}>Youth Pills</Text>
            <Text style={styles.factValue} maxFontSizeMultiplier={textCaps.number} testID="youth-pill-count">
              {youthPillCountLabel(youthPills, unlimited)}
            </Text>
          </View>
          <View style={styles.factRow}>
            <Text style={styles.factLabel} maxFontSizeMultiplier={textCaps.body}>Current age</Text>
            <Text style={styles.factValue} maxFontSizeMultiplier={textCaps.number}>{currentAge} years</Text>
          </View>
          <Text style={styles.body} maxFontSizeMultiplier={textCaps.body}>
            Using a Youth Pill will instantly reset your age to {targetAge} years old, giving you a fresh start with extended lifespan.
            {targetAge > YOUTH_PILL_AGE ? ' The years The Long Road took stay taken while you carry the Trial.' : ''}
          </Text>
          {youthPills <= 0 ? (
            <Text style={styles.note} maxFontSizeMultiplier={textCaps.body}>
              You have no Youth Pills. Buy them in the store.
            </Text>
          ) : !wouldChangeAge ? (
            <Text style={styles.note} maxFontSizeMultiplier={textCaps.body} testID="youth-pill-no-effect">
              You are already {targetAge}. Keep the pill for later.
            </Text>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: responsiveSpacing.sm },
  factRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: responsiveSpacing.compact,
    minHeight: scale(28),
  },
  factLabel: { ...tier3, color: colors.dark.textSecondary },
  factValue: { ...tier2, color: colors.dark.text, fontVariant: ['tabular-nums'] },
  body: { ...tier3, color: colors.dark.textSecondary, marginTop: responsiveSpacing.xs },
  note: { ...tier4, color: colors.dark.textSecondary },
  result: { gap: responsiveSpacing.sm },
  actions: { flexDirection: 'row', gap: responsiveSpacing.compact },
  action: { flex: 1 },
});
