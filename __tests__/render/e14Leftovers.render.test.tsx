/**
 * Swarm pass 2, jury E14 leftovers (fixer J6).
 *
 * L1 the death screen carries no violet of its own: the one brand accent.
 * L2 the Settings reward card's dead accent stripe and indigo shadows are gone.
 * L3 the Stocks hero/detail change pill is hidden with no price history,
 *    like StockRow's (VIS2-25).
 * L6 an heir row names the heir's genes, in copy generated from the effects
 *    the heir transition applies, and says nothing for an heir with none.
 */
import fs from 'fs';
import path from 'path';
import React, { useEffect } from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { renderWithProviders } from './helpers/renderWithProviders';
import { useGame } from '@/contexts/GameContext';
import DeathPopup, { heirGenesLine } from '@/components/DeathPopup';
import { createStyles } from '@/components/DeathPopupStyles';
import { ChangeChip } from '@/components/stocks/StockRow';
import StocksApp from '@/components/mobile/StocksApp';
import { geneticTraitViews, describeGeneticTrait } from '@/lib/legacy/genetics';
import type { ChildInfo } from '@/contexts/game/types';

type Node = TestRenderer.ReactTestInstance;

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', '..', rel), 'utf8');

// Every violet/indigo the death screen and the reward card used to carry.
const VIOLET = /#7C4DFF|#7C3AED|#8B5CF6|#A78BFA|#6D28D9|#A855F7|124,\s*77,\s*255|124,\s*58,\s*237|139,\s*92,\s*246|168,\s*85,\s*247/i;
const INDIGO = /#6366F1|#818CF8|#A5B4FC|#C7D2FE|99,\s*102,\s*241/i;

describe('E14 L1: the death screen uses the one brand accent', () => {
  it.each([true, false])('createStyles(darkMode=%s) resolves no violet', (dark) => {
    expect(JSON.stringify(createStyles(dark))).not.toMatch(VIOLET);
  });

  it('DeathPopup.tsx paints no violet inline (no hex, no accent.purple, no palette.fitness)', () => {
    const src = read('components/DeathPopup.tsx');
    expect(src).not.toMatch(VIOLET);
    expect(src).not.toMatch(/accent\.purple|palette\.fitness/);
  });
});

describe('E14 L2: the Settings reward card has no dead indigo styles', () => {
  it('rewardAccentLine and the indigo values are deleted', () => {
    const src = read('components/SettingsModalStyles.ts');
    expect(src).not.toMatch(/rewardAccentLine/);
    expect(src).not.toMatch(INDIGO);
  });
});

function texts(root: Node): string[] {
  return root
    .findAll((n: Node) => (n.type as unknown) === 'Text')
    .map((n: Node) => [n.props.children].flat().join(''));
}

describe('E14 L3: no bare "-" change pill without price history', () => {
  it.each([undefined, Number.NaN])('ChangeChip(%s) renders nothing', (pct) => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<ChangeChip changePct={pct} darkMode size="md" />);
    });
    expect((r as TestRenderer.ReactTestRenderer).toJSON()).toBeNull();
    act(() => (r as TestRenderer.ReactTestRenderer).unmount());
  });

  it('ChangeChip still shows a real change', () => {
    let r: TestRenderer.ReactTestRenderer | undefined;
    act(() => {
      r = TestRenderer.create(<ChangeChip changePct={0.0123} darkMode size="md" />);
    });
    expect(texts((r as TestRenderer.ReactTestRenderer).root)).toContain('+1.23%');
    act(() => (r as TestRenderer.ReactTestRenderer).unmount());
  });

  it('the Stocks detail hero on a fresh market shows no "-" pill and no orphan caption', () => {
    const { renderer, unmount } = renderWithProviders(<StocksApp onBack={() => undefined} />);
    // Open the first stock's detail from the market list.
    const row = renderer.root.findAll(
      (n: Node) =>
        typeof n.props.onPress === 'function' &&
        n.props.accessibilityRole === 'button' &&
        /^[A-Z.]+, /.test(String(n.props.accessibilityLabel ?? '')),
    )[0];
    expect(row).toBeDefined();
    act(() => {
      row.props.onPress();
    });
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'stock-detail-change')).toHaveLength(0);
    const shown = texts(renderer.root);
    // Immersive 2 (v61): the seeded "illustrative" curve is gone; an unrecorded
    // symbol says how its history starts instead of drawing a fake line.
    const EMPTY = 'Price history is recorded weekly for stocks you hold or watch.';
    expect(shown).toContain(EMPTY);
    // The hero pill and the "Week change" row both used to read "-".
    expect(shown).not.toContain('Week change');
    const heroStart = shown.indexOf(EMPTY);
    expect(shown.slice(0, heroStart)).not.toContain('-');
    expect(shown.slice(0, shown.indexOf('Watch'))).not.toContain('-');
    unmount();
  });
});

