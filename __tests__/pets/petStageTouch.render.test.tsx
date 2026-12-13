/**
 * IM1-10 and IM2 W7: the pet on its stage.
 *
 *   - a tap on the pet is a 6 pt hop (native driver) and a `select` cue, with
 *     no stat change; Reduce Motion keeps the cue and drops the hop;
 *   - a care reaction (Feed / Play / Vet) plays once per nonce, including on
 *     mount, and is handed back so it never replays;
 *   - a pet in trouble is dimmed (`mood="low"`), so the happy painting never
 *     shows at full light under a critical banner.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import PetStage, { PET_HOP, PET_SETTLE_SCALE } from '@/components/pets/PetStage';
import { petMood } from '@/components/mobile/PetApp';
import { cue } from '@/utils/cue';
import type { Pet } from '@/contexts/game/types';

jest.mock('@/utils/cue', () => ({ cue: jest.fn(() => ({})) }));
let mockReduce = false;
jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => mockReduce,
  default: () => mockReduce,
}));
jest.mock('@/components/stage/HeroStage', () => {
  const R = jest.requireActual('react');
  return {
    __esModule: true,
    STAGE_HEIGHT: { hero: 220, card: 120, thumb: 56 },
    default: ({ children, header }: { children?: React.ReactNode; header?: React.ReactNode }) =>
      R.createElement('HeroStage', null, header, children),
  };
});

const cueMock = cue as jest.Mock;
const timing = Animated.timing as unknown as jest.Mock;

beforeEach(() => {
  mockReduce = false;
  cueMock.mockClear();
  timing.mockClear();
});

const mount = (el: React.ReactElement) => {
  let t!: TestRenderer.ReactTestRenderer;
  act(() => { t = TestRenderer.create(el); });
  return t;
};

describe('IM1-10: the pet reacts to touch', () => {
  it('a tap hops on the native driver and fires the select cue', () => {
    const t = mount(<PetStage breedId="dog" interactive testID="pet-stage" />);
    const tap = t.root.findAll((n) => n.props.testID === 'pet-stage-tap' && typeof n.props.onPress === 'function')[0];
    expect(tap.props.accessible).toBe(false); // decorative: the stage is labelled
    act(() => tap.props.onPress());
    expect(cueMock).toHaveBeenCalledWith('select', expect.objectContaining({ key: 'pet-tap' }));
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: -PET_HOP, useNativeDriver: true }));
    act(() => t.unmount());
  });

  it('Reduce Motion: the tap keeps its cue and does not move the pet', () => {
    mockReduce = true;
    const t = mount(<PetStage breedId="dog" interactive testID="pet-stage" />);
    const tap = t.root.findAll((n) => n.props.testID === 'pet-stage-tap' && typeof n.props.onPress === 'function')[0];
    act(() => tap.props.onPress());
    expect(cueMock).toHaveBeenCalledTimes(1);
    expect(timing).not.toHaveBeenCalled();
    act(() => t.unmount());
  });

  it('a breed card is not tappable', () => {
    const t = mount(<PetStage breedId="dog" size="card" testID="card" />);
    expect(t.root.findAll((n) => n.props.testID === 'card-tap')).toHaveLength(0);
    act(() => t.unmount());
  });

  it('a care reaction plays once per nonce, on mount too, and is handed back', () => {
    const played = jest.fn();
    const t = mount(<PetStage breedId="dog" interactive reaction={{ kind: 'settle', nonce: 1 }} onReactionPlayed={played} />);
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: PET_SETTLE_SCALE, useNativeDriver: true }));
    expect(played).toHaveBeenCalledWith(1);
    timing.mockClear();
    act(() => t.update(<PetStage breedId="dog" interactive reaction={{ kind: 'settle', nonce: 1 }} onReactionPlayed={played} />));
    expect(timing).not.toHaveBeenCalled();
    act(() => t.update(<PetStage breedId="dog" interactive reaction={{ kind: 'hop', nonce: 2 }} onReactionPlayed={played} />));
    expect(timing).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ toValue: -PET_HOP }));
    expect(played).toHaveBeenLastCalledWith(2);
    // A reaction never touches a stat: the stage has no state to write.
    expect(cueMock).not.toHaveBeenCalled();
    act(() => t.unmount());
  });
});

describe('IM2 W7: the stage reflects the pet', () => {
  const base = { id: 'p1', name: 'Rex', type: 'dog', hunger: 80, happiness: 80, health: 80 } as Pet;

  it('a fed, healthy pet is ok; hungry, sick or critical is low', () => {
    expect(petMood(base)).toBe('ok');
    expect(petMood({ ...base, hunger: 0 })).toBe('low');
    expect(petMood({ ...base, hunger: 19 })).toBe('low');
    expect(petMood({ ...base, hunger: 20 })).toBe('ok');
    expect(petMood({ ...base, health: 5 })).toBe('low');
    expect(petMood({ ...base, isSick: true })).toBe('low');
  });

  it('a low pet is dimmed by a scrim; an ok pet is not', () => {
    const low = mount(<PetStage breedId="dog" mood="low" testID="s" />);
    expect(low.root.findAll((n) => n.props.testID === 's-pet-low')).toHaveLength(1);
    act(() => low.unmount());
    const ok = mount(<PetStage breedId="dog" testID="s" />);
    expect(ok.root.findAll((n) => n.props.testID === 's-pet-low')).toHaveLength(0);
    act(() => ok.unmount());
  });
});
