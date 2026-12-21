/**
 * Stage 7 wave B, Pets (audit/S3.md §A9, §1.3, §1.4, §1.6). Presentation only:
 * adoption still goes through the unchanged `buyPet`, asserted on state.
 *
 *   - the Pets tab leads with the companion's whole painting, no plinth (a
 *     hero HeroStage with no object art on the oak pool, idle drift on), name
 *     and age as the caption
 *     in the header slot ABOVE the art box, never in the overlay over it;
 *   - three Tamagotchi meters, neutral when healthy, amber/red when low;
 *   - Feed / Play / Vet as three equal secondary buttons;
 *   - two companions: a pager of stages with labelled dots, one drifting;
 *   - no companion: EmptyStage with one primary "Adopt", no zero chips;
 *   - the shop's food rows carry no filled button; breed cards show the
 *     whole painting as a tile, no plinth, no pool, no stage box;
 *   - a big adoption opens AcquireSheet with the real cash before/after; a
 *     small one gets the inline welcome line and no sheet.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useGameStateGetter, useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState, Pet } from '@/contexts/game/types';
import { accent } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import { MODAL_HANDOFF_MS, MONEY_OUT_LARGE_SHARE } from '@/lib/config/motion';
import { PET_BREEDS, PET_FOODS } from '@/lib/pets/catalog';
import HeroStage from '@/components/stage/HeroStage';
import EmptyStage from '@/components/stage/EmptyStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import Button from '@/components/ui/Button';
import ProgressBar from '@/components/ui/ProgressBar';
import { PETS_ART } from '@/lib/content/lifeArtAssets';
import PetApp, { adoptGetsSheet } from '@/components/mobile/PetApp';
/** The purchase moment opens MODAL_HANDOFF_MS after the buy modal closes (iOS modal handoff). */
const settleHandoff = () => act(async () => { await new Promise((r) => setTimeout(r, MODAL_HANDOFF_MS + 70)); });


jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => false,
  default: () => false,
}));

const HUE = appStageHue('pet');

let getState: () => GameState;
function Seed({ state }: { state: GameState }) {
  const set = useSetGameState();
  getState = useGameStateGetter();
  useEffect(() => {
    set(() => state);
  }, [set, state]);
  return null;
}

function mount(state: GameState) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      <PetApp onBack={() => {}} />
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

const pet = (over: Partial<Pet> = {}): Pet => ({
  id: 'pet-1',
  name: 'Rex',
  type: 'dog',
  age: 104,
  hunger: 90,
  happiness: 80,
  health: 95,
  energy: 70,
  ...over,
});

const withPets = (pets: Pet[], money = 1_000) =>
  createTestGameState({ pets, stats: { ...createTestGameState().stats, money } });

const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const byTestID = (root: ReactTestInstance, id: string) => root.findAll((n) => n.props.testID === id);
const byLabel = (root: ReactTestInstance, label: string) =>
  root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function');
