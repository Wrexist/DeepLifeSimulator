/**
 * IdentityCard's `sheets` variant (immersive Stage 5): Home dropped the
 * identity strip for the stage, but keeps both of the strip's sheets. The
 * card renders no strip, opens Details as a Sheet from `detailsOpen`, and the
 * info panels (Cash Flow, Perks, ...) swap the Details body instead of
 * presenting a second Modal over it. The strip variant is unchanged for every
 * other caller.
 */
import React, { useState } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import IdentityCard from '@/components/IdentityCard';
import Sheet from '@/components/ui/Sheet';

type Node = ReturnType<typeof renderWithProviders>['renderer']['root'];

const textOf = (n: Node): string =>
  ([] as unknown[]).concat(n.props.children ?? []).filter((c) => typeof c === 'string' || typeof c === 'number').join('');

/** The deepest pressable whose subtree shows text matching `re`. */
function innermostPressableWithText(root: Node, re: RegExp): Node {
  const hits = root.findAll(
    (n) => typeof n.props.onPress === 'function' && n.findAll((c) => (c.type as unknown) === 'Text' && re.test(textOf(c))).length > 0,
  );
  expect(hits.length).toBeGreaterThan(0);
  return hits[hits.length - 1];
}

function Controlled({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <IdentityCard
      variant="sheets"
      detailsOpen={open}
      onCloseDetails={() => {
        onClose();
        setOpen(false);
      }}
    />
  );
}

describe('IdentityCard variant="sheets"', () => {
  it('closed: renders no strip and no open sheet', () => {
    const r = renderWithProviders(<IdentityCard variant="sheets" />);
    const json = JSON.stringify(r.renderer.toJSON());
    expect(json).not.toContain('Opens the net worth breakdown');
    expect(json).not.toContain('Starting scenario');
    const sheets = r.renderer.root.findAllByType(Sheet);
    expect(sheets.every((s) => s.props.visible === false)).toBe(true);
    r.unmount();
  });

  it('Details opens as a sheet; a panel swaps its body; back returns; close reports', () => {
    const onClose = jest.fn();
    const r = renderWithProviders(<Controlled onClose={onClose} />);
    const details = () => r.renderer.root.find((n) => n.type === Sheet && n.props.testID === 'identity-details-sheet');
    expect(details().props.visible).toBe(true);
    const json = () => JSON.stringify(r.renderer.toJSON());
    expect(json()).toContain('Starting scenario');

    // The Cash Flow row: an info panel INSIDE the Details sheet, not a second Modal.
    const cashRow = innermostPressableWithText(r.renderer.root, /Cash Flow:/);
    act(() => cashRow.props.onPress());
    expect(r.renderer.root.findAllByProps({ testID: 'identity-info-panel' }).length).toBeGreaterThan(0);
    expect(r.renderer.root.findAll((n) => n.type === Sheet && n.props.testID === 'identity-info-sheet')).toHaveLength(0);
    expect(json()).not.toContain('Starting scenario');

    const back = r.renderer.root.find((n) => n.props.accessibilityLabel === 'Back to details' && typeof n.props.onPress === 'function');
    act(() => back.props.onPress());
    expect(json()).toContain('Starting scenario');

    act(() => details().props.onClose());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(details().props.visible).toBe(false);
    r.unmount();
  });

  it('the strip variant still renders the strip and its inline Details', () => {
    const r = renderWithProviders(<IdentityCard compact />);
    const json = JSON.stringify(r.renderer.toJSON());
    expect(json).toContain('Opens the net worth breakdown');
    expect(r.renderer.root.findAll((n) => n.type === Sheet && n.props.testID === 'identity-details-sheet')).toHaveLength(0);
    r.unmount();
  });
});
