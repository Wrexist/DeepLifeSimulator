/**
 * Immersive 2 Stage C (IM3-03): engaged, moved in, expecting and going steady
 * are moments: the player and the partner side by side, the bond as the
 * number, one primary. Not an interruption (the player tapped), and it waits
 * the Modal handoff gap before it presents.
 */
import React from 'react';
import TestRenderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import type { Relationship } from '@/contexts/game/types';
import FamilyStepMoment, { familyStepContent, type FamilyStep, type FamilyStepKind } from '@/components/moments/FamilyStepMoment';
import { MODAL_HANDOFF_MS } from '@/lib/config/motion';
import { resetCueHistory } from '@/utils/cue';
import { createTestGameState } from '../helpers/createTestGameState';

jest.mock('@/hooks/useReducedMotion', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReducedMotion: fn, default: fn };
});
jest.mock('@/hooks/useReduceTransparency', () => {
  const fn = jest.fn(() => false);
  return { __esModule: true, useReduceTransparency: fn, default: fn };
});
jest.mock('@/utils/haptics', () => ({
  haptic: {
    light: jest.fn(),
    medium: jest.fn(),
    heavy: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
    selection: jest.fn(),
  },
}));
jest.mock('@/utils/soundManager', () => ({
  soundManager: { playSound: jest.fn(() => Promise.resolve()) },
}));
jest.mock('@/components/avatar/CharacterAvatar', () => () => null);

const PARTNER: Relationship = {
  id: 'rel_sam',
  name: 'Sam',
  type: 'partner',
  relationshipScore: 72,
  personality: 'Warm',
  gender: 'female',
  age: 29,
};
const base = createTestGameState();

const isHost = (n: ReactTestInstance, tag: string) => (n.type as unknown) === tag;
const sheetOpen = (r: ReactTestRenderer) =>
  r.root.findAll((n) => isHost(n, 'Modal') && n.props.visible !== false).length > 0;
const hostById = (r: ReactTestRenderer, id: string) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.testID === id);
const textOf = (r: ReactTestRenderer, id: string) => {
  const [n] = hostById(r, id);
  return n ? String(n.props.children) : null;
};

const mounted: ReactTestRenderer[] = [];
function mount(step: FamilyStep | null, onDone = jest.fn()) {
  const ui = (s: FamilyStep | null) => (
    <FamilyStepMoment step={s} onDone={onDone} relationships={[PARTNER]} userProfile={base.userProfile} playerAge={31} />
  );
  let r!: ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(ui(step));
  });
  mounted.push(r);
  return { r, onDone, update: (s: FamilyStep | null) => act(() => r.update(ui(s))) };
}
const handoff = () =>
  act(() => {
    jest.advanceTimersByTime(MODAL_HANDOFF_MS + 50);
  });

beforeEach(() => {
  jest.useFakeTimers();
  resetCueHistory();
});
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
  jest.useRealTimers();
});

describe('FamilyStepMoment', () => {
  it('renders nothing without a step', () => {
    const { r } = mount(null);
    expect(r.toJSON()).toBeNull();
  });

  const titles: Record<FamilyStepKind, string> = {
    engaged: 'Engaged to Sam',
    movedIn: 'You and Sam live together',
    expecting: 'A baby on the way with Sam',
    goingSteady: 'Sam is your partner',
  };

  it.each(Object.keys(titles) as FamilyStepKind[])('%s: a sheet after the handoff gap, two figures standing side by side', (kind) => {
    const { r } = mount({ kind, partnerId: PARTNER.id });
    expect(sheetOpen(r)).toBe(false);
    handoff();
    expect(sheetOpen(r)).toBe(true);
    expect(textOf(r, 'family-step-moment-title')).toBe(titles[kind]);
    expect(hostById(r, 'family-step-figures')).toHaveLength(1);
    expect(hostById(r, 'family-step-stroller')).toHaveLength(kind === 'expecting' ? 1 : 0);
  });

  it('Done calls onDone once and the sheet closes when the step clears', () => {
    const { r, onDone, update } = mount({ kind: 'engaged', partnerId: PARTNER.id });
    handoff();
    const [cta] = r.root.findAll((n) => n.props.testID === 'family-step-moment-primary' && typeof n.props.onPress === 'function');
    act(() => cta.props.onPress());
    expect(onDone).toHaveBeenCalledTimes(1);
    update(null);
    expect(sheetOpen(r)).toBe(false);
  });

  it('falls back to the given name when the partner is not in the save yet', () => {
    const { r } = mount({ kind: 'goingSteady', partnerId: 'spm-new', partnerName: 'Robin Lee' });
    handoff();
    expect(textOf(r, 'family-step-moment-title')).toBe('Robin Lee is your partner');
  });
});

describe('familyStepContent', () => {
  it('the bond is the number, counting from 0', () => {
    const c = familyStepContent('engaged', 'Sam', 72, 31);
    expect(c.number).toMatchObject({ value: 72, from: 0, label: 'Bond' });
    expect(c.stats.find((s) => s.label === 'Next step')?.value).toBe('Plan the wedding');
  });

  it('expecting shows the weeks to go, settled, and the birth cost', () => {
    const c = familyStepContent('expecting', 'Sam', 72, 31);
    expect(c.number?.label).toBe('Weeks to go');
    expect(c.number?.from).toBeUndefined();
    expect(c.stats.find((s) => s.label === 'Due at birth')).toBeTruthy();
  });

  it('expecting names the child the conception wrote, and says nothing invented otherwise', () => {
    expect(familyStepContent('expecting', 'Sam', 72, 31, 'female').accentLine).toMatch(/^A girl, due in about \d+ weeks\.$/);
    expect(familyStepContent('expecting', 'Sam', 72, 31).accentLine).toMatch(/^Your baby, due/);
  });

  it('copy is plain: no exclamation marks, no em dashes', () => {
    for (const kind of ['engaged', 'movedIn', 'expecting', 'goingSteady'] as FamilyStepKind[]) {
      const c = familyStepContent(kind, 'Sam', 60, 30);
      const text = [c.kicker, c.title, c.accentLine, ...c.stats.map((s) => `${s.label} ${s.value}`)].join(' ');
      expect(text).not.toMatch(/[!—]/);
    }
  });
});
