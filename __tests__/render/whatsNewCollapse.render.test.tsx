/**
 * The What's New feed shows the LATEST release, not the whole history.
 *
 * Every entry used to render expanded. That was fine at three short releases and
 * stopped being fine at 2.9.0, which ships ten change groups: the previous four
 * releases sat between the new one and the end of the sheet, so the thing the
 * player opened the popup to read was one item in a very long scroll.
 *
 * The rule this pins is narrow and easy to regress by touching the render:
 * the latest entry is expanded and is NOT a button, older entries render their
 * headline but not their changes, and one tap opens them. A collapse that also
 * hid the headline would be worse than the scroll — the log has to stay
 * browsable, just not all at once.
 */

import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import WhatsNewModal, { CATEGORY_LABEL, DIGEST_LINES, UPCOMING_LABEL } from '@/components/WhatsNewModal';
import { CHANGELOG, LATEST_VERSION, UPCOMING } from '@/lib/config/changelog';

const LATEST = CHANGELOG[0];
const PREVIOUS = CHANGELOG[1];

function render() {
  let tree: TestRenderer.ReactTestRenderer | undefined;
  act(() => {
    tree = TestRenderer.create(<WhatsNewModal visible onClose={() => {}} />);
  });
  return tree!;
}

function textOf(tree: TestRenderer.ReactTestRenderer): string {
  return JSON.stringify(tree.toJSON());
}

describe('the What\'s New feed opens on the latest release', () => {
  it('has a previous release to collapse (the control)', () => {
    expect(LATEST.version).toBe(LATEST_VERSION);
    expect(PREVIOUS).toBeDefined();
    expect(PREVIOUS.changes.length).toBeGreaterThan(0);
  });

  // Stage 9 (S1 O2): a section shows at most DIGEST_LINES change titles, and
  // the rest (with every bullet) sits behind "Full notes". This used to assert
  // every change of the latest release on open; updated on purpose with that
  // design change.
  it('opens the latest release on its first three change titles', () => {
    const tree = render();
    const text = textOf(tree);
    LATEST.changes.forEach((change, i) => {
      if (i < DIGEST_LINES) expect(text).toContain(change.title);
    });
    expect(LATEST.changes.length).toBeGreaterThan(DIGEST_LINES);
    expect(text).not.toContain(LATEST.changes[DIGEST_LINES].title);
    expect(text).not.toContain(LATEST.changes[0].bullets[0]);
    act(() => tree.unmount());
  });

  it('"Full notes" shows every change of the latest release with its bullets', () => {
    const tree = render();
    act(() => {
      (tree.root.findByProps({ testID: `whats-new-full-${LATEST.version}` }).props as { onPress: () => void }).onPress();
    });
    const text = textOf(tree);
    for (const change of LATEST.changes) {
      expect(text).toContain(change.title);
      for (const bullet of change.bullets) expect(text).toContain(bullet);
    }
    act(() => tree.unmount());
  });

  it('renders an older release as its headline only', () => {
    const tree = render();
    const text = textOf(tree);
    // Still discoverable...
    expect(text).toContain(PREVIOUS.headline);
    // ...but not unrolled. Matched as a whole JSON string so a short title
    // ("Home") cannot collide with an older entry's headline ("No more frozen
    // Home screen"), which renders collapsed further down the same sheet.
    for (const change of PREVIOUS.changes) {
      expect(text).not.toContain(JSON.stringify(change.title));
    }
    act(() => tree.unmount());
  });

  it('opens an older release when its row is tapped', () => {
    const tree = render();
    const toggle = tree.root.findByProps({ testID: `whats-new-toggle-${PREVIOUS.version}` });
    act(() => {
      (toggle.props as { onPress: () => void }).onPress();
    });
    expect(textOf(tree)).toContain(PREVIOUS.changes[0].title);
    act(() => {
      (tree.root.findByProps({ testID: `whats-new-full-${PREVIOUS.version}` }).props as { onPress: () => void }).onPress();
    });
    const text = textOf(tree);
    for (const change of PREVIOUS.changes) {
      expect(text).toContain(change.title);
    }
    act(() => tree.unmount());
  });

  it('gives the latest release no toggle - it is never collapsible', () => {
    const tree = render();
    expect(tree.root.findAllByProps({ testID: `whats-new-toggle-${LATEST.version}` })).toHaveLength(
      0,
    );
    act(() => tree.unmount());
  });

  it('draws every tag in one neutral chip style, the word carrying the meaning', () => {
    const tree = render();
    act(() => {
      (tree.root.findByProps({ testID: `whats-new-full-${LATEST.version}` }).props as { onPress: () => void }).onPress();
    });
    const words = new Set<string>([...Object.values(CATEGORY_LABEL), UPCOMING_LABEL]);
    const tags = tree.root.findAll(
      (n) => typeof n.type === 'string' && words.has(String(n.props.children)) && n.props.adjustsFontSizeToFit === true,
    );
    expect(tags.length).toBeGreaterThan(0);
    const colorOf = (n: (typeof tags)[number]) => {
      const st = n.props.style;
      const flat = Array.isArray(st) ? Object.assign({}, ...st) : st;
      return (flat as { color?: string }).color;
    };
    expect(new Set(tags.map(colorOf)).size).toBe(1);
    // Sentence case: no ALL-CAPS tag word survives.
    for (const word of words) expect(word).not.toBe(word.toUpperCase());
    act(() => tree.unmount());
  });

  it('keeps Coming next to the same three-line digest', () => {
    const tree = render();
    const text = textOf(tree);
    UPCOMING.forEach((item, i) => {
      if (i < DIGEST_LINES) expect(text).toContain(item.title);
      else expect(text).not.toContain(item.title);
    });
    act(() => tree.unmount());
  });
});
