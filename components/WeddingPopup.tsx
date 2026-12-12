/**
 * WeddingPopup - the wedding moment (immersive Stage 8, S2 M5).
 *
 * Built on `MilestoneSheet`, tone `celebrate`, once a life: the player and the
 * spouse stand side by side on the wide plinth, the stage warms in amber, the
 * bond lands, the `levelUp` cue fires once and the motes fall once.
 *
 * Not claimed in the interruption queue (`interrupt={false}`): WEDDING is
 * deliberately left unclaimed there. The root layout gates this component on
 * `showWeddingPopup`, and the other interrupting surfaces exclude it by hand.
 *
 * Presentation only. It reads the life's own records (the spouse's bond,
 * their ANNUAL income - CLAUDE.md 4.8 - and where they met, `metAt` v51) and
 * invents nothing: no pre-wedding bond is recorded, so the bond is shown
 * settled rather than counting from a made-up figure. The only writes are the
 * two that were always here: the close, and the self-clear below.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent } from '@/lib/config/theme';
import { responsiveSpacing } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { useGameSelector, useSetGameState } from '@/contexts/game/useGameSelector';
import { getAge, weeksInThisLife } from '@/lib/progress/lifeChapters';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentStat } from '@/components/stage/MomentSheet';
import { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import type { Relationship, RelationshipOrigin } from '@/contexts/game/types';

/**
 * The plinth-wide bake (512x512) drawn `contain` in the hero art box, so the
 * canvas is a square as tall as the box. Its top face runs from about 44%
 * (back) to 58% (front) down the canvas (`FamilyStage`'s measurements); the
 * couple stand mid-face.
 */
const PLINTH_FEET = 0.52;
/** One figure, as a share of the art box height: two fit on the top face. */
const FIGURE_SHARE = 0.34;

/**
 * The person the player just married: the spouse with that name, else a
 * partner with it (the tick may write the name before the type flips).
 */
export function findSpouse(
  relationships: readonly Relationship[] | undefined,
  name: string | undefined,
): Relationship | null {
  if (!name || !relationships) return null;
  const named = relationships.filter((r) => r.name === name);
  return named.find((r) => r.type === 'spouse') ?? named.find((r) => r.type === 'partner') ?? null;
}

/** "You met at work, 41 weeks ago" from `metAt` (v51). Absent: no line. */
export function weddingAccentLine(
  metAt: RelationshipOrigin | undefined,
  nowWeek: number,
): string | undefined {
  if (!metAt || !metAt.label) return undefined;
  const ago = Math.max(0, Math.floor(nowWeek - metAt.week));
  if (ago === 0) return `You met ${metAt.label}, this week`;
  return `You met ${metAt.label}, ${ago} ${ago === 1 ? 'week' : 'weeks'} ago`;
}

/** The first word of a name ("Alex Rivera" -> "Alex"). */
export function firstName(name: string | undefined): string {
  const first = (name ?? '').trim().split(/\s+/)[0];
  return first || 'Spouse';
}

/**
 * The spouse's own income (annual, omitted when unknown) and the age. The bond
 * is the hero number, so it is not repeated here.
 */
export function weddingStats(spouse: Relationship | null, age: number): MomentStat[] {
  const stats: MomentStat[] = [];
  if (spouse) {
    if (typeof spouse.income === 'number' && Number.isFinite(spouse.income)) {
      stats.push({ label: `${firstName(spouse.name)} earns`, value: `${formatMoney(spouse.income)}/yr` });
    }
  }
  stats.push({ label: 'Married at', value: `${Math.floor(age)}` });
  return stats;
}

interface CoupleProps {
  player: React.ComponentProps<typeof CharacterAvatar>['source'];
  playerSeed: string;
  playerSex: string | undefined;
  playerAge: number;
  spouse: Relationship;
}

/** The two of them on the plinth top, side by side. Decorative. */
function Couple({ player, playerSeed, playerSex, playerAge, spouse }: CoupleProps) {
  const box = STAGE_HEIGHT.hero;
  const size = Math.round(box * FIGURE_SHARE);
  return (
    <View style={[styles.couple, { top: box * PLINTH_FEET - size, height: size }]} testID="wedding-couple">
      <View style={{ width: size, height: size }} testID="wedding-figure-player">
        <CharacterAvatar source={player} seed={playerSeed} sex={playerSex} age={playerAge} size={size} />
      </View>
      <View style={{ width: size, height: size }} testID="wedding-figure-spouse">
        <CharacterAvatar seed={spouse.id} sex={spouse.gender} age={spouse.age} size={size} />
      </View>
    </View>
  );
}

