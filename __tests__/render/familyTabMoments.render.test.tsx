/**
 * Immersive 2 Stage C (IM3-03): on the Family screen the announcement after a
 * family step that succeeded is a moment, not an alert. The confirm before it
 * and any refusal stay alerts.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Alert } from 'react-native';
import { createTestGameState } from '../helpers/createTestGameState';
import type { GameState, Relationship } from '@/contexts/game/types';

const mockSaveGame = jest.fn();
const mockMoveInTogether = jest.fn();
const mockHaveChild = jest.fn();
let mockGameState: GameState;

jest.mock('@/contexts/GameContext', () => ({
  useGame: () => ({
    gameState: mockGameState,
    setGameState: jest.fn(),
    saveGame: mockSaveGame,
    moveInTogether: mockMoveInTogether,
    haveChild: mockHaveChild,
  }),
}));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));
// The sheet is covered by its own render suite; here only what FamilyTab hands it matters.
const mockStepProps: { step: unknown }[] = [];
jest.mock('@/components/moments/FamilyStepMoment', () => ({
  __esModule: true,
  default: (props: { step: unknown }) => {
    mockStepProps.push(props);
    return null;
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const FamilyTab = require('@/components/FamilyTab').default;

const PARTNER: Relationship = {
  id: 'lover_alex',
  name: 'Alex',
  type: 'partner',
  relationshipScore: 90,
  personality: 'Warm',
  gender: 'male',
  age: 31,
};

const stateWith = (partner: Partial<Relationship> = {}): GameState => {
  const base = createTestGameState();
  return {
    ...base,
    weeksLived: 200,
    date: { ...base.date, age: 30 },
    relationships: [{ ...PARTNER, ...partner }],
    family: { ...base.family, spouse: undefined, children: [] },
  };
};

// Every tree is unmounted after its test. FamilyTab renders the partner's
// animated VectorAvatar, whose blink is a self-rescheduling setTimeout chain
// cleared only by the effect's cleanup: a tree left mounted keeps a live timer
// forever, and under `--runInBand` that holds the Jest process open after the
// run ("Jest did not exit"), which hung the CI coverage job until its timeout.
const mounted: TestRenderer.ReactTestRenderer[] = [];
const render = () => {
  let renderer!: TestRenderer.ReactTestRenderer;
  act(() => {
    renderer = TestRenderer.create(<FamilyTab onClose={() => {}} />);
  });
  mounted.push(renderer);
  return renderer;
};
const findAction = (renderer: TestRenderer.ReactTestRenderer, label: string) =>
  renderer.root
    .findAll((n) => typeof n.props?.onPress === 'function' && n.props?.accessibilityLabel === label, { deep: true })
    .find((n) => n.props.accessibilityRole === 'button');
const lastStep = () => mockStepProps[mockStepProps.length - 1]?.step;

/** Tap the action, then the confirm's affirmative button. */
function confirm(renderer: TestRenderer.ReactTestRenderer, label: string) {
  const action = findAction(renderer, label);
  expect(action).toBeTruthy();
  act(() => action!.props.onPress());
  const [, , buttons] = (Alert.alert as jest.Mock).mock.calls[0];
  act(() => buttons[1].onPress());
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStepProps.length = 0;
});

afterEach(() => {
  act(() => {
    mounted.splice(0).forEach((r) => r.unmount());
  });
});

describe('FamilyTab family steps as moments', () => {
  it('a successful "Try for a baby" hands an expecting step to the sheet, with no second alert', () => {
    mockGameState = stateWith({ livingTogether: true });
    mockHaveChild.mockReturnValue({ success: true, title: 'Expecting', message: 'A baby is on the way.' });
    const renderer = render();
    confirm(renderer, 'Try for a baby');
    expect(mockHaveChild).toHaveBeenCalledWith(PARTNER.id);
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(lastStep()).toEqual({ kind: 'expecting', partnerId: PARTNER.id, partnerName: 'Alex' });
    expect(mockSaveGame).toHaveBeenCalled();
  });

  it('a refused "Try for a baby" stays an alert and shows no moment', () => {
    mockGameState = stateWith({ livingTogether: true });
    mockHaveChild.mockReturnValue({ success: false, title: 'Family planning', message: 'Not now.' });
    const renderer = render();
    confirm(renderer, 'Try for a baby');
    expect(Alert.alert).toHaveBeenCalledTimes(2);
    expect((Alert.alert as jest.Mock).mock.calls[1][0]).toBe('Family planning');
    expect(lastStep()).toBeNull();
  });
});
