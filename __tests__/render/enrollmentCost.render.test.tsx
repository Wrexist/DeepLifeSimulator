import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import EnrollModal from '@/components/education/EnrollModal';
import Sheet from '@/components/ui/Sheet';
import { createTestGameState } from '../helpers/createTestGameState';
import { EDUCATION_PROGRAMS } from '@/lib/education/programs';
import { quoteEnrollment } from '@/contexts/game/actions/EducationActions';
import { Animated, Modal } from 'react-native';
import { formatMoney } from '@/utils/moneyFormatting';

let mockReducedMotion = true;
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => mockReducedMotion }));

const program = EDUCATION_PROGRAMS.find(p => p.id === 'business_degree')!;
const state = () => createTestGameState({ stats: { money: 60_000 }, educations: [], loans: [] });
function render(gameState = state(), template = program) {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  let tree!: TestRenderer.ReactTestRenderer;
  const props = { visible: true, template, gameState, darkMode: true, onConfirm, onClose };
  act(() => { tree = TestRenderer.create(<EnrollModal {...props} />); });
  return { tree, props, onConfirm, onClose, text: () => JSON.stringify(tree.toJSON()) };
}

describe('enrollment cost decision', () => {
  it('enrolls a zero-cash player in a free diploma with the disclosed automatic classes', () => {
    const diploma = EDUCATION_PROGRAMS.find(p => p.id === 'high_school')!;
    const s = render(createTestGameState({ stats: { money: 0 }, educations: [] }), diploma);
    expect(s.text()).toContain('104 weeks');
    expect(s.text()).toContain('No payment or loan needed');
    expect(s.tree.root.findAllByProps({ accessibilityLabel: 'Pay cash' })).toHaveLength(0);
    expect(s.tree.root.findAllByProps({ accessibilityLabel: 'Student loan' })).toHaveLength(0);
    const offered = s.tree.root.findAllByProps({ accessibilityRole: 'checkbox' });
    expect(offered.length).toBeGreaterThan(0);
    expect(s.text()).toContain('On enrollment, we will choose:');
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Enroll free' }).props.onPress());
    expect(s.onConfirm).toHaveBeenCalledWith('cash', expect.any(Array));
    expect(s.onConfirm.mock.calls[0][1].length).toBeGreaterThan(0);
    act(() => offered[0].props.onPress());
    expect(s.text()).toContain('Your 1 selected class will be used');
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Enroll free' }).props.onPress());
    expect(s.onConfirm.mock.calls[1][1]).toHaveLength(1);
    act(() => s.tree.unmount());
  });

  it('shows the cash left after tuition before confirmation', () => {
    const s = render();
    expect(s.text()).toContain('Cash after tuition');
    expect(s.text()).toContain(formatMoney(12_000));
    expect(s.text()).toContain('Tuition is not refunded');
    act(() => s.tree.unmount());
  });
  it('reveals the actual payment, total cost and immediate repayment when choosing loan', () => {
    const s = render();
    act(() => s.tree.root.find((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel ?? '').startsWith('Student loan')).props.onPress());
    const q = quoteEnrollment(s.props.gameState, program).loan!;
    expect(s.text()).toContain(`~${formatMoney(q.weeklyPayment)}/wk`);
    expect(s.text()).toContain(`~${formatMoney(q.totalRepaid)}`);
    expect(s.text()).toContain('Payments start next game week');
    expect(s.text()).toContain('Pausing or withdrawing does not cancel the loan');
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Enroll with student loan' }).props.onPress());
    expect(s.onConfirm).toHaveBeenCalledWith('loan', expect.any(Array));
    act(() => s.tree.unmount());
  });
  it('allows a broke player to choose a loan, while cash confirmation is blocked', () => {
    const s = render(createTestGameState({ stats: { money: 0 }, educations: [] }));
    const cash = s.tree.root.find((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel ?? '').startsWith('Pay cash'));
    expect(cash.props.accessibilityState.disabled).toBe(true);
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Enroll and pay $48K' }).props.onPress());
    expect(s.onConfirm).not.toHaveBeenCalled();
    act(() => s.tree.root.find((n) => typeof n.props.onPress === 'function' && String(n.props.accessibilityLabel ?? '').startsWith('Student loan')).props.onPress());
    expect(s.tree.root.findByProps({ accessibilityLabel: 'Enroll with student loan' }).props.disabled).toBe(false);
    act(() => s.tree.unmount());
  });
  it('does not attribute policy/award assistance to GPA or offer unnecessary debt', () => {
    const s = render(createTestGameState({ educations: [], tuitionWaiverUSD: 48_000 }));
    expect(s.text()).toContain('Tuition fully covered by aid');
    expect(s.text()).not.toContain('your GPA earned');
    expect(s.tree.root.findAllByProps({ accessibilityLabel: 'Student loan' })).toHaveLength(0);
    expect(s.tree.root.findByProps({ accessibilityLabel: 'Enroll free' }).props.disabled).toBe(false);
    act(() => s.tree.unmount());
  });
  it('blocks a stale modal when the life ends and keeps Close available', () => {
    const s = render();
    act(() => s.tree.update(<EnrollModal {...s.props} gameState={{ ...s.props.gameState, showDeathPopup: true }} />));
    expect(s.text()).toContain('This life has ended.');
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Enroll and pay $48K' }).props.onPress());
    expect(s.onConfirm).not.toHaveBeenCalled();
    act(() => s.tree.root.findByProps({ accessibilityLabel: 'Close' }).props.onPress());
    expect(s.onClose).toHaveBeenCalledTimes(1);
    act(() => s.tree.unmount());
  });
});


it('honors a changed Reduce Motion preference between opens, through the Sheet (S2D)', () => {
  // EnrollModal presents through Sheet: the RN Modal never animates
  // (animationType "none"); the Sheet's own enter honours Reduce Motion,
  // read fresh on every open.
  const timing = jest.spyOn(Animated, 'timing');
  try {
    mockReducedMotion = true;
    const s = render();
    expect(s.tree.root.findAllByType(Sheet)).toHaveLength(1);
    expect(s.tree.root.findByType(Modal).props.animationType).toBe('none');
    expect(timing).not.toHaveBeenCalled(); // instant entrance under Reduce Motion

    mockReducedMotion = false;
    act(() => s.tree.update(<EnrollModal {...s.props} visible={false} />));
    timing.mockClear();
    act(() => s.tree.update(<EnrollModal {...s.props} visible />));
    // Reduce Motion now off: the entrance animates (opacity + travel).
    expect(timing.mock.calls.length).toBeGreaterThan(0);

    mockReducedMotion = true;
    act(() => s.tree.update(<EnrollModal {...s.props} visible={false} />));
    timing.mockClear();
    act(() => s.tree.update(<EnrollModal {...s.props} visible />));
    expect(timing).not.toHaveBeenCalled();
    act(() => s.tree.unmount());
  } finally {
    timing.mockRestore();
  }
});
