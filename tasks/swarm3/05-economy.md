# Swarm 3 · 05 · Economy and money paths (ECO-)

## Summary
- One real money exploit: a Time Machine rewind (from the death screen) restores the save's stock prices but leaves the app's live stock board on the abandoned timeline. The rewound life trades at one set of prices, and after a relaunch its save loads the other set. Buy on one, sell on the other (ECO-1, P1).
- The two bank apps give the loan check different incomes for the same player. Bank Pro counts partner income and the phone Bank does not, so the same loan is approved on one and refused on the other (ECO-2, P2).
- The savings-goal reward is capped at one per week but still costs nothing to collect: open a $50k goal, fund it, withdraw it, and get $500 plus happiness every week. The goal list also grows every week (ECO-3, P2).
- The rest are P3: the anti-arbitrage test leaves out two APR discounts, family-business Manage charges full price at 100/100, net worth values companies on stored rather than paid income, a prepay path that would take from the wrong pool, and dead weekly code that still forgives costs.
- Most of the money core has been hardened by earlier sweeps and holds up on re-read. That covers gate-then-grant, mirror accounts, arrears, loans, cards, stocks, crypto, real estate, vehicles and luxury (see "Checked and fine").

## Findings

### ECO-1 · P1 · A rewind leaves the stock board on the abandoned timeline (two price sets for one save)
- **Evidence:** `components/DeathPopup.tsx:489-498` commits `rewindToCheckpoint(prev, id)` and then `saveGame(true)`. Nothing re-points the module-global board in `lib/economy/stockMarket.ts:248` (`stocks`). The only state-replacement path that does is the cloud restore: `syncStockBoardTo` (`contexts/game/GameActionsContext.tsx:305`) is called only at `:647`. `rewindToCheckpoint` (`lib/timeMachine/checkpointSystem.ts:493-636`) restores `stocks.savedMarketPrices` from the snapshot, because `stocks` is not on `CHECKPOINT_STRIPPED_TOP_LEVEL_KEYS` (`:122`). The board's own docblock (`stockMarket.ts:229-247`) says every state change must re-point the board.
- **Verified:** a scratch jest test, run outside the repo with the repo config, created a checkpoint at week 100, walked the board 52 weeks, and rewound. `restored.stocks.savedMarketPrices.TSLA.price !== getStockInfo('TSLA').price`, and the test passed.
- **Failure / exploit:** the player dies and rewinds a year. In-session, the Stocks app trades at `getStockInfo` (`StocksApp.tsx:233`, `tradeTarget.price`), which still holds the week-W prices. The save holds the week W-52 prices, and holdings show W-52 `currentPrice` until the next tick. Take a symbol that fell between W-52 and W: buy it in-session at the low W price, the game saves, kill and relaunch. `loadGame` calls `restoreStockPrices(saved.savedMarketPrices)` (`GameActionsContext.tsx:5697`), which brings back the higher W-52 price, and the player sells at once. Done in reverse, it sells at whichever price is higher. Rewinds cost gems and are free with Chronomaster (`getRewindCost`, `checkpointSystem.ts:253`). If no relaunch happens, the next tick walks from the abandoned timeline's board, so the rewind keeps the future stock prices. That undoes the intent of the F0 fix (`marketSalt`, a new tape from the checkpoint).
- **Related (P3, same root):** crypto goes the other way. `cryptos[].price` is restored from the snapshot, but the live `cryptoMarket` (price history, regime) is carried over (`checkpointSystem.ts:575`). The chart shows the abandoned timeline's history ending at a price that is no longer the price. The docblock's claim that "the market stays where it is" (`:69-80`) does not hold for price.
- **Fix:** in the rewind updater's commit path (DeathPopup, after `setGameState`), call the same `restoreStockPrices(restored.stocks?.savedMarketPrices)`. Better: export `syncStockBoardTo`, or move the board sync into a small `applyRewoundState` helper next to `rewindToCheckpoint`, so every future rewind caller gets it. Pick one model for crypto: restore `cryptoMarket` price history with price (strip only the bulky history and rebuild it), or keep live `cryptos[].price` on rewind. Fix the docblock to match.
- **Files:** `components/DeathPopup.tsx`, `contexts/game/GameActionsContext.tsx` (export the sync), `lib/timeMachine/checkpointSystem.ts` (docblock / crypto choice).
- **Test:** yes. Rewind through the same helper the UI uses, then assert `getStockInfo(sym).price === restored.stocks.savedMarketPrices[sym].price`.

