/**
 * The death screen as a place (immersive Stage 8, S2 M1 + M2).
 *
 *   - the life's home at night: its lights go out one by one (laptop, lamp,
 *     window), the candle stays lit, and ONE `death` cue fires with the last;
 *   - a death with no home gets the stone memorial;
 *   - the one primary continues the story: "Continue as {heir}" once an heir
 *     is chosen, "Start a new life" otherwise;
 *   - every way to keep the life is still there with its price unchanged, and
 *     each row still reaches the handler it always called.
 */
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup from '@/components/DeathPopup';
import DeathHero, { LIGHTS_OUT_ORDER, lightsToTurnOff } from '@/components/death/DeathHero';
import HeroStage from '@/components/stage/HeroStage';
import Button from '@/components/ui/Button';
import { momentTimeline } from '@/components/stage/MomentSheet';
import { REVIVE_GEM_COST } from '@/lib/config/gameConstants';
import { getRewindCost } from '@/lib/timeMachine/checkpointSystem';
import { getProductConfig, IAP_PRODUCTS } from '@/utils/iapConfig';
import { cue } from '@/utils/cue';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import * as alerts from '@/utils/gameAlert';
import { saveQueue } from '@/utils/saveQueue';
import { iapService } from '@/services/IAPService';
import type { ChildInfo, GameState } from '@/contexts/game/types';

jest.mock('@/utils/cue', () => {
  const actual = jest.requireActual('@/utils/cue');
  return { ...actual, cue: jest.fn(() => ({ duration: 0, easing: undefined })) };
});
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: jest.fn(() => false),
  default: jest.fn(() => false),
}));

type Node = TestRenderer.ReactTestInstance;
const cueMock = cue as jest.Mock;
const reducedMock = useReducedMotion as jest.Mock;

function activeParts(root: Node): Record<string, boolean> {
  const stage = root.findByType(HeroStage);
  return Object.fromEntries((stage.props.masks as { part: string; active: boolean }[]).map((m) => [m.part, m.active]));
}

function deathCues(): number {
  return cueMock.mock.calls.filter((c) => c[0] === 'death').length;
}

describe('DeathHero - the lights go out', () => {
  beforeEach(() => {
    cueMock.mockClear();
    reducedMock.mockReturnValue(false);
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('turns the laptop, then the lamp, then the window off, keeps the candle, and cues once with the last', () => {
    const t = momentTimeline('solemn');
    const every = t.offEvery ?? 0;
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(
        <DeathHero scene="room" lit={{ window: true, screen: true, lamp: true }} mood="great" />,
      );
    });
    const root = tree!.root;
    expect(activeParts(root)).toEqual({ screen: true, lamp: true, window: true, candle: true });
    expect(deathCues()).toBe(0);

    act(() => {
      jest.advanceTimersByTime(t.landAt);
    });
    expect(activeParts(root)).toEqual({ screen: false, lamp: true, window: true, candle: true });
    expect(deathCues()).toBe(0);

    act(() => {
      jest.advanceTimersByTime(every);
    });
    expect(activeParts(root)).toEqual({ screen: false, lamp: false, window: true, candle: true });
    expect(deathCues()).toBe(0);

    act(() => {
      jest.advanceTimersByTime(every);
    });
    expect(activeParts(root)).toEqual({ screen: false, lamp: false, window: false, candle: true });
    expect(deathCues()).toBe(1);

    // No loop: nothing else happens, and the cue never fires again.
    act(() => {
      jest.advanceTimersByTime(every * 10);
    });
    expect(deathCues()).toBe(1);
    expect(LIGHTS_OUT_ORDER).toEqual(['screen', 'lamp', 'window']);
    act(() => tree!.unmount());
  });

  it('only lights that were on go out; the home candle stands in for the lamp and stays lit', () => {
    expect(lightsToTurnOff('room', { window: true, screen: false, lamp: true }).map((l) => l.part)).toEqual([
      'lamp',
      'window',
    ]);
    expect(lightsToTurnOff('home', { window: true, screen: true, lamp: true }).map((l) => l.part)).toEqual(['window']);
    expect(lightsToTurnOff('memorial', { window: true })).toEqual([]);
  });

  it('a scene with nothing lit still cues once, at the land', () => {
    const t = momentTimeline('solemn');
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<DeathHero scene="memorial" />);
    });
    expect(activeParts(tree!.root)).toEqual({ candle: true });
    act(() => {
      jest.advanceTimersByTime(t.landAt);
    });
    expect(deathCues()).toBe(1);
    act(() => tree!.unmount());
  });

  it('Reduce Motion: the end state at once, and the haptic cue still fires', () => {
    reducedMock.mockReturnValue(true);
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<DeathHero scene="room" lit={{ window: true, screen: true, lamp: true }} />);
    });
    expect(activeParts(tree!.root)).toEqual({ screen: false, lamp: false, window: false, candle: true });
    expect(deathCues()).toBe(1);
    act(() => tree!.unmount());
  });
});

