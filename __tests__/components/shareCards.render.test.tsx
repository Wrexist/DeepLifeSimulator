/**
 * The share card (immersive Stage 8, S2 M4): one template, two states.
 *
 *   ObituaryShareCard  memorial: the avatar at final age on the plinth before
 *                      the home at night, candle lit; the stone with no home.
 *   ShareLifeCard      living: the same frame with the household lights on.
 *
 * The export contract DeathPopup relies on (360x450 at 1080, a forwarded ref
 * on a non-collapsable view) is pinned here too, and the 1.5 MB icon.png the
 * old footer decoded must not come back.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import ObituaryShareCard, { CARD_EXPORT_WIDTH, CARD_HEIGHT, CARD_WIDTH, obituaryRows, selectMemorial } from '@/components/ObituaryShareCard';
import { resolveHomeScene } from '@/lib/home/homeScene';
import ShareLifeCard, { livingCardView } from '@/components/ShareLifeCard';
import { obituaryFactRow, memorialLifeline, NIGHT_SCENE_OPACITY } from '@/components/share/ShareCardFrame';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import Button from '@/components/ui/Button';
import GlowMask, { type GlowMaskPart } from '@/components/stage/GlowMask';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { ObituaryCard } from '@/lib/legacy/obituaryGenerator';
import type { GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { WithGameStore } from '../render/helpers/fakeGameStore';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/components/avatar/CharacterAvatar', () => {
  const Stub = () => null;
  return { __esModule: true, default: Stub };
});

const REPO = path.join(__dirname, '..', '..');

function storeOf(state: GameState): GameStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
}

const CARD: ObituaryCard = {
  name: 'Maya Lind',
  age: 60,
  verdict: 'Millionaire',
  facts: ['Surgeon', 'married to Sam', '2 children'],
  netWorth: '$1,250,000',
  cause: 'natural causes',
  generation: 1,
};

function render(element: React.ReactElement): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(element);
  });
  return r as ReactTestRenderer;
}

const images = (root: ReactTestInstance) => root.findAll((n) => String(n.type) === 'Image' && n.props.source !== undefined);
const sources = (root: ReactTestInstance) => images(root).map((n) => n.props.source);
const texts = (root: ReactTestInstance) =>
  root.findAll((n) => String(n.type) === 'Text').map((n) => [n.props.children].flat().join(''));
/** The scene's GlowMask parts that are lit (GlowMask mounts each part at its final state). */
const onParts = (root: ReactTestInstance) =>
  (root.findByType(GlowMask).props.parts as GlowMaskPart[]).filter((p) => p.active).map((p) => p.part);
/** Every part the scene draws, lit or not. */
const litParts = (root: ReactTestInstance) =>
  (root.findByType(GlowMask).props.parts as GlowMaskPart[]).map((p) => p.part);

const renting = (tierId: string, overrides: Parameters<typeof createTestGameState>[0] = {}) =>
  createTestGameState({ realEstate: [], rental: { tierId, startedWeek: 104 }, ...overrides });

