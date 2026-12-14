/**
 * The creator desk (Immersive 2 Stage D, IM2 W5 / IM4-03): which parts of the
 * one studio-night scene YouVideo's Studio tab and Streaming's Shop share are
 * lit, read from the gear the channel already owns. Light means owned.
 *
 * Presentation only. Both inputs are the existing `GamingStreamingState`
 * records (`equipment`, `pcUpgradeLevels`), read and never written; nothing
 * here prices, gates or grants. `lib/` may not import component values, so the
 * parts are named by their mask key in `studioNightArt.creatorDesk`, and the
 * apps attach the sources (`components/creator/creatorDeskMasks.ts`).
 *
 *   microphone  -> mic        the mic on its arm
 *   webcam      -> camera     the webcam on the monitor
 *   lighting    -> lamp       the softbox
 *   greenScreen -> backdrop   the green screen on the side wall
 *   PC tiers    -> screen     the monitor and the tower, brighter as tiers rise
 *
 * The gaming chair is in the scene but has no light to switch; owning it is
 * said in words by the row, like the Market bed.
 */
import type { GamingEquipment, PCUpgradeLevels } from '@/contexts/game/types';

export type CreatorDeskPart = 'mic' | 'camera' | 'lamp' | 'backdrop' | 'screen';

/** Equipment key -> the desk part it lights. The chair has none. */
export const CREATOR_DESK_ACCESSORY_PART: Readonly<Record<keyof GamingEquipment, CreatorDeskPart | null>> = {
  microphone: 'mic',
  webcam: 'camera',
  lighting: 'lamp',
  greenScreen: 'backdrop',
  gamingChair: null,
};

/** The screen's intensity at the first PC tier; it rises to 1 at every component maxed. */
export const CREATOR_DESK_SCREEN_FLOOR = 0.45;

export interface CreatorDeskLight {
  part: CreatorDeskPart;
  active: boolean;
  /** 0-1. Only the screen varies: brighter as the PC tiers rise. */
  intensity: number;
}

/** Sum of the PC tiers and the most they can sum to. */
export function pcTierProgress(
  levels: Partial<PCUpgradeLevels> | undefined,
  maxTier: number,
): { sum: number; max: number } {
  const values = Object.values(levels ?? {}).map((v) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(maxTier, Math.floor(v))) : 0,
  );
  const components = Math.max(values.length, 1);
  return { sum: values.reduce((a, b) => a + b, 0), max: components * Math.max(1, maxTier) };
}

/**
 * The five lit parts, in a fixed order. An unowned accessory is off (the rest
 * state of the bake: the gear is there, unlit); the screen is off until any PC
 * component has a tier, then scales from `CREATOR_DESK_SCREEN_FLOOR` to 1.
 */
export function creatorDeskLights(
  equipment: Partial<GamingEquipment> | undefined,
  pcLevels: Partial<PCUpgradeLevels> | undefined,
  maxTier: number,
): CreatorDeskLight[] {
  const lights: CreatorDeskLight[] = [];
  for (const key of ['microphone', 'webcam', 'lighting', 'greenScreen'] as const) {
    const part = CREATOR_DESK_ACCESSORY_PART[key];
    if (part) lights.push({ part, active: !!equipment?.[key], intensity: 1 });
  }
  const { sum, max } = pcTierProgress(pcLevels, maxTier);
  const screen = sum > 0 ? CREATOR_DESK_SCREEN_FLOOR + (1 - CREATOR_DESK_SCREEN_FLOOR) * Math.min(1, sum / max) : 0;
  lights.push({ part: 'screen', active: sum > 0, intensity: sum > 0 ? Math.round(screen * 100) / 100 : 1 });
  return lights;
}

/** The words for what is lit, for the stage's accessibility label. */
export function creatorDeskLabel(lights: readonly CreatorDeskLight[]): string {
  const names: Record<CreatorDeskPart, string> = {
    mic: 'microphone',
    camera: 'webcam',
    lamp: 'studio light',
    backdrop: 'green screen',
    screen: 'PC',
  };
  const lit = lights.filter((l) => l.active).map((l) => names[l.part]);
  if (lit.length === 0) return 'Your creator desk. No gear set up yet.';
  return `Your creator desk. Set up: ${lit.join(', ')}.`;
}
