import fs from 'fs';
import path from 'path';
import React from 'react';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import Progression from '@/app/(tabs)/progression';
import { achievements as LIVE_CATALOGUE } from '@/src/features/onboarding/achievementsData';

/**
 * Profile showed two achievement counts for the same player: the header card
 * read the live catalogue ("0/159") and the inline "Browse achievements" card a
 * scroll below read the dead `gameState.achievements` array ("0/42", nothing in
 * it ever completes). The header is now the only count and it opens the live
 * browser (AchievementsModal, the one Home already uses).
 */
const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

function findByLabel(root: ReactTestInstance, prefix: string): ReactTestInstance | undefined {
  return root.findAll(
    (n) => typeof n.props?.accessibilityLabel === 'string'
      && n.props.accessibilityLabel.startsWith(prefix)
      && typeof n.props.onPress === 'function',
  )[0];
}

describe('Profile achievements - one count, one source', () => {
  it('does not render the dead-catalogue browser any more', () => {
    const src = read('app/(tabs)/progression.tsx').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(src).not.toMatch(/<ProgressOverview\b/);
    expect(src).toMatch(/<AchievementsModal\b/);
  });

  it('the header counts the live catalogue and opens the live browser', () => {
    const { renderer, unmount } = renderWithProviders(<Progression />);
    const json = JSON.stringify(renderer.toJSON());
    // No second, smaller denominator anywhere on the screen.
    expect(json).not.toMatch(/\/42\b/);

    const card = findByLabel(renderer.root, 'Achievements, ');
    expect(card).toBeDefined();
    const label: string = card!.props.accessibilityLabel;
    const total = Number(/of (\d+) complete/.exec(label)?.[1]);
    // Gold entries claimed on this device are hidden from the list, so the
    // total can only be the live catalogue or a little under it - never 42.
    expect(total).toBeGreaterThan(42);
    expect(total).toBeLessThanOrEqual(LIVE_CATALOGUE.length);

    const closeButtons = () =>
      renderer.root.findAll((n) => n.props?.accessibilityLabel === 'Close achievements').length;
    expect(closeButtons()).toBe(0);
    act(() => card!.props.onPress());
    expect(closeButtons()).toBeGreaterThan(0);
    unmount();
  });


  it('the catalogue it opens leads with the same claimed count, not "completed"', () => {
    // Profile counts claimed; the modal used to say "39 of 159 completed" one
    // tap away from "0/159". It now says claimed and names the ready ones.
    const src = read('components/AchievementsProgress.tsx');
    expect(src).toMatch(/\{stats\.claimed\} of \{stats\.total\} claimed/);
    expect(src).toMatch(/claimed: categorizedAchievements\.filter\(a => a\.claimed\)\.length/);
    expect(src).not.toMatch(/\{stats\.completed\} of \{stats\.total\} completed/);
  });
});
