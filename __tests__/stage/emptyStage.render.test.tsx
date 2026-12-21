/**
 * EmptyStage (audit/S3.md §1.4): no plinth (it read as a missing image), at most
 * the app's own object small and unlit, one line, one primary, no glow.
 */
import React from 'react';
import { Text } from 'react-native';
import EmptyStage, { EMPTY_OBJECT_OPACITY, EMPTY_OBJECT_SIZE } from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import Button from '@/components/ui/Button';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

describe('EmptyStage', () => {
  it('with no object: words only, no art at all (no bare plinth), one primary, no pool', () => {
    const onPress = jest.fn();
    const view = renderWithProviders(
      <EmptyStage line="Your companion will live here" action={{ label: 'Adopt', onPress }} hue="#C99A5B" testID="e" />,
    );
    const root = view.renderer.root;
    expect(root.findAll((n) => String(n.type) === 'Image')).toHaveLength(0);
    expect(root.findAll((n) => n.props.testID === 'e-plinth')).toHaveLength(0);
    // Plain pass: no decorative pool.
    expect(root.findAllByType(Glow)).toHaveLength(0);
    const buttons = root.findAllByType(Button);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.emphasis).toBe('primary');
    buttons[0].props.onPress();
    expect(onPress).toHaveBeenCalled();
    // The line is real text, not drawn over the art.
    expect(root.findAllByType(Text).some((t) => t.props.children === 'Your companion will live here')).toBe(true);
    view.unmount();
  });

  it('with an object: that one image, small and unlit, above the line', () => {
    const keys = { uri: 'keys' };
    const view = renderWithProviders(<EmptyStage line="Your first place goes here" object={keys} testID="e" />);
    const imgs = view.renderer.root.findAll((n) => String(n.type) === 'Image');
    expect(imgs).toHaveLength(1);
    expect(imgs[0].props.source).toBe(keys);
    const flat = [imgs[0].props.style].flat(Infinity).reduce((a: object, s: object) => ({ ...a, ...s }), {});
    expect((flat as { opacity: number }).opacity).toBe(EMPTY_OBJECT_OPACITY);
    expect((flat as { width: number }).width).toBe(EMPTY_OBJECT_SIZE);
    view.unmount();
  });

  it('can be shown without an action', () => {
    const view = renderWithProviders(<EmptyStage line="Nothing here yet" />);
    expect(view.renderer.root.findAllByType(Button)).toHaveLength(0);
    view.unmount();
  });
});
