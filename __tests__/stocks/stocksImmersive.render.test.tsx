/**
 * Immersive Stage 7 wave A, S3 A5 (Apple Stocks).
 *
 * - Rows: a flat stock's line and pill are neutral grey; a rising one is
 *   success, a falling one danger. No sector tint on the row's background or
 *   border. The pill cycles % / price change on tap (local UI state).
 * - Market strip: zero counts carry no colour; "You own" never does.
 * - Trade sheet: Execute is the ONE primary; Buy/Sell and the order type are
 *   neutral segments.
 * - Recipe B is retired: the heroes are number-only `AppStage`s.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import StockRow from '@/components/stocks/StockRow';
import StockTradeModal from '@/components/stocks/StockTradeModal';
import StocksApp, { marketStripItems } from '@/components/mobile/StocksApp';
import Button from '@/components/ui/Button';
import { accent, getThemeColors } from '@/lib/config/theme';
import { renderWithProviders } from '../render/helpers/renderWithProviders';

jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

type Node = TestRenderer.ReactTestInstance;
type Style = Record<string, unknown>;

const dark = getThemeColors(true);
/** jest.setup mocks StyleSheet.flatten as identity, so merge style arrays here. */
const flat = (style: unknown): Style => {
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: Node) =>
  [n.props.children].flat().filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (r: TestRenderer.ReactTestRenderer) => r.root.findAll((n: Node) => (n.type as unknown) === 'Text');
const strokes = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll((n: Node) => typeof n.props.points === 'string').map((n: Node) => n.props.stroke);
const pillOf = (r: TestRenderer.ReactTestRenderer, label: string) => {
  const t = texts(r).find((n) => textOf(n) === label);
  expect(t).toBeDefined();
  return { fill: flat((t as Node).parent?.props.style).backgroundColor, text: flat((t as Node).props.style).color };
};

function renderRow(props: Partial<React.ComponentProps<typeof StockRow>> = {}) {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<StockRow symbol="AMZN" price={120} darkMode grouped {...props} />);
  });
  return r;
}

/** Two recorded weeks (v61 history): the row line draws only from real prices. */
const H = [
  { week: 1, value: 118 },
  { week: 2, value: 120 },
];

describe('S3 A5 rows: colour only when the stock moved', () => {
  it('no recorded prices: no line at all (the seeded illustrative curve is gone)', () => {
    const r = renderRow({ changePct: 0.04 });
    expect(strokes(r)).toHaveLength(0);
    act(() => r.unmount());
  });

  it('a flat stock: grey line, grey pill with muted text', () => {
    const r = renderRow({ changePct: 0, history: H });
    expect(strokes(r).length).toBeGreaterThan(0);
    expect(strokes(r).every((c) => c === dark.textMuted)).toBe(true);
    const pill = pillOf(r, '0.00%');
    expect(pill.fill).toBe(dark.surfaceElevated);
    expect(pill.text).toBe(dark.textMuted);
    act(() => r.unmount());
  });

  it('a rising stock is success-coloured, line and pill', () => {
    const r = renderRow({ changePct: 0.04, history: H });
    expect(strokes(r)).toContain(accent.success);
    expect(strokes(r)).not.toContain(accent.danger);
    expect(pillOf(r, '+4.00%').fill).toBe(accent.success);
    act(() => r.unmount());
  });

  it('a falling stock is danger-coloured, line and pill', () => {
    const r = renderRow({ changePct: -0.025, history: H });
    expect(strokes(r)).toContain(accent.danger);
    expect(strokes(r)).not.toContain(accent.success);
    expect(pillOf(r, '-2.50%').fill).toBe(accent.danger);
    act(() => r.unmount());
  });

  it('no sector tint on the row background or border, in either variant', () => {
    const sectorHues = [accent.info, accent.success, accent.purple, accent.warning, '#fbbf24'];
    for (const grouped of [true, false]) {
      const r = renderRow({ grouped, changePct: 0.01, dividendYield: 0.006 });
      const row = r.root.findAll((n: Node) => String(n.props.accessibilityLabel ?? '').startsWith('AMZN,'))[0];
      const style = flat(row.props.style);
      const bg = String(style.backgroundColor ?? '');
      for (const hue of sectorHues) expect(bg.startsWith(hue)).toBe(false);
      if (style.borderColor != null) expect(style.borderColor).toBe(dark.border);
      if (style.borderBottomColor != null) expect(style.borderBottomColor).toBe(dark.border);
      act(() => r.unmount());
    }
  });

  it('the sector is the muted head of the second line ("Consumer · 0.60% yield")', () => {
    const r = renderRow({ dividendYield: 0.006 });
    const line = texts(r).find((n) => textOf(n).includes('0.60% yield'));
    expect(line).toBeDefined();
    expect(flat((line as Node).props.style).color).toBe(dark.textMuted);
    const sector = (line as Node).findAll((n: Node) => (n.type as unknown) === 'Text' && n !== line)[0];
    expect(textOf(sector)).toMatch(/^(Tech|Finance|Health|Consumer|Industrial|Energy)$/);
    expect(flat(sector.props.style).color).toBe(dark.textMuted);
    act(() => r.unmount());
  });

  it('the ticker is 17 pt semibold and white', () => {
    const r = renderRow();
    const ticker = texts(r).find((n) => textOf(n) === 'AMZN') as Node;
    const style = flat(ticker.props.style);
    expect(style.fontWeight).toBe('600');
    expect(style.color).toBe(dark.text);
    act(() => r.unmount());
  });

  it('tapping the pill cycles percent and price change; the colour follows the sign', () => {
    const r = renderRow({ price: 110, changePct: 0.1 });
    const pill = r.root.findAll((n: Node) => n.props.testID === 'stock-pill-AMZN' && typeof n.props.onPress === 'function')[0];
    expect(pillOf(r, '+10.00%').fill).toBe(accent.success);
    act(() => pill.props.onPress());
    // 110 / 1.1 = 100 previous close, so +$10.00.
    expect(pillOf(r, '+$10.00').fill).toBe(accent.success);
    act(() => pill.props.onPress());
    expect(pillOf(r, '+10.00%').fill).toBe(accent.success);
    act(() => r.unmount());
  });

  it('with no prior price there is no pill to cycle (VIS2-25)', () => {
    const r = renderRow();
    expect(r.root.findAll((n: Node) => n.props.testID === 'stock-pill-AMZN')).toHaveLength(0);
    act(() => r.unmount());
  });
});