describe('ObituaryShareCard (memorial state)', () => {
  it('keeps the export size DeathPopup captures', () => {
    expect(CARD_WIDTH).toBe(360);
    expect(CARD_HEIGHT).toBe(450);
    expect(CARD_EXPORT_WIDTH).toBe(1080);
    const r = render(<ObituaryShareCard card={CARD} />);
    const card = r.root.find((n) => String(n.type) === 'View' && n.props.testID === 'obituary-share-card');
    const style = Object.assign({}, ...[card.props.style].flat());
    expect(style.width).toBe(360);
    expect(style.height).toBe(450);
    expect(card.props.collapsable).toBe(false);
  });

  it('forwards its ref to the captured view', () => {
    const ref = React.createRef<unknown>();
    const node = { captured: true };
    act(() => {
      TestRenderer.create(<ObituaryShareCard ref={ref as React.Ref<never>} card={CARD} />, {
        createNodeMock: (el) => ((el.props as { testID?: string }).testID === 'obituary-share-card' ? node : {}),
      });
    });
    expect(ref.current).toBe(node);
  });

  it('stands the avatar at final age before the home at night, candle lit, window dark', () => {
    const state = renting('rented-studio', { date: { age: 60, year: 2058 } });
    const r = render(
      <WithGameStore store={storeOf(state)}>
        <ObituaryShareCard card={CARD} />
      </WithGameStore>,
    );
    const avatar = r.root.findByType(CharacterAvatar);
    expect(avatar.props.age).toBe(60);
    expect(r.root.findByProps({ testID: 'share-card-avatar' })).toBeTruthy();
    expect(sources(r.root)).toContain(studioNightArt.room.base);
    expect(sources(r.root)).toContain(studioNightArt.plinth.base);
    expect(litParts(r.root)).toEqual(['candle']);
    expect(onParts(r.root)).toEqual(['candle']);
    // Night is the bake dimmed, not a drawn overlay.
    const scene = r.root.findByProps({ testID: 'share-card-scene' });
    const sceneStyle = Object.assign({}, ...[scene.props.style].flat(3).filter(Boolean));
    expect(sceneStyle.opacity).toBe(NIGHT_SCENE_OPACITY);
    expect(texts(r.root)).toContain('1998 - 2058');
  });

  it('shows the memorial stone, candle lit, when the life had no home', () => {
    const state = createTestGameState({ realEstate: [], rental: undefined, date: { age: 60, year: 2058 } });
    const r = render(
      <WithGameStore store={storeOf(state)}>
        <ObituaryShareCard card={CARD} />
      </WithGameStore>,
    );
    expect(sources(r.root)).toContain(studioNightArt.memorial.base);
    expect(onParts(r.root)).toEqual(['candle']);
    expect(r.root.findAllByType(CharacterAvatar)).toHaveLength(1);
  });

  it('falls back to the memorial stone when the home scene cannot resolve (as DeathPopup does)', () => {
    const state = createTestGameState({ date: { age: 60, year: 2058 } });
    // A malformed save: reading the tenancy throws inside resolveHomeScene.
    Object.defineProperty(state, 'rental', {
      get() {
        throw new Error('corrupt rental');
      },
    });
    expect(() => resolveHomeScene(state)).toThrow('corrupt rental');
    expect(selectMemorial(state).sceneId).toBeNull();
    const r = render(
      <WithGameStore store={storeOf(state)}>
        <ObituaryShareCard card={CARD} />
      </WithGameStore>,
    );
    expect(sources(r.root)).toContain(studioNightArt.memorial.base);
    expect(onParts(r.root)).toEqual(['candle']);
    expect(r.root.findAllByType(CharacterAvatar)).toHaveLength(1);
  });

  it('still renders with no game store: the stone and the words, no figure, age instead of years', () => {
    const r = render(<ObituaryShareCard card={CARD} />);
    expect(sources(r.root)).toContain(studioNightArt.memorial.base);
    expect(r.root.findAllByType(CharacterAvatar)).toHaveLength(0);
    const all = texts(r.root);
    expect(all).toContain('Maya Lind');
    expect(all).toContain('Died at 60');
    expect(all).toContain('$1,250,000');
    expect(all).toContain('Net worth');
    expect(all).toContain('Cause of death');
    expect(all).toContain('Natural causes');
  });

  it('is plain: no caps label, no emoji, no exclamation', () => {
    const r = render(<ObituaryShareCard card={CARD} />);
    const all = texts(r.root).join(' | ');
    expect(all).not.toMatch(/REST IN PEACE|NET WORTH/);
    expect(all).not.toMatch(/!/);
    expect(all).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('turns the free-text facts into label / value rows, cause last', () => {
    expect(obituaryFactRow('married to Sam')).toEqual({ icon: 'family', label: 'Married to', value: 'Sam' });
    expect(obituaryFactRow('2 children')).toEqual({ icon: 'children', label: 'Children', value: '2' });
    expect(obituaryFactRow('Medical School graduate')).toMatchObject({ label: 'Studied', value: 'Medical School' });
    expect(obituaryFactRow('owned 3 properties')).toMatchObject({ label: 'Properties', value: '3' });
    expect(obituaryFactRow('founded 1 company')).toMatchObject({ label: 'Companies', value: '1' });
    expect(obituaryFactRow('2x prestige')).toMatchObject({ label: 'Prestige', value: '2' });
    expect(obituaryFactRow('Surgeon')).toEqual({ icon: 'career', label: 'Career', value: 'Surgeon' });
    const rows = obituaryRows(CARD);
    expect(rows).toHaveLength(3);
    expect(rows[2]).toMatchObject({ label: 'Cause of death', value: 'Natural causes' });
  });

  it('derives the lifeline only from a believable calendar year', () => {
    expect(memorialLifeline(60, 2058, 60)).toBe('1998 - 2058');
    expect(memorialLifeline(20, undefined, 20)).toBe('Died at 20');
    expect(memorialLifeline(20, 0, 20)).toBe('Died at 20');
  });
});

describe('ShareLifeCard (living state)', () => {
  it('lights the home: window and lamp on, the avatar at current age', () => {
    const state = renting('rented-studio', { date: { age: 27, year: 2025 } });
    const r = render(<ShareLifeCard gameState={state} onClose={() => {}} />);
    expect(sources(r.root)).toContain(studioNightArt.room.base);
    expect(onParts(r.root).sort()).toEqual(['lamp', 'window']);
    expect(r.root.findByType(CharacterAvatar).props.age).toBe(27);
    const scene = r.root.findByProps({ testID: 'share-card-scene' });
    const sceneStyle = Object.assign({}, ...[scene.props.style].flat(3).filter(Boolean));
    expect(sceneStyle.opacity).toBeUndefined();
  });

  it('a home with a candle lights the candle for its lamp; no home falls back to the starter room', () => {
    const flat = render(<ShareLifeCard gameState={renting('rented-apartment')} />);
    expect(sources(flat.root)).toContain(studioNightArt.home.base);
    expect(onParts(flat.root).sort()).toEqual(['candle', 'window']);
    const street = createTestGameState({ realEstate: [], rental: undefined });
    expect(livingCardView(street).sceneId).toBeNull();
    const r = render(<ShareLifeCard gameState={street} />);
    expect(sources(r.root)).toContain(studioNightArt.room.base);
  });

  it('shares through the shared primary Button, not the old indigo touchable', () => {
    const r = render(<ShareLifeCard gameState={renting('rented-studio')} onClose={() => {}} />);
    const buttons = r.root.findAllByType(Button);
    expect(buttons.map((b) => b.props.label)).toEqual(['Share']);
    expect(buttons[0].props.emphasis ?? 'primary').toBe('primary');
    expect(r.root.findAll((n) => String(n.type) === 'TouchableOpacity')).toHaveLength(0);
  });

  it('shows three facts and the plain lifeline', () => {
    const view = livingCardView(renting('rented-studio', { date: { age: 27, year: 2025 } }));
    expect(view.facts).toHaveLength(3);
    expect(view.facts.map((f) => f.label)).toEqual(['Career', 'Pay', 'Family']);
    expect(view.lifeline).toBe('Age 27 · born 1998');
  });
});

describe('share card sources', () => {
  const FILES = ['components/ObituaryShareCard.tsx', 'components/ShareLifeCard.tsx', 'components/share/ShareCardFrame.tsx'];

  it.each(FILES)('%s does not decode the 1.5 MB icon.png', (file) => {
    expect(fs.readFileSync(path.join(REPO, file), 'utf8')).not.toMatch(/icon\.png/);
  });

  it.each(FILES)('%s has no private palette, glow blob, gradient or caps label', (file) => {
    const src = fs.readFileSync(path.join(REPO, file), 'utf8');
    expect(src).not.toMatch(/'#[0-9A-Fa-f]{3,8}'/);
    expect(src).not.toMatch(/rgba?\(/);
    expect(src).not.toMatch(/Gradient/);
    expect(src).not.toMatch(/glowTop|glowBottom/);
    expect(src).not.toMatch(/textTransform:\s*'uppercase'/);
  });
});
