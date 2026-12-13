/**
 * Stage 7 wave A, the remaining apps (S3 §1.1 / §1.2 / §1.5, B4-B9, A8).
 *
 * Every app here retired its local "Recipe B" hero (an identity-tinted glass
 * card with its own wash, disc or blob) for the shared `AppStage`:
 *
 *   - Dark Web (Onion), YouVideo (Gaming), Streaming: BRANDED, the stage pool
 *     is the brand colour from the app's own constants;
 *   - Politics, Statistics, the Hustle company screen: SYSTEM, the pool is
 *     `appStageHue(id)` and nothing else in the app borrows a semantic colour
 *     as its identity.
 *
 * Plus the colour contract: amounts are white (Statistics, Streaming), the
 * Politics primary is a flat `actionColors.primary` fill, and the company HQ
 * uses its industry's baked interior, lit only while it out-earns payroll.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect } from 'react';
import { act, type ReactTestInstance } from 'react-test-renderer';
import { renderWithProviders } from '@/__tests__/render/helpers/renderWithProviders';
import { createTestGameState } from '@/__tests__/helpers/createTestGameState';
import { useSetGameState } from '@/contexts/game/useGameSelector';
import type { Company, GameState } from '@/contexts/game/types';
import { accent, actionColors, creatorBrand } from '@/lib/config/theme';
import { appStageHue } from '@/lib/config/appIdentity';
import AppStage from '@/components/stage/AppStage';
import AppScaffold from '@/components/stage/AppScaffold';
import { studioNightArt } from '@/components/stage/studioNightArt';
import StatStrip from '@/components/ui/StatStrip';
import OnionApp from '@/components/computer/OnionApp';
import GamingApp from '@/components/computer/GamingApp';
import GamingStreamingApp from '@/components/computer/GamingStreamingApp';
import PoliticalApp from '@/components/computer/PoliticalApp';
import StatisticsApp from '@/components/computer/StatisticsApp';
import CompanyDetailScreen from '@/components/mobile/Hustle/screens/CompanyDetailScreen';

jest.mock('@/hooks/useReducedMotion', () => ({
  __esModule: true,
  useReducedMotion: () => true,
  default: () => true,
}));

// These screens use many more lucide glyphs than the global mock defines;
// resolve every icon to an inert host tag (the PoliticalAppCareer pattern).
jest.mock('lucide-react-native', () => {
  const overrides: Record<string, unknown> = { __esModule: true };
  return new Proxy(overrides, {
    get: (target, prop) => (typeof prop === 'string' && prop in target ? target[prop] : prop),
  });
});

const repoRoot = path.join(__dirname, '..', '..');
const code = (rel: string) =>
  fs.readFileSync(path.join(repoRoot, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const FILES = {
  onion: 'components/computer/OnionApp.tsx',
  gaming: 'components/computer/GamingApp.tsx',
  streaming: 'components/computer/GamingStreamingApp.tsx',
  political: 'components/computer/PoliticalApp.tsx',
  statistics: 'components/computer/StatisticsApp.tsx',
  company: 'components/mobile/Hustle/screens/CompanyDetailScreen.tsx',
} as const;

function Seed({ state }: { state: GameState }) {
  const setGameState = useSetGameState();
  useEffect(() => {
    setGameState(() => state);
  }, [setGameState, state]);
  return null;
}

function mount(state: GameState, ui: React.ReactElement) {
  const r = renderWithProviders(
    <>
      <Seed state={state} />
      {ui}
    </>,
  );
  act(() => {});
  return { root: r.renderer.root, unmount: r.unmount };
}

type Style = Record<string, unknown>;
const flat = (style: unknown): Style => {
  // A Pressable's style may be a function of its press state: read it at rest.
  if (typeof style === 'function') return flat((style as (s: { pressed: boolean }) => unknown)({ pressed: false }));
  if (Array.isArray(style)) return style.reduce<Style>((acc, s) => ({ ...acc, ...flat(s) }), {});
  return style && typeof style === 'object' ? (style as Style) : {};
};
const textOf = (n: ReactTestInstance): string =>
  [n.props.children].flat(Infinity).filter((c) => typeof c === 'string' || typeof c === 'number').join('');
const texts = (root: ReactTestInstance) => root.findAll((n) => (n.type as unknown) === 'Text');
const stages = (root: ReactTestInstance) => root.findAllByType(AppStage);
const press = (node: ReactTestInstance) => act(() => { node.props.onPress(); });
const pressable = (root: ReactTestInstance, label: string | RegExp) =>
  root.findAll((n) =>
    typeof n.props.onPress === 'function' &&
    typeof n.props.accessibilityLabel === 'string' &&
    (typeof label === 'string' ? n.props.accessibilityLabel === label : label.test(n.props.accessibilityLabel)),
  )[0];

describe('Recipe B is retired in every file', () => {
  it.each(Object.entries(FILES))('%s has no Recipe B hero, wash, disc or blob left', (_id, rel) => {
    const raw = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    expect(raw).not.toMatch(/Recipe B/);
    const src = code(rel);
    expect(src).not.toMatch(/styles\.heroCard\b|glowBlob|purpleGlow|heroDisc|identityWash/);
    expect(src).toMatch(/<AppStage|<AppScaffold/);
  });
});

describe('Dark Web (Onion): number-only stage on the identity purple, no blob', () => {
  it('renders one AppStage with the wallet and the brand hue', () => {
    const { root, unmount } = mount(createTestGameState(), <OnionApp onBack={() => undefined} />);
    const [stage, ...rest] = stages(root);
    expect(rest).toHaveLength(0);
    expect(stage.props.testID).toBe('onion-stage');
    // Wave D (S3 §B4): the terminal is one phosphor hue, so the pool is green.
    expect(stage.props.hue).toBe('#22C55E');
    expect(stage.props.source).toBeUndefined();
    expect(stage.props.number.label).toBe('Balance');
    unmount();
  });
});

describe('YouVideo: one brand-red stage per tab', () => {
  it('Record (the landing tab) shows uploads this week; the composer still records', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingApp onBack={() => undefined} />);
    const s = stages(root);
    expect(s).toHaveLength(1);
    expect(s[0].props.hue).toBe(creatorBrand.video.accent);
    expect(s[0].props.number.label).toBe('Uploads this week');
    expect(pressable(root, 'Record and upload')).toBeTruthy();
    unmount();
  });

  it('Channel and Studio swap the number, never add a second stage', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingApp onBack={() => undefined} />);
    const tab = (i: number) =>
      press(root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function')[i]);
    tab(1);
    expect(stages(root).map((n) => n.props.number.label)).toEqual(['Subscribers']);
    tab(3);
    expect(stages(root).map((n) => n.props.number.label)).toEqual(['Gear score']);
    unmount();
  });

  it('no amount is painted success green', () => {
    const src = code(FILES.gaming);
    expect(src).not.toMatch(/label: 'Total \$', value: [^}]*tint:/);
    expect(src).not.toMatch(/label="Earned" value=\{formatMoney\(v\.earnings\)\} valueColor=/);
  });
});

describe('Streaming: a purple stage, white member income, flat primary', () => {
  it('renders the stage with OFFLINE and the Go live primary', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingStreamingApp onBack={() => undefined} />);
    const [stage, ...rest] = stages(root);
    expect(rest).toHaveLength(0);
    expect(stage.props.testID).toBe('streaming-stage');
    expect(stage.props.hue).toBe(creatorBrand.stream.accent);
    expect(stage.props.number.label).toBe('Followers');
    expect(texts(root).some((t) => textOf(t) === 'Offline')).toBe(true);
    const goLive = pressable(root, 'Open the Go Live console');
    expect(flat(goLive.props.style).backgroundColor).toBe(actionColors.primary);
    unmount();
  });

  it('"Members / wk" is white, not green', () => {
    const { root, unmount } = mount(createTestGameState(), <GamingStreamingApp onBack={() => undefined} />);
    const items = root.findAllByType(StatStrip).flatMap((n) => n.props.items as { label: string; tint?: string }[]);
    const members = items.find((i) => i.label === 'Members / wk');
    expect(members).toBeTruthy();
    expect(members?.tint).toBeUndefined();
    unmount();
  });
});

describe('Politics: system stage, flat CTA, no borrowed info blue', () => {
  it('the office stage carries approval on the politics hue', () => {
    const { root, unmount } = mount(createTestGameState(), <PoliticalApp onBack={() => undefined} />);
    const [stage, ...rest] = stages(root);
    expect(rest).toHaveLength(0);
    expect(stage.props.hue).toBe(appStageHue('political'));
    // Wave D (S3 §B8): the caption carries the band word too - for an office
    // holder. A fresh life is a citizen, who has no rating yet (swarm 3 CEM-4).
    expect(stage.props.number.label).toBe('Approval');
    expect(stage.props.number.format(stage.props.number.value)).toBe('No rating yet');
    unmount();
  });

  it('"Run for" is a flat actionColors.primary fill with no gradient anywhere under it', () => {
    const { root, unmount } = mount(createTestGameState(), <PoliticalApp onBack={() => undefined} />);
    const run = pressable(root, /^Run for /);
    expect(run).toBeTruthy();
    const gradients = run.findAll((n) => {
      const t = n.type as unknown as { displayName?: string; name?: string } | string;
      const name = typeof t === 'string' ? t : t?.displayName ?? t?.name ?? '';
      return /Gradient/.test(name);
    });
    expect(gradients).toHaveLength(0);
    // Wave D: Run is the shared `Button` primary, whose Pressable takes a
    // style FUNCTION (pressed state); read it at rest.
    const restStyle = (s: unknown) => (typeof s === 'function' ? s({ pressed: false }) : s);
    const fills = run.findAll((n) => flat(restStyle(n.props.style)).backgroundColor === actionColors.primary);
    expect(fills.length).toBeGreaterThan(0);
    unmount();
  });

  it('no text, chip or fill wears accent.info as the app identity', () => {
    const src = code(FILES.political);
    expect(src).not.toMatch(/accent\.info/);
    expect(src).not.toMatch(/\bSKY\b/);
  });
});

describe('Statistics: a quiet stage and white amounts', () => {
  function statsState(): GameState {
    const base = createTestGameState();
    return createTestGameState({
      lifetimeStatistics: {
        ...(base.lifetimeStatistics ?? {}),
        totalMoneyEarned: 13_790,
        highestSalary: 3_750,
        weeklyEarningsHistory: [
          { week: 10, value: 900 },
          { week: 20, value: 1_400 },
          { week: 30, value: 13_790 },
        ],
        netWorthHistory: [
          { week: 10, value: 5_000 },
          { week: 20, value: 7_500 },
        ],
      } as GameState['lifetimeStatistics'],
    });
  }

  it('the overview leads with net worth on the statistics fallback hue', () => {
    const { root, unmount } = mount(statsState(), <StatisticsApp onBack={() => undefined} />);
    const [stage, ...rest] = stages(root);
    expect(rest).toHaveLength(0);
    expect(stage.props.testID).toBe('statistics-stage');
    expect(stage.props.hue).toBe(appStageHue('statistics'));
    expect(stage.props.number.label).toBe('Net worth');
    expect(stage.props.number.tint).toBeUndefined();
    unmount();
  });

  it('no dollar amount is success-coloured, on the overview or the earnings detail', () => {
    const { root, unmount } = mount(statsState(), <StatisticsApp onBack={() => undefined} />);
    // An AMOUNT in green is the defect; a signed change ("+$500" on a snapshot
    // row) is the one place colour is allowed, so a leading sign is exempt.
    const greenDollars = () =>
      texts(root).filter((t) => {
        const s = textOf(t);
        return flat(t.props.style).color === accent.success && /\$/.test(s) && !/^[+\-−]/.test(s);
      });
    expect(greenDollars()).toHaveLength(0);
    press(pressable(root, 'Weekly earnings detail'));
    expect(stages(root).map((n) => n.props.number.label)).toEqual(['Weekly earnings']);
    expect(greenDollars()).toHaveLength(0);
    const tinted = root.findAllByType(StatStrip)
      .flatMap((n) => n.props.items as { tint?: string }[])
      .filter((i) => i.tint === accent.success);
    expect(tinted).toHaveLength(0);
    unmount();
  });

  it('"Top salary" no longer wears the info blue', () => {
    expect(code(FILES.statistics)).not.toMatch(/id: 'salary', Icon: Briefcase, color: accent\.info/);
  });
});

describe('Hustle company detail: AppScaffold with the HQ stage', () => {
  const company = (type: Company['type'], weeklyIncome: number, employees = 0): Company => ({
    id: `co-${type}`,
    name: `My ${type}`,
    type,
    weeklyIncome,
    baseWeeklyIncome: weeklyIncome,
    upgrades: [],
    employees,
    workerSalary: 500,
    workerMultiplier: 1.1,
    marketingLevel: 1,
    miners: {},
    warehouseLevel: 0,
  });
  const screen = (c: Company) => (
    <CompanyDetailScreen
      companyId={c.id}
      onBack={() => undefined}
      onOpenHire={() => undefined}
      onOpenCampaign={() => undefined}
      onOpenScandal={() => undefined}
      onOpenIPO={() => undefined}
      onOpenAcquisitions={() => undefined}
    />
  );

  it('an AI company stands in the AI interior, lit while it out-earns payroll', () => {
    const c = company('ai', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), screen(c));
    expect(root.findAllByType(AppScaffold)).toHaveLength(1);
    const [stage] = stages(root);
    expect(stage.props.hue).toBe(appStageHue('company'));
    expect(stage.props.source).toBe(studioNightArt.businessAi.base);
    expect(stage.props.masks.length).toBeGreaterThan(0);
    expect(stage.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    expect(stage.props.number.label).toBe('Per week');
    // Never text over art: the art branch overlays children on the image, so
    // the employee and base/lift lines live in the body instead.
    expect(stage.props.children).toBeUndefined();
    unmount();
  });

  it('a factory stands in the baked factory interior (window + screen masks)', () => {
    const c = company('factory', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), screen(c));
    const [stage] = stages(root);
    expect(stage.props.source).toBe(studioNightArt.businessFactory.base);
    const parts = (stage.props.masks as { part: string; active: boolean }[]).map((m) => m.part).sort();
    expect(parts).toEqual(['screen', 'window']);
    expect(stage.props.masks.every((m: { active: boolean }) => m.active)).toBe(true);
    unmount();
  });

  it('market share is a white number, not the purple accent', () => {
    const c = company('restaurant', 5_000);
    const { root, unmount } = mount(createTestGameState({ companies: [c] }), screen(c));
    const share = root.findAllByType(StatStrip)
      .flatMap((n) => n.props.items as { label: string; tint?: string }[])
      .find((i) => i.label === 'Market share');
    expect(share).toBeTruthy();
    expect(share?.tint).toBeUndefined();
    unmount();
  });
});