// ---------------------------------------------------------------------------

const heir: ChildInfo = {
  id: 'heir-ada',
  name: 'Ada',
  type: 'child',
  relationshipScore: 70,
  personality: 'Calm',
  gender: 'female',
  age: 24,
};

let latest: GameState | null = null;
function SeedDeath({ patch }: { patch?: (prev: GameState) => Partial<GameState> }) {
  const { setGameState, gameState } = useGame();
  latest = gameState;
  useEffect(() => {
    setGameState((prev) => ({
      ...prev,
      showDeathPopup: true,
      deathReason: 'health',
      stats: { ...prev.stats, health: 0 },
      ...(patch ? patch(prev) : {}),
    }));
  }, [setGameState, patch]);
  return null;
}

function mount(patch?: (prev: GameState) => Partial<GameState>) {
  const r = renderWithProviders(
    <>
      <SeedDeath patch={patch} />
      <DeathPopup />
    </>,
  );
  act(() => {});
  return r;
}

function byTestID(root: Node, id: string): Node {
  return root.find((n: Node) => n.props.testID === id && typeof n.props.onPress === 'function');
}

function textIn(node: Node): string {
  return node
    .findAllByType(Text)
    .map((t: Node) => [t.props.children].flat().join(''))
    .join(' | ');
}

/** DeathHero is memoised, so find it by its testID and props. */
function stageOf(root: Node): Node {
  return root.find((n: Node) => n.props.testID === 'death-stage' && 'scene' in n.props);
}

describe('DeathPopup - the stage', () => {
  beforeEach(() => reducedMock.mockReturnValue(false));

  it('a death with no home shows the stone memorial', () => {
    const { renderer, unmount } = mount((prev) => ({ rental: undefined, realEstate: (prev.realEstate ?? []).map((p) => ({ ...p, owned: false })) }));
    expect(stageOf(renderer.root).props.scene).toBe('memorial');
    unmount();
  });

  it('a death in a rented room shows that room, with its lights', () => {
    const { renderer, unmount } = mount((prev) => ({ rental: { tierId: 'shared-room', startedWeek: prev.weeksLived ?? 0 } }));
    const hero = stageOf(renderer.root);
    expect(hero.props.scene).toBe('roomShared') // Stage B: the shared room has its own scene;
    expect(hero.props.lit).toEqual(expect.objectContaining({ window: expect.any(Boolean) }));
    unmount();
  });
});

