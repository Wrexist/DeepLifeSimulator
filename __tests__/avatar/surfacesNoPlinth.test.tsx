/**
 * Owner screenshots, TestFlight 2.24.0 (2026-12-20): "fix the platform under
 * the pets and the avatar or remove it completely". Removed:
 *
 *   - no surface that stands a person (a `figure` avatar) draws the round or
 *     wide slate plinth any more; the bust stands on its own contact shadow;
 *   - pets are the whole painting as a tile, no plinth, no circle crop, and
 *     every breed in the catalogue resolves an image;
 *   - a lit mask part's tint is bounded by its kind, so a screen or a window
 *     is a wash over the bake, not an opaque slab of colour (the clinic
 *     monitor drew as a bright green rectangle);
 *   - every catalogue goal draws an object that is about the goal (the cash
 *     buffer drew house keys).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { PET_BREEDS } from '@/lib/pets/catalog';
import PetStage, { PET_CARD_SIZE, petArtSource } from '@/components/pets/PetStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import GlowMask, { LIT_SHARE, PART_INTENSITY, partIntensity } from '@/components/stage/GlowMask';
import { GOAL_CATALOGUE } from '@/lib/goals/catalogue';
import { GOAL_ART, goalArt } from '@/components/home/HomeLeadCard';
import { BUST_SHADOW } from '@/components/avatar/BustAvatar';

const ROOT = path.resolve(__dirname, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(name)) out.push(full);
  }
  return out;
}

describe('no plinth under a person', () => {
  const files = [...walk(path.join(ROOT, 'components')), ...walk(path.join(ROOT, 'app'))].filter((f) => !f.endsWith('surfaces-harness.tsx'));
  const standing = files.filter((f) => {
    const src = fs.readFileSync(f, 'utf8');
    // A file that stands somebody up: a CharacterAvatar / VectorAvatar with the `figure` flag.
    const tags = src.match(/<(CharacterAvatar|VectorAvatar)\b[\s\S]*?\/>/g) ?? [];
    return tags.some((t) => /^\s*figure\s*$|\sfigure(\s|\/|=\{true\})/m.test(t));
  }).concat(
    // Surfaces that stand a person or a pet without naming `figure` in the same file.
    ['components/onboarding/PortraitStage.tsx', 'components/mobile/Pulse/screens/ProfileScreen.tsx', 'components/pets/PetStage.tsx'].map((f) => path.join(ROOT, f)),
  );

  it('finds the standing surfaces (the guard is not vacuous)', () => {
    expect(standing.map((f) => path.relative(ROOT, f))).toEqual(expect.arrayContaining(['components/profile/ProfileHall.tsx', 'components/home/HomeStage.tsx', 'components/family/FamilyStage.tsx']));
    expect(standing.length).toBeGreaterThanOrEqual(16);
  });

  it.each(standing.map((f) => [path.relative(ROOT, f)]))('%s draws no plinth bake', (rel) => {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    expect(src.match(/studioNightArt\.plinth(Wide)?\.base/g) ?? []).toEqual([]);
  });

  it('the bust casts a soft contact shadow, and nothing brighter than it', () => {
    expect(BUST_SHADOW.opacity).toBeGreaterThan(0);
    expect(BUST_SHADOW.opacity).toBeLessThanOrEqual(0.75);
    expect(BUST_SHADOW.ry).toBeLessThan(BUST_SHADOW.rx / 4);
  });
});

describe('no bare plinth as a placeholder', () => {
  // A plinth with nothing on it reads as a missing image (UI pass on #324):
  // the empty states, the empty save slot and the art fallbacks.
  it.each([
    'components/stage/EmptyStage.tsx',
    'components/onboarding/SaveSlotCard.tsx',
    'components/computer/TravelApp.tsx',
    'components/computer/LuxuryApp.tsx',
    'components/mobile/PetApp.tsx',
    'components/WeddingPopup.tsx',
  ])('%s', (rel) => {
    expect(fs.readFileSync(path.join(ROOT, rel), 'utf8')).not.toMatch(/studioNightArt\.plinth(Wide)?\b/);
  });

  it('the plinth is left only where an object stands on it', () => {
    const users = [...walk(path.join(ROOT, 'components')), ...walk(path.join(ROOT, 'app'))]
      .filter((f) => /studioNightArt\.plinth(Wide)?\.base/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(ROOT, f))
      .sort();
    expect(users).toEqual([
      'components/PrestigeModal.tsx', // the crown
      'components/education/CourseCover.tsx', // the course's object
      'components/profile/TrophyShelf.tsx', // each trophy
      'components/vehicles/CarOnPlinth.tsx', // the car
    ]);
  });
});

describe('pets', () => {
  it('every breed in the catalogue resolves an image source', () => {
    const missing = PET_BREEDS.filter((b) => petArtSource(b.id) === undefined).map((b) => b.id);
    expect(missing).toEqual([]);
    // Dog and Golden Retriever were reported blank on device: pinned by name.
    expect(petArtSource('dog')).toBeDefined();
    expect(petArtSource('dog_golden')).toBeDefined();
  });

  it('a breed card is the whole painting as a tile, uncropped, with no plinth and no stage box', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<PetStage breedId="dog" size="card" testID="card" />);
    });
    // Jest maps every image file to one mock object, so "no plinth" is
    // "exactly one image": the painting, and nothing under it.
    const images = r.root.findAll((n) => String(n.type) === 'Image');
    expect(images).toHaveLength(1);
    expect(images[0].props.resizeMode).toBe('contain');
    const tile = r.root.findAll((n) => n.props.testID === 'card-pet' && typeof n.type === 'string')[0];
    const style = Object.assign({}, ...[tile.props.style].flat(3).filter(Boolean));
    expect(style.width).toBe(PET_CARD_SIZE);
    expect(style.height).toBe(PET_CARD_SIZE);
    // Rounded square, not a circle crop.
    expect(style.borderRadius).toBeLessThan(PET_CARD_SIZE / 2);
    act(() => r.unmount());
  });

  it('the hero stage draws no plinth either', () => {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<PetStage breedId="cat" size="hero" testID="hero" />);
    });
    const images = r.root.findAll((n) => String(n.type) === 'Image');
    expect(images).toHaveLength(1);
    expect(r.root.findAll((n) => n.props.testID === 'hero-art')).toHaveLength(0);
    act(() => r.unmount());
  });
});

describe('mask tint is bounded by the part kind', () => {
  it('a screen with no intensity is a low wash, and an explicit 1 is capped', () => {
    expect(partIntensity({ part: 'screen' })).toBe(PART_INTENSITY.screen.default);
    expect(partIntensity({ part: 'screen', intensity: 1 })).toBe(PART_INTENSITY.screen.max);
    expect(PART_INTENSITY.screen.max * LIT_SHARE).toBeLessThanOrEqual(0.35);
    expect(partIntensity({ part: 'window' })).toBeLessThanOrEqual(0.6);
    // The Apps phone's own 0.3 still means 0.3.
    expect(partIntensity({ part: 'screen', intensity: 0.3 })).toBeCloseTo(0.3);
    // Point lights keep full strength.
    expect(partIntensity({ part: 'lamp' })).toBe(1);
    expect(partIntensity({ part: 'led', intensity: 0.5 })).toBe(0.5);
  });

  it('the clinic monitor renders as a wash, not an opaque slab', () => {
    const art = studioNightArt.destinationClinic;
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <GlowMask base={art.base} parts={[{ part: 'screen', source: art.masks.screen, active: true, hue: '#22C55E' }]} testID="m" />,
      );
    });
    const lit = r.root.findAll((n) => n.props.testID === 'm-screen-lit' && typeof n.type !== 'string')[0]
      ?? r.root.findAll((n) => n.props.testID === 'm-screen-lit')[0];
    const style = Object.assign({}, ...[lit.props.style].flat(3).filter(Boolean));
    expect(style.opacity).toBeCloseTo(PART_INTENSITY.screen.default * LIT_SHARE);
    expect(style.opacity).toBeLessThan(0.35);
    act(() => r.unmount());
  });
});

describe('goal objects', () => {
  it('every catalogue goal has its own object, and the cash buffer is a wallet', () => {
    const missing = GOAL_CATALOGUE.map((g) => g.id).filter((id) => !(id in GOAL_ART));
    expect(missing).toEqual([]);
    for (const g of GOAL_CATALOGUE) expect(studioNightArt[GOAL_ART[g.id]]).toBeDefined();
    const buffer = GOAL_CATALOGUE.find((g) => g.id === 'now_bank_savings')!;
    expect(goalArt({ id: `catalogue:${buffer.id}`, title: buffer.title, route: buffer.route })).toBe('wallet');
    // Untagged, the title still says money, not housing.
    expect(goalArt({ title: 'Build a cash buffer', route: '/(tabs)/life?segment=shop' })).toBe('wallet');
  });
});
