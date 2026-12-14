/**
 * Market's pure half (immersive Stage 6, S2 L2): the possession art table is
 * pinned against the shipped art, the satiety header reads the existing
 * counter through the satiety helpers, inflation shows only from 1%, and the
 * "new home" moment is for a step in or up.
 */
import {
  POSSESSION_ART,
  POSSESSION_ICON,
  inflationLine,
  isHomeStepUp,
  possessionVisual,
  satietyView,
  weeklyRentLabel,
} from '@/lib/market/possessions';
import { FULL_STRENGTH_MEALS_PER_WEEK, satietyHint } from '@/lib/economy/foodSatiety';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { initialGameState } from '@/contexts/game/initialState';

describe('POSSESSION_ART is the shipped art', () => {
  it.each(Object.entries(POSSESSION_ART))('%s -> a registered bake with every lit part it names', (_id, entry) => {
    const art = studioNightArt[entry.art];
    expect(art).toBeDefined();
    for (const part of Object.keys(entry.parts)) {
      expect((art.masks as Record<string, unknown>)[part]).toBeDefined();
    }
  });

  it('maps the brief: phone, laptop, bed, and the Stage D objects', () => {
    expect(possessionVisual('smartphone')).toMatchObject({ kind: 'art', art: 'phone' });
    expect(possessionVisual('computer')).toMatchObject({ kind: 'art', art: 'laptop' });
    expect(possessionVisual('basic_bed')).toMatchObject({ kind: 'art', art: 'bed' });
    expect(possessionVisual('gym_membership')).toMatchObject({ kind: 'art', art: 'gymBag' });
    expect(possessionVisual('bike')).toMatchObject({ kind: 'art', art: 'bicycle' });
    expect(possessionVisual('guitar')).toMatchObject({ kind: 'art', art: 'guitar' });
    expect(possessionVisual('suit')).toMatchObject({ kind: 'art', art: 'suitHanger' });
    expect(possessionVisual('passport')).toMatchObject({ kind: 'art', art: 'passport' });
  });

  it('every catalogue item has a real object, so no shelf tile is a line icon (IM2 W4)', () => {
    for (const item of initialGameState.items) {
      expect(possessionVisual(item.id).kind).toBe('art');
    }
    expect(Object.keys(POSSESSION_ICON)).toHaveLength(0);
  });

  it('every Stage D object has a lit part, so owning it changes the picture', () => {
    for (const id of ['bike', 'guitar', 'suit', 'passport', 'gym_membership']) {
      expect(Object.keys(POSSESSION_ART[id].parts).length).toBeGreaterThan(0);
    }
  });

  it('every catalogue item resolves to art or a glyph, never nothing', () => {
    for (const item of initialGameState.items) {
      const v = possessionVisual(item.id);
      expect(['art', 'icon']).toContain(v.kind);
    }
  });

  it('an unknown id falls back to the bag glyph', () => {
    expect(possessionVisual('mystery')).toEqual({ kind: 'icon', icon: 'bag' });
  });

  it('each lit part of one object has its own hue', () => {
    const desk = POSSESSION_ART.desk.parts;
    expect(desk.screen).not.toBe(desk.lamp);
  });
});

describe('satietyView', () => {
  it('counts the full-strength meals left from weeklyFoodPurchases', () => {
    expect(satietyView(undefined)).toEqual({
      total: FULL_STRENGTH_MEALS_PER_WEEK,
      left: FULL_STRENGTH_MEALS_PER_WEEK,
      line: `Full strength: ${FULL_STRENGTH_MEALS_PER_WEEK} of ${FULL_STRENGTH_MEALS_PER_WEEK} meals left this week`,
    });
    expect(satietyView(1).left).toBe(FULL_STRENGTH_MEALS_PER_WEEK - 1);
    expect(satietyView(1).line).toBe(`Full strength: ${FULL_STRENGTH_MEALS_PER_WEEK - 1} of ${FULL_STRENGTH_MEALS_PER_WEEK} meals left this week`);
  });

  it('once spent, the line is the satiety helper\'s own hint (no restated thresholds)', () => {
    for (const eaten of [FULL_STRENGTH_MEALS_PER_WEEK, FULL_STRENGTH_MEALS_PER_WEEK + 4]) {
      const v = satietyView(eaten);
      expect(v.left).toBe(0);
      expect(v.line).toBe(satietyHint(eaten));
    }
  });
});

describe('inflationLine', () => {
  it('is hidden under 1% either way', () => {
    expect(inflationLine(undefined)).toBeNull();
    expect(inflationLine(1)).toBeNull();
    expect(inflationLine(1.009)).toBeNull();
    expect(inflationLine(0.995)).toBeNull();
  });
  it('shows from 1%', () => {
    expect(inflationLine(1.01)).toBe('Prices +1% from inflation');
    expect(inflationLine(1.034)).toBe('Prices +3% from inflation');
    expect(inflationLine(0.97)).toBe('Prices -3% from deflation');
  });
});

describe('isHomeStepUp / weeklyRentLabel', () => {
  it('moving in or up is a step up; down or level is not', () => {
    expect(isHomeStepUp(undefined, 45)).toBe(true);
    expect(isHomeStepUp(140, 260)).toBe(true);
    expect(isHomeStepUp(260, 140)).toBe(false);
    expect(isHomeStepUp(140, 140)).toBe(false);
  });
  it('formats the rent as "$480/wk", with no space, like every other weekly price (WLP-16)', () => {
    expect(weeklyRentLabel('$480')).toBe('$480/wk');
  });
});
