/**
 * Stage 7 wave A, catalogue apps (S3 §1.1, §1.2, §1.5): Real Estate, Garage,
 * Luxury, Travel, Pets, Education.
 *
 *   - each app's hero is an `AppStage` whose pool is the app's APP_IDENTITY hue
 *     (the Recipe B wash + corner disc are gone);
 *   - Real Estate draws the owned property's house scene with its windows lit
 *     while somebody lives in it; Education draws the grad cap / diploma;
 *   - the identity colour is NOT borrowed from a semantic token any more: no
 *     button is filled (solid or tinted) with accent.success / warning / info,
 *     and the active segment icon carries the identity hue;
 *   - the source no longer carries the Recipe B parts.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { appStageHue, type AppIdentityId } from '@/lib/config/appIdentity';
import { PROPERTY_CATALOG } from '@/lib/realEstate/catalog';
import { createVehicleFromTemplate, getVehicleTemplate } from '@/lib/vehicles/vehicles';
import { studioNightArt } from '@/components/stage/studioNightArt';
import AppStage from '@/components/stage/AppStage';
import HeroStage from '@/components/stage/HeroStage';
import EmptyStage from '@/components/stage/EmptyStage';
import SegmentedControl from '@/components/ui/SegmentedControl';
import EmptyState from '@/components/ui/EmptyState';
import RealEstateApp from '@/components/computer/RealEstateApp';
import VehicleApp from '@/components/computer/VehicleApp';
import LuxuryApp from '@/components/computer/LuxuryApp';
import TravelApp from '@/components/computer/TravelApp';
import PetApp from '@/components/mobile/PetApp';
import EducationApp from '@/components/mobile/EducationApp';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(ui: React.ReactElement, state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      {ui}
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const tab = (root: ReactTestInstance, label: RegExp) =>
  press(
    root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && label.test(String(n.props.accessibilityLabel)),
    )[0],
  );

const stages = (root: ReactTestInstance) => root.findAllByType(AppStage);

// ---- colour helpers --------------------------------------------------------

function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

/** "r,g,b" of a hex / 8-digit hex / rgba() colour, or null. */
function rgbOf(color: unknown): string | null {
  if (typeof color !== 'string') return null;
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(color);
  return rgba ? `${rgba[1]},${rgba[2]},${rgba[3]}` : null;
}

const SEMANTIC = new Set([accent.success, accent.warning, accent.info].map(rgbOf));

/**
 * Every pressable's fill (and the fill of the view it wraps, for buttons that
 * paint an inner pill) - none may be a semantic colour, solid or tinted.
 */
function semanticButtonFills(root: ReactTestInstance): string[] {
  const out: string[] = [];
  // Closed modals still mount under the RN mock; they are not on screen. The
  // shared EmptyState CTA is not this app's either (both: Owner items).
  const offscreen = (n: ReactTestInstance | null): boolean => {
    for (let p = n; p; p = p.parent) {
      if (p.props?.visible === false || p.type === EmptyState) return true;
    }
    return false;
  };
  const buttons = root.findAll(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button' && !offscreen(n),
  );
  for (const b of buttons) {
    const candidates = [b, ...b.findAll((n) => typeof n.type === 'string', { deep: true }).slice(0, 3)];
    for (const c of candidates) {
      const fill = flatten(c.props.style).backgroundColor;
      if (SEMANTIC.has(rgbOf(fill))) out.push(`${String(b.props.accessibilityLabel)}: ${String(fill)}`);
    }
  }
  return out;
}

/** The segmented control's active-icon colour: the one place the hue may sit besides the pool. */
function activeSegmentIconColor(root: ReactTestInstance): unknown {
  return root.findAllByType(SegmentedControl)[0]?.props.activeColor;
}

function expectIdentity(root: ReactTestInstance, id: AppIdentityId) {
  const all = stages(root);
  expect(all.length).toBeGreaterThan(0);
  for (const s of all) expect(s.props.hue).toBe(appStageHue(id));
  expect(activeSegmentIconColor(root)).toBe(appStageHue(id));
  expect(semanticButtonFills(root)).toEqual([]);
}

