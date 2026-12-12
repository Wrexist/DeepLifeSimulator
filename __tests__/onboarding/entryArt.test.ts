/**
 * Stage 9 (S1 O4 / O6): every onboarding option resolves to a studio-night
 * object, and the cartoon / grey-prop families are no longer reachable from
 * the onboarding screens.
 */
import fs from 'fs';
import path from 'path';
import { studioNightArt } from '@/components/stage/studioNightArt';
import {
  CHALLENGE_ART,
  LIFE_PATH_ART,
  PERK_ART,
  challengeArt,
  lifePathArt,
  perkArt,
  resolveEntryArt,
  type EntryArtSpec,
} from '@/components/onboarding/entryArt';
import { MINDSET_HUES, MINDSET_HUE_SOURCES, mindsetHue, mixHex } from '@/components/onboarding/mindsetHues';
import { scenarios } from '@/src/features/onboarding/scenarioData';
import { perks } from '@/src/features/onboarding/perksData';
import { SCENARIOS } from '@/lib/scenarios/scenarioDefinitions';
import { MINDSET_TRAITS } from '@/lib/mindset/config';

const ROOT = path.join(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('every catalogue id has studio-night art', () => {
  it.each([
    ['life paths', scenarios, LIFE_PATH_ART],
    ['challenges', SCENARIOS, CHALLENGE_ART],
    ['perks', perks, PERK_ART],
  ] as const)('%s: an explicit entry for every id, and no stale entries', (_name, catalogue, map) => {
    const ids = catalogue.map((item) => item.id);
    // A new scenario / challenge / perk without art fails here.
    expect(ids.filter((id) => !map[id])).toEqual([]);
    expect(Object.keys(map).filter((id) => !ids.includes(id))).toEqual([]);
  });

  it.each([
    ['life paths', LIFE_PATH_ART],
    ['challenges', CHALLENGE_ART],
    ['perks', PERK_ART],
  ] as const)('%s: every object is registered, and a named glow part exists on it', (_name, map) => {
    for (const [id, spec] of Object.entries(map) as [string, EntryArtSpec][]) {
      const asset = studioNightArt[spec.object];
      expect(`${id}: ${asset ? 'ok' : 'missing ' + spec.object}`).toBe(`${id}: ok`);
      if (spec.glow) expect(Object.keys(asset.masks)).toContain(spec.glow);
    }
  });

  it('life paths never share an object (a life is picked by its picture)', () => {
    const objects = Object.values(LIFE_PATH_ART).map((s) => s.object);
    expect(new Set(objects).size).toBe(objects.length);
  });

  it('perks never share an object with another perk', () => {
    const objects = Object.values(PERK_ART).map((s) => s.object);
    expect(new Set(objects).size).toBe(objects.length);
  });

  it('resolves the base and the first mask part as the glow by default', () => {
    expect(lifePathArt('tech_prodigy')).toEqual({
      object: 'laptop',
      base: studioNightArt.laptop.base,
      glow: { part: 'screen', source: studioNightArt.laptop.masks.screen },
    });
    expect(challengeArt('debt_escape').glow?.part).toBe('chip');
    expect(perkArt('astute_planner').glow?.part).toBe('lamp');
    // An object with no mask has no glow: the selected card carries the state.
    expect(lifePathArt('fitness_enthusiast').glow).toBeNull();
    expect(resolveEntryArt({ object: 'kettlebell' }).base).toBe(studioNightArt.kettlebell.base);
  });
});

describe('Mindsets are a light, not an object', () => {
  it('every Mindset has one hue, and no two are the same', () => {
    const ids = MINDSET_TRAITS.map((t) => t.id);
    expect(Object.keys(MINDSET_HUES).sort()).toEqual([...ids].sort());
    const hues = ids.map((id) => MINDSET_HUES[id]);
    expect(new Set(hues).size).toBe(hues.length);
    for (const hue of hues) expect(hue).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('each hue is its source muted toward the neutral, not the raw source', () => {
    for (const id of MINDSET_TRAITS.map((t) => t.id)) {
      expect(MINDSET_HUES[id]).not.toBe(MINDSET_HUE_SOURCES[id].toLowerCase());
    }
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mindsetHue(null)).toBeNull();
    expect(mindsetHue('frugal')).toBe(MINDSET_HUES.frugal);
  });
});

describe('the old art families are gone from the onboarding screens', () => {
  const FILES = [
    'app/(onboarding)/Scenarios.tsx',
    'app/(onboarding)/Perks.tsx',
    'components/onboarding/entryArt.ts',
    'components/onboarding/ScenarioOptionCard.tsx',
    'components/onboarding/PerkOptionCard.tsx',
    'components/onboarding/LockedPerkGrid.tsx',
    'components/onboarding/MindsetRow.tsx',
    'components/onboarding/MindsetStage.tsx',
    'components/onboarding/EntryObject.tsx',
  ];

  it.each(FILES)('%s requires no cartoon icon, grey entry prop or inline studio-night file', (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/assets\/images\/(Scenarios|Mindsets|Perks)\//);
    expect(src).not.toMatch(/scenes\/(entry-|work-office|work-study|work-food|health-modern|contacts-modern)/);
    expect(src).not.toMatch(/require\(['"]@\/assets\/images\/studio-night/);
  });

  it('the lib-side map is deleted (lib/ may not import components)', () => {
    expect(fs.existsSync(path.join(ROOT, 'lib/config/entryArtwork.ts'))).toBe(false);
  });

  it.each(['app/(onboarding)/Scenarios.tsx', 'app/(onboarding)/Perks.tsx'])(
    '%s drops the per-card blur and gradient shell',
    (rel) => {
      const src = read(rel);
      expect(src).not.toMatch(/BlurView/);
      expect(src).not.toMatch(/<Gradient\b|LinearGradient/);
      expect(src).not.toMatch(/toUpperCase\(\)/);
    },
  );
});