describe('S3 A5 market strip: zeros are neutral', () => {
  it('zero counts carry no tint, and "You own" never does', () => {
    const items = marketStripItems({ up: 0, down: 0, owned: 0 });
    expect(items.map((i) => i.tint)).toEqual([undefined, undefined, undefined]);
    const owned = marketStripItems({ up: 0, down: 0, owned: 7 }).find((i) => i.label === 'You own');
    expect(owned?.tint).toBeUndefined();
  });

  it('a non-zero direction is coloured: advancing green, declining dangerText', () => {
    const [adv, dec] = marketStripItems({ up: 3, down: 2, owned: 0 });
    expect(adv.tint).toBe(accent.success);
    expect(dec.tint).toBe(accent.dangerText);
    const [adv0, dec1] = marketStripItems({ up: 0, down: 1, owned: 0 });
    expect(adv0.tint).toBeUndefined();
    expect(dec1.tint).toBe(accent.dangerText);
  });
});

describe('S3 A5 trade sheet: one primary', () => {
  function renderSheet() {
    let r!: TestRenderer.ReactTestRenderer;
    act(() => {
      r = TestRenderer.create(
        <StockTradeModal
          visible
          symbol="AAPL"
          midPrice={100}
          cash={5000}
          ownedShares={3}
          darkMode
          onClose={() => undefined}
          onSubmit={() => undefined}
        />,
      );
    });
    return r;
  }

  it('Execute is the only Button and it is the primary', () => {
    const r = renderSheet();
    const buttons = r.root.findAllByType(Button);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.emphasis).toBe('primary');
    expect(buttons[0].props.label).toBe('Execute Buy');
    act(() => r.unmount());
  });

  it('Buy/Sell and Market/Limit/Stop are neutral: no green, red or purple anywhere in them', () => {
    const r = renderSheet();
    const segs = r.root.findAll((n: Node) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
    expect(segs.map((s) => s.props.accessibilityLabel)).toEqual(
      expect.arrayContaining(['Buy', 'Sell', 'Market', 'Limit', 'Stop']),
    );
    const banned = [accent.success, accent.danger, accent.purple];
    for (const seg of segs) {
      const all = [seg, ...seg.findAll(() => true)];
      for (const n of all) {
        const st = flat(n.props.style);
        for (const v of [st.backgroundColor, st.borderColor, st.color]) {
          if (typeof v !== 'string') continue;
          for (const hue of banned) expect(v.startsWith(hue)).toBe(false);
        }
      }
    }
    // The active segment is the neutral raised pill with a white label.
    const buy = segs.find((s) => s.props.accessibilityLabel === 'Buy') as Node;
    expect(flat(buy.props.style).backgroundColor).toBe(dark.surfaceElevated);
    act(() => r.unmount());
  });
});

describe('S3 A5: Recipe B retired, heroes are number-only AppStages', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'components/mobile/StocksApp.tsx'), 'utf8');

  it('no HeroCard, blob, purple or rgba literal is left in StocksApp', () => {
    expect(src).not.toMatch(/function HeroCard|heroBlob|heroHairline/);
    expect(src).not.toMatch(/accent\.purple/);
    expect(src).not.toMatch(/rgba\(/);
  });

  it('the Market tab mounts the number-only stage with the portfolio value', () => {
    const { renderer, unmount } = renderWithProviders(<StocksApp onBack={() => undefined} />);
    const stage = renderer.root.findAll((n: Node) => n.props.testID === 'stocks-stage');
    expect(stage.length).toBeGreaterThan(0);
    const shown = renderer.root
      .findAll((n: Node) => (n.type as unknown) === 'Text')
      .map((n: Node) => textOf(n));
    expect(shown).toContain('Portfolio value');
    unmount();
  });

  it('the detail view uses the stage, and Trade is the one primary Button', () => {
    const { renderer, unmount } = renderWithProviders(<StocksApp onBack={() => undefined} />);
    const row = renderer.root.findAll(
      (n: Node) =>
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button' &&
        /^[A-Z.]+, /.test(String(n.props.accessibilityLabel ?? '')),
    )[0];
    act(() => row.props.onPress());
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'stock-detail-stage').length).toBeGreaterThan(0);
    // The closed trade sheet stays mounted (the Modal mock renders its
    // children), so count only what is on screen: outside a hidden Modal.
    const inHiddenModal = (n: Node): boolean => {
      for (let p: Node | null = n.parent; p; p = p.parent) {
        if (String((p.type as { displayName?: string })?.displayName ?? p.type) === 'Modal' && p.props.visible === false) return true;
      }
      return false;
    };
    const primaries = renderer.root
      .findAllByType(Button)
      .filter((b) => (b.props.emphasis ?? 'primary') === 'primary' && !inHiddenModal(b));
    expect(primaries).toHaveLength(1);
    expect(String(primaries[0].props.label)).toMatch(/^Trade /);
    unmount();
  });
});
