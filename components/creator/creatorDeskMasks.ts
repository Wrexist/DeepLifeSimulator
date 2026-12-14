/**
 * The creator desk's mask sources for a channel's gear (IM2 W5): the pure
 * lights from `lib/content/creatorDesk.ts` with the shipped mask attached, so
 * YouVideo and Streaming light the same scene the same way.
 */
import type { GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { MAX_PC_TIER } from '@/contexts/game/actions/ContentActions';
import type { GamingStreamingState } from '@/contexts/game/types';
import { creatorDeskLabel, creatorDeskLights } from '@/lib/content/creatorDesk';

export const CREATOR_DESK_SOURCE = studioNightArt.creatorDesk.base;

export function creatorDeskStage(
  channel: Pick<GamingStreamingState, 'equipment' | 'pcUpgradeLevels'> | undefined | null,
): { masks: GlowMaskPart[]; label: string } {
  const lights = creatorDeskLights(channel?.equipment, channel?.pcUpgradeLevels, MAX_PC_TIER);
  const masks = lights.map((l) => ({
    part: l.part,
    source: studioNightArt.creatorDesk.masks[l.part],
    active: l.active,
    intensity: l.intensity,
  }));
  return { masks, label: creatorDeskLabel(lights) };
}