const tab = (root: ReactTestInstance, label: RegExp) =>
  press(
    root.findAll(
      (n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function' && label.test(String(n.props.accessibilityLabel)),
    )[0],
  );
const petStages = (root: ReactTestInstance) =>
  root.findAllByType(HeroStage).filter((s) => s.props.testID === 'pet-stage');
/** RN host components are mocked to string tags; Text is the tag 'Text'. */
const isText = (n: ReactTestInstance): boolean => (n.type as unknown) === 'Text';
const textOf = (node: ReactTestInstance): string =>
  node.findAll((n) => isText(n))
    .map((n) => n.props.children)
    .flat(Infinity)
    .filter((c) => typeof c === 'string' || typeof c === 'number')
    .join('');
const meterColor = (root: ReactTestInstance, id: string): string =>
  byTestID(root, `pet-meter-${id}-bar`)[0].findByType(ProgressBar).props.color;

function flatten(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return style.reduce((acc, s) => ({ ...acc, ...flatten(s) }), {});
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

describe('the Pets tab: the companion, no plinth', () => {
  it('shows the pet in a hero stage with no plinth, oak pool, drift on', () => {
    const { root, unmount } = mount(withPets([pet()]));
    const stages = petStages(root);
    expect(stages).toHaveLength(1);
    const stage = stages[0];
    expect(stage.props.source).toBeNull();
    expect(stage.props.size).toBe('hero');
    expect(stage.props.hue).toBe(HUE);
    expect(stage.props.idle).toBe('drift');
    // The pet's own painting, whole (contain, not a crop), decoded at its size.
    const portrait = byTestID(root, 'pet-stage-pet')[0];
    const img = portrait.findAll((n) => n.props.source === PETS_ART.dog)[0];
    expect(img).toBeTruthy();
    expect(img.props.resizeMethod).toBe('resize');
    expect(img.props.resizeMode).toBe('contain');
    unmount();
  });

  it('the name and age are the caption ABOVE the art, never over it', () => {
    const { root, unmount } = mount(withPets([pet()]));
    const stage = petStages(root)[0];
    // In the header slot (in flow above the art box)...
    const caption = stage.findAll((n) => n.props.testID === 'pet-stage-caption' && typeof n.type === 'string')[0];
    expect(caption).toBeTruthy();
    expect(textOf(caption)).toContain('Rex');
    expect(textOf(caption)).toMatch(/Dog · .* · 2y old/);
    // ...and the overlay over the art holds the portrait and no text at all.
    const slot = byTestID(root, 'pet-stage-pet')[0].parent!;
    expect(slot.findAll((n) => isText(n))).toHaveLength(0);
    expect(slot.findAll((n) => n.props.testID === 'pet-stage-caption')).toHaveLength(0);
    unmount();
  });

  it('Feed / Play / Vet are three equal secondary buttons on the existing handlers', () => {
    const { root, unmount } = mount(withPets([pet()]));
    const pad = byTestID(root, 'pet-care-pad')[0];
    const buttons = pad.findAllByType(Button);
    expect(buttons.map((b) => b.props.label)).toEqual(['Feed', 'Play', 'Vet']);
    for (const b of buttons) {
      expect(b.props.emphasis).toBe('secondary');
      expect(flatten(b.props.style).flex).toBe(1);
    }
    // Vet still goes to the clinic.
    press(buttons[2]);
    expect(byTestID(root, 'pet-stage-health').length).toBeGreaterThan(0);
    unmount();
  });

  it('Play still plays (the existing action, on state)', () => {
    const { root, unmount } = mount(withPets([pet({ happiness: 50 })]));
    const play = byTestID(root, 'pet-care-pad')[0].findAllByType(Button)[1];
    press(play);
    expect(getState().pets![0].happiness).toBeGreaterThan(50);
    unmount();
  });
});

describe('the Tamagotchi meters', () => {
  it('a healthy pet: three neutral bars with their words and values', () => {
    const { root, unmount } = mount(withPets([pet({ hunger: 90, happiness: 80, health: 95 })]));
    const meters = byTestID(root, 'pet-meters')[0];
    const text = textOf(meters);
    expect(text).toContain('Fullness');
    expect(text).toContain('Happiness');
    expect(text).toContain('Health');
    expect(text).toContain('90');
    expect(text).toContain('95');
    const colors = ['fullness', 'happiness', 'health'].map((id) => meterColor(root, id));
    for (const c of colors) {
      expect([accent.warning, accent.danger, accent.success, accent.info]).not.toContain(c);
    }
    expect(new Set(colors).size).toBe(1);
    unmount();
  });

  it('a low vital turns amber, a critical one red, and says so in words', () => {
    const { root, unmount } = mount(withPets([pet({ hunger: 35, happiness: 80, health: 12 })]));
    expect(meterColor(root, 'fullness')).toBe(accent.warning);
    expect(meterColor(root, 'health')).toBe(accent.danger);
    expect([accent.warning, accent.danger]).not.toContain(meterColor(root, 'happiness'));
    const text = textOf(byTestID(root, 'pet-meters')[0]);
    expect(text).toContain('Low');
    expect(text).toContain('Critical');
    unmount();
  });
});

describe('two companions: a pager of stages', () => {
  it('one stage per pet, one drifting, dots as labelled tabs', () => {
    const two = [pet(), pet({ id: 'pet-2', name: 'Mia', type: 'cat', hunger: 30 })];
    const { root, unmount } = mount(withPets(two));
    expect(byTestID(root, 'pet-pager').length).toBeGreaterThan(0);
    const stages = petStages(root);
    expect(stages).toHaveLength(2);
    expect(stages.filter((s) => s.props.idle === 'drift')).toHaveLength(1);
    for (const s of stages) expect(s.props.hue).toBe(HUE);

    const dot = (i: number) => byTestID(root, `pet-pager-dot-${i}`).find((n) => typeof n.props.onPress === 'function')!;
    expect(dot(0).props.accessibilityRole).toBe('tab');
    expect(dot(0).props.accessibilityLabel).toBe('Rex, 1 of 2');
    expect(dot(1).props.accessibilityLabel).toBe('Mia, 2 of 2');
    expect(dot(0).props.accessibilityState).toMatchObject({ selected: true });

    // Selecting the second pet moves the meters and the drift to it.
    press(dot(1));
    expect(dot(1).props.accessibilityState).toMatchObject({ selected: true });
    expect(meterColor(root, 'fullness')).toBe(accent.warning);
    const drifting = petStages(root).findIndex((s) => s.props.idle === 'drift');
    expect(drifting).toBe(1);
    unmount();
  });

  it('a single pet has no pager', () => {
    const { root, unmount } = mount(withPets([pet()]));
    expect(byTestID(root, 'pet-pager')).toHaveLength(0);
    unmount();
  });
});

describe('no companion: the empty stage', () => {
  it('EmptyStage with one primary Adopt to the shop; no zero chips, no zero bonus card', () => {
    const { root, unmount } = mount(withPets([]));
    const empty = root.findAllByType(EmptyStage);
    expect(empty).toHaveLength(1);
    expect(empty[0].props.line).toBe('Your companion will live here');
    expect(empty[0].props.action.label).toBe('Adopt');
    expect(empty[0].props.hue).toBe(HUE);
    const all = JSON.stringify(root.findAll((n) => isText(n)).map((n) => n.props.children));
    expect(all).not.toContain('0 companions');
    expect(all).not.toContain('Companion bonus');
    expect(all).not.toContain('0 vaccinated');
    expect(byTestID(root, 'pet-bond-card')).toHaveLength(0);
    // The primary goes to the shop.
    const adopt = empty[0].findAllByType(Button)[0];
    expect(adopt.props.emphasis).toBe('primary');
    press(adopt);
    expect(byTestID(root, 'pet-stage-companions').length).toBeGreaterThan(0);
    unmount();
  });
});

describe('the shop', () => {
  it('food is a flat list: one row per food, no filled button, no olive fill', () => {
    const { root, unmount } = mount(withPets([pet()], 10_000));
    tab(root, /Shop/);
    for (const f of PET_FOODS) {
      const row = byTestID(root, `pet-food-row-${f.id}`).find((n) => typeof n.type === 'string')!;
      expect(row).toBeTruthy();
      const buttons = row.findAllByType(Button);
      expect(buttons.map((b) => b.props.label)).toEqual(['Buy']);
      for (const b of buttons) expect(['primary', 'secondary']).not.toContain(b.props.emphasis);
      const fills = row
        .findAll((n) => typeof n.type === 'string')
        .map((n) => flatten(n.props.style).backgroundColor)
        .filter((c) => c && c !== 'transparent');
      expect(fills).toEqual([]);
      expect(textOf(row)).toContain(f.name);
    }
    unmount();
  });

  it('Buy on a food row still buys it (the existing action)', () => {
    const { root, unmount } = mount(withPets([pet()], 10_000));
    tab(root, /Shop/);
    press(byLabel(root, `Buy ${PET_FOODS[0].name}`)[0]);
    expect(getState().petFood?.[PET_FOODS[0].id]).toBe(1);
    expect(getState().stats.money).toBe(10_000 - PET_FOODS[0].price);
    unmount();
  });

  it('breed cards show the whole painting as a tile: no plinth, no pool, no stage box', () => {
    const { root, unmount } = mount(withPets([], 10_000));
    tab(root, /Shop/);
    // No stage box (and so no pool and no plinth) on any card.
    expect(root.findAllByType(HeroStage).filter((n) => /^pet-breed-stage-/.test(n.props.testID ?? ''))).toHaveLength(0);
    for (const b of PET_BREEDS) {
      const s = byTestID(root, `pet-breed-stage-${b.id}`).find((n) => typeof n.type === 'string')!;
      expect(s).toBeTruthy();
      // Exactly one image: the breed's painting, whole.
      const imgs = s.findAll((n) => String(n.type) === 'Image');
      expect(imgs).toHaveLength(1);
      expect(imgs[0].props.source).toBe(PETS_ART[b.id]);
      expect(imgs[0].props.resizeMode).toBe('contain');
      const card = byTestID(root, `pet-breed-${b.id}`).find((n) => typeof n.type === 'string')!;
      const adopt = card.findAllByType(Button);
      expect(adopt).toHaveLength(1);
      expect(adopt[0].props.emphasis).toBe('secondary');
    }
    unmount();
  });
});

describe('the adopt moment', () => {
  it('the threshold is MONEY_OUT_LARGE_SHARE of cash before the buy', () => {
    expect(adoptGetsSheet(100 * MONEY_OUT_LARGE_SHARE, 100)).toBe(true);
    expect(adoptGetsSheet(100 * MONEY_OUT_LARGE_SHARE - 0.01, 100)).toBe(false);
  });

  const adopt = (root: ReactTestInstance, breedName: string) => {
    tab(root, /Shop/);
    press(byLabel(root, `Adopt ${breedName}`)[0]);
    // The name prompt, unchanged: its own Adopt confirms.
    press(byLabel(root, 'Adopt').find((n) => typeof n.type === 'string') ?? byLabel(root, 'Adopt')[0]);
  };

  it('a big adoption opens AcquireSheet with the pet and the real cash before/after', async () => {
    const dog = PET_BREEDS.find((b) => b.id === 'dog')!;
    const cash = dog.price + 5_000;
    const { root, unmount } = mount(withPets([], cash));
    adopt(root, dog.name);
    expect(getState().pets).toHaveLength(1);
    expect(getState().stats.money).toBe(cash - dog.price);
    await settleHandoff();
    const sheet = root.findAllByType(AcquireSheet)[0];
    expect(sheet).toBeTruthy();
    expect(sheet.props.visible).toBe(true);
    expect(sheet.props.title).toBe('Welcome home');
    expect(sheet.props.asset).toBe(PETS_ART.dog);
    expect(sheet.props.hue).toBe(HUE);
    expect(sheet.props.cash).toEqual({ before: cash, after: cash - dog.price });
    expect(byTestID(root, 'pet-welcome-line')).toHaveLength(0);
    unmount();
  });

  it('a small adoption: no sheet, the quiet inline welcome under the stage', () => {
    const mouse = PET_BREEDS.find((b) => b.id === 'hamster_mouse')!;
    const cash = 1_000_000;
    const { root, unmount } = mount(withPets([], cash));
    adopt(root, mouse.name);
    expect(getState().pets).toHaveLength(1);
    expect(getState().stats.money).toBe(cash - mouse.price);
    expect(root.findAllByType(AcquireSheet)).toHaveLength(0);
    const line = byTestID(root, 'pet-welcome-line').find((n) => typeof n.type === 'string')!;
    expect(textOf(line)).toBe(`Welcome ${mouse.name}.`);
    unmount();
  });

  it('a refused adoption opens nothing and adds no pet', () => {
    const dog = PET_BREEDS.find((b) => b.id === 'dog')!;
    const { root, unmount } = mount(withPets([], dog.price - 1));
    adopt(root, dog.name);
    expect(getState().pets ?? []).toHaveLength(0);
    expect(root.findAllByType(AcquireSheet)).toHaveLength(0);
    unmount();
  });
});