export default function WeddingPopup() {
  const setGameState = useSetGameState();
  const showWeddingPopup = useGameSelector((s) => s.showWeddingPopup);
  const weddingPartnerName = useGameSelector((s) => s.weddingPartnerName);
  const relationships = useGameSelector((s) => s.relationships);
  const profile = useGameSelector((s) => s.userProfile);
  const age = useGameSelector((s) => getAge(s));
  const nowWeek = useGameSelector((s) => weeksInThisLife(s));

  /**
   * A raised flag must always have something that can lower it.
   *
   * This component is the ONLY writer that clears `showWeddingPopup`, and it
   * declines to render whenever `weddingPartnerName` is missing - so that
   * combination is a flag nobody can ever turn off. Nothing draws, and the
   * flag keeps suppressing every interrupting surface in the game for the
   * rest of the life: the life-moment and weekly-event modals
   * (`app/(tabs)/_layout.tsx`), the home feed's popups (`home.tsx`
   * `blockingModalUp`), the ad orb and the premium promo, plus the
   * interstitial gate in `TopStatsBar`. The tick writes the flag and the name
   * in one object, so the pairing holds today; what makes this worth the four
   * lines is that the failure is silent and permanent, and the renderer that
   * declines is the only place that can release what it was holding.
   *
   * Re-checked against `prev` inside the updater (CLAUDE.md 4.4) so a
   * concurrent write that supplies the name wins instead of being clobbered.
   */
  const unrenderable = !!showWeddingPopup && !weddingPartnerName;
  React.useEffect(() => {
    if (!unrenderable) return;
    setGameState((prev) =>
      prev.showWeddingPopup && !prev.weddingPartnerName
        ? { ...prev, showWeddingPopup: false }
        : prev,
    );
  }, [unrenderable, setGameState]);

  // The close runs in two steps so the Sheet can animate out: the sheet hides
  // at once (`closing`), and the flag + name are cleared in ONE updater once
  // its exit has finished. The root layout mounts this component only while
  // the flag is up, so clearing it first would unmount the Modal mid-exit
  // (Codex review, PR 302). Both fields in one updater: a close that left the flag
  // up would reopen the sheet. If the component unmounts inside the window
  // (the death popup takes the screen), the cleanup still clears the flag, so
  // it can never be left up with nothing to lower it.
  const [closing, setClosing] = React.useState(false);
  const clearFlag = React.useCallback(() => {
    setGameState((prev) =>
      prev.showWeddingPopup || prev.weddingPartnerName
        ? { ...prev, showWeddingPopup: false, weddingPartnerName: undefined }
        : prev,
    );
  }, [setGameState]);
  React.useEffect(() => {
    if (!closing) return undefined;
    let done = false;
    const id = setTimeout(() => {
      done = true;
      clearFlag();
    }, MODAL_HANDOFF_MS);
    return () => {
      clearTimeout(id);
      if (!done) clearFlag();
    };
  }, [closing, clearFlag]);
  // A new wedding (the flag raised again) opens fresh.
  React.useEffect(() => {
    if (!showWeddingPopup) setClosing(false);
  }, [showWeddingPopup]);
  const closePopup = React.useCallback(() => setClosing(true), []);

  // The name is cleared with the flag; keep the last one for the exit.
  const lastName = React.useRef(weddingPartnerName);
  if (weddingPartnerName) lastName.current = weddingPartnerName;
  const name = weddingPartnerName || lastName.current;
  if (!name) return null;

  const spouse = findSpouse(relationships, name);
  const playerName =
    [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || 'You';
  const figures = spouse ? (
    <Couple
      player={profile as React.ComponentProps<typeof CharacterAvatar>['source']}
      playerSeed={playerName}
      playerSex={profile?.sex || profile?.gender}
      playerAge={age}
      spouse={spouse}
    />
  ) : undefined;

  return (
    <MilestoneSheet
      id="wedding"
      visible={!!showWeddingPopup && !!weddingPartnerName && !closing}
      onClose={closePopup}
      tone="celebrate"
      interrupt={false}
      asset={studioNightArt.plinthWide.base}
      figures={figures}
      hue={accent.amber}
      kicker="MARRIED"
      number={
        spouse
          ? {
              value: Math.round(spouse.relationshipScore),
              format: (n: number) => `${Math.round(n)}%`,
              label: 'BOND',
            }
          : undefined
      }
      title={`You married ${name}`}
      accentLine={weddingAccentLine(spouse?.metAt, nowWeek)}
      stats={weddingStats(spouse, age)}
      ctaLabel="Keep going"
      cue="levelUp"
      motes
      testID="wedding-moment"
    />
  );
}

const styles = StyleSheet.create({
  couple: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    columnGap: responsiveSpacing.xs,
  },
});
