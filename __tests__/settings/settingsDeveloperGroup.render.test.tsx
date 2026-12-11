/**
 * Stage 6 (S2 S-1): the Developer group exists only in dev builds.
 *
 * `__DEV__` is false under jest (tasks/lessons.md, 2026-12-11), and
 * SettingsModal reads the gate at module load, so this file flips it BEFORE
 * the module is first required. The production half (no Developer group) is
 * in settingsGroups.render.test.tsx.
 */
import React from 'react';
import TestRenderer from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';

jest.mock('@/components/DevToolsModal', () => ({ __esModule: true, default: () => null }));

type Node = TestRenderer.ReactTestInstance;
const g = globalThis as { __DEV__?: boolean };

describe('Settings: Developer group (dev build)', () => {
  let prev: boolean | undefined;
  beforeAll(() => {
    prev = g.__DEV__;
    g.__DEV__ = true;
  });
  afterAll(() => {
    g.__DEV__ = prev;
  });

  it('shows Game Dev Tools in its own group, just above Restart Game', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Settings = require('@/components/SettingsModal').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
    const { renderer, unmount } = renderWithProviders(<Settings visible onClose={() => undefined} />);
    const ids: string[] = [];
    for (const n of renderer.root.findAll((x: Node) => typeof x.props.testID === 'string' && x.props.testID.startsWith('settings-group-'))) {
      if (!ids.includes(n.props.testID)) ids.push(n.props.testID);
    }
    expect(ids.slice(-2)).toEqual(['settings-group-developer', 'settings-group-restart']);
    const labels = renderer.root
      .findAll((n: Node) => (n.type as unknown) === 'Text')
      .map((n: Node) => [n.props.children].flat().join(''));
    expect(labels).toContain('Game Dev Tools');
    unmount();
  });
});