// ---- states ---------------------------------------------------------------

function realEstateState(): GameState {
  const mansion = PROPERTY_CATALOG.find((p) => p.id === 'mansion')!;
  const studio = PROPERTY_CATALOG.find((p) => p.id === 'studio-apt')!;
  return createTestGameState({
    realEstate: [
      { ...studio, owned: true, currentResidence: false, status: 'vacant' },
      { ...mansion, owned: true, currentResidence: true, status: 'owner' },
    ],
  });
}

function garageState(): GameState {
  const car = createVehicleFromTemplate(getVehicleTemplate('sport_motorcycle')!, 0);
  return createTestGameState({ vehicles: [car], activeVehicleId: car.id, hasDriversLicense: true });
}

function petState(): GameState {
  return createTestGameState({
    pets: [{ id: 'pet-1', name: 'Rex', type: 'dog', age: 52, hunger: 80, happiness: 70, health: 90, energy: 60 }],
  });
}

function educationState(): GameState {
  return createTestGameState({
    educations: [
      { id: 'high_school', name: 'High School Diploma', description: 'Done', cost: 0, duration: 0, completed: true },
    ],
  });
}

// ---- tests ----------------------------------------------------------------

describe('Real Estate: the portfolio stage is the most valuable home, lit while lived in', () => {
  it('draws the mansion scene with its windows lit, equity as the caption, teal pool', () => {
    const { root, unmount } = mount(<RealEstateApp onBack={() => {}} />, realEstateState());
    const stage = stages(root).find((s) => s.props.testID === 'realestate-stage')!;
    expect(stage.props.source).toBe(studioNightArt.houseMansion.base);
    expect(stage.props.masks.length).toBeGreaterThan(0);
    expect(stage.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    // A lit part keeps its own light colour; the teal is the pool only.
    expect(stage.props.masks.every((m: { hue?: string }) => m.hue !== appStageHue('realestate'))).toBe(true);
    expect(stage.props.number.label).toBe('Portfolio equity');
    expectIdentity(root, 'realestate');
    unmount();
  });

  it('with nothing owned the empty plinth stands alone (no $0 stage) and nothing is green', () => {
    const { root, unmount } = mount(<RealEstateApp onBack={() => {}} />, createTestGameState());
    // Wave B: the EmptyStage is the whole first view; a $0 equity stage above
    // it would be two glows for one meaning.
    expect(stages(root).filter((s) => s.props.testID === 'realestate-stage')).toHaveLength(0);
    const empty = root.findAllByType(EmptyStage);
    expect(empty).toHaveLength(1);
    expect(empty[0].props.hue).toBe(appStageHue('realestate'));
    expect(activeSegmentIconColor(root)).toBe(appStageHue('realestate'));
    expect(semanticButtonFills(root)).toEqual([]);
    tab(root, /Browse|Buy/i);
    expect(semanticButtonFills(root)).toEqual([]);
    unmount();
  });
});

describe('Garage: a number-only stage on the clay pool', () => {
  it('the garage tab leads with fleet value; no amber or green button', () => {
    const { root, unmount } = mount(<VehicleApp onBack={() => {}} />, garageState());
    tab(root, /Garage/);
    const stage = stages(root).find((s) => s.props.testID === 'vehicle-stage')!;
    expect(stage.props.source).toBeUndefined();
    expect(stage.props.number.label).toBe('Fleet value');
    expectIdentity(root, 'vehicle');
    tab(root, /Dealership/);
    expect(semanticButtonFills(root)).toEqual([]);
    unmount();
  });
});

describe('Luxury: a number-only stage on the champagne pool, one primary', () => {
  it('Luxury Life progress is the stage caption; no card Buy is a primary fill', () => {
    const { root, unmount } = mount(<LuxuryApp onBack={() => {}} />, createTestGameState({ stats: { ...createTestGameState().stats, money: 10_000_000 } }));
    const stage = stages(root).find((s) => s.props.testID === 'luxury-stage')!;
    expect(stage.props.number.label).toBe('Luxury Life');
    expectIdentity(root, 'luxury');
    const primaryFills = root.findAll(
      (n) => typeof n.type === 'string' && flatten(n.props.style).backgroundColor === accent.fill,
    );
    expect(primaryFills).toHaveLength(0);
    unmount();
  });
});

describe('Travel: a number-only stage on the sky pool, no blue borders', () => {
  it('destinations visited is the caption; destination tiles carry no identity border', () => {
    const { root, unmount } = mount(<TravelApp onBack={() => {}} />, createTestGameState());
    const stage = stages(root).find((s) => s.props.testID === 'travel-stage')!;
    expect(stage.props.number.label).toBe('Destinations visited');
    expectIdentity(root, 'travel');
    const blueBorders = root.findAll(
      (n) => typeof n.type === 'string' && rgbOf(flatten(n.props.style).borderColor) === rgbOf(accent.info),
    );
    expect(blueBorders).toHaveLength(0);
    unmount();
  });
});

describe('Pets: the pet stands on its plinth stage with the oak pool', () => {
  it('with a companion the hero stage holds the pet; every other tab leads with an oak stage', () => {
    const { root, unmount } = mount(<PetApp onBack={() => {}} />, petState());
    // Wave B: the Pets tab is the pet on its plinth (HeroStage, components/pets/PetStage).
    const petStage = root.findAllByType(HeroStage).find((s) => s.props.testID === 'pet-stage');
    expect(petStage).toBeTruthy();
    expect(petStage!.props.hue).toBe(appStageHue('pet'));
    expect(activeSegmentIconColor(root)).toBe(appStageHue('pet'));
    expect(semanticButtonFills(root)).toEqual([]);
    for (const name of [/Shop/, /Vet/, /Compete/]) {
      tab(root, name);
      expectIdentity(root, 'pet');
    }
    unmount();
  });
});

describe('Education: the grad cap and the diploma on the sage pool', () => {
  it('the catalog stage is the grad cap; the Earned stage is the diploma with its seal lit', () => {
    const { root, unmount } = mount(<EducationApp onBack={() => {}} />, educationState());
    const cap = stages(root).find((s) => s.props.testID === 'education-stage')!;
    expect(cap.props.source).toBe(studioNightArt.gradCap.base);
    expectIdentity(root, 'education');
    tab(root, /Earned/);
    const diploma = stages(root).find((s) => s.props.testID === 'education-stage')!;
    expect(diploma.props.source).toBe(studioNightArt.diploma.base);
    expect(diploma.props.masks).toEqual([
      expect.objectContaining({ part: 'seal', active: true, hue: accent.brand }),
    ]);
    expect(diploma.props.number.value).toBe(1);
    expectIdentity(root, 'education');
    unmount();
  });
});

describe('source: Recipe B and borrowed identity colours are gone', () => {
  const FILES = [
    'components/computer/RealEstateApp.tsx',
    'components/computer/VehicleApp.tsx',
    'components/computer/LuxuryApp.tsx',
    'components/computer/TravelApp.tsx',
    'components/mobile/PetApp.tsx',
    'components/mobile/EducationApp.tsx',
  ];
  const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

  it.each(FILES)('%s renders an AppStage and no corner disc', (file) => {
    const src = read(file);
    expect(src).toMatch(/<AppStage/);
    expect(src).toMatch(/appStageHue\('/);
    // The corner disc: an absolutely placed 150pt circle at top-right.
    expect(src).not.toMatch(/top: -scale\(48\)/);
    expect(src).not.toMatch(/heroBlob|detailBlob|passBlob/);
  });

  it.each(FILES)('%s no longer aliases a semantic token as its identity', (file) => {
    const src = read(file);
    expect(src).not.toMatch(/const (IDENTITY|EDU|GOLD) = accent\./);
    expect(src).not.toMatch(/activeColor=\{accent\./);
  });
});
