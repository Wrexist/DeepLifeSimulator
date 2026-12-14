/**
 * Immersive 2 Stage B (IM2 W7): the Mine tab's rack is dark at 0 rigs and lit
 * in proportion to the rigs online.
 */
import { RACK_MIN_LEVEL, RACK_SLOTS, rackLightLevel } from '@/lib/crypto/rigStage';
import { rigLedMasks } from '@/components/computer/BitcoinMiningApp';

describe('rackLightLevel', () => {
  it('is 0 with no rigs, and for bad input', () => {
    expect(rackLightLevel(0)).toBe(0);
    expect(rackLightLevel(-2)).toBe(0);
    expect(rackLightLevel(undefined)).toBe(0);
    expect(rackLightLevel(Number.NaN)).toBe(0);
  });
  it('rises with each rig up to a full rack, then holds', () => {
    let prev = 0;
    for (let n = 1; n <= RACK_SLOTS; n++) {
      const l = rackLightLevel(n);
      expect(l).toBeGreaterThan(prev);
      prev = l;
    }
    expect(rackLightLevel(1)).toBeGreaterThanOrEqual(RACK_MIN_LEVEL);
    expect(rackLightLevel(RACK_SLOTS)).toBe(1);
    expect(rackLightLevel(RACK_SLOTS * 10)).toBe(1);
  });
});

describe('rigLedMasks', () => {
  it('dark at 0 rigs', () => {
    expect(rigLedMasks(0)[0].active).toBe(false);
  });
  it('lit at the rack level for the rigs online', () => {
    const [part] = rigLedMasks(3);
    expect(part.active).toBe(true);
    expect(part.intensity).toBeCloseTo(rackLightLevel(3));
  });
  it('true is a full rack (the acquire moment)', () => {
    const [part] = rigLedMasks(true);
    expect(part.active).toBe(true);
    expect(part.intensity).toBe(1);
  });
});
