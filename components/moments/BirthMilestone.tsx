/**
 * BirthMilestone - a child is born (immersive Stage 8, audit/S2.md §6 M6).
 *
 * The tick creates the child (`applyPregnancyProgression`) and posts its
 * banner; that is unchanged. This is presentation only: it watches the life's
 * children and, for a child born AFTER this app session started
 * (`lib/moments/sessionMoments.ts`), shows the M-kit `MilestoneSheet` in the
 * celebrate tone. It claims `LIFE_MILESTONE` (85) and counts toward the weekly
 * interruption budget; over budget it waits, and because `visible` is derived
 * from the children in the save plus the session record, a deferred birth is
 * still shown on a later week. Children born the same week (twins) are one
 * sheet naming both. Motes only for the first child of the life.
 *
 * Stage: the wide plinth with the newborn(s) in front as infant figures, the
 * player and the other parent (when the save can name them) standing behind.
 * Reads state through `useGameSelector`; writes nothing to game state.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { ChildInfo, GameState, Relationship } from '@/contexts/game/types';
import { lifeKeyOf, markBirthsSeen, pendingBirths } from '@/lib/moments/sessionMoments';
import { getAge } from '@/lib/progress/lifeChapters';
import { geneticTraitViews } from '@/lib/legacy/genetics';
import { childFigureScale } from '@/lib/family/familyPortrait';
import { childParentSources } from '@/lib/avatar/family';
import { responsiveSpacing } from '@/utils/scaling';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import type { MomentNumber, MomentStat } from '@/components/stage/MomentSheet';
import { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';

/** Queue id. */
export const BIRTH_MILESTONE_ID = 'milestone:birth';

/** The plinth-wide bake (square): the back of its top face ~44% down, the front ~58%. */
const PLINTH_BACK = 0.44;
const PLINTH_FRONT = 0.58;
/** An adult figure, as a share of the hero art box. */
const ADULT_SHARE = 0.34;

interface BirthSlice {
  lifeKey: string;
  weeksLived: number;
  relationships: GameState['relationships'] | undefined;
  userProfile: GameState['userProfile'] | undefined;
  age: number;
}

function selectBirth(s: GameState): BirthSlice {
  return {
    lifeKey: lifeKeyOf(s),
    weeksLived: typeof s?.weeksLived === 'number' && Number.isFinite(s.weeksLived) ? s.weeksLived : 0,
    relationships: s?.relationships,
    userProfile: s?.userProfile,
    age: getAge(s),
  };
}

