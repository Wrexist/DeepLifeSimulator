/**
 * IM2 W5 / IM4-03: the creator desk lights the gear the channel owns, read
 * from the existing `equipment` and `pcUpgradeLevels`. Every part is a shipped
 * mask of `studioNightArt.creatorDesk`.
 */
import { studioNightArt } from '@/components/stage/studioNightArt';
import { creatorDeskStage } from '@/components/creator/creatorDeskMasks';
import { MAX_PC_TIER } from '@/contexts/game/actions/ContentActions';
import {
  CREATOR_DESK_ACCESSORY_PART,
  CREATOR_DESK_SCREEN_FLOOR,
  creatorDeskLabel,
  creatorDeskLights,
  pcTierProgress,
} from '@/lib/content/creatorDesk';
import type { GamingEquipment, PCUpgradeLevels } from '@/contexts/game/types';

const NONE: GamingEquipment = { microphone: false, webcam: false, gamingChair: false, greenScreen: false, lighting: false };
const ZERO: PCUpgradeLevels = { cpu: 0, gpu: 0, ram: 0, ssd: 0, motherboard: 0, cooling: 0, psu: 0, case: 0, network: 0 };
const lit = (l: ReturnType<typeof creatorDeskLights>) => l.filter((x) => x.active).map((x) => x.part).sort();

describe('creatorDeskLights', () => {
  it('every part it lights is a shipped mask', () => {
    for (const l of creatorDeskLights(NONE, ZERO, MAX_PC_TIER)) {
      expect(studioNightArt.creatorDesk.masks[l.part]).toBeDefined();
    }
    for (const part of Object.values(CREATOR_DESK_ACCESSORY_PART)) {
      if (part) expect(studioNightArt.creatorDesk.masks[part]).toBeDefined();
    }
  });

  it('no gear: the desk is the unlit rest state', () => {
    expect(lit(creatorDeskLights(NONE, ZERO, MAX_PC_TIER))).toEqual([]);
    expect(lit(creatorDeskLights(undefined, undefined, MAX_PC_TIER))).toEqual([]);
  });

  it('each owned accessory lights its own part; the chair has no light', () => {
    expect(lit(creatorDeskLights({ ...NONE, microphone: true }, ZERO, MAX_PC_TIER))).toEqual(['mic']);
    expect(lit(creatorDeskLights({ ...NONE, webcam: true, lighting: true }, ZERO, MAX_PC_TIER))).toEqual(['camera', 'lamp']);
    expect(lit(creatorDeskLights({ ...NONE, greenScreen: true }, ZERO, MAX_PC_TIER))).toEqual(['backdrop']);
    expect(lit(creatorDeskLights({ ...NONE, gamingChair: true }, ZERO, MAX_PC_TIER))).toEqual([]);
  });

  it('the PC screen lights from the first tier and grows brighter to 1 at every component maxed', () => {
    const one = creatorDeskLights(NONE, { ...ZERO, cpu: 1 }, MAX_PC_TIER).find((l) => l.part === 'screen')!;
    expect(one.active).toBe(true);
    expect(one.intensity).toBeGreaterThanOrEqual(CREATOR_DESK_SCREEN_FLOOR);
    const half = creatorDeskLights(NONE, { ...ZERO, cpu: 5, gpu: 5, ram: 5 }, MAX_PC_TIER).find((l) => l.part === 'screen')!;
    expect(half.intensity).toBeGreaterThan(one.intensity);
    const max = Object.fromEntries(Object.keys(ZERO).map((k) => [k, MAX_PC_TIER])) as unknown as PCUpgradeLevels;
    expect(creatorDeskLights(NONE, max, MAX_PC_TIER).find((l) => l.part === 'screen')!.intensity).toBe(1);
  });

  it('pcTierProgress clamps junk and out-of-range tiers', () => {
    expect(pcTierProgress({ cpu: 99, gpu: -3, ram: Number.NaN }, 10)).toEqual({ sum: 10, max: 30 });
  });

  it('the label says what is set up in words', () => {
    expect(creatorDeskLabel(creatorDeskLights(NONE, ZERO, MAX_PC_TIER))).toBe('Your creator desk. No gear set up yet.');
    expect(creatorDeskLabel(creatorDeskLights({ ...NONE, microphone: true }, { ...ZERO, gpu: 2 }, MAX_PC_TIER))).toBe(
      'Your creator desk. Set up: microphone, PC.',
    );
  });

  it('creatorDeskStage attaches the shipped mask to each part', () => {
    const { masks } = creatorDeskStage({ equipment: { ...NONE, lighting: true }, pcUpgradeLevels: ZERO });
    const lamp = masks.find((m) => m.part === 'lamp')!;
    expect(lamp.source).toBe(studioNightArt.creatorDesk.masks.lamp);
    expect(lamp.active).toBe(true);
    expect(masks).toHaveLength(5);
  });
});
