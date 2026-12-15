/**
 * DatePlaceStage - where a date or a meeting happens, as a studio-night scene
 * (Immersive 2 Stage D, IM2 W9): the cafe, the lounge, the gym or the lecture
 * room, keyed by a venue the dating screens already hold
 * (`lib/social/datePlaces.ts`). The window is the one lit part, and it lights
 * when the date went well; a miss leaves the room as it is.
 *
 * A card-size `HeroStage` with no pool and no idle drift: it is a place, not
 * a moment, so it adds no loop. GlowMask mounts at its final state and reveals
 * on a change, so a date that lands lights the window in front of the player.
 * What it shows is also said in words (`accessibilityLabel`).
 */
import React from 'react';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { DatePlaceArt } from '@/lib/social/datePlaces';

export interface DatePlaceStageProps {
  place: DatePlaceArt;
  /** The window is lit: the date went well. */
  lit?: boolean;
  /** Said in words, e.g. "The cafe. The date went well." */
  accessibilityLabel: string;
  hue?: string;
  testID?: string;
}

export default function DatePlaceStage({ place, lit = false, accessibilityLabel, hue, testID }: DatePlaceStageProps) {
  const art = studioNightArt[place];
  return (
    <HeroStage
      testID={testID}
      source={art.base}
      masks={[{ part: 'window', source: art.masks.window, active: lit }]}
      hue={hue}
      size="card"
      glow="none"
      idle="none"
      scrimEdges={false}
      accessibilityLabel={accessibilityLabel}
    />
  );
}
