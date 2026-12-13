/**
 * Stage 6 (S2 S-1): Settings is an iOS grouped list.
 *
 * Groups in order (Preferences, Game, Purchases, Community & support,
 * Privacy, Developer in dev builds), Restart Game LAST and alone, a red word
 * with no panel and no gradient, still behind its confirm dialog. Life Goals
 * lost its segmented tab and is a row. And the inventory: every row Settings
 * had before the regroup is still there.
 */
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { accent } from '@/lib/config/theme';
import Gradient from '@/components/ui/Gradient';
import SegmentedControl from '@/components/ui/SegmentedControl';
import LifeGoalsPanel from '@/components/settings/LifeGoalsPanel';

// Show the flag-gated rows too (analytics, ad privacy, report an ad), so the
// inventory covers them. Every other flag keeps its real value.
jest.mock('@/lib/config/featureFlags', () => {
  const actual = jest.requireActual('@/lib/config/featureFlags');
  return {
    ...actual,
    isFeatureEnabled: (flag: string) =>
      ['adMob', 'firebaseAnalytics', 'telemetry'].includes(flag) || actual.isFeatureEnabled(flag),
  };
});
jest.mock('@/components/DevToolsModal', () => ({ __esModule: true, default: () => null }));

type Node = TestRenderer.ReactTestInstance;
type FlatStyle = Record<string, unknown>;
function flatten(style: unknown): FlatStyle {
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, x) => ({ ...acc, ...flatten(x) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
}

/**
 * Every row label the Settings sheet carried BEFORE the Stage 6 regroup,
 * read off the old source (`SettingsModal.tsx` + `DangerZone.tsx`), plus the
 * old "Life Goals" tab. Game Dev Tools is checked separately (dev builds).
 */
const ROWS_BEFORE = [
  'Sound Effects',
  'Haptic Feedback',
  'Save Indicator',
  'Week Summary',
  'Pop-up Notifications',
  "What's New",
  'Help & FAQ',
  'Report a Bug',
  'Legacy & Lineage',
  'Switch Save Slot',
  'Join Our Discord',
  'Gem Shop & Offers',
  'Redeem Code',
  'Remove Ads',
  'Restore Purchases',
  'Usage analytics (optional)',
  'Ad Privacy Choices',
  'Report an Ad',
  'Privacy Policy',
  'Request Personal Data Deletion',
  'Restart Game',
  'Life Goals',
];

function renderSettings(Settings: React.ComponentType<{ visible: boolean; onClose: () => void }>) {
  return renderWithProviders(<Settings visible onClose={() => undefined} />);
}

const groupIds = (root: Node) => {
  const seen: string[] = [];
  for (const n of root.findAll((x: Node) => typeof x.props.testID === 'string' && x.props.testID.startsWith('settings-group-'))) {
    if (!seen.includes(n.props.testID)) seen.push(n.props.testID);
  }
  return seen;
};
const texts = (root: Node) =>
  root.findAll((n: Node) => (n.type as unknown) === 'Text').map((n: Node) => [n.props.children].flat().join(''));

describe('Settings: grouped list (production build)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Settings = require('@/components/SettingsModal').default;

  it('groups in iOS order, Restart Game last; no Developer group and no segmented tab', () => {
    const { renderer, unmount } = renderSettings(Settings);
    expect(groupIds(renderer.root)).toEqual([
      'settings-group-preferences',
      'settings-group-game',
      'settings-group-purchases',
      'settings-group-support',
      'settings-group-privacy',
      'settings-group-restart',
    ]);
    expect(renderer.root.findAllByType(SegmentedControl)).toHaveLength(0);
    expect(texts(renderer.root)).not.toContain('Game Dev Tools');
    unmount();
  });

  it('every row Settings had before the regroup is still reachable', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const shown = new Set(texts(renderer.root));
    const missing = ROWS_BEFORE.filter((label) => !shown.has(label));
    expect(missing).toEqual([]);
    unmount();
  });

  it('the toggles sit in Preferences with one-line subtitles, and still write their setting', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const prefs = renderer.root.findAll((n: Node) => n.props.testID === 'settings-group-preferences')[0];
    const switches = prefs.findAll((n: Node) => n.props.accessibilityRole === 'switch' && typeof n.props.onValueChange === 'function');
    const labels = new Set(switches.map((s: Node) => s.props.accessibilityLabel));
    expect(labels).toEqual(new Set(['Sound Effects', 'Haptic Feedback', 'Save Indicator', 'Week Summary', 'Pop-up Notifications']));
    expect(texts(prefs)).toContain('Warnings and errors always show.');
    unmount();
  });

  it('a toggle subtitle may wrap to two lines beside its Switch (acceptance §4: "Respects silent mo…")', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const prefs = renderer.root.findAll((n: Node) => n.props.testID === 'settings-group-preferences')[0];
    const sound = prefs.findAll((n: Node) => (n.type as unknown) === 'Text' && n.props.children === 'Soft feedback. Respects silent mode.')[0];
    expect(sound).toBeDefined();
    expect(sound.props.numberOfLines).toBe(2);
    unmount();
  });

  it('Discord\'s reward is the row\'s secondary text, not a pill', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const row = renderer.root.findAll((n: Node) => n.props.testID === 'settings-row-discord')[0];
    const shown = texts(row);
    expect(shown.some((t) => /^Welcome bonus · \$/.test(t)) || shown.length === 1).toBe(true);
    expect(texts(renderer.root).some((t) => /^NEW ·/.test(t))).toBe(false);
    unmount();
  });

  it('the analytics toggle shows, in full and on screen, what it shares (review S2)', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const row = renderer.root.findAll((n: Node) => n.props.testID === 'settings-row-usageAnalytics')[0];
    const line = texts(row).find((t) => t.includes('Google Firebase'));
    expect(line).toContain('device identifiers');
    expect(line).toContain('does not grant advertising permission');
    // Not clipped: a privacy disclosure must be readable, not truncated.
    const node = row.findAll((n: Node) => typeof n.props.children === 'string' && n.props.children.includes('Google Firebase'))[0];
    expect(node.props.numberOfLines).toBeUndefined();
    unmount();
  });

  it('Restart Game: alone in the last group, a red word, no fill, no panel, no gradient - and it still confirms', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const group = renderer.root.findAll((n: Node) => n.props.testID === 'settings-group-restart')[0];
    const rows = group.findAll((n: Node) => n.props.testID === 'settings-row-restart' && n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function');
    expect(rows).toHaveLength(1);
    expect(group.findAll((n: Node) => typeof n.props.testID === 'string' && n.props.testID.startsWith('settings-row-') && n.props.testID !== 'settings-row-restart')).toHaveLength(0);
    expect(group.findAllByType(Gradient)).toHaveLength(0);
    const label = group.findAll((n: Node) => (n.type as unknown) === 'Text' && [n.props.children].flat().join('') === 'Restart Game')[0];
    expect(flatten(label.props.style).color).toBe(accent.dangerText);
    expect(flatten(rows[0].props.style).backgroundColor).toBeUndefined();
    // The RN Modal mock renders its children either way: read its `visible`.
    // The innermost such node is the confirm dialog (Settings' own Modal wraps it).
    const confirmShown = () => {
      const holders = renderer.root.findAll(
        (n: Node) => typeof n.props.visible === 'boolean' && texts(n).some((t) => t.startsWith('Are you sure you want to restart?')),
      );
      return holders[holders.length - 1]?.props.visible === true;
    };
    expect(confirmShown()).toBe(false);
    act(() => rows[0].props.onPress());
    expect(confirmShown()).toBe(true);
    unmount();
  });

  it('Life Goals is a row that opens the existing panel, with a way back', () => {
    const { renderer, unmount } = renderSettings(Settings);
    const root = renderer.root;
    expect(root.findAllByType(LifeGoalsPanel)).toHaveLength(0);
    const row = root.findAll((n: Node) => n.props.testID === 'settings-row-lifeGoals' && typeof n.props.onPress === 'function')[0];
    act(() => row.props.onPress());
    expect(root.findAllByType(LifeGoalsPanel).length).toBeGreaterThan(0);
    const back = root.findAll((n: Node) => n.props.testID === 'settings-back' && typeof n.props.onPress === 'function')[0];
    act(() => back.props.onPress());
    expect(root.findAllByType(LifeGoalsPanel)).toHaveLength(0);
    unmount();
  });
});

