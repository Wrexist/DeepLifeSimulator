/**
 * EmptyStage (audit/S3.md §1.4): the empty plinth, one line under it, one primary, no glow.
 */
import React from 'react';
import { Text } from 'react-native';
import EmptyStage from '@/components/stage/EmptyStage';
import Glow from '@/components/stage/Glow';
import Button from '@/components/ui/Button';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

describe('EmptyStage', () => {
  it('shows the plinth at 40%, the line under it and one primary, with no pool', () => {
    const onPress = jest.fn();
    const view = renderWithProviders(
      <EmptyStage line="Your companion will live here" action={{ label: 'Adopt', onPress }} hue="#C99A5B" testID="e" />,
    );
    const root = view.renderer.root;
    const plinth = root.findAll((n) => n.props.testID === 'e-plinth' && n.props.source)[0];
    const flat = [plinth.props.style].flat(Infinity).reduce((a: object, s: object) => ({ ...a, ...s }), {});
    expect((flat as { opacity: number }).opacity).toBe(0.4);
    // Plain pass: no decorative pool under the empty plinth.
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

  it('can be shown without an action', () => {
    const view = renderWithProviders(<EmptyStage line="Nothing here yet" />);
    expect(view.renderer.root.findAllByType(Button)).toHaveLength(0);
    view.unmount();
  });
});
