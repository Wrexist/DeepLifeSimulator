/**
 * Art reset phase 4: Home's scene sits fully above the lead card, and the
 * avatar's plinth stands in front of the lot instead of sinking into it.
 *
 * The owner's 2026-12-19 screenshot showed "What matters now" covering the
 * bottom of the scene (the card rode 24 pt up over a 16 pt gutter) and the
 * plinth clipping into the slab (its base sat on the art box's floor).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import HomeStage, { AVATAR_SIZE, AVATAR_SLOT_DROP, PLINTH_BASE, PLINTH_FACE } from '@/components/home/HomeStage';
import { CONTACT_SHADOW_SPACE } from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { GameStore } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { WithGameStore } from '../render/helpers/fakeGameStore';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/components/avatar/CharacterAvatar', () => {
  const Stub = () => null;
  return { __esModule: true, default: Stub };
});

function storeOf(state: GameState): GameStore {
  return {
    subscribe: () => () => {},
    getSnapshot: () => state,
    getSlotSnapshot: () => null,
    setGameState: () => {},
  };
}

function render(state: GameState): ReactTestRenderer {
  let r: ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(
      <WithGameStore store={storeOf(state)}>
        <HomeStage onOpenDetails={() => {}} />
      </WithGameStore>,
    );
  });
  if (!r) throw new Error('render failed');
  return r;
}

const flat = (style: unknown): Record<string, unknown> =>
  ([] as unknown[]).concat(style as never).flat(Infinity as 1).reduce<Record<string, unknown>>(
    (a, b) => (b && typeof b === 'object' ? { ...a, ...(b as object) } : a),
    {},
  );

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

describe('Home stage layout (art reset phase 4)', () => {
  it('the avatar slot stands on the gutter floor, in front of the lot, at the stage edge', () => {
    const r = render(createTestGameState({ realEstate: [], rental: undefined }));
    const avatar = r.root.findAll((n) => n.props.testID === 'home-stage-avatar')[0];
    // The slot is the avatar button's nearest ancestor with an absolute style.
    let slot = avatar.parent;
    while (slot && flat(slot.props.style).position !== 'absolute') slot = slot.parent;
    expect(slot).toBeTruthy();
    const s = flat(slot!.props.style);
    expect(AVATAR_SLOT_DROP).toBe(CONTACT_SHADOW_SPACE.hero);
    expect(s.bottom).toBe(-CONTACT_SHADOW_SPACE.hero);
    expect(s.left).toBe(0);
    // The single plinth is the style-R bake.
    expect(r.root.findAll((n) => n.props.source === studioNightArt.plinth.base).length).toBeGreaterThan(0);
    r.unmount();
  });

  it('the plinth constants match the style-R bake, so the feet land on its top face', () => {
    // Measured on plinth.webp's alpha: face centred ~45% down, rim ends 338/512.
    expect(PLINTH_FACE).toBeCloseTo(0.45, 2);
    expect(PLINTH_BASE).toBeCloseTo(338 / 512, 2);
    // The avatar's feet (its bottom) are on the face, above the rim.
    expect(AVATAR_SIZE).toBeGreaterThan(0);
    expect(PLINTH_FACE).toBeLessThan(PLINTH_BASE);
  });

  it('the lead card no longer rides up over the stage', () => {
    const card = read('components/home/HomeLeadCard.tsx');
    expect(card).not.toMatch(/LEAD_OVERLAP/);
    expect(card).not.toMatch(/marginTop:\s*-/);
    const home = read('app/(tabs)/home.tsx');
    const leadSlot = /leadSlot: \{([^}]*)\}/.exec(home)?.[1] ?? '';
    expect(leadSlot).toMatch(/marginTop: rhythm\.tight/);
    expect(leadSlot).not.toMatch(/marginTop:\s*-/);
  });
});