describe('E14 L6: heir genes on the death screen', () => {
  it('the line is built from the generated trait copy, and is null without genes', () => {
    expect(heirGenesLine(geneticTraitViews([]))).toBeNull();
    expect(heirGenesLine(geneticTraitViews(undefined))).toBeNull();
    const line = heirGenesLine(geneticTraitViews(['strong_constitution']));
    expect(line).toBe(`Genes: Strong Constitution (${describeGeneticTrait('strong_constitution').join(', ')})`);
    expect(line).toContain('Starting health +20%');
    expect(line).not.toMatch(/—|undefined|Unknown/);
  });

  const withGenes: ChildInfo = {
    id: 'heir-genes',
    name: 'Ada',
    type: 'child',
    relationshipScore: 70,
    personality: 'Calm',
    gender: 'female',
    age: 24,
    geneticTraits: ['strong_constitution'],
  };
  const withoutGenes: ChildInfo = { ...withGenes, id: 'heir-plain', name: 'Ben', gender: 'male', geneticTraits: undefined };

  function SeedDeath() {
    const { setGameState } = useGame();
    useEffect(() => {
      setGameState((prev) => ({
        ...prev,
        showDeathPopup: true,
        deathReason: 'health',
        weeksLived: 2_000,
        stats: { ...prev.stats, health: 0, money: 2_000_000 },
        family: { ...prev.family, children: [withGenes, withoutGenes] },
      }));
    }, [setGameState]);
    return null;
  }

  it('the selected heir with genes shows the generated line; one without shows nothing', () => {
    const { renderer, unmount } = renderWithProviders(
      <>
        <SeedDeath />
        <DeathPopup />
      </>,
    );
    act(() => {});
    // S2 M2: heirs are chosen on the shared picker, inline on the one scroll.
    const picker = () =>
      renderer.root.find((n: Node) => n.props.testID === 'death-heir-picker' && typeof n.props.onSelect === 'function');
    // The picker's chips are the trait names; the effect line is the screen's.
    const withGenesCandidate = picker().props.candidates.find((c: { id: string }) => c.id === 'heir-genes');
    expect(withGenesCandidate.genes).toEqual(geneticTraitViews(['strong_constitution']).map((v) => v.name));
    act(() => {
      picker().props.onSelect('heir-genes');
    });
    const genes = renderer.root.findAll((n: Node) => n.props.testID === 'heir-genes-heir-genes' && (n.type as unknown) === 'Text');
    expect(genes).toHaveLength(1);
    expect([genes[0].props.children].flat().join('')).toBe(heirGenesLine(geneticTraitViews(['strong_constitution'])));
    act(() => {
      picker().props.onSelect('heir-plain');
    });
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'heir-genes-heir-plain')).toHaveLength(0);
    expect(renderer.root.findAll((n: Node) => n.props.testID === 'heir-genes-heir-genes')).toHaveLength(0);
    unmount();
  });
});
