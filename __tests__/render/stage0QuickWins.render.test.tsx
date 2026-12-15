/**
 * Immersive Stage 0, task D: the S3 quick wins that need no art.
 *
 * - Stocks rows (S3 A5): white ticker and price, neutral row, grey flat line;
 *   only the signed change pill is green or red.
 * - Statistics (B9) and Bank Pro (B1): numbers white, not tinted.
 * - Crypto (B2) and Politics (B8): the primary CTA is the flat accent fill.
 * - Bank (A6): the ad bonus is a plain row, not an accent-filled pill.
 *
 * Render assertions where the component mounts cheaply, source contracts for
 * the large app screens (the same approach as rule7StockRows.test.ts).
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Pressable } from 'react-native';
import StockRow from '@/components/stocks/StockRow';
import WatchAdRewardButton from '@/components/WatchAdRewardButton';
import { accent, actionColors, getThemeColors } from '@/lib/config/theme';
import { renderWithProviders } from './helpers/renderWithProviders';

type Node = TestRenderer.ReactTestInstance;

const repoRoot = path.join(__dirname, '..', '..');
const code = (rel: string) =>
  fs.readFileSync(path.join(repoRoot, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const dark = getThemeColors(true);

function renderRow(props: Partial<React.ComponentProps<typeof StockRow>> = {}) {
  let r!: TestRenderer.ReactTestRenderer;
  act(() => {
    r = TestRenderer.create(<StockRow symbol="AMZN" price={120} darkMode grouped {...props} />);
  });
  return r;
}

const textNodes = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll((n: Node) => (n.type as unknown) === 'Text');
/** jest.setup mocks StyleSheet.flatten as identity, so merge style arrays here. */
type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  // A Pressable's pressed-state style function (IM1) resolves at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: Node) => [n.props.children].flat().filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const colorOf = (n: Node) => flat(n.props.style).color;
const strokes = (r: TestRenderer.ReactTestRenderer) =>
  r.root.findAll((n: Node) => typeof n.props.points === 'string').map((n: Node) => n.props.stroke);

describe('S3 A5 - Stocks rows in Apple Stocks colours', () => {
  it('ticker and price are white and the row has no sector tint', () => {
    const r = renderRow({ changePct: 0.05 });
    const ticker = textNodes(r).find((n) => textOf(n) === 'AMZN');
    const price = textNodes(r).find((n) => textOf(n) === '$120.00');
    expect(ticker && colorOf(ticker)).toBe(dark.text);
    expect(price && colorOf(price)).toBe(dark.text);
    const row = r.root.findAll((n: Node) => n.props.accessibilityLabel?.startsWith?.('AMZN'))[0];
    expect(flat(row.props.style).backgroundColor).toBeUndefined();
    act(() => r.unmount());
  });

  it('the sector is muted text, not a coloured chip', () => {
    const r = renderRow();
    const sector = textNodes(r).find((n) => /^(Tech|Consumer|Finance|Health|Industrial|Energy)/.test(textOf(n)));
    expect(sector && colorOf(sector)).toBe(dark.textMuted);
    act(() => r.unmount());
  });

  it('only the signed change pill is green or red', () => {
    const up = renderRow({ changePct: 0.0123 });
    const upPill = textNodes(up).find((n) => textOf(n) === '+1.23%');
    expect(upPill).toBeDefined();
    const upFill = flat((upPill as Node).parent?.props.style).backgroundColor;
    expect(upFill).toBe(accent.success);
    // Every other text in the row is neutral.
    for (const n of textNodes(up)) {
      if (n === upPill) continue;
      expect([dark.text, dark.textMuted]).toContain(colorOf(n));
    }
    act(() => up.unmount());

    const down = renderRow({ changePct: -0.02 });
    const downPill = textNodes(down).find((n) => textOf(n) === '-2.00%');
    expect(flat((downPill as Node).parent?.props.style).backgroundColor).toBe(accent.danger);
    act(() => down.unmount());
  });

  it('an owned row states P/L with its sign, in muted text', () => {
    const r = renderRow({ shares: 2, averagePrice: 100 });
    const pnl = textNodes(r).find((n) => textOf(n).includes('P/L'));
    expect(pnl && textOf(pnl)).toContain('+20.0%');
    expect(pnl && colorOf(pnl)).toBe(dark.textMuted);
    act(() => r.unmount());
  });

  // Immersive 2 (v61): the row line is drawn from RECORDED weekly prices only
  // (the seeded illustrative curve is gone), so these give it two real weeks.
  // The colour rule they pin is unchanged.
  const H = [
    { week: 1, value: 118 },
    { week: 2, value: 120 },
  ];

  it('a flat line is grey, never the brand/info blue', () => {
    const r = renderRow({ changePct: 0, history: H });
    const s = strokes(r);
    expect(s.length).toBeGreaterThan(0);
    expect(s).not.toContain(accent.info);
    expect(s.every((c) => c === dark.textMuted)).toBe(true);
    act(() => r.unmount());
  });

  it('a moved line is green or red', () => {
    const r = renderRow({ changePct: 0.03, history: H });
    expect(strokes(r)).toContain(accent.success);
    act(() => r.unmount());
  });

  it('StocksApp count strips are neutral and the detail line is grey when flat', () => {
    const src = code('components/mobile/StocksApp.tsx');
    expect(src).toMatch(/\{ label: 'You own', value: marketStats\.owned \}/);
    expect(src).toMatch(/\{ label: 'Open', value: openOrders\.length \}/);
    expect(src).not.toMatch(/: accent\.info;\s*\n\s*const momentum/);
  });
});

