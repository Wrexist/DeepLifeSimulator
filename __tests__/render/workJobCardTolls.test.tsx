import React from 'react';
import { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import Work from '@/app/(tabs)/work';

/**
 * The weekly stat toll on a job card used to render as a bare "-3" / "-2" next
 * to a 13px smile/heart glyph, so the only thing separating happiness from
 * health was the icon. PLAYER REPORT (2026-08-31) named the ambiguity; the chip
 * now names the stat the same way the Fitness / Reputation chips do.
 *
 * Stage 6 (S2 §1 job row): the costs moved into the row's opened state, so the
 * rows are opened first. They are still there, still named.
 */
describe('render - Work job cards name their weekly stat toll', () => {
  it('labels the happiness and health toll instead of a bare number', () => {
    const { renderer, unmount } = renderWithProviders(<Work />);
    const toggles = renderer.root.findAll(
      (n) => typeof n.props.testID === 'string' && n.props.testID.endsWith('-toggle') && typeof n.props.onPress === 'function',
    );
    expect(toggles.length).toBeGreaterThan(0);
    // Closed rows carry no costs: the row is title, one line and pay.
    expect(JSON.stringify(renderer.toJSON())).not.toContain('Happiness -3');
    for (const t of toggles) act(() => { t.props.onPress(); });
    const json = JSON.stringify(renderer.toJSON());

    // The default state is a fresh life, so every entry-tier career shows its
    // profile toll (-3 happiness / -2 health for the uniform default).
    expect(json).toContain('Happiness -3');
    expect(json).toContain('Health -2');
    unmount();
  });
});
