/**
 * IM3-06: the Work tab announces a release when `jailWeeks` reaches zero in
 * the same life (served time claims the queue; bail does not), and never for
 * a new life that simply starts at zero.
 */
import React, { useEffect } from 'react';
import { act } from 'react-test-renderer';
import Work from '@/app/(tabs)/work';
import JailScreen from '@/components/jail/JailScreen';
import { ReleaseMoment } from '@/components/jail/JailMoments';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';

jest.mock('@/hooks/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));

let setState: ReturnType<typeof useSetGameState>;
function Seed({ children }: { children: React.ReactNode }) {
  setState = useSetGameState();
  useEffect(() => {
    setState((s: GameState) => ({ ...s, jailWeeks: 2, lineageId: 'life-a', generationNumber: 1 }));
  }, []);
  return <>{children}</>;
}

describe('release watcher', () => {
  it('jail -> zero in the same life opens the Released moment (served)', () => {
    const view = renderWithProviders(<Seed><Work /></Seed>);
    act(() => {});
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(1);
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, weeksLived: (s.weeksLived ?? 0) + 1 })); });
    expect(view.renderer.root.findAllByType(JailScreen)).toHaveLength(0);
    const r = view.renderer.root.findByType(ReleaseMoment);
    expect(r.props.visible).toBe(true);
    expect(r.props.via).toBe('served');
    view.unmount();
  });

  it('a new life that starts at zero is not a release', () => {
    const view = renderWithProviders(<Seed><Work /></Seed>);
    act(() => {});
    act(() => { setState((s: GameState) => ({ ...s, jailWeeks: 0, lineageId: 'life-b' })); });
    expect(view.renderer.root.findAllByType(ReleaseMoment)).toHaveLength(0);
    view.unmount();
  });
});