describe('DeathPopup - the primary continues the story', () => {
  it('reads "Start a new life" with no heir chosen, then "Continue as Ada" once she is', async () => {
    const { renderer, unmount } = mount((prev) => ({ family: { ...prev.family, children: [heir] } }));
    const primary = () => byTestID(renderer.root, 'death-primary');
    expect(primary().props.label).toBe('Start a new life');

    const picker = renderer.root.find((n: Node) => n.props.testID === 'death-heir-picker' && typeof n.props.onSelect === 'function');
    expect(picker.props.candidates.map((c: { id: string }) => c.id)).toEqual(['heir-ada']);
    act(() => {
      picker.props.onSelect('heir-ada');
    });
    expect(primary().props.label).toBe('Continue as Ada');
    // The fresh start is still one tap away, as a plain button.
    expect(byTestID(renderer.root, 'death-new-life').props.emphasis).toBe('plain');

    // It calls the existing continue-legacy handler: the heir becomes the life.
    // The save it then writes is the save pipeline's business, not this test's.
    const save = jest.spyOn(saveQueue, 'forceSave').mockResolvedValue(undefined);
    const before = latest!.generationNumber || 1;
    await act(async () => {
      primary().props.onPress();
      // The post-transition save runs one macrotask later.
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(latest!.showDeathPopup).toBe(false);
    expect(save).toHaveBeenCalled();
    save.mockRestore();
    expect(latest!.generationNumber).toBe(before + 1);
    unmount();
  });

  it('there is exactly one primary button', () => {
    const { renderer, unmount } = mount();
    const primaries = renderer.root.findAllByType(Button).filter((b: Node) => (b.props.emphasis ?? 'primary') === 'primary');
    expect(primaries).toHaveLength(1);
    unmount();
  });
});

describe('DeathPopup - keep this life: prices unchanged, handlers still called', () => {
  afterEach(() => jest.restoreAllMocks());

  it('the gem revive shows REVIVE_GEM_COST and revives', () => {
    const { renderer, unmount } = mount((prev) => ({ stats: { ...prev.stats, health: 0, gems: REVIVE_GEM_COST } }));
    const row = byTestID(renderer.root, 'death-keep-gems');
    expect(textIn(row)).toContain(REVIVE_GEM_COST.toLocaleString('en-US'));
    act(() => {
      row.props.onPress();
    });
    expect(latest!.showDeathPopup).toBe(false);
    expect(latest!.stats.gems).toBe(0);
    unmount();
  });

  it('a banked Revival Pack is offered free and spends the pack', () => {
    const { renderer, unmount } = mount(() => ({ revivalPack: true }));
    const row = byTestID(renderer.root, 'death-keep-pack');
    expect(textIn(row)).toContain('Free');
    // The cash row hides while a charge is banked (a second buy would grant nothing).
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'death-keep-cash')).toHaveLength(0);
    act(() => {
      row.props.onPress();
    });
    expect(latest!.showDeathPopup).toBe(false);
    expect(latest!.revivalPack).toBe(false);
    unmount();
  });

  it('the cash revive shows the store price and bridges to the store', () => {
    // OSM-3: the price on the row is the store's localized price, never the
    // config USD figure.
    jest
      .spyOn(iapService, 'getProducts')
      .mockReturnValue([{ productId: IAP_PRODUCTS.REVIVAL_PACK, displayPrice: '2,99 €' }] as never);
    const { renderer, unmount } = mount();
    const row = byTestID(renderer.root, 'death-keep-cash');
    expect(textIn(row)).toContain('2,99 €');
    expect(textIn(row)).not.toContain('$');
    const modal = () => renderer.root.find((n: Node) => n.props.onDismiss !== undefined && n.props.presentationStyle === 'overFullScreen');
    expect(modal().props.visible).toBe(true);
    act(() => {
      row.props.onPress();
    });
    // Stacked-modal safety: the death Modal steps aside before the store opens.
    expect(modal().props.visible).toBe(false);
    unmount();
  });

  it('OSM-3: with no store price (catalog not loaded) there is no cash row and no dollar figure', () => {
    jest.spyOn(iapService, 'getProducts').mockReturnValue([] as never);
    const { renderer, unmount } = mount();
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'death-keep-cash')).toHaveLength(0);
    const configPrice = String(getProductConfig(IAP_PRODUCTS.REVIVAL_PACK)?.price);
    expect(JSON.stringify(renderer.toJSON())).not.toContain(configPrice);
    unmount();
  });

  it('SAV-2: a checkpoint from the week of death is not offered as a rewind', () => {
    const { renderer, unmount } = mount((prev) => ({
      weeksLived: 2548,
      stats: { ...prev.stats, health: 0, gems: 100_000 },
      checkpoints: [
        { id: 'cp-earlier', label: 'Age 66', age: 66, weeksLived: 2496, createdAt: 0, snapshot: '{}' } as never,
        { id: 'cp-death', label: 'Age 67', age: 67, weeksLived: 2548, createdAt: 0, snapshot: '{}' } as never,
      ],
    }));
    const ids = renderer.root
      .findAll((n: Node) => typeof n.props.testID === 'string' && n.props.testID.startsWith('death-keep-rewind-'))
      .map((n: Node) => n.props.testID);
    expect(ids).toContain('death-keep-rewind-cp-earlier');
    expect(ids).not.toContain('death-keep-rewind-cp-death');
    unmount();
  });

  it('a rewind row shows the rewind cost and asks before spending', () => {
    const spy = jest.spyOn(alerts, 'gameAlert').mockImplementation(() => undefined);
    const { renderer, unmount } = mount((prev) => ({
      // Died after the checkpoint (a checkpoint from the death week or later is
      // not offered, SAV-2).
      weeksLived: 700,
      stats: { ...prev.stats, health: 0, gems: 100_000 },
      checkpoints: [{ id: 'cp-1', label: 'Age 30', age: 30, weeksLived: 600, createdAt: 0, snapshot: '{}' } as never],
    }));
    const row = byTestID(renderer.root, 'death-keep-rewind-cp-1');
    expect(textIn(row)).toContain(getRewindCost(0, false, false).toLocaleString('en-US'));
    act(() => {
      row.props.onPress();
    });
    expect(spy).toHaveBeenCalledWith('Rewind time', expect.stringContaining('gems to rewind'), expect.any(Array));
    unmount();
  });

  it('the store row opens the gem shop the same way', () => {
    const { renderer, unmount } = mount();
    const row = byTestID(renderer.root, 'death-keep-store');
    act(() => {
      row.props.onPress();
    });
    const modal = renderer.root.find((n: Node) => n.props.onDismiss !== undefined && n.props.presentationStyle === 'overFullScreen');
    expect(modal.props.visible).toBe(false);
    unmount();
  });
});
