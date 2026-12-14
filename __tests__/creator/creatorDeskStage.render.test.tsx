/**
 * IM2 W5 / IM4-03: YouVideo's Studio tab and Streaming's Shop open on the
 * creator desk; each owned piece of gear is lit, the rest stays the unlit rest
 * state, and the gear rows stay a list below it.
 */
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import GamingApp from '@/components/computer/GamingApp';
import GamingStreamingApp from '@/components/computer/GamingStreamingApp';
import AppStage from '@/components/stage/AppStage';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { studioNightArt } from '@/components/stage/studioNightArt';
import type { GameState } from '@/contexts/game/types';

function Seed({ children }: { children: React.ReactNode }) {
  const { setGameState } = useGame();
  const [ready, setReady] = React.useState(false);
  useEffect(() => {
    setGameState((prev: GameState) => ({
      ...prev,
      gamingStreaming: {
        ...(prev.gamingStreaming ?? ({} as never)),
        equipment: { microphone: true, webcam: false, gamingChair: true, greenScreen: false, lighting: true },
        pcUpgradeLevels: { cpu: 2, gpu: 0, ram: 0, ssd: 0, motherboard: 0, cooling: 0, psu: 0, case: 0, network: 0 },
      },
    }) as GameState);
    setReady(true);
  }, [setGameState]);
  return ready ? <>{children}</> : null;
}

const stage = (root: ReactTestInstance, id: string) => root.findAllByType(AppStage).find((s) => s.props.testID === id);
const lit = (s: ReactTestInstance) =>
  (s.props.masks as { part: string; active: boolean }[]).filter((m) => m.active).map((m) => m.part).sort();

it('YouVideo Studio: the creator desk with the owned mic, light and PC lit', () => {
  const r = renderWithProviders(<Seed><GamingApp onBack={() => {}} /></Seed>);
  act(() => {});
  const tabs = r.renderer.root.findByType(SegmentedControl);
  act(() => tabs.props.onChange('studio'));
  const s = stage(r.renderer.root, 'youvideo-stage')!;
  expect(s.props.source).toBe(studioNightArt.creatorDesk.base);
  expect(lit(s)).toEqual(['lamp', 'mic', 'screen']);
  expect(s.props.accessibilityLabel).toBe('Your creator desk. Set up: microphone, studio light, PC.');
  r.unmount();
});

it('Streaming Shop: the same desk heads the shop, the rows stay a list', () => {
  const r = renderWithProviders(<Seed><GamingStreamingApp onBack={() => {}} /></Seed>);
  act(() => {});
  const tabs = r.renderer.root.findByType(SegmentedControl);
  act(() => tabs.props.onChange('shop'));
  const s = stage(r.renderer.root, 'streaming-shop-stage')!;
  expect(s.props.source).toBe(studioNightArt.creatorDesk.base);
  expect(lit(s)).toEqual(['lamp', 'mic', 'screen']);
  // The list is still there: a buy button for the unowned webcam.
  expect(r.renderer.root.findAll((n) => n.props.accessibilityLabel === 'Buy Webcam').length).toBeGreaterThan(0);
  r.unmount();
});
