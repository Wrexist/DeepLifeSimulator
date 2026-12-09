/**
 * REL-5: the support site's What's New page said v2.5.8 was LATEST while the
 * live build was 2.18.0 (App Store 1.9.0). The top entry must name the current
 * in-app changelog version and the current App Store version.
 */
import fs from 'fs';
import path from 'path';
import { CHANGELOG } from '@/lib/config/changelog';

const ROOT = path.join(__dirname, '../..');
const html = fs.readFileSync(path.join(ROOT, 'support-site/whats-new.html'), 'utf8');
const aso = fs.readFileSync(path.join(ROOT, 'marketing/aso/metadata.mjs'), 'utf8');

describe("support-site What's New is current", () => {
  const firstEntry = html.slice(html.indexOf('<div class="changelog'), html.indexOf('</div>', html.indexOf('<div class="verbar"')));

  it('labels the latest entry with CHANGELOG[0].version', () => {
    expect(firstEntry).toContain('LATEST');
    expect(firstEntry).toContain(CHANGELOG[0].version);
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
