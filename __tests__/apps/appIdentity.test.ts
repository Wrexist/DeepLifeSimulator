/**
 * APP_IDENTITY (audit/S3.md §1.1): one hue per app, never a verdict colour.
 */
import { APP_CATALOG } from '@/components/launcher/appCatalog';
import { APP_IDENTITY, appStageHue, type AppIdentityId } from '@/lib/config/appIdentity';
import { accent } from '@/lib/config/theme';

function hsl(hex: string): { h: number; s: number; l: number } {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: (h + 360) % 360, s, l };
}

function rgbDistance(a: string, b: string): number {
  const ca = [0, 2, 4].map((i) => parseInt(a.replace('#', '').slice(i, i + 2), 16));
  const cb = [0, 2, 4].map((i) => parseInt(b.replace('#', '').slice(i, i + 2), 16));
  return Math.hypot(ca[0] - cb[0], ca[1] - cb[1], ca[2] - cb[2]);
}

describe('APP_IDENTITY', () => {
  it('covers every app in the launcher catalogue, and nothing else', () => {
    const catalogIds = APP_CATALOG.map((a) => a.id).sort();
    expect(Object.keys(APP_IDENTITY).sort()).toEqual(catalogIds);
  });

  const systemHues = Object.entries(APP_IDENTITY)
    .filter(([, v]) => v.kind === 'system' && v.hue !== null && v.hue !== accent.brand)
    .map(([id, v]) => [id, v.hue as string] as const);

  it.each(systemHues)('%s keeps its hue at or under 0.55 saturation', (_id, hue) => {
    expect(hsl(hue).s).toBeLessThanOrEqual(0.55);
  });

  // Saturation is the main guard: a muted teal next to a saturated success
  // green reads as a different colour. The distance floor catches a hue that
  // drifts onto a semantic token itself (closest today: sky vs info, 68).
  it.each(systemHues)('%s is never mistaken for a semantic colour', (_id, hue) => {
    for (const semantic of [accent.success, accent.warning, accent.danger, accent.info]) {
      expect(rgbDistance(hue, semantic)).toBeGreaterThan(60);
    }
  });

  it('branded apps keep their colour in their own theme, not here', () => {
    const branded = Object.values(APP_IDENTITY).filter((v) => v.kind === 'branded');
    expect(branded.length).toBe(6);
    for (const v of branded) expect(v.hue).toBeNull();
  });

  it('a hue-less app still gets a stage pool: the global accent', () => {
    expect(appStageHue('stocks' as AppIdentityId)).toBe(accent.brand);
    expect(appStageHue('bitcoin')).toBe('#C5A363');
  });
});