function childrenOf(relationships: readonly Relationship[] | undefined): ChildInfo[] {
  const list = Array.isArray(relationships) ? relationships : [];
  return list
    .filter((r): r is ChildInfo => !!r && r.type === 'child' && typeof r.id === 'string')
    .slice()
    .sort((a, b) => {
      const wa = typeof a.birthWeeksLived === 'number' ? a.birthWeeksLived : -Infinity;
      const wb = typeof b.birthWeeksLived === 'number' ? b.birthWeeksLived : -Infinity;
      if (wa !== wb) return wa < wb ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/**
 * The other parent: the partner or spouse whose id the tick folded into the
 * child's id (`child_<week>_<suffix>_<parent id>`). Null when the save cannot
 * say (an ex, a removed partner, a child from another path).
 */
export function birthParentOf(child: Pick<Relationship, 'id'>, relationships: readonly Relationship[] | undefined): Relationship | null {
  const list = Array.isArray(relationships) ? relationships : [];
  return (
    list.find(
      (r) => !!r && (r.type === 'spouse' || r.type === 'partner') && typeof r.id === 'string' && child.id.endsWith(`_${r.id}`),
    ) ?? null
  );
}

function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const MULTIPLE: Record<number, string> = { 2: 'Twins', 3: 'Triplets' };

export interface BirthMoment {
  newborns: ChildInfo[];
  parent: Relationship | null;
  title: string;
  accentLine?: string;
  number: MomentNumber;
  stats: MomentStat[];
  /** The life's first child is among them. */
  firstChild: boolean;
}

/** Everything the sheet says, from the save. Null when the ids are no longer children. */
export function buildBirthMoment(
  ids: readonly string[],
  relationships: readonly Relationship[] | undefined,
  playerAge: number,
): BirthMoment | null {
  const children = childrenOf(relationships);
  const newborns = children.filter((c) => ids.includes(c.id));
  if (newborns.length === 0) return null;
  const ordinals = newborns.map((c) => children.indexOf(c) + 1);
  const first = ordinals[0];
  const last = ordinals[ordinals.length - 1];
  const parent = birthParentOf(newborns[0], relationships);
  const names = newborns.map((c) => c.name || 'Your baby');
  const single = newborns.length === 1;

  const title = single ? `${names[0]} is born` : `${joinNames(names)} are born`;
  let accentLine: string | undefined;
  if (parent?.name) {
    const what = single
      ? newborns[0].gender === 'female'
        ? 'A daughter'
        : newborns[0].gender === 'male'
          ? 'A son'
          : 'A baby'
      : MULTIPLE[newborns.length] ?? `${newborns.length} babies`;
    accentLine = `${what}, with ${parent.name}`;
  }

  const number: MomentNumber = {
    value: last,
    label: single ? 'Child number' : 'Children',
    format: (n: number) =>
      single ? `${n}` : newborns.length === 2 ? `${first} and ${n}` : `${first} to ${n}`,
  };

  // Children in the life now (the newborns included). Not a "household":
  // adult children who left and a partner who is not this baby's parent
  // would make that count wrong.
  const stats: MomentStat[] = [{ label: 'Children', value: String(children.length) }];
  if (single) {
    const views = geneticTraitViews(newborns[0].geneticTraits);
    const top = views.find((v) => v.polarity === 'positive') ?? views[0];
    if (top) stats.push({ label: 'Inherited', value: top.name });
  }
  stats.push({ label: 'Your age', value: String(Math.floor(playerAge)) });

  return { newborns, parent, title, accentLine, number, stats, firstChild: ordinals.includes(1) };
}

export interface BirthMilestoneProps {
  /**
   * Another Modal is up or still dismissing (the wedding, which the root
   * layout gates by its own flag rather than the queue). Wait it out.
   */
  held?: boolean;
}

export default function BirthMilestone({ held = false }: BirthMilestoneProps = {}) {
  const view = useGameSelector(selectBirth, shallowEqual);
  // Bumped by a dismissal so the pending list is read again.
  const [, setDismissals] = useState(0);
  // After a dismissal the sheet's Modal is still animating out. A second
  // pending group (a birth in a later week) waits `MODAL_HANDOFF_MS` before it
  // presents, so iOS never starts a presentation during that exit.
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (!settling) return undefined;
    const id = setTimeout(() => setSettling(false), MODAL_HANDOFF_MS);
    return () => clearTimeout(id);
  }, [settling]);

  // Read every render (cheap, idempotent): the session record is module
  // memory, so a memo keyed on state alone would miss a dismissal.
  const pending = pendingBirths(view.lifeKey, view.weeksLived, childrenOf(view.relationships));

  // While the sheet closes, keep drawing the group it showed.
  const shownGroup = useRef<string[]>([]);
  const waiting = held || settling;
  if (pending.length > 0 && !waiting) shownGroup.current = pending;
  const group = pending.length > 0 && !waiting ? pending : shownGroup.current;
  const groupKey = group.join('|');

  const moment = useMemo(
    () => (group.length > 0 ? buildBirthMoment(group, view.relationships, view.age) : null),
    // groupKey stands for `group`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groupKey, view.relationships, view.age],
  );

  const lifeKey = view.lifeKey;
  const onClose = useCallback(() => {
    markBirthsSeen(lifeKey, group);
    setSettling(true);
    setDismissals((n) => n + 1);
    // groupKey stands for `group`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifeKey, groupKey]);

  if (!moment) return null;

  const art = STAGE_HEIGHT.hero;
  const adult = Math.round(art * ADULT_SHARE);
  const infant = Math.round(adult * childFigureScale(0));
  const parents = childParentSources({ userProfile: view.userProfile, relationships: view.relationships });
  const profile = view.userProfile;
  const playerName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ') || profile?.name || 'you';

  const figures = (
    <>
      <View style={[styles.row, { top: art * PLINTH_BACK - adult, height: adult }]} testID="birth-figures-back">
        <CharacterAvatar
          source={profile as React.ComponentProps<typeof CharacterAvatar>['source']}
          seed={playerName}
          sex={profile?.sex || profile?.gender}
          age={view.age}
          size={adult}
          figure
        />
        {moment.parent ? (
          <CharacterAvatar
            seed={moment.parent.id}
            sex={moment.parent.gender || 'female'}
            age={moment.parent.age || 25}
            size={adult}
            figure
          />
        ) : null}
      </View>
      <View style={[styles.row, { top: art * PLINTH_FRONT - infant, height: infant }]} testID="birth-figures-front">
        {moment.newborns.map((child) => (
          <View key={child.id} testID={`birth-figure-${child.id}`}>
            <CharacterAvatar
              seed={child.id}
              sex={child.gender || 'male'}
              age={0}
              size={infant}
              parents={parents}
              figure
            />
          </View>
        ))}
      </View>
    </>
  );

  return (
    <MilestoneSheet
      key={groupKey}
      // One queue id per group: a second birth is a new claim, so it passes
      // through the handoff gap and is charged to that week's budget.
      id={`${BIRTH_MILESTONE_ID}:${groupKey}`}
      visible={pending.length > 0 && !waiting}
      onClose={onClose}
      asset={studioNightArt.plinthWide.base}
      figures={figures}
      kicker="New baby"
      number={moment.number}
      title={moment.title}
      accentLine={moment.accentLine}
      stats={moment.stats}
      cue="levelUp"
      motes={moment.firstChild}
      testID="birth-milestone"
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