### ECO-2 · P2 · Phone Bank and Bank Pro feed different "weekly income" into the loan DTI check
- **Evidence:** `components/computer/AdvancedBankApp.tsx:209-230` sums `weeklyCareerSalary + companyIncomePaidWeekly + householdPartnerIncome`. `components/mobile/BankApp.tsx:238-251` sums only the first two. Both pass the figure to `LoanQuoteModal`/`getLoanQuote` and to `acceptLoan(… weeklyIncome)` (`BankApp.tsx:1033-1037`, `AdvancedBankApp.tsx:1198-1202`), where `exceedsDTI` (43% cap, `lib/banking/amortization.ts:110`) decides.
- **Failure:** a married player whose spouse earns, for example, $60k/yr gets about $289/wk more income on Bank Pro (`householdPartnerIncome`: top earner, annual/52, x0.25). A loan Bank Pro approves is refused on the phone Bank, and the two apps show different "Income" figures. Also, Bank Pro's `useMemo` deps are `[careers, currentJob, companies, relationships]`, but `companyIncomePaidWeekly` reads `hustleApp` overlays, prestige bonuses and net worth (`lib/economy/passiveIncome.ts:1052`). The figure goes stale after a Hustle or net-worth change until a company or relationship change re-runs it.
- **Fix:** one shared `loanAffordabilityIncome(state)` in `lib/banking/` (career + paid company + household partner, the tick's own helpers), used by both apps, depending on `gameState`. Decide once whether partner income counts. The tick pays it, so it probably should.
- **Files:** `components/mobile/BankApp.tsx`, `components/computer/AdvancedBankApp.tsx`, new helper in `lib/banking/`.
- **Test:** yes. Both apps' income source equals the helper for a married state with a company.

### ECO-3 · P2 · The savings-goal completion reward is a risk-free weekly faucet that grows the save
- **Evidence:** `lib/banking/operations.ts:877-962` (`contributeToGoal`) pays `min($500, 1% of target)` cash plus `GOAL_COMPLETION_HAPPINESS` (4, scaled), limited only to one rewarded completion per week (`:946-958`). `withdrawFromGoal` (`:1208-1283`) returns the full balance at any time, a completed goal can be withdrawn (`SavingsGoalCard.tsx:95`), and goals are never deleted. `createSavingsGoal` (`contexts/game/actions/BankingActions.ts:603`) has no cap.
- **Repro:** with $50k cash, each week: Bank › new goal $50,000 › Contribute $50,000 (+$500, +happiness) › Withdraw $50,000. Cash ends $500 up, with no risk and no lockup. Over 100 weeks that is $50k free, plus about 4 happiness a week, on a ladder where an entry wage is about $110/wk. Each cycle adds a permanent `SavingsGoal` record (52 a year) to `banking.savingsGoals`, which is saved and walked by the tick (`applySavingsGoals`).
- **Fix (pick one):** pay the reward only on a goal at least N weeks old (`createdWeek` is already stored, e.g. 8 weeks). Or pay it when the funds have stayed N weeks after completion. Or claw it back from a withdrawal in the completion week. Also cap open goals, or prune completed and empty goals older than a year.
- **Files:** `lib/banking/operations.ts`, maybe `contexts/game/actions/weekly/applySavingsGoals.ts`.
- **Test:** yes. Create, fund, withdraw, create, fund across weeks, and assert the reward needs goal age.

### ECO-4 · P3 · The anti-arbitrage invariant test leaves out the APR discounts that break it
- **Evidence:** `lib/banking/__tests__/rateEnvironment.test.ts:19-22` checks only base loan APRs (`0.065…`). `quoteLoan` (`lib/banking/operations.ts:1022-1043`) also applies `creditScoreAPRAdjustment` (-0.005 at 800+, `amortization.ts:85`) and the mortgage high-down discount (-0.0025, `lib/realEstate/mortgage.ts:37`). Boom gives `loanDelta -0.005` (`rateEnvironment.ts`).
- **Computed:** 0.065 − 0.005 − 0.0025 − 0.005 = **5.25%** fixed-rate mortgage, against a 5.5% HYSA or CD (`SAVINGS_APR_HARD_CAP`). `resolveRefinanceLoan` (`contexts/game/actions/LoanActions.ts:489`) reaches the same rate whenever a boom runs, for any existing mortgage. That breaks the stated "cheapest loan strictly above the deposit cap" rule. The carry is small, because full-rate deposits are capped at $500k (about $1,250/yr), which keeps this at P3.
- **Fix:** floor mortgage/refinance APR at `SAVINGS_APR_HARD_CAP + 0.0025` after all adjustments, or cap the combined discounts. Extend the invariant test to the real `quoteLoan`/`resolveRefinanceLoan` with best-case inputs (800 score, 40% down, boom, Private Banking cap).
- **Files:** `lib/banking/operations.ts`, `contexts/game/actions/LoanActions.ts`, the test.
- **Test:** yes (the invariant above).

### ECO-5 · P3 · Family-business Manage still charges $10k-$50k when it can add nothing
- **Evidence:** `contexts/game/actions/FamilyBusinessActions.ts` (`resolveFamilyBusinessManage`) clamps brand and reputation at 100 but charges the full `MANAGE_EFFECTS` cost and reports "`marketing completed successfully`". The buttons are disabled only on affordability (`components/mobile/Hustle/screens/CompanyDetailScreen.tsx` ~`:768-772`, `disabled={!affordable}`).
- **Repro:** family business at brand 100 › Marketing: $10,000 charged, brand stays 100, success message shown. "Reputation" at 100 does the same for $25k.
- **Fix:** refuse (and disable the row) when every gain the action would grant is already at 100. Charge only when at least one meter moves, and name the meter in the message.
- **Test:** yes.

### ECO-6 · P3 · Net worth values a company on its stored base income, not what it pays
- **Evidence:** `lib/progress/achievements.ts` (`companyValue`) uses `company.weeklyIncome × 52 × ownerShare`. `companyIncomePaidWeekly` (`lib/economy/passiveIncome.ts:1052`) applies the per-company cap `companyIncomeCap` ($200k/wk + $5k per employee, `:957`), the family-brand, legacy and overlay multipliers and the soft cap. The AdvancedBankApp comment (`:215-220`) already records that the stored figure can be "several times what the tick pays". Net worth gates prestige, prestige points and the soft cap.
- **Failure:** a company pushed past its cap by acquisitions counts above what it can ever pay. A company on a 1.6x overlay counts below. No profitable loop was found, because acquisitions cost 4-10x the revenue they add, so this is consistency only.
- **Fix:** value companies off the per-company paid figure (expose a per-company version of `calcCompanyWeeklyIncome` and keep the soft cap out of it), times the owner share.
- **Test:** yes (a company over its cap is valued at the cap).

### ECO-7 · P3 (latent) · `prepayLoan` from `savings-default` would take from cash and ignore savings
- **Evidence:** `contexts/game/actions/LoanActions.ts:365-428`: `fundedFromCash = MIRRORED_ACCOUNT_IDS.has(fromAccountId)` is true for `savings-default`, so the payment is capped by and charged to `stats.money`, while `bankSavings` is untouched. Today both UIs pass only the checking account (`BankApp.tsx:1189`, `AdvancedBankApp.tsx:1405`), so this is not reachable yet. `payDownCard` (`BankingActions.ts:418`) has the same shape. Neither checks `isPlayerBlocked` / `showDeathPopup` (prepay).
- **Fix:** route `savings-default` through `bankSavings` (as `withdrawCashFromAccount` does) or refuse it, and add the dead-player guard.
- **Test:** yes.

### ECO-8 · P3 · Dead weekly vehicle reducer still forgives costs
- **Evidence:** `contexts/game/actions/VehicleActions.ts:910-1008` `processVehicleWeekly` has no callers (it was replaced by `weekly/applyVehicles.ts`, see the comment at `applyVehicles.ts:125`), but it still writes `money: Math.max(0, money - costs)`, which is the forgiving clamp `chargeOrDefer` exists to remove. If it is ever wired back it will undo arrears.
- **Fix:** delete it (the ECON-7 precedent).
- **Test:** none needed; a grep guard is optional.

## Capture requests
None. This area is logic; every finding above was checked against the code (ECO-1 also by test).

## Checked and fine
- **Money primitives:** `applyMoneyDelta`, `updateMoney` and `batchUpdateMoney` all check affordability against `prev`, guard NaN and Infinity, and clamp at `MONEY_CEILING`. No live gate-then-grant was found among the `updateMoney` callers. Remaining `deps.updateMoney` parameters are unused, and the only direct callers are devtools and the simulators.
- **Arrears:** `applyArrears` pays old debt first, adds a 5% fee only on a new miss with no compounding, and keeps cash at 0 or above. Deferred post-writeback charges fold into `overdueBalance` once, at final assembly. Eviction reads bill arrears only. Mail "pay" settles from cash in one updater.
- **Loans:** `acceptLoan` re-checks the cap, DTI and duplicate request inside the updater and credits principal to cash only (R10-1). Autopay caps penalties at 3x principal. Prepay keeps the original weekly payment, so DTI cannot be gamed. Refinance re-prices with PMI, the politics floor, the Private Banking cap and `loanDelta`. Student loans enter `loans[]`, and the legacy `edu.studentLoan` path is charged once.
- **Bank accounts:** the mirror accounts are read-only, and `savings-default` moves money through `bankSavings` and is conserving in both directions. CD laddering shares one soft-cap allowance with the legacy pool. Bill-pay late fees are charged against real cash.
- **Cards:** cashback accrues on repayment only. The card rail is off, so `spendOnCard` has no UI. Redeem is atomic and capped. Card debt is subtracted in net worth.
- **Stocks:** the market buy fee is in the affordability check. The sell refuses fills at or below zero. Capital-gains tax is withheld on both sell paths with Tax Strategy, and the shortfall goes to arrears. Limit buys reserve notional x (1 + fee). Sells are capped at shares held. Dividends are annual yield / 4 on dividend weeks, and dividend capture loses to the 2% commission each way.
- **Crypto:** buy and sell are atomic. Tick sells are capped at coins held. DCA is gated on live cash, and the UI offers only checking (the mirror). Staking re-checks coins against `prev`, staked coins count in net worth, and rewards run 0.10-0.25%/wk.
- **Real estate:** the sale quote equals the sale paid (6% closing plus gains tax), an underwater sale keeps the shortfall as a loan, and a sale resets the record. Rent is charged on signing and the tick skips that week. Tenant rent uses the clamped ask.
- **Vehicles:** cash and financed buys use the same template price. The sale nets the loan and keeps the shortfall. The insurance refund is pro-rata less $25 and can never exceed what was paid, and the sale refunds what a cancel would.
- **Luxury:** resale is 60% x condition, and net worth uses the same figure. Yield is credited before upkeep, and upkeep goes to arrears. A developable item's minted property goes with the sale.
- **Items:** the buy uses the discounted inflated price and the sell gets 50% of the undiscounted price, so there is no loop (0.765 vs 0.5).
- **Company:** IPO and acquisition are atomic, and the payout and float record are in one updater. Partner capital is once per life.
- **Income units:** `Relationship.income` is annual, divided by 52 in `householdPartnerIncome` and shown as "/yr". Political salary goes through `weeklyCareerSalary`.
- **Savings interest:** both pools are capped at 5.5% and share the $500k band.
- **Subscriptions:** they lapse rather than overdraw.
- **Diet plan:** skipped (no gains) when unaffordable.
- **Live streams:** paid in real time, bounded by energy drain and the weekly slot. The wall clock only ends a session early.
