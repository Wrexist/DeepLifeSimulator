import { uiPalette, withAlpha } from '@/lib/config/theme';
import React, { useCallback, useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useGameState, useGameActions } from '@/contexts/GameContext';
import {
  resolveLifeMomentChoice,
  dismissLifeMoment,
  canAffordLifeMomentChoice,
  lifeMomentChoiceCost,
  lifeMomentEffectLabel,
} from '@/lib/events/lifeMomentResolution';
import { lifeMomentStage, vitalsTouched } from '@/lib/events/eventStage';
import { formatMoney } from '@/utils/moneyFormatting';
import { setRingPreview } from '@/utils/ringPreview';
import { cue } from '@/utils/cue';
import { signalRefusal } from '@/utils/refuse';
import { useChoiceOutcomeCue } from '@/hooks/useChoiceOutcomeCue';
import { netWorth } from '@/lib/progress/achievements';
import { ArrowUp, ArrowDown } from 'lucide-react-native';
import { statIdentity, DIRECTION_COLOR } from '@/lib/config/statIdentity';
import { scale, fontScale, responsiveBorderRadius, responsiveSpacing, verticalScale } from '@/utils/scaling';
import { kicker, tier1Title } from '@/lib/config/hierarchy';
import { childParentSources } from '@/lib/avatar/family';
import Sheet from '@/components/ui/Sheet';
import MotionPressable from '@/components/ui/MotionPressable';
import HeroStage, { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

/** The face on the plinth: a little under the card stage's height. */
const PLINTH_AVATAR_SIZE = Math.round(STAGE_HEIGHT.card * 0.68);

/**
 * The Life Moment sheet (immersive Stage 5, S1 N6). The same bottom Sheet as
 * the weekly event: on the stage, the person the moment is about (their face
 * on the plinth) when it names somebody the life holds, else its category
 * object; the moment's own noun as the title instead of "Life Moment"; and the
 * choices as full-width rows carrying their own effect chips, with the same
 * press-to-preview of the HUD rings.
 */
/** Net worth for the outcome cue's threshold; a throw must not break a choice. */
function safeNetWorth(state: Parameters<typeof netWorth>[0]): number {
  try {
    return netWorth(state);
  } catch {
    return 0;
  }
}

export default function LifeMomentModal() {
  const { gameState, setGameState } = useGameState();
  const { saveGame } = useGameActions();
  // The choice's second beat (IM1-08): the committed result picks the cue.
  const armOutcome = useChoiceOutcomeCue(gameState, safeNetWorth);

  const moment = gameState.lifeMoments?.pendingMoment;

  // ONE updater per tap, via the pure `resolveLifeMomentChoice`. This used to
  // apply money, each stat, karma and consequences as separate dispatches with
  // only the money leg able to refuse, so a refused "Go all in" (-$5,000) still
  // granted its happiness and unlocked its payout event. The resolver re-checks
  // the cost against `prev` and clears the moment in the same transition, which
  // also makes a same-frame double tap pay once (the second updater finds no
  // pending moment) - the job the old `resolvedMomentRef` latch did by hand.
  const handleChoice = useCallback(
    (choiceId: string) => {
      setRingPreview(null);
      const pending = gameState.lifeMoments?.pendingMoment;
      if (!pending) return;
      setGameState(prev => resolveLifeMomentChoice(prev, pending.id, choiceId));
      saveGame();
    },
    [gameState, setGameState, saveGame]
  );

  // Dismiss without applying a choice. Clears pendingMoment the same way the
  // choice handler does so an empty/malformed moment can't soft-lock the UI
  // and Android back works. Keyed on the moment id, so a dismiss racing a
  // choice in the same batch cannot clear the NEXT moment.
  const handleDismiss = useCallback(() => {
    setRingPreview(null);
    const pending = gameState.lifeMoments?.pendingMoment;
    if (!pending) return;
    setGameState(prev => dismissLifeMoment(prev, pending.id));
    saveGame();
  }, [gameState, setGameState, saveGame]);

  // The HUD preview never outlives the sheet.
  useEffect(() => () => setRingPreview(null), []);

  if (!moment) return null;

  const stage = lifeMomentStage(moment, gameState);
  const hasChoices = Array.isArray(moment.choices) && moment.choices.length > 0;
  const cash = gameState.stats?.money ?? 0;
  // The choices are the only way out of this modal on iOS (no X, no backdrop
  // tap), so if the wallet covers none of them a plain "Not now" is offered
  // rather than a screen of disabled buttons.
  const noneAffordable = hasChoices && moment.choices.every(c => !canAffordLifeMomentChoice(c, cash));
  // Android back mirrors the visible way out, so the same moment plays the
  // same on both platforms (CMP-2). It dismisses only when "Not now" /
  // "Dismiss" is on screen; while a choice is affordable it does nothing,
  // exactly as on iOS, instead of skipping a costly moment for free.
  const canDismiss = !hasChoices || noneAffordable;
  const person = stage.person;

  return (
    // Sheet owns surface, scrim and motion (Stage 2 S2D). Same ways out as
    // before: no X and no backdrop tap; Android back (and the VoiceOver
    // escape and, on a bottom sheet, the swipe) dismiss only while
    // `canDismiss`, otherwise they do nothing. Dark in both themes: the
    // stage is dark-designed, like the weekly event's.
    <Sheet
      visible
      onClose={handleDismiss}
      variant="bottom"
      dismissible={canDismiss}
      dismissOnScrim={false}
      hideCloseButton
      scrollable={false}
      flush
      maxHeightFraction={0.86}
      surface="dark"
      testID="life-moment-sheet"
    >
      {/* ── One scroll surface for the whole sheet ───────────────────
          Unlike the celebration popups there is no footer to pin here:
          the CHOICES are the only way out of this modal (it has no close
          X and no backdrop tap), so every one of them has to stay
          reachable. Both halves of the column are variable - `situation`
          is free-form prose and `choices` is an unbounded list where each
          option can carry its own row of effect chips - so a wordy moment
          with four options would run past the sheet and take the last
          choices off the bottom of the screen with it. Everything scrolls.

          `flexShrink: 1` against the sheet's `maxHeightFraction` bound,
          not `flex: 1` - see the note in `WeddingPopup`/`ApplyCardModal`. */}
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={true}
        bounces={false}
      >
        {person ? (
          <HeroStage source={studioNightArt.plinth.base} size="card" testID="life-moment-stage">
            {/* The person the moment is about, on the plinth: the same
                face the Contacts and Family screens draw (a child's is
                inherited from both parents). Decorative - the title names
                them. */}
            <View
              style={styles.plinthSlot}
              pointerEvents="none"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              testID="life-moment-avatar"
            >
              <CharacterAvatar
                seed={person.id}
                sex={person.gender || (person.role === 'child' ? 'male' : 'female')}
                age={person.age || 25}
                size={PLINTH_AVATAR_SIZE}
                parents={person.role === 'child' ? childParentSources(gameState) : undefined}
                figure
              />
            </View>
          </HeroStage>
        ) : (
          <HeroStage source={studioNightArt[stage.art].base} size="card" testID="life-moment-stage" />
        )}

        {stage.titled ? <Text style={styles.kicker}>Life moment</Text> : null}
        <Text style={styles.title} testID="life-moment-title">
          {stage.title}
        </Text>
        <Text style={styles.situation}>
          {moment.situation}
        </Text>

        <View style={styles.choicesContainer}>
          {canDismiss && (
            <MotionPressable
              style={styles.choiceButton}
              onPress={handleDismiss}
              accessibilityRole="button"
            >
              <Text style={styles.choiceText}>
                {hasChoices ? 'Not now' : 'Dismiss'}
              </Text>
            </MotionPressable>
          )}
          {hasChoices && moment.choices.map((choice) => {
            // Disabled with what it takes, exactly when the resolver would refuse it.
            const affordable = canAffordLifeMomentChoice(choice, cash);
            return (
            <MotionPressable
              key={choice.id}
              style={styles.choiceButton}
              onPress={() => {
                armOutcome(`${moment.id}:${choice.id}`, (s) => s.lifeMoments?.pendingMoment?.id !== moment.id);
                handleChoice(choice.id);
              }}
              // Reigns-style preview: the HUD rings this choice touches
              // light while it is held, and go dark on release. The press
              // itself ticks (`select`); the outcome cues on resolve.
              onPressIn={() => {
                cue('select');
                setRingPreview(vitalsTouched(choice));
              }}
              onPressOut={() => setRingPreview(null)}
              disabled={!affordable}
              // A choice you cannot afford says no in its body (IM1-02).
              onDisabledPress={() => signalRefusal({ key: `moment-choice:${choice.id}` })}
              accessibilityRole="button"
              accessibilityState={{ disabled: !affordable }}
              testID={`life-moment-choice-${choice.id}`}
              // The arrows are the ONLY carrier of direction and an SVG is
              // not read, so the label says it in words.
              accessibilityLabel={[
                choice.text,
                !affordable ? `Need ${formatMoney(lifeMomentChoiceCost(choice))}` : null,
                ...choice.quickEffect.map((effect) =>
                  `${effect.label} ${effect.amount > 0 ? 'increases' : effect.amount < 0 ? 'decreases' : 'changes'}`,
                ),
              ].filter(Boolean).join('. ')}
            >
              <Text style={styles.choiceText}>
                {choice.text}
              </Text>
              {!affordable && (
                <Text style={styles.needText}>
                  Need {formatMoney(lifeMomentChoiceCost(choice))}
                </Text>
              )}
              {choice.quickEffect.length > 0 && (
                <View style={styles.effectsContainer}>
                  {/* One chip per effect. TWO readings, kept apart on
                      purpose: the tint + icon say WHICH stat (the same
                      pairings the HUD taught - red heart, yellow face,
                      blue bolt), the arrow says WHICH WAY. Chips wrap, so
                      a three-effect choice is two short lines instead of
                      three stacked rows, and more choices stay on screen. */}
                  {choice.quickEffect.map((effect, i) => {
                    const identity = statIdentity(effect.stat);
                    const { Icon } = identity;
                    // Money's identity hue IS the semantic "gain" green,
                    // so a "-$5" cost read as a gain at a glance (VIS-22).
                    // Its chip goes neutral - the wallet glyph names the
                    // stat, the sign and arrow carry the direction.
                    const color = effect.stat === 'money' ? uiPalette.muted : identity.color;
                    const up = effect.amount > 0;
                    const down = effect.amount < 0;
                    return (
                      <View
                        key={i}
                        style={[
                          styles.effectChip,
                          {
                            backgroundColor: withAlpha(color, 0.18),
                            borderColor: withAlpha(color, 0.45),
                          },
                        ]}
                      >
                        <Icon size={scale(14)} color={color} />
                        <Text style={styles.effectText} numberOfLines={1}>
                          {lifeMomentEffectLabel(effect, gameState.stats?.happiness ?? 0)}
                        </Text>
                        {up ? (
                          <ArrowUp size={scale(13)} color={DIRECTION_COLOR.positive} />
                        ) : down ? (
                          <ArrowDown size={scale(13)} color={DIRECTION_COLOR.negative} />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </MotionPressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  scrollArea: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: responsiveSpacing.lg,
    paddingTop: verticalScale(8),
    paddingBottom: responsiveSpacing.lg,
  },
  // The avatar stands on the plinth's top face: centred, its feet a little
  // above the bottom of the art box.
  plinthSlot: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: STAGE_HEIGHT.card * 0.2,
    left: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  kicker: {
    ...kicker,
    color: uiPalette.muted,
    marginTop: verticalScale(4),
    marginBottom: verticalScale(4),
  },
  title: {
    ...tier1Title,
    color: uiPalette.paper,
    marginBottom: verticalScale(8),
    textAlign: 'left',
  },
  situation: {
    fontSize: fontScale(16),
    color: uiPalette.secondary,
    textAlign: 'left',
    marginBottom: verticalScale(18),
    lineHeight: fontScale(23),
  },
  choicesContainer: {
    gap: verticalScale(10),
  },
  // A full-width, left-aligned row with a full border (Hard Rule #7).
  choiceButton: {
    backgroundColor: withAlpha(uiPalette.muted, 0.12),
    borderRadius: responsiveBorderRadius.lg,
    paddingVertical: verticalScale(14),
    paddingHorizontal: responsiveSpacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(uiPalette.muted, 0.25),
  },
  needText: {
    fontSize: fontScale(13),
    fontWeight: '600',
    color: uiPalette.secondary,
    textAlign: 'left',
  },
  choiceText: {
    fontSize: fontScale(16),
    color: uiPalette.lightSurface,
    fontWeight: '600',
    textAlign: 'left',
  },
  effectsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: scale(6),
    marginTop: scale(10),
  },
  effectChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: scale(5),
    paddingVertical: scale(5),
    paddingHorizontal: scale(9),
    borderRadius: scale(999),
    // Full border on all four sides - a one-sided accent stripe is banned
    // app-wide (CLAUDE.md Hard Rule #7) and curls against a radius this tight.
    borderWidth: 1,
  },
  effectText: {
    fontSize: fontScale(12),
    fontWeight: '600',
    color: uiPalette.lightSurface,
  },
});
