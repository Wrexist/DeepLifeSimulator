/**
 * WLP-4: achievements are claimed by hand, and Profile's trophy shelf never said
 * any were waiting. A $13.73M life read "Your first trophy will stand here.
 * 0 / 159" with trophies one tap away.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import TrophyShelf from '@/components/profile/TrophyShelf';
import { isReadyToClaim, readyToClaimCount } from '@/lib/profile/achievementClaims';

function render(el: React.ReactElement): TestRenderer.ReactTestRenderer {
  let r: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    r = TestRenderer.create(el);
  });
  return r!;
}
const allText = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.props?.children === 'string').map((n) => n.props.children as string).join(' | ');

describe('the shared predicate', () => {
  it('counts complete and unclaimed only', () => {
    const list = [
      { progress: 1, claimed: false },
      { progress: 1, claimed: true },
      { progress: 0.99, claimed: false },
      { progress: 1.2, claimed: false },
    ];
    expect(list.map(isReadyToClaim)).toEqual([true, false, false, true]);
    expect(readyToClaimCount(list)).toBe(2);
  });
});

describe('TrophyShelf', () => {
  it('names the waiting achievements in place of the empty-shelf line', () => {
    const achievements = [{ progress: 1, claimed: false }];
    const r = render(
      <TrophyShelf trophies={[]} claimed={0} total={159} readyToClaim={readyToClaimCount(achievements)} onBrowse={() => {}} />,
    );
    const text = allText(r);
    expect(text).toContain('1 ready to claim');
    expect(text).not.toContain('Your first trophy will stand here.');
    const card = r.root.find((n) => n.props?.testID === 'trophy-shelf' && typeof n.props?.accessibilityLabel === 'string');
    expect(card.props.accessibilityLabel).toContain('1 ready to claim');
  });

  it('shows the line under a shelf that already holds trophies', () => {
    const r = render(
      <TrophyShelf
        trophies={[{ id: 't1', title: 'First', rarity: 'common' }]}
        claimed={1}
        total={159}
        readyToClaim={3}
        onBrowse={() => {}}
      />,
    );
    expect(allText(r)).toContain('3 ready to claim');
  });

  it('keeps the empty-shelf line when nothing is waiting', () => {
    const r = render(<TrophyShelf trophies={[]} claimed={0} total={159} readyToClaim={0} onBrowse={() => {}} />);
    const text = allText(r);
    expect(text).toContain('Your first trophy will stand here.');
    expect(text).not.toContain('ready to claim');
  });
});
