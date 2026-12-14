/**
 * Immersive 2 Stage B (IM2 W7): the Work stage follows the ladder. Pure
 * helpers plus WorkStage's part builder.
 */
import {
  LAMP_SHARE,
  UPGRADE_SHARE,
  allWorkArtKeys,
  ladderShare,
  workArtworkTiered,
  workLightOn,
} from '@/lib/config/workArtwork';
import { workStageParts } from '@/components/work/WorkStage';
import { studioNightArt } from '@/components/stage/studioNightArt';

describe('ladderShare', () => {
  it('is 0 at the first rung and 1 at the top', () => {
    expect(ladderShare(0, 5)).toBe(0);
    expect(ladderShare(2, 5)).toBe(0.5);
    expect(ladderShare(4, 5)).toBe(1);
  });
  it('treats a one-rung or unknown ladder as the top, and clamps', () => {
    expect(ladderShare(0, 1)).toBe(1);
    expect(ladderShare(undefined, undefined)).toBe(1);
    expect(ladderShare(9, 5)).toBe(1);
    expect(ladderShare(-3, 5)).toBe(0);
  });
});

describe('workArtworkTiered', () => {
  it('upgrades the default office to the corner office from UPGRADE_SHARE', () => {
    expect(workArtworkTiered('office_worker', 'Office Assistant', 0)).toBe('businessRealestate');
    expect(workArtworkTiered('office_worker', 'Office Manager', UPGRADE_SHARE)).toBe('officeExec');
  });
  it('keeps a workplace with no upgrade the same at every level', () => {
    expect(workArtworkTiered('chef', 'Head Chef', 1)).toBe('businessRestaurant');
  });
  it('every key it can return is registered art', () => {
    expect(allWorkArtKeys()).toContain('officeExec');
    for (const key of allWorkArtKeys()) expect(studioNightArt[key]).toBeDefined();
  });
});

describe('workLightOn and workStageParts', () => {
  it('screen from the first rung, lamp from LAMP_SHARE, window at the top', () => {
    expect(workLightOn('screen', 0)).toBe(true);
    expect(workLightOn('lamp', LAMP_SHARE - 0.01)).toBe(false);
    expect(workLightOn('lamp', LAMP_SHARE)).toBe(true);
    expect(workLightOn('window', 0.99)).toBe(false);
    expect(workLightOn('window', 1)).toBe(true);
  });

  const active = (parts: ReturnType<typeof workStageParts>) =>
    parts.filter((p) => p.active).map((p) => p.part).sort();

  it('lights more of the office as the career climbs', () => {
    expect(active(workStageParts('businessRealestate', true, 0))).toEqual(['screen']);
    expect(active(workStageParts('businessRealestate', true, 0.5))).toEqual(['lamp', 'screen']);
    expect(active(workStageParts('officeExec', true, 1))).toEqual(['lamp', 'screen', 'window']);
  });

  it('is dark without a job whatever the share', () => {
    expect(active(workStageParts('officeExec', false, 1))).toEqual([]);
  });

  it('without a share keeps the old rule: every working light on', () => {
    expect(active(workStageParts('businessRealestate', true))).toEqual(['lamp', 'screen']);
  });
});
