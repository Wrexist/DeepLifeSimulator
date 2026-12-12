/**
 * LauncherStage - the device the Apps tab lives on (audit/S3.md §L1, "Header
 * stage"). A compact `AppStage` (card size, scale(120) of art):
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
      masks={[{ part: 'screen', source: art.masks.screen, active: screenOn, hue: accent.brand }]}
    />
  );
}
