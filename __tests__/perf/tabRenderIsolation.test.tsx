import React, { Profiler } from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useGameUI } from '@/contexts/game/GameUIContext';
import Work from '@/app/(tabs)/work';
import { MarketScreenContent } from '@/app/(tabs)/market';
import { HealthScreenContent } from '@/app/(tabs)/health';

/**
 * PERF-3: the focused Work / Market / Health screens read state through
 * `useGame()`, which also folds in the loading UI (`isLoading`,
 * `loadingProgress`, `isAdvancingWeek`). Every Next Week tap flips those flags
 * around the tick, so the whole screen re-rendered once more for UI state it
 * never reads. They now read through the selector store, so a UI-flag change
 * must not render them at all.
 */
// GymCard is a child leaf that still calls `useGame()` itself (outside this
// finding's files); it is stubbed so the Profiler measures the SCREEN's own
// subscription, which is what PERF-3 migrated.
jest.mock('@/components/health/GymCard', () => () => null);

let ui: ReturnType<typeof useGameUI> | null = null;
function UIHandle() {
  ui = useGameUI();
  return null;
}

const screens: Array<[string, React.ReactElement]> = [
  ['Work', <Work key="w" />],
  ['Market', <MarketScreenContent key="m" embedded />],
  ['Health', <HealthScreenContent key="h" embedded />],
];

describe('focused tab screens ignore loading-UI changes (PERF-3)', () => {
  it.each(screens)('%s does not re-render when only the loading UI changes', (_name, screen) => {
    let renders = 0;
    const { unmount } = renderWithProviders(
      <>
        <UIHandle />
        <Profiler id="screen" onRender={() => { renders += 1; }}>
          {screen}
        </Profiler>
      </>,
    );
    act(() => {});
    const before = renders;
    act(() => { ui?.setLoadingProgress(42); });
    act(() => { ui?.setIsLoading(true); });
    act(() => { ui?.setIsLoading(false); });
    expect(renders).toBe(before);
    unmount();
  });
});
