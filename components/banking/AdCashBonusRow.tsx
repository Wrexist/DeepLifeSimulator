/**
 * The bank's weekly sponsored cash bonus, as one row both bank apps render.
 *
 * The phone Bank had it and Bank Pro did not, so buying a computer took a
 * weekly reward away with no explanation (APP-3, swarm 3; the owner chose to
 * add it to Bank Pro). One component means one gate, one amount and one grant:
 *   - the amount is quoted from `getAdCashBonusAmount`, the helper the grant
 *     pays from, so the row cannot advertise a number the claim does not honour;
 *   - `canClaimAdCashBonus` reads `settings.lastAdCashBonusWeek`, so a claim on
 *     either app uses up the week on both;
 *   - `claimAdCashBonus` re-checks that gate against `prev` inside its one
 *     updater, so a double tap, or a tap on each app, pays once (§4.4).
 *
 * Ad-free players see it as a perk (BAL-2): `WatchAdRewardButton` strips the
 * "Watch ad" prefix and skips the ad. S3 A6: a plain row on the neutral
 * surface, never a fill, so the advert does not outrank Deposit.
 */
import React from 'react';
import { Gift } from 'lucide-react-native';
import type { GameState } from '@/contexts/game/types';
import {
  claimAdCashBonus,
  getAdCashBonusAmount,
  canClaimAdCashBonus,
} from '@/contexts/game/actions/BankingActions';
import WatchAdRewardButton from '@/components/WatchAdRewardButton';
import { formatMoney } from '@/utils/moneyFormatting';

interface AdCashBonusRowProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  /** Called after the grant is dispatched (the screens queue a save here). */
  onGranted?: () => void;
}

export default function AdCashBonusRow({ gameState, setGameState, onGranted }: AdCashBonusRowProps) {
  const amount = getAdCashBonusAmount(gameState);
  const ready = canClaimAdCashBonus(gameState);
  return (
    <WatchAdRewardButton
      variant="row"
      // The label says it plays an ad: a rewarded ad must be an explicit
      // opt-in (and the ad-free branch strips the "Watch ad" prefix).
      label={ready ? 'Watch ad → cash bonus' : 'Cash bonus claimed'}
      sublabel={
        ready
          ? `+${formatMoney(amount)} to your wallet · once a week`
          : 'Your bank offers this once a week.'
      }
      icon={Gift}
      disabled={!ready}
      disabledLabel="Available next week"
      placement="bank_bonus"
      // No modal on success: the row flips to its claimed state, the button
      // fires its own success haptic, and the wallet updates in place.
      onReward={() => { claimAdCashBonus(setGameState, gameState); }}
      onGranted={onGranted}
    />
  );
}
