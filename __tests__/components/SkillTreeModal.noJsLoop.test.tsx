/**
 * PERF-4: opening the Skill Tree started an endless `Animated.loop` of
 * `useNativeDriver: false` timings on a `glowAnim` value that nothing read.
 * It ran a JS-thread frame callback every frame for as long as the modal was
 * open, for no visual effect.
 */
import React from 'react';
import { act } from 'react-test-renderer';
import { Animated } from 'react-native';
import { renderWithProviders } from '../render/helpers/renderWithProviders';
import SkillTreeModal from '@/components/SkillTreeModal';

describe('SkillTreeModal starts no JS-driven animation loop', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opening the modal starts no loop and no JS-driven timing', () => {
    const loopSpy = jest.spyOn(Animated, 'loop');
    const timingSpy = jest.spyOn(Animated, 'timing');
    const r = renderWithProviders(<SkillTreeModal visible onClose={() => {}} />);
    act(() => {});
    expect(loopSpy).not.toHaveBeenCalled();
    const jsDriven = timingSpy.mock.calls.filter(([, config]) => config?.useNativeDriver === false);
    expect(jsDriven).toHaveLength(0);
    r.unmount();
  });
});
