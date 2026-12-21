/**
 * FamilyStepMoment - the family arc's steps as moments (Immersive 2 Stage C,
 * IM3-03): engaged, moved in together, expecting, and Spark's "go steady".
 *
 * These used to end in a native-style alert box (or, for going steady, one
 * haptic). The confirm and refusal dialogs that ask a real question stay where
 * they are; only the announcement after a step that succeeded becomes this
 * sheet. The player tapped, so it is not an interruption (`interrupt={false}`)
 * and spends no weekly budget.
 *
 * Stage: the birth sheet's pattern, the player and the partner standing side
 * by side as free-standing busts (no plinth); for "expecting" the stroller
 * stands beside them. The hero
 * number is the bond counting up (expecting: the weeks to go, settled). Cue
 * `levelUp` at the land; no motes (the wedding keeps those). The sheet waits
 * `MODAL_HANDOFF_MS` before it presents, so it never starts while the ring
 * picker or a confirm dialog is still closing.
 *
 * Takes what it draws as props from the screen that ran the step (FamilyTab,
 * Contacts and Spark all hold the game state already), so it needs no store
 * of its own; writes nothing to game state.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { GameState, Relationship } from '@/contexts/game/types';
import { PREGNANCY_DURATION_WEEKS } from '@/lib/config/gameConstants';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { formatMoney } from '@/utils/moneyFormatting';
import { responsiveSpacing } from '@/utils/scaling';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentNumber, MomentStat } from '@/components/stage/MomentSheet';
import { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

export type FamilyStepKind = 'engaged' | 'movedIn' | 'expecting' | 'goingSteady';

/** What the caller knows when a step succeeds. */
export interface FamilyStep {
  kind: FamilyStepKind;
  /** The partner's relationship id. */
  partnerId: string;
  /** Used when the relationship cannot be found in the save. */
  partnerName?: string;
}

/** Queue / test id. */
export const FAMILY_STEP_MOMENT_ID = 'milestone:family-step';

/** Where the figures' bases sit, as a share of the hero art box. */
const FIGURE_BASE = 0.94;
/** An adult figure, as a share of the hero art box. */
const ADULT_SHARE = 0.5;
/** The birth cost "Try for a baby" quotes (FamilyTab). */
const BIRTH_COST = 5000;

export interface FamilyStepContent {
  kicker: string;
  title: string;
  accentLine?: string;
  number?: MomentNumber;
  stats: MomentStat[];
}

/** Everything the sheet says. Plain copy, from the save where it can be. */
export function familyStepContent(
  kind: FamilyStepKind,
  name: string,
  bond: number | null,
  playerAge: number,
  /** Expecting: the gender the conception wrote onto the partner, when known. */
  childGender?: 'male' | 'female',
): FamilyStepContent {
  const bondNumber: MomentNumber | undefined =
    bond !== null ? { value: bond, from: 0, format: (n: number) => `${Math.round(n)}`, label: 'Bond' } : undefined;
  const age: MomentStat = { label: 'Your age', value: String(Math.floor(playerAge)) };
  switch (kind) {
    case 'engaged':
      return {
        kicker: 'Engaged',
        title: `Engaged to ${name}`,
        accentLine: 'Next step: plan the wedding.',
        number: bondNumber,
        stats: [{ label: 'Next step', value: 'Plan the wedding' }, age],
      };
    case 'movedIn':
      return {
        kicker: 'Moved in',
        title: `You and ${name} live together`,
        accentLine: 'One home, one household.',
        number: bondNumber,
        stats: [{ label: 'Next step', value: 'Propose' }, age],
      };
    case 'expecting':
      return {
        kicker: 'Expecting',
        title: `A baby on the way with ${name}`,
        accentLine: `${childGender === 'male' ? 'A boy' : childGender === 'female' ? 'A girl' : 'Your baby'}, due in about ${PREGNANCY_DURATION_WEEKS} weeks.`,
        number: { value: PREGNANCY_DURATION_WEEKS, label: 'Weeks to go', format: (n: number) => `${Math.round(n)}` },
        stats: [{ label: 'Due at birth', value: formatMoney(BIRTH_COST) }, age],
      };
    case 'goingSteady':
    default:
      return {
        kicker: 'Going steady',
        title: `${name} is your partner`,
        accentLine: 'They are in your contacts now.',
        number: bondNumber,
        stats: [{ label: 'Next step', value: 'Move in together' }, age],
      };
  }
}

