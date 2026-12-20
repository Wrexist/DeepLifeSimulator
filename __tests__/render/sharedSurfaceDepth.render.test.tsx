/**
 * Immersive Stage 2 (S2B): the shared surfaces read the depth tokens.
 *
 * `utils/glassmorphismStyles.ts`, `components/ui/Card.tsx` and
 * `components/ui/BaseModal.tsx` are imported by ~90 files between them, so
 * pointing them at `lib/config/depth.ts` is how most screens pick up the
 * elevation ladder without a per-screen edit (SYSTEM §6.3 step 2, §4.2).
 * These tests pin each surface to its level by VALUE from the token module,
 * so a token change moves the assertion with it and a local literal creeping
 * back in fails.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Text } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import {
  accentSplit,
  colors,
  elevation,
  elevationLight,
  elevationStyle,
  glass,
  glassOpaque,
  radius,
  scrim,
} from '@/lib/config/theme';
import {
  elevationLevelFor,
  getGlassButton,
  getGlassCard,
  getGlassCategoryTabsContainer,
  getGlassContainer,
  getGlassHeader,
  getGlassIconContainer,
  getGlassTab,
  getGlassTabBar,
  getPlatformShadows,
} from '@/utils/glassmorphismStyles';
import { Card, cardStyle, CARD_DRAWS_HIGHLIGHT } from '@/components/ui/Card';

let mockDark = true;
jest.mock('@/hooks/useTheme', () => ({
  useTheme: () => {
    const { getThemeColors } = jest.requireActual('@/lib/config/theme');
    return { theme: getThemeColors(mockDark), isDark: mockDark, darkMode: mockDark };
  },
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
jest.mock('@/components/ui/AlertHost', () => ({ __esModule: true, default: () => null }));

// eslint-disable-next-line import/first
import BaseModal from '@/components/ui/BaseModal';
import { fakeGameStore, WithGameStore } from './helpers/fakeGameStore';

const SHADOW_KEYS = ['shadowColor', 'shadowOffset', 'shadowOpacity', 'shadowRadius', 'boxShadow'];
const ONE_SIDED = /^border(Left|Right|Top|Bottom)(Width|Color)$/;

/** The jest RN mock's StyleSheet.flatten is the identity, so flatten here. */
function flat(style: unknown): Record<string, unknown> {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flat));
  return style && typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

function hasShadow(style: object): boolean {
  return SHADOW_KEYS.some((k) => k in style);
}

