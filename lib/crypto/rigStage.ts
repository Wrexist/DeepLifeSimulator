/**
 * How brightly the Mine tab's server rack is lit (Immersive 2 Stage B, IM2 W7).
 *
 * Presentation only. The rack bake has one LED mask (`server-rack.mask.led`,
 * its six status lights). Dark at 0 rigs; lit in proportion to the rigs
 * online, one rack slot per rig, so a fuller fleet reads as a brighter rack
 * and a full rack (RACK_SLOTS rigs or more) is at full strength.
 */

/** Status lights on the baked rack (models.mjs `serverRack`, six servers). */
export const RACK_SLOTS = 6;
/** The level one rig lights the rack to: enough to read as "on" at hero size. */
export const RACK_MIN_LEVEL = 0.35;

/** 0 (dark) to 1 (every slot busy) for a count of rigs online. */
export function rackLightLevel(rigsOnline: number | undefined): number {
  const n = typeof rigsOnline === 'number' && Number.isFinite(rigsOnline) ? Math.floor(rigsOnline) : 0;
  if (n <= 0) return 0;
  const filled = Math.min(n, RACK_SLOTS) / RACK_SLOTS;
  return RACK_MIN_LEVEL + (1 - RACK_MIN_LEVEL) * filled;
}
