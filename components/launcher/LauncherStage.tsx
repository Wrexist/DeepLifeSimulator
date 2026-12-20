/**
 * LauncherStage - the device the Apps tab lives on (audit/S3.md §L1, "Header
 * stage"). An `AppStage` at hero size (scale(220) of art; the card's 120 drew
 * the flat phone ~94 pt wide, TestFlight 2.23.0):
 *
 *   phone host     the studio-night phone, its screen lit;
 *   computer host  the laptop on the desk (`studioNightArt.desk`, whose bake
 *                  already sets the laptop on the desk top), its laptop
 *                  screen lit. The lamp stays off: it means "a close bond"
 *                  on Home, and nothing here is about people.
 *
 * Buying the computer is the unlock event for ten apps, so that is what the
 * computer stage shows: the FIRST time the tab is opened this session the
 * screen mounts dark and turns on over `duration.reveal` (400 ms, GlowMask's
 * reveal), then stays lit for the rest of the session. That one diegetic
 * change replaces the ten "Needs PC" pills. The record is session memory
 * (`launcherSession.ts`), never the save (owner decision 3).
 *
 * The lit part keeps its own light colour (`accent.brand`), and the pool is
 * the global accent too: the launcher is not an app and owns no identity hue.
 * Decorative: the screen title says where the player is.
 */
import React, { useEffect, useState } from 'react';
import { accent } from '@/lib/config/theme';
import AppStage from '@/components/stage/AppStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { LauncherHost } from './appCatalog';
import { hasLitComputerScreen, markComputerScreenLit } from './launcherSession';

/**
 * How strongly the screen mask is tinted. The art reset's devices are
 * generated renders whose screens ALREADY glow (a lit wallpaper), so the
 * mask is a wash over that light, not the light itself: at the default
 * intensity 1 the lit layer is drawn at 0.85 opacity and the phone read as a
 * flat blue slab (TestFlight 2.23.0). 0.3 tints the screen toward the brand
 * blue and keeps the wallpaper readable; the halo stays a soft bloom.
 */
export const SCREEN_TINT_INTENSITY = 0.3;

export interface LauncherStageProps {
  host: LauncherHost;
  /** The grid is on screen (tab focused, no sub-app open): the moment may play. */
  visible: boolean;
}

export default function LauncherStage({ host, visible }: LauncherStageProps) {
  const isComputer = host === 'computer';
  // The phone is always lit; the laptop is lit at mount only if this session
  // has already watched it turn on.
  const [screenOn, setScreenOn] = useState(() => !isComputer || hasLitComputerScreen());

  useEffect(() => {
    if (!isComputer || screenOn || !visible) return;
    markComputerScreenLit();
    setScreenOn(true);
  }, [isComputer, screenOn, visible]);

  const art = isComputer ? studioNightArt.desk : studioNightArt.phone;
  return (
    <AppStage
      testID={`launcher-stage-${host}`}
      source={art.base}
      hue={accent.brand}
      // The device is the whole screen's stage: the hero box, not the 120 pt card.
      size="hero"
      masks={[{ part: 'screen', source: art.masks.screen, active: screenOn, hue: accent.brand, intensity: SCREEN_TINT_INTENSITY }]}
    />
  );
}