describe('glassmorphismStyles reads the depth ladder', () => {
  it('cards are e1, lead cards (elevation >= 10) are e2, on the card radius', () => {
    const card = getGlassCard(true, 6);
    expect(card.backgroundColor).toBe(elevation.e1.fill);
    expect(card.borderColor).toBe(elevation.e1.border);
    expect(card.borderWidth).toBe(1);
    expect(card.borderRadius).toBe(radius.card);
    expect(card).toMatchObject(elevationStyle('e1'));

    const lead = getGlassCard(true, 12);
    expect(lead.backgroundColor).toBe(elevation.e2.fill);
    expect(lead.borderColor).toBe(elevation.e2.border);
    expect(lead).toMatchObject(elevationStyle('e2'));
  });

  it('the lifted card separates from the canvas more than the old surface did', () => {
    // The whole point of the stage: 1.16 : 1 navy-on-navy -> e1. If the token
    // ever drops back to the old surface, this is the test that says so.
    expect(getGlassCard(true).backgroundColor).not.toBe(colors.dark.surface);
  });

  it('light mode reads the flat light ladder: no shadow at all', () => {
    const card = getGlassCard(false, 12);
    expect(card.backgroundColor).toBe(elevationLight.e2.fill);
    expect(card.borderColor).toBe(elevationLight.e2.border);
    expect(hasShadow(card)).toBe(false);
    for (const style of [getGlassContainer(false), getGlassHeader(false), getGlassIconContainer(false)]) {
      expect(hasShadow(style)).toBe(false);
    }
  });

  it('containers and headers are e1 surfaces, not translucent glass', () => {
    for (const style of [getGlassContainer(true, 0.15), getGlassHeader(true)]) {
      expect(style.backgroundColor).toBe(elevation.e1.fill);
      expect(style.borderColor).toBe(elevation.e1.border);
    }
  });

  it('wells (icon bubble, category track, resting tab) are the inset level', () => {
    for (const style of [getGlassIconContainer(true, 40), getGlassCategoryTabsContainer(true), getGlassTab(true)]) {
      expect(style.backgroundColor).toBe(elevation.inset.fill);
      expect(style.borderColor).toBe(elevation.inset.border);
    }
  });

  it('buttons carry no shadow; active buttons and tabs are e2 with the tint border', () => {
    expect(hasShadow(getGlassButton(true))).toBe(false);
    expect(getGlassButton(true).backgroundColor).toBe(elevation.e1.fill);
    for (const active of [getGlassButton(true, true), getGlassTab(true, true)]) {
      expect(active.backgroundColor).toBe(elevation.e2.fill);
      expect(active.borderColor).toBe(accentSplit.tintBorder);
      expect(hasShadow(active)).toBe(false);
    }
  });

  it('getPlatformShadows maps legacy numbers onto e1/e2/e3 and never e4', () => {
    expect(elevationLevelFor(3)).toBe('e1');
    expect(elevationLevelFor(5)).toBe('e1');
    expect(elevationLevelFor(6)).toBe('e2');
    expect(elevationLevelFor(10)).toBe('e2');
    expect(elevationLevelFor(12)).toBe('e3');
    expect(elevationLevelFor(99)).toBe('e3');
    expect(getPlatformShadows(16, 0.35, 12, 28)).toEqual(elevationStyle('e3'));
  });

  it('a shadow always falls straight down, even where a caller asked for up', () => {
    // DMSystem's composer passed offsetY -4; light comes from above (§3.1).
    const s = getPlatformShadows(8, 0.3, -4, 16);
    expect('shadowOffset' in s && s.shadowOffset).toEqual({ width: 0, height: elevation.e2.shadow?.y });
  });

  it('the tab bar is opaque: no scrolling content reads through it (art reset phase 4)', () => {
    const bar = getGlassTabBar(true);
    // A stacked glass.bar (0.986) still let "Earn $500" through on a device.
    expect(bar.backgroundColor).toBe(glassOpaque.bar);
    expect(bar.backgroundColor).toMatch(/^#[0-9A-F]{6}$/i);
    expect(bar.borderTopColor).toBe(glass.barHairline);
    expect(hasShadow(bar)).toBe(false);
    expect(getGlassTabBar(false).backgroundColor).toBe(elevationLight.e3.fill);
    expect(elevationLight.e3.fill).toMatch(/^#[0-9A-F]{6}$/i);
    // One layer: the layout draws no translucent tabBarBackground over it.
    const layout = fs.readFileSync(path.join(__dirname, '../../app/(tabs)/_layout.tsx'), 'utf8');
    expect(layout).not.toMatch(/tabBarBackground:/);
    expect(layout).toMatch(/\.\.\.getGlassTabBar\(isDark\)/);
  });

  it('no helper declares a one-sided border except the tab bar hairline', () => {
    const styles = [
      getGlassCard(true), getGlassContainer(true), getGlassButton(true, true), getGlassTab(true),
      getGlassIconContainer(true), getGlassHeader(true), getGlassCategoryTabsContainer(true),
    ];
    for (const style of styles) {
      expect(Object.keys(style).filter((k) => ONE_SIDED.test(k))).toEqual([]);
    }
  });

  it('the helper module holds no colour literals of its own', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'utils', 'glassmorphismStyles.ts'), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code.match(/rgba?\(|'#[0-9A-Fa-f]{3,8}'|shadowColor:/g)).toBeNull();
  });
});

