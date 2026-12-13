/**
 * Swarm 3 C1: accessibility fixes that a static or small render check can pin.
 *
 *  - A11Y-9: a control drawn inside another labelled control is hidden from
 *    VoiceOver, so the outer control offers it as an accessibility action
 *    (Mail row star, Remove Ads orb dismiss).
 *  - A11Y-11: the Decisions pill's text is capped at the chrome multiplier so
 *    it stays inside the space the tab scroll views reserve for it.
 *  - A11Y-13: hints do not repeat "Double tap", which VoiceOver already says.
 *  - PERF-3: the claimable badge no longer pulses.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act, type ReactTestInstance } from 'react-test-renderer';
import MailRow from '@/components/mobile/Mail/MailRow';
import { ClaimableBadge } from '@/components/ClaimableBadge';
import type { MailMessage } from '@/contexts/game/types';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const message: MailMessage = {
  id: 'm1',
  senderName: 'Sender',
  senderEmail: 'someone@example.com',
  subject: 'Subject',
  preview: 'Preview',
  body: 'Body',
  atWeek: 300,
  read: false,
  starred: false,
  folder: 'inbox',
  category: 'primary',
};

describe('A11Y-9: nested controls are reachable as actions', () => {
  it('the Mail row offers the star toggle as an action that toggles it', () => {
    const onToggleStar = jest.fn();
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(
        <MailRow message={message} darkMode currentWeek={300} onPress={() => {}} onToggleStar={onToggleStar} />,
      );
    });
    const row = tree!.root.findAll(
      (n: ReactTestInstance) => Array.isArray(n.props.accessibilityActions) && typeof n.props.onAccessibilityAction === 'function',
    )[0];
    expect(row).toBeDefined();
    expect(row.props.accessibilityActions).toEqual([{ name: 'star', label: 'Add star' }]);
    act(() => {
      row.props.onAccessibilityAction({ nativeEvent: { actionName: 'star' } });
    });
    expect(onToggleStar).toHaveBeenCalledWith('m1');
  });

  it('the Remove Ads orb offers Dismiss as an action', () => {
    const src = read('components/RemoveAdsOrb.tsx');
    expect(src).toMatch(/accessibilityActions=\{\[\{ name: 'dismiss', label: 'Dismiss' \}\]\}/);
    expect(src).toMatch(/actionName === 'dismiss'\) dismiss\(\)/);
    // The X's own target reaches 44 pt through the shared helper, not a fixed 10.
    expect(src).not.toMatch(/hitSlop=\{10\}/);
  });
});

describe('A11Y-11: the Decisions pill stays inside its reserved space', () => {
  it('both of its labels carry the chrome text cap', () => {
    const src = read('app/(tabs)/_layout.tsx');
    const start = src.indexOf('<Bell size');
    const pill = src.slice(start, src.indexOf('Review', start) + 20);
    expect((pill.match(/maxFontSizeMultiplier=\{textCaps\.chrome\}/g) ?? []).length).toBe(2);
  });
});

describe('A11Y-13: no redundant "Double tap" in hints', () => {
  it.each(['components/ui/CollapsibleSection.tsx', 'components/ui/SectionGroup.tsx', 'components/ui/ToastNotification.tsx'])(
    '%s',
    (rel) => {
      expect(read(rel)).not.toMatch(/accessibilityHint=[^\n]*Double tap|'Double tap to/);
    },
  );
});

describe('PERF-3: the claimable badge is static', () => {
  it('renders the count with no animated transform', () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<ClaimableBadge count={3} />);
    });
    const json = JSON.stringify(tree!.toJSON());
    expect(json).toContain('"3"');
    expect(json).not.toContain('transform');
    expect(read('components/ClaimableBadge.tsx')).not.toMatch(/Animated\./);
  });

  it('renders nothing at zero', () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      tree = TestRenderer.create(<ClaimableBadge count={0} />);
    });
    expect(tree!.toJSON()).toBeNull();
  });
});