export interface FamilyStepMomentProps {
  /** The step to announce, or null. Clear it in `onDone`. */
  step: FamilyStep | null;
  onDone: () => void;
  /** The life's relationships as they stand now (the partner is found by id). */
  relationships: readonly Relationship[] | undefined;
  /** The player, drawn as the Home and Family stages draw them. */
  userProfile: GameState['userProfile'] | undefined;
  playerAge: number;
}

export default function FamilyStepMoment({ step, onDone, relationships, userProfile, playerAge }: FamilyStepMomentProps) {
  const partnerId = step?.partnerId ?? null;
  const found = partnerId ? (Array.isArray(relationships) ? relationships : []).find((r) => !!r && r.id === partnerId) : undefined;
  const view = { partner: found ?? null, userProfile, age: Number.isFinite(playerAge) ? playerAge : 0 };

  // Present after the handoff gap, so the ring picker or a confirm dialog has
  // finished closing first (iOS refuses a Modal presented during another's exit).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!step) {
      setReady(false);
      return undefined;
    }
    const t = setTimeout(() => setReady(true), MODAL_HANDOFF_MS);
    return () => clearTimeout(t);
  }, [step]);

  // Keep the last step drawn while the sheet animates out.
  const last = useRef<{ step: FamilyStep; partner: Relationship | null } | null>(null);
  if (step) last.current = { step, partner: view.partner ?? last.current?.partner ?? null };
  const shown = last.current;
  if (!shown) return null;

  const partner = shown.partner;
  const name = partner?.name || shown.step.partnerName || 'your partner';
  const bond =
    typeof partner?.relationshipScore === 'number' && Number.isFinite(partner.relationshipScore)
      ? Math.max(0, Math.min(100, partner.relationshipScore))
      : null;
  const childGender =
    partner?.pregnancyChildGender === 'male' || partner?.pregnancyChildGender === 'female'
      ? partner.pregnancyChildGender
      : undefined;
  const content = familyStepContent(shown.step.kind, name, bond, view.age, childGender);

  const art = STAGE_HEIGHT.hero;
  const adult = Math.round(art * ADULT_SHARE);
  const profile = view.userProfile;
  const playerName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || 'you';

  const figures = (
    <View style={[styles.row, { top: art * FIGURE_BASE - adult, height: adult }]} testID="family-step-figures">
      <CharacterAvatar
        source={profile as React.ComponentProps<typeof CharacterAvatar>['source']}
        seed={playerName}
        sex={profile?.sex || profile?.gender}
        age={view.age}
        size={adult}
        figure
      />
      <CharacterAvatar
        seed={partner?.id ?? shown.step.partnerId}
        sex={partner?.gender || 'female'}
        age={partner?.age || 25}
        size={adult}
        figure
      />
      {shown.step.kind === 'expecting' ? (
        <Image
          source={studioNightArt.stroller.base}
          style={{ width: Math.round(adult * 0.7), height: Math.round(adult * 0.7) }}
          resizeMode="contain"
          accessibilityIgnoresInvertColors
          testID="family-step-stroller"
        />
      ) : null}
    </View>
  );

  return (
    <MilestoneSheet
      key={`${shown.step.kind}:${shown.step.partnerId}`}
      id={`${FAMILY_STEP_MOMENT_ID}:${shown.step.kind}`}
      visible={!!step && ready}
      interrupt={false}
      onClose={onDone}
      tone="celebrate"
      asset={null}
      figures={figures}
      kicker={content.kicker}
      number={content.number}
      title={content.title}
      accentLine={content.accentLine}
      stats={content.stats}
      cue="levelUp"
      motes={false}
      testID="family-step-moment"
    />
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    columnGap: responsiveSpacing.xs,
  },
});