describe('Card is the e1 unit', () => {
  it('cardStyle carries the e1 fill, four-sided border, radius and shadow', () => {
    expect(cardStyle.backgroundColor).toBe(elevation.e1.fill);
    expect(cardStyle.borderColor).toBe(elevation.e1.border);
    expect(cardStyle.borderWidth).toBe(1);
    expect(cardStyle.borderRadius).toBe(radius.card);
    expect(cardStyle).toMatchObject(elevationStyle('e1'));
    expect(Object.keys(cardStyle).filter((k) => ONE_SIDED.test(k))).toEqual([]);
  });

  it('draws the e1 top highlight on native as an absolute, hidden hairline', () => {
    expect(CARD_DRAWS_HIGHLIGHT).toBe(true); // jest's Platform.OS is ios
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(<Card><Text>hello</Text></Card>);
    });
    const hl = r.root.find((n: ReactTestInstance) => n.props.testID === 'card-top-highlight');
    const style = flat(hl.props.style);
    expect(style).toMatchObject({
      position: 'absolute',
      top: 0,
      height: elevation.e1.highlight?.y,
      backgroundColor: elevation.e1.highlight?.color,
    });
    // Inset from the rounded corners, never a full-bleed stripe past them.
    expect(style.left).toBe(radius.card);
    expect(style.right).toBe(radius.card);
    expect(hl.props.pointerEvents).toBe('none');
    expect(hl.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('BaseModal is the e3 overlay over the modal scrim', () => {
  function render(dark: boolean) {
    mockDark = dark;
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        // BaseModal is a Sheet (S2D), which reads dark mode from the store.
        <WithGameStore store={fakeGameStore({ settings: { darkMode: dark } })}>
          <BaseModal visible onClose={() => {}} title="Title" testID="bm">
            <Text>body</Text>
          </BaseModal>
        </WithGameStore>,
      );
    });
    return r;
  }

  /** Every flattened style in the tree that sets a backgroundColor. */
  function backgrounds(r: TestRenderer.ReactTestRenderer): Record<string, unknown>[] {
    return r.root
      .findAll((n: ReactTestInstance) => typeof n.type === 'string' && n.props.style != null)
      .map((n: ReactTestInstance) => flat(n.props.style))
      .filter((s) => s && 'backgroundColor' in s);
  }

  afterEach(() => {
    mockDark = true;
  });

  it('dark: scrim.modal overlay, the OPAQUE glass fill (no blur is drawn), e3 border and shadow', () => {
    const r = render(true);
    const bgs = backgrounds(r);
    expect(bgs.some((s) => s.backgroundColor === scrim.modal)).toBe(true);
    // Translucent glass only over a real blur (depth.ts): with none behind the
    // panel, 0.92 let the screen read through it (stage-2 shots).
    expect(bgs.some((s) => s.backgroundColor === glass.sheet)).toBe(false);
    const sheet = bgs.find((s) => s.backgroundColor === glassOpaque.sheet);
    expect(sheet).toBeDefined();
    expect(sheet).toMatchObject({ borderColor: elevation.e3.border, borderWidth: 1 });
    expect(sheet).toMatchObject(elevationStyle('e3'));
    expect(bgs.some((s) => s.backgroundColor === colors.dark.overlay)).toBe(false);
    expect(bgs.some((s) => s.backgroundColor === colors.dark.surface)).toBe(false);
  });

  it('dark: the e3 top highlight is drawn and hidden from assistive tech', () => {
    const r = render(true);
    const hl = r.root.find((n: ReactTestInstance) => n.props.testID === 'bm-top-highlight');
    // BaseModal is a Sheet now (S2D): the hairline is inset by the corner
    // radius because the outer panel no longer clips (that kept the iOS shadow).
    expect(flat(hl.props.style)).toMatchObject({
      position: 'absolute',
      top: 0,
      left: radius.sheet,
      right: radius.sheet,
      backgroundColor: elevation.e3.highlight?.color,
    });
    expect(hl.props.accessibilityElementsHidden).toBe(true);
  });

  it('Reduce Transparency keeps the opaque glass fill', async () => {
    const RN = jest.requireMock('react-native') as Record<string, unknown>;
    const previous = RN.AccessibilityInfo;
    RN.AccessibilityInfo = {
      isReduceTransparencyEnabled: () => Promise.resolve(true),
      addEventListener: () => ({ remove: () => {} }),
    };
    try {
      const r = render(true);
      await act(async () => {
        await Promise.resolve();
      });
      const bgs = backgrounds(r);
      expect(bgs.some((s) => s.backgroundColor === glassOpaque.sheet)).toBe(true);
      expect(bgs.some((s) => s.backgroundColor === glass.sheet)).toBe(false);
    } finally {
      RN.AccessibilityInfo = previous;
    }
  });

  it('light: the flat light ladder, no highlight, no shadow', () => {
    const r = render(false);
    const bgs = backgrounds(r);
    const sheet = bgs.find((s) => s.backgroundColor === elevationLight.e3.fill && s.borderWidth === 1);
    expect(sheet).toBeDefined();
    expect(sheet).toMatchObject({ borderColor: elevationLight.e3.border });
    expect(hasShadow(sheet as object)).toBe(false);
    expect(bgs.some((s) => s.backgroundColor === colors.light.overlay)).toBe(true);
    expect(r.root.findAll((n: ReactTestInstance) => n.props.testID === 'bm-top-highlight')).toHaveLength(0);
  });
});
