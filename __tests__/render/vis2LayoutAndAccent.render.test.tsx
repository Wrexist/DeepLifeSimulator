/**
 * Swarm pass 2 visual audit, fixer V2B: VIS2-5, 6, 7 (in these files), 12, 18,
 * 19, 20, 21, 25, 30, 31.
 *
 * The react-native test mock runs no layout pass, so overlap and clipping can't
 * be measured. Each test pins the style contract that caused the defect
 * instead: the column that never shrank, the row that couldn't wrap, the
 * light-theme fill, the low-alpha chip, the faded card. Where a component
 * mounts cheaply it is rendered and its resolved style read. Otherwise the
 * source is scanned, the same technique as commitmentModalLayout.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import ActivityCommitmentModal from '@/components/ActivityCommitmentModal';
import BugReportSheet from '@/components/settings/BugReportSheet';
import SmartNotificationCenter from '@/components/SmartNotificationCenter';
import ShopItemCard from '@/components/shop/ShopItemCard';
import { TierChip } from '@/components/computer/LuxuryApp';
import { luxuryTierVisual } from '@/components/computer/luxury/luxuryArt';
import PetApp from '@/components/mobile/PetApp';
import RealEstateApp from '@/components/computer/RealEstateApp';
import { APP_CATALOG } from '@/components/launcher/appCatalog';
import { getAppIconAsset } from '@/components/ui/appIconAssets';
import { actionColors, colors, uiPalette } from '@/lib/config/theme';

type Node = TestRenderer.ReactTestInstance;
type FlatStyle = Record<string, unknown>;

// The RN mock's StyleSheet.flatten returns arrays untouched, so flatten here.
function flattenStyle(style: unknown): FlatStyle {
  // A Pressable's style may be a function of its press state; read it at rest.
  if (typeof style === 'function') return flattenStyle((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, s) => ({ ...acc, ...flattenStyle(s) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
}
const flat = (n: Node): FlatStyle => flattenStyle(n.props.style);
const byTestId = (root: Node, id: string): Node[] =>
  root.findAll((n) => n.props?.testID === id && typeof n.type === 'string');

const read = (rel: string) =>
  fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8').replace(/\r\n/g, '\n');

/** True when a colour string has an alpha below 1 (rgba / 8-digit hex). */
function isTranslucent(color: unknown): boolean {
  if (typeof color !== 'string') return true;
  const rgba = /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(color);
  if (rgba) return Number(rgba[1]) < 1;
  if (/^#[0-9a-f]{8}$/i.test(color)) return color.slice(7).toLowerCase() !== 'ff';
  return false;
}

describe('VIS2-5 Activity Commitments header', () => {
  it('the title column shrinks, so the close button no longer sits on the subtitle', () => {
    const { renderer, unmount } = renderWithProviders(<ActivityCommitmentModal visible onClose={() => {}} />);
    const [text] = byTestId(renderer.root, 'commitments-header-text');
    expect(text).toBeDefined();
    expect(flat(text)).toMatchObject({ flex: 1, minWidth: 0 });

    const [close] = byTestId(renderer.root, 'commitments-close');
    const s = flat(close);
    // BaseModal's round 44px close button, with a gap before it.
    expect(s.width).toBe(44);
    expect(s.borderRadius).toBe(22);
    expect(Number(s.marginLeft)).toBeGreaterThan(0);
    unmount();
  });

  it('the title may take two lines rather than cutting to "Activity Commitm…" (acceptance §4)', () => {
    const { renderer, unmount } = renderWithProviders(<ActivityCommitmentModal visible onClose={() => {}} />);
    const [text] = byTestId(renderer.root, 'commitments-header-text');
    const title = text.findAll((n) => typeof n.type === 'string' && n.props.children === 'Activity commitments')[0];
    expect(title).toBeDefined();
    expect(title.props.numberOfLines).toBe(2);
    unmount();
  });

  it('Save Changes is a flat fill, never the green gradient (VIS2-7)', () => {
    const src = read('components/ActivityCommitmentModal.tsx');
    expect(src).not.toMatch(/'#10B981', '#059669'/);
    expect(src).toMatch(/actionColors\.primary/);
  });
});

describe('VIS2-6 Report a Problem action row', () => {
  it('three equal buttons that share the row and may wrap; Email is the one primary', () => {
    const { renderer, unmount } = renderWithProviders(<BugReportSheet visible onClose={() => {}} />);
    const email = byTestId(renderer.root, 'bug-report-email')[0];
    const discord = byTestId(renderer.root, 'bug-report-discord')[0];
    const share = byTestId(renderer.root, 'bug-report-share')[0];
    for (const b of [email, discord, share]) {
      expect(flat(b)).toMatchObject({ flex: 1, minWidth: 0 });
    }
    expect(flat(email).backgroundColor).toBe(actionColors.primary);
    // Discord's brand indigo and a second blue are gone: the other two are tonal.
    expect(flat(discord).backgroundColor).not.toBe('#5865F2');
    expect(flat(discord).backgroundColor).toBe(flat(share).backgroundColor);
    expect(flat(discord).backgroundColor).not.toBe(actionColors.primary);

    // Their row can wrap and is not right-anchored (which pushed Discord off
    // the left edge at 375).
    let row: Node | null = email.parent;
    while (row && (typeof row.type !== 'string' || row.props?.testID === 'bug-report-email')) row = row.parent;
    expect(row).not.toBeNull();
    const rowStyle = flat(row as Node);
    expect(rowStyle.flexWrap).toBe('wrap');
    expect(rowStyle.justifyContent).not.toBe('flex-end');
    unmount();
  });
});

describe('VIS2-12 Smart Notifications uses dark theme tokens', () => {
  it('inactive filter chips are not the light-theme surface', () => {
    const { renderer, unmount } = renderWithProviders(<SmartNotificationCenter visible onClose={() => {}} />);
    const unread = byTestId(renderer.root, 'notif-filter-unread')[0];
    expect(unread).toBeDefined();
    const bg = flat(unread).backgroundColor;
    expect(bg).not.toBe(uiPalette.lightSurface);
    expect(bg).toBe(colors.dark.surfaceInteractive);

    const all = byTestId(renderer.root, 'notif-filter-all')[0];
    expect(flat(all).backgroundColor).toBe(actionColors.primary);
    unmount();
  });

  it('cards no longer default to a white surface', () => {
    const src = read('components/SmartNotificationCenter.tsx');
    const block = /\n {2}notificationCard: \{([^}]*)\}/.exec(src);
    expect(block).not.toBeNull();
    expect((block as RegExpExecArray)[1]).not.toMatch(/backgroundColor: uiPalette\.white/);
  });
});

