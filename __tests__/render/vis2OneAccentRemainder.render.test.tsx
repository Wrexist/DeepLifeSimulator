/**
 * Swarm pass 2, fixer V3: the remainder of VIS2-7, 21 (footer, in
 * GemShopModal.render.test), 25 and 33, plus the Profile stat tiles and the
 * Settings Discord reward card (one accent).
 *
 * Where a surface mounts cheaply it is rendered and its resolved style read;
 * where it needs seeded state the provider tree cannot give (a Hustle company,
 * a claimed Discord reward) the source is scanned for the contract instead.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import LockedAppSheet from '@/components/launcher/LockedAppSheet';
import JobCard from '@/components/work/JobCard';
import Button, { BUTTON_SKINS } from '@/components/ui/Button';
import StockRow from '@/components/stocks/StockRow';
import StocksApp from '@/components/mobile/StocksApp';
import { ProgressionScreenContent } from '@/app/(tabs)/progression';
import { healthListPrice } from '@/app/(tabs)/health';
import { accent, actionColors } from '@/lib/config/theme';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

type Node = TestRenderer.ReactTestInstance;
type FlatStyle = Record<string, unknown>;

function flattenStyle(style: unknown): FlatStyle {
  if (Array.isArray(style)) return style.reduce<FlatStyle>((acc, s) => ({ ...acc, ...flattenStyle(s) }), {});
  return style && typeof style === 'object' ? (style as FlatStyle) : {};
}
const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

describe('VIS2-7 remainder: one primary fill', () => {
  it('the locked-app sheet has no gold and its "Go to Market" is the primary token', () => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(
        <LockedAppSheet app={{ name: 'Crypto', needsComputer: true }} onClose={() => undefined} onGoToMarket={() => undefined} />
      );
    });
    const renderer = r as TestRenderer.ReactTestRenderer;
    const json = JSON.stringify(renderer.toJSON());
    expect(json).not.toMatch(/#FBBF24|251, 191, 36/i);
    // Stage 7 wave D: the CTA is the shared primary Button, whose fill is the
    // one primary token.
    const ctas = renderer.root.findAllByType(Button).filter((n: Node) => n.props.label === 'Go to Market');
    expect(ctas).toHaveLength(1);
    expect(ctas[0].props.emphasis).toBe('primary');
    expect(BUTTON_SKINS.primary.fill).toBe(actionColors.primary);
    act(() => renderer.unmount());
  });

  it('Streaming "Go live" uses the primary token, not the platform violet', () => {
    const src = read('components/computer/GamingStreamingApp.tsx');
    expect(src).not.toMatch(/publishBtn, \{ backgroundColor: creatorBrand\.stream\.action/);
    expect(src).not.toMatch(/canGo && !capped \? creatorBrand\.stream\.action/);
    expect(src.match(/backgroundColor: (?:canGo && !capped \? )?actionColors\.primary/g)).toHaveLength(2);
  });

  it('JobCard carries no per-family button gradient or glow', () => {
    // Stage 6 (S2 §1 job row): the per-family colour table is gone entirely -
    // the pay is white for every family and the button is the shared Button.
    const src = read('components/work/JobCard.tsx');
    expect(src).not.toMatch(/const ACCENTS/);
    expect(src).not.toMatch(/buttonAccent|GradientButton/);

    const { renderer, unmount } = renderWithProviders(
      <JobCard jobId="pickpocket" title="Pickpocket" description="d" reward="$50" metadata={[]} buttonText="Execute" onPress={() => undefined} accent="crime" />
    );
    const buttons = renderer.root.findAllByType(Button);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.emphasis).toBe('primary');
    unmount();
  });
});

describe('VIS2-25 remainder: no all-zero stat cards', () => {
  it('Stocks with no holdings and no price history mounts no Advancing/Declining strip', () => {
    const { json, unmount } = renderWithProviders(<StocksApp onBack={() => undefined} />);
    expect(json).not.toContain('Advancing');
    expect(json).not.toContain('Declining');
    unmount();
  });

  it('a StockRow with no prior price shows no bare "-" change pill', () => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<StockRow symbol="AMZN" price={120} darkMode grouped />);
    });
    const renderer = r as TestRenderer.ReactTestRenderer;
    const texts = renderer.root.findAll((n: Node) => (n.type as unknown) === 'Text').map((n: Node) => [n.props.children].flat().join(''));
    expect(texts).not.toContain('-');
    act(() => renderer.unmount());
  });

  it('Hustle never shows a peak below the live value, nor a 0 record, and zero totals are neutral', () => {
    const src = read('components/mobile/Hustle/screens/DashboardScreen.tsx');
    expect(src).not.toMatch(/sub: lifetime \? `peak \$\{lifetime\.peakBrandScore\}`/);
    expect(src).toMatch(/sub: brandPeak > totals\.brand \?/);
    expect(src).toMatch(/Math\.max\(lifetime\?\.peakBrandScore \?\? 0, totals\.brand\)/);
    expect(src).toMatch(/peakPrice > 0 \?/);
    expect(src).toMatch(/const tone = s\.value > 0 \? s\.color : theme\.textMuted/);
  });
});

describe('VIS2-33 nits', () => {
  it('a stock with no dividend and no prior price does not repeat its sector', () => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<StockRow symbol="AMZN" price={120} darkMode grouped />);
    });
    const renderer = r as TestRenderer.ReactTestRenderer;
    const texts = renderer.root
      .findAll((n: Node) => (n.type as unknown) === 'Text')
      .map((n: Node) => [n.props.children].flat().filter((c) => typeof c === 'string').join('').trim());
    const sector = texts.find((t) => /^(Tech|Consumer|Finance|Health|Industrial|Energy)$/.test(t));
    expect(sector).toBeDefined();
    expect(texts.filter((t) => t === sector)).toHaveLength(1);
    act(() => renderer.unmount());
  });

  it('identity lines use "·", not "|"', () => {
    expect(read('components/IdentityCard.tsx')).not.toMatch(/\} \| \{/);
    expect(read('app/(tabs)/progression.tsx')).not.toMatch(/\} \| Your look/);
  });

  it('Redeem dialog is sentence case and the label names the right store', () => {
    const src = read('components/SettingsModal.tsx');
    expect(src).not.toContain("'Redeem A Code'");
    expect(src).toContain("'Redeem a code'");
    expect(src).toContain('Redeem a Google Play code');
  });

  it('Health list prices do not mix "$2,000" and "$12K"', () => {
    expect(healthListPrice(2000)).toBe('$2,000');
    expect(healthListPrice(12000)).toBe('$12,000');
    expect(healthListPrice(250_000)).toBe('$250,000');
    expect(healthListPrice(2_500_000)).toBe('$2.5M');
  });
});

describe('one accent: Profile stat tiles and the Discord reward card', () => {
  // Stage 6 (S2 P1): the four chipped stat tiles became ONE StatStrip of the
  // three numbers that matter. One accent still holds: no value is tinted.
  it('the Profile stat strip is three plain numbers, none tinted', () => {
    const { renderer, unmount } = renderWithProviders(<ProgressionScreenContent embedded />);
    const strip = renderer.root.findAll((n: Node) => n.props.testID === 'profile-stat-strip' && typeof n.type === 'string')[0];
    expect(strip).toBeDefined();
    const texts = strip
      .findAll((n: Node) => (n.type as unknown) === 'Text')
      .map((n: Node) => [n.props.children].flat().join(''));
    expect(texts).toEqual(expect.arrayContaining(['Weeks lived', 'Relationships', 'Peak net worth']));
    const tinted = strip
      .findAll((n: Node) => (n.type as unknown) === 'Text')
      .map((n: Node) => flattenStyle(n.props.style).color)
      .filter((c) => c === accent.info || c === accent.success || c === accent.warning);
    expect(tinted).toEqual([]);
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'profile-stat-icon-chip')).toHaveLength(0);
    unmount();
  });

  it('the Discord reward card has no indigo film, stripe or green "$"', () => {
    const src = read('components/SettingsModal.tsx');
    const start = src.indexOf('{showRewardPopup && (');
    const card = src.slice(start, src.indexOf('<AlertHost />', start));
    expect(card).not.toMatch(/#5865F2|#818CF8|#6366F1|#4F46E5|#6EE7B7|88, 101, 242/i);
    expect(card).not.toMatch(/rewardAccentLine|LinearGradient/);
    expect(card).toContain('localStyles.primaryFill');
  });
});
