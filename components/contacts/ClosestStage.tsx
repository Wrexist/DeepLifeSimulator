/**
 * ClosestStage - "Closest to you", the Contacts hero (audit/S3.md §A2).
 *
 * The three strongest bonds stand as avatars on the round slate plinth, the
 * closest one centred and larger. The caption (`AppStage`'s number slot, ABOVE
 * the art box) is how many bonds are at `close` or better, labelled with the
 * ladder word from `lib/social/closeness.ts`: "3 close". This is §4.7's bond
 * ladder made visible as the hero, which is the point of the app.
 *
 * Text never sits over art: the caption is in the header slot, the avatars are
 * the overlay. No people at all: the empty plinth (`EmptyStage`).
 *
 * A bond crossing a rung (known -> close, close -> trusted) gives that
 * person's avatar ONE glow breath (`nextWeek.stageBreath`, native driver, a
 * finite sequence, no loop). Reduce Motion: no breath.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { easing, nextWeek } from '@/lib/config/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';
import { scale } from '@/utils/scaling';
import type { ContactView } from '@/lib/contacts/aggregator';
import type { ParentSources } from '@/lib/avatar/family';
import type { Relationship } from '@/contexts/game/types';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import { STAGE_HEIGHT } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { stageLineup } from './bondPresentation';

/** Avatar heights as a share of the art box; the closest stands taller. */
const CENTRE_SHARE = 0.56;
const SIDE_SHARE = 0.42;
/** The plinth bake's top face is ~45-55% down its canvas (PetStage's measure). */
const FEET_FROM_BOTTOM = 0.42;

export interface ClosestStageProps {
  /** Every personal contact; the stage picks the top three by bond. */
  people: readonly ContactView[];
  /** Bonds at `close` or better (`closeCircle(state).length`). */
  closeCount: number;
  /** The `appStageHue('contacts')` pool. */
  hue: string;
  /** Inherited faces for children (the same sources the rows use). */
  parentSources?: ParentSources;
  /** A rung was just crossed: breathe this person's glow once. `key` re-arms it. */
  breath?: { id: string; key: number } | null;
  testID?: string;
}

function faceOf(c: ContactView): { sex?: string; age?: number; isChild: boolean } {
  const raw: unknown = c.raw;
  if (!raw || typeof raw !== 'object') return { isChild: false };
  const sex = 'gender' in raw && typeof raw.gender === 'string' ? raw.gender : undefined;
  const age = 'age' in raw && typeof raw.age === 'number' ? raw.age : undefined;
  const isChild = 'type' in raw && raw.type === ('child' satisfies Relationship['type']);
  return { sex, age, isChild };
}

function Breath({ size, hue, armKey }: { size: number; hue: string; armKey: number }) {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    opacity.setValue(0);
    const half = nextWeek.stageBreath.duration / 2;
    const run = Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: half, easing: easing.ambient, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: half, easing: easing.ambient, useNativeDriver: true }),
    ]);
    run.start();
    return () => run.stop();
  }, [armKey, opacity]);
  return (
    <Animated.View pointerEvents="none" style={[styles.breath, { opacity }]}>
      <Glow size={size} hue={hue} intensity="active" />
    </Animated.View>
  );
}

export default function ClosestStage({ people, closeCount, hue, parentSources, breath, testID = 'contacts-stage' }: ClosestStageProps) {
  const reduced = useReducedMotion();
  const { theme } = useTheme();
  if (people.length === 0) {
    return <EmptyStage line="Your people will stand here" hue={hue} testID={`${testID}-empty`} />;
  }
  const lineup = stageLineup(people);
  const closest = [...people].sort((a, b) => b.strength - a.strength)[0];
  const box = STAGE_HEIGHT.card;
  return (
    <AppStage
      source={studioNightArt.plinth.base}
      hue={hue}
      number={{
        value: closeCount,
        label: 'Closest to you',
        format: (n) => `${Math.round(n)} close`,
        accessibilityLabel: `Closest to you: ${closeCount} close`,
      }}
      testID={testID}
    >
      <View pointerEvents="none" style={[styles.slot, { bottom: box * FEET_FROM_BOTTOM }]}>
        {lineup.map((c) => {
          const centre = c.id === closest.id;
          const size = Math.round(box * (centre ? CENTRE_SHARE : SIDE_SHARE));
          const face = faceOf(c);
          return (
            <View key={c.id} style={styles.person} testID={`${testID}-person-${c.id}`}>
              {!reduced && breath && breath.id === c.id ? (
                <Breath size={size * 2} hue={hue} armKey={breath.key} />
              ) : null}
              <View
                style={[
                  styles.face,
                  { width: size, height: size, borderRadius: size / 2, borderColor: theme.glassBorder },
                ]}
              >
                <CharacterAvatar
                  seed={c.id}
                  sex={face.sex}
                  age={face.age ?? 30}
                  parents={face.isChild ? parentSources : undefined}
                  size={size}
                />
              </View>
            </View>
          );
        })}
      </View>
    </AppStage>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    top: 0,
    right: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: scale(6),
  },
  person: { alignItems: 'center', justifyContent: 'center' },
  face: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  breath: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