describe('VIS2-18 Luxury tier chip is opaque over the artwork', () => {
  it.each(['entry', 'premium', 'ultra'] as const)('%s chip has an opaque base', (tier) => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<TierChip tv={luxuryTierVisual(tier)} theme={colors.dark} />);
    });
    const chip = byTestId((r as TestRenderer.ReactTestRenderer).root, 'luxury-tier-chip')[0];
    expect(isTranslucent(flat(chip).backgroundColor)).toBe(false);
    act(() => (r as TestRenderer.ReactTestRenderer).unmount());
  });
});

describe('VIS2-19 Garage dealership cards stay readable without a licence', () => {
  const src = read('components/computer/VehicleApp.tsx');
  it('the card is never faded as a whole', () => {
    expect(src).not.toMatch(/opacity: buyable \? 1 : 0\.55/);
  });
  it('the licence CTAs use the shared primary, not amber (VIS2-7)', () => {
    expect(src).not.toMatch(/\? accent\.amber : theme\.surfaceElevated/);
  });
});

describe('VIS2-20 every launcher app has art or a coloured tile', () => {
  it('no app falls back to the grey placeholder chip', () => {
    const bare = APP_CATALOG.filter((app) => !getAppIconAsset(app.id) && !app.tint).map((app) => app.id);
    expect(bare).toEqual([]);
  });

  it('luxury resolves its generated tile, not a stopgap tint (E8)', () => {
    expect(getAppIconAsset('luxury')).toBeDefined();
  });

  it('the luxury tile is a 256x256 WebP small enough to sit with its siblings', () => {
    const file = path.join(process.cwd(), 'assets/images/AppIcons/luxury.webp');
    const buf = fs.readFileSync(file);
    expect(buf.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(buf.subarray(8, 12).toString('ascii')).toBe('WEBP');
    expect(buf.length).toBeLessThan(8 * 1024);
    expect(fs.existsSync(path.join(process.cwd(), 'scripts/generate-luxury-icon.mjs'))).toBe(true);
  });
});

describe('VIS2-21 Store card copy has room', () => {
  const props = {
    title: '50,000 Gems',
    description: '50,000 gems - the best gem value in the store',
    priceLabel: '$99.99',
    priceKind: 'money' as const,
    buttonText: 'Buy',
    onPress: () => {},
    accent: 'gems' as const,
    badges: [{ label: 'Best value', color: '#FACC15' }],
  };

  it.each(['row', 'hero'] as const)('%s: badges sit in flow, description gets 3 lines, CTA is flat primary', (variant) => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<ShopItemCard {...props} variant={variant} />);
    });
    const root = (r as TestRenderer.ReactTestRenderer).root;
    const descNode = root.findAll(
      (n) => typeof n.type === 'string' && n.props?.children === props.description,
    )[0];
    expect(descNode.props.numberOfLines).toBe(3);

    // No badge floats over the copy, and no column reserves blank space for one.
    const absolute = root.findAll((n) => typeof n.type === 'string' && flat(n).position === 'absolute' && flat(n).right !== undefined);
    expect(absolute).toHaveLength(0);
    const column = descNode.parent as Node;
    expect(flat(column).paddingRight ?? 0).toBe(0);

    const cta = byTestId(root, 'shop-card-cta-fill')[0];
    expect(flat(cta).backgroundColor).toBe(actionColors.primary);
    act(() => (r as TestRenderer.ReactTestRenderer).unmount());
  });
});

