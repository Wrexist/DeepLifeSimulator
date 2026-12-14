/**
 * CompanyExitMoment - a company changing hands as a moment (Immersive 2
 * Stage C, IM3-05/"#6"): an IPO, an acquisition, a sale.
 *
 * Before this, an IPO that raised millions was one sentence inside the IPO
 * sheet, an accepted acquisition was a line of text, and a sale was a haptic
 * and a jump back to the list. Now each opens on the company's own HQ
 * interior, the bake the dashboard and the company page already show:
 *
 *   listed    celebrate, the HQ's working lights come on; the cash raised
 *             counts up; cue `moneyIn` sized by net worth. Kicker "Listed".
 *   acquired  celebrate on the TARGET's interior, its lights coming on; the
 *             weekly revenue it adds counts up; cue `purchase`. "Acquired".
 *   sold      the solemn timeline: the HQ's lights go off one by one (the
 *             DeathHero mechanism), the proceeds as a settled number, cue
 *             `moneyIn` sized by net worth. "Sold". One primary, "Continue".
 *
 * Presentation only. Every number is what the committed action recorded or
 * quoted (the IPO's own share price and ownership, the offer's asking price
 * and the helper the accept path pays with, the sale quote `sellCompany`
 * pays). The caller opens this only after the commit, so gate -> grant is
 * untouched. All three are moments the player started, so none claims the
 * interruption queue (`interrupt={false}`).
 */
import React from 'react';
import { formatMoney } from '@/utils/moneyFormatting';
import { appStageHue } from '@/lib/config/appIdentity';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import MomentSheet from '@/components/stage/MomentSheet';
import { HQ_ART, hqArtFor, hqSource, hqStageParts, type HqArtKey } from './utils/hqStage';

export type CompanyExit =
  | {
      kind: 'listed';
      name: string;
      industry: string | undefined;
      /** Cash the float raised, as the IPO recorded it. */
      raised: number;
      sharePrice: number;
      /** The share the player kept, percent. */
      keptPercent: number;
      /** Net worth before the money arrived (the `moneyIn` threshold base). */
      netWorthBefore: number;
    }
  | {
      kind: 'acquired';
      /** The buyer: the player's company. */
      name: string;
      targetName: string;
      targetIndustry: string | undefined;
      askingPrice: number;
      /** What the accept path adds to weekly revenue (`acquisitionWeeklyGain`). */
      weeklyGain: number;
      /** Market share points it adds (`acquisitionSharePoints`). */
      sharePoints: number;
    }
  | {
      kind: 'sold';
      name: string;
      industry: string | undefined;
      proceeds: number;
      netWorthBefore: number;
    };

/** The HQ an industry stands in; the default office for an unknown one. */
export function exitArt(industry: string | undefined): HqArtKey {
  return hqArtFor(industry) ?? HQ_ART.realestate;
}

const HUE = appStageHue('company');

export interface CompanyExitMomentProps {
  exit: CompanyExit | null;
  visible: boolean;
  onClose: () => void;
}

export default function CompanyExitMoment({ exit, visible, onClose }: CompanyExitMomentProps) {
  if (!exit) return null;

  if (exit.kind === 'listed') {
    const art = exitArt(exit.industry);
    return (
      <MilestoneSheet
        id="hustle-listed"
        visible={visible}
        interrupt={false}
        onClose={onClose}
        tone="celebrate"
        cue="moneyIn"
        cueOptions={{ amount: exit.raised, netWorth: exit.netWorthBefore, initiated: 'player', key: `ipo:${exit.name}` }}
        asset={hqSource(art)}
        masks={hqStageParts(art, true)}
        assetLabel={`${exit.name} headquarters, lights on`}
        hue={HUE}
        kicker="Listed"
        number={{ value: exit.raised, from: 0, format: formatMoney, label: 'Raised' }}
        title={exit.name}
        accentLine={`Public at ${formatMoney(exit.sharePrice)} a share. You kept ${exit.keptPercent}%.`}
        stats={[
          { label: 'Share price', value: formatMoney(exit.sharePrice) },
          { label: 'You kept', value: `${exit.keptPercent}%` },
          { label: 'Floated', value: `${Math.max(0, 100 - exit.keptPercent)}%` },
        ]}
        testID="hustle-listed"
      />
    );
  }

  if (exit.kind === 'acquired') {
    const art = exitArt(exit.targetIndustry);
    return (
      <MilestoneSheet
        id="hustle-acquired"
        visible={visible}
        interrupt={false}
        onClose={onClose}
        tone="celebrate"
        cue="purchase"
        asset={hqSource(art)}
        masks={hqStageParts(art, true)}
        assetLabel={`${exit.targetName}, lights on`}
        hue={HUE}
        kicker="Acquired"
        number={{
          value: exit.weeklyGain,
          from: 0,
          format: (n) => `+${formatMoney(n)}/wk`,
          label: 'Adds weekly',
        }}
        title={exit.targetName}
        accentLine={`Now part of ${exit.name}.`}
        stats={[
          { label: 'Paid', value: formatMoney(exit.askingPrice) },
          { label: 'Market share', value: `+${exit.sharePoints.toFixed(1)}` },
        ]}
        testID="hustle-acquired"
      />
    );
  }

  const art = exitArt(exit.industry);
  return (
    <MomentSheet
      shown={visible}
      mode="solemn"
      cue="moneyIn"
      cueOptions={{ amount: exit.proceeds, netWorth: exit.netWorthBefore, initiated: 'player', key: `sale:${exit.name}` }}
      onPrimary={onClose}
      primaryLabel="Continue"
      dismissible
      asset={hqSource(art)}
      masks={hqStageParts(art, true)}
      assetLabel={`${exit.name} headquarters`}
      hue={HUE}
      kicker="Sold"
      number={{ value: exit.proceeds, format: formatMoney, label: 'Proceeds' }}
      title={exit.name}
      accentLine="Staff, upgrades and any shares you held go with it."
      testID="hustle-sold"
    />
  );
}
