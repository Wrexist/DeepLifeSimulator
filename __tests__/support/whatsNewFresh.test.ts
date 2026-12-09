/**
 * REL-5: the support site's What's New page said v2.5.8 was LATEST while the
 * live build was 2.18.0 (App Store 1.9.0). The top entry must name the newest
 * RELEASED in-app changelog version and the current App Store version.
 *
 * The public page may lag the in-app changelog, but only by entries marked
 * `pendingRelease` (built, not yet in the stores). The in-app popup ships inside
 * the binary, so it can carry the next version's notes before release; the
 * website is live the moment it merges, so announcing that version there as
 * LATEST would point players at an update they cannot download yet. On release
 * day the flag is deleted, and this test then fails until the page catches up.
 */
import fs from 'fs';
import path from 'path';
import { CHANGELOG } from '@/lib/config/changelog';

const ROOT = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(ROOT, 'support-site/whats-new.html'), 'utf8');
const aso = fs.readFileSync(path.join(ROOT, 'marketing/aso/metadata.mjs'), 'utf8');

const pending = CHANGELOG.filter((e) => e.pendingRelease);
const released = CHANGELOG.filter((e) => !e.pendingRelease);

describe("support-site What's New is current", () => {
  const firstEntry = html.slice(html.indexOf('<div class="changelog'), html.indexOf('</div>', html.indexOf('<div class="verbar"')));

  it('has a released entry to compare against', () => {
    expect(released.length).toBeGreaterThan(0);
  });

  it('only the newest entries can be pending (a release cannot skip one)', () => {
    // Pending entries form a prefix of CHANGELOG. A pending entry below a
    // released one would mean a version shipped before the one it replaced.
    expect(CHANGELOG.slice(0, pending.length).every((e) => e.pendingRelease)).toBe(true);
  });

  it('labels the latest entry with the newest released version', () => {
    expect(firstEntry).toContain('LATEST');
    expect(firstEntry).toContain(`App version ${released[0].version}`);
  });

  it('never announces a version that is not in the stores yet', () => {
    for (const entry of pending) {
      expect(html).not.toContain(`App version ${entry.version}`);
    }
  });

  it('labels the latest entry with the App Store version', () => {
    const storeVersion = aso.match(/storeVersion:\s*'([\d.]+)'/)?.[1];
    expect(storeVersion).toBeDefined();
    expect(firstEntry).toContain(`App Store ${storeVersion}`);
  });

  it('has exactly one LATEST chip', () => {
    expect(html.match(/>LATEST</g)).toHaveLength(1);
  });
});