describe('VIS2-25 empty collections show no all-zero stat card', () => {
  it('Pets with no companion: no Companion bonus card', () => {
    const { json, unmount } = renderWithProviders(<PetApp onBack={() => {}} />);
    // Wave B: the empty Pets tab is the EmptyStage (words and Adopt, no plinth).
    expect(json).toContain('Your companion will live here');
    expect(json).not.toContain('Companion bonus');
    expect(json).not.toContain('0 vaccinated');
    unmount();
  });

  it('Real Estate with no property: no Weekly rent / Appreciation strip', () => {
    const { json, unmount } = renderWithProviders(<RealEstateApp onBack={() => {}} />);
    // Wave B: nothing owned is the empty plinth, with no $0 stage above it.
    expect(json).toContain('Your first place goes here');
    expect(json).not.toContain('Portfolio equity');
    expect(json).not.toContain('Weekly rent');
    expect(json).not.toContain('+$0');
    unmount();
  });
});

describe('VIS2-30 weekly event choice labels are left-aligned in their row (the radio is gone, Stage 5)', () => {
  it('label is left-aligned and fills the row', () => {
    const src = read('components/WeeklyEventModal.tsx');
    const block = /\n\s*choiceText: \{([^}]*)\}/.exec(src);
    expect(block).not.toBeNull();
    expect((block as RegExpExecArray)[1]).toMatch(/textAlign: 'left'/);
    expect((block as RegExpExecArray)[1]).toMatch(/\bflex: 1\b/);
    const row = /\n\s*choiceContent: \{([^}]*)\}/.exec(src);
    expect((row as RegExpExecArray)[1]).not.toMatch(/justifyContent: 'center'/);
  });
});

describe('VIS2-31 the vital long-press hint is not read as a decimal point', () => {
  it('the hint dot sits on the ring, not after the number', () => {
    const src = read('components/TopStatsBar.tsx');
    const labelRowStart = src.indexOf('<View style={styles.vitalRingLabelRow}>');
    expect(labelRowStart).toBeGreaterThan(-1);
    const labelRow = src.slice(labelRowStart, src.indexOf('</Pressable>', labelRowStart));
    expect(labelRow).not.toContain('vitalRingMoreDot');
    const ringStart = src.indexOf('<View style={styles.vitalRingWrap}>');
    const ring = src.slice(ringStart, labelRowStart);
    expect(ring).toContain('vitalRingMoreDot');
    expect(src).toMatch(/VITAL_MORE_HINT_ON_RING = \{[^}]*position: 'absolute'/);
  });
});
