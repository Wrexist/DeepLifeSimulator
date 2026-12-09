/**
 * REL-4: the public privacy policy was iOS-only while the app ships on Google
 * Play (Play Billing via expo-iap, the Android AD_ID permission). It also
 * listed Expo as a live update processor with `updates.enabled: false`, and
 * did not mention the live-ops fetch from GitHub Pages.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '../..');
const policy = fs
  .readFileSync(path.join(ROOT, 'support-site/privacy.html'), 'utf8')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const deps: Record<string, string> = { ...pkg.dependencies };
const appConfig = fs.readFileSync(path.join(ROOT, 'app.config.js'), 'utf8');
const eas = fs.readFileSync(path.join(ROOT, 'eas.json'), 'utf8');

/** Package -> the processor name the policy must use for it. */
const PROCESSORS: Record<string, string> = {
  'react-native-purchases': 'RevenueCat',
  'react-native-google-mobile-ads': 'Google AdMob',
  '@react-native-firebase/analytics': 'Firebase Analytics',
  'expo-iap': 'Google Play',
};

describe('privacy policy covers what the app ships', () => {
  it.each(Object.entries(PROCESSORS))('names the processor for %s', (pkgName, processor) => {
    if (!deps[pkgName]) return;
    expect(policy).toContain(processor);
  });

  it('covers Google Play distribution, billing and subscription cancellation', () => {
    expect(policy).toMatch(/Google Play Billing/);
    expect(policy).toMatch(/Google Play → Payments &amp; subscriptions|Google Play → Payments & subscriptions/);
    expect(policy).toMatch(/age rating on the App Store or Google Play/);
  });

  it('explains Android advertising ID controls when AD_ID is declared', () => {
    if (!appConfig.includes('com.google.android.gms.permission.AD_ID')) return;
    expect(policy).toMatch(/advertising ID in Android Settings/);
  });

  it('does not describe Expo as delivering updates while updates are disabled', () => {
    if (!/updates:\s*{[^}]*enabled:\s*false/.test(appConfig)) return;
    expect(policy).not.toMatch(/over-the-air update delivery/);
    expect(policy).not.toMatch(/Expo \(updates\)/);
  });

  // The policy goes live when this merges, while players are still on the
  // 2.18.0 binary, so every sentence has to be true of that build AND the next.
  it('does not promise a Settings rename the app has never had', () => {
    expect(policy).not.toMatch(/change your character name/i);
  });

  it('names the current iOS tracking settings path', () => {
    expect(policy).toMatch(/Privacy &amp; Security → Tracking|Privacy & Security → Tracking/);
  });

  it('explains the add-only Photos key without claiming read access (REL-7)', () => {
    if (!appConfig.includes('NSPhotoLibraryAddUsageDescription')) return;
    expect(appConfig).not.toMatch(/NSPhotoLibraryUsageDescription/);
    expect(policy).toMatch(/never reads your photo library/);
    // Worded so it is also true of a build without the key, where the share
    // sheet simply does not offer Save Image.
    expect(policy).toMatch(/If the share sheet offers Save Image/);
  });

  it('discloses the GitHub Pages live-ops fetch when production points there', () => {
    if (!eas.includes('github.io/DeepLifeSimulator/liveops.json')) return;
    expect(policy).toContain('GitHub Pages');
    expect(policy).toMatch(/IP address/);
  });
});