describe('S3 B9 / B1 - Statistics and Bank Pro numbers are white', () => {
  it('Statistics paints no number in a category colour', () => {
    const src = code('components/computer/StatisticsApp.tsx');
    expect(src).toMatch(/styles\.peakValue, \{ color: theme\.text \}/);
    expect(src).toMatch(/styles\.recordRowValue, \{ color: theme\.text \}/);
    expect(src).toMatch(/styles\.systemLeadValue, \{ color: theme\.text \}/);
    expect(src).toMatch(/styles\.systemBigLead, \{ color: theme\.text \}/);
    for (const label of ['Roles', 'Weeks', 'Weeks worked', 'Career \\$', 'Earned', 'Spent', 'Top salary / wk', 'Required', 'Net worth', 'Age at death']) {
      expect(src).not.toMatch(new RegExp(`label: '${label}', value: [^}]*tint: accent\\.`));
    }
  });

  it('Bank Pro statement values are white; only a late fee above zero is red', () => {
    const src = code('components/computer/AdvancedBankApp.tsx');
    expect(src).not.toMatch(/valueColor: accent\./);
    // Stage 7A: the glyph tint argument went (one muted glyph per row), and the
    // problem colour is the dangerText token (same #F87171 as dangerLight).
    expect(src).toMatch(/'Late fees paid', banking\.totalLateFeesPaid, 'out', accent\.dangerText\)/);
    expect(src).toMatch(/valueColor: !v\.isZero && problemColor \? problemColor : theme\.text/);
    for (const label of ['On deposit', 'Blended APY', 'Weekly avg', 'Type']) {
      expect(src).not.toMatch(new RegExp(`label: '${label}', value: [^}]*tint:`));
    }
  });
});

describe('S3 B2 / B8 - flat accent CTAs', () => {
  it('Crypto Place Order is the accent fill with white ink, not amber', () => {
    const src = code('components/computer/BitcoinMiningApp.tsx');
    // Stage 7 wave A: the local PrimaryCTA is gone; Place Order is the shared
    // `Button` primary (accent fill, white ink). No amber fill anywhere.
    expect(src).toMatch(/<Button\s+emphasis="primary"[\s\S]{0,120}label=\{`Place Order · \$\{coin\.symbol\}`\}/);
    expect(src).not.toMatch(/PrimaryCTA/);
    expect(src).not.toMatch(/AMBER/);
  });

  it('Politics "Run for" is a flat View, no gradient left in the file', () => {
    const src = code('components/computer/PoliticalApp.tsx');
    expect(src).not.toMatch(/Gradient/);
    // Wave D: the flat fill is now the shared `Button` primary (accent.fill =
    // actionColors.primary), still wired to the same handler.
    expect(src).toMatch(/onPress=\{handleRunForOffice\}\s*\n\s*emphasis="primary"/);
    expect(src).toMatch(/onPress=\{handleRunForOffice\}/);
  });
});

describe('S3 A6 - Bank ad bonus as a plain row', () => {
  it('Bank renders the bonus with the row variant', () => {
    // Both bank apps render the shared row (APP-3), which uses the row variant.
    expect(code('components/banking/AdCashBonusRow.tsx')).toMatch(/<WatchAdRewardButton\s+variant="row"/);
    expect(code('components/mobile/BankApp.tsx')).toMatch(/<AdCashBonusRow\b/);
    expect(code('components/computer/AdvancedBankApp.tsx')).toMatch(/<AdCashBonusRow\b/);
  });

  it('the row variant is the neutral surface with no accent fill, and still presses', async () => {
    const onReward = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton variant="row" label="Watch ad → cash bonus" sublabel="+$300 · once a week" onReward={onReward} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toContain(actionColors.primary);
    const button = renderer.root.findByType(Pressable);
    const style = flat(button.props.style);
    expect(style.borderWidth).toBe(1);
    expect(style.backgroundColor).not.toBe(actionColors.primary);
    await act(async () => {
      await button.props.onPress();
    });
    expect(onReward).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('the row variant keeps the weekly cooldown', async () => {
    const onReward = jest.fn();
    const { renderer, unmount } = renderWithProviders(
      <WatchAdRewardButton variant="row" label="Watch ad → cash bonus" onReward={onReward} disabled disabledLabel="Available next week" />,
    );
    expect(JSON.stringify(renderer.toJSON())).toContain('Available next week');
    const button = renderer.root.findByType(Pressable);
    expect(button.props.disabled).toBe(true);
    await act(async () => {
      await button.props.onPress();
    });
    expect(onReward).not.toHaveBeenCalled();
    unmount();
  });
});
