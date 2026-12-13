import CatalogArt from '@/components/ui/CatalogArt';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { getThemeColors, accent, withAlpha, typography } from '@/lib/config/theme';
/**
 * VehicleApp - desktop vehicle screen. Car-marketplace DNA.
 *
 * A 3-tab loop with a list→detail sub-page (Carvana DNA, audit S3 §B10):
 *   - Garage: the stage holds fleet value with the active car standing on the
 *     slate plinth under it (`CarOnPlinth`); the active card shows condition
 *     and fuel as two short neutral bars (amber / red only when low, with the
 *     word); art-thumbnail fleet cards. An empty garage is the `EmptyStage`.
 *     Tap a card to drill into a full VEHICLE DETAIL page.
 *   - Dealership: one licence banner on top, then full-brightness cards (car on
 *     its plinth, name, price, one spec line) whose tonal Buy opens the
 *     financing sheet; a lock sits on that Buy only. A buy worth 5% of cash or
 *     more ends on the `AcquireSheet`; a smaller one updates inline with the
 *     `moneyOut` cue.
 *   - Insurance: a summary strip + grouped per-vehicle policy cards.
 *
 * Every action reads as tappable (labelled, tinted, ≥36pt): refuel / repair /
 * sell now show their live cost, set-active is an explicit chip (not an
 * invisible row-tap), and the detail page re-homes every action plus a cross-nav
 * to the Insurance tab.
 *
 * Slate Glass is still binding. (The flat gradient stub this once worked around
 * is gone - `components/ui/Gradient.tsx` renders a real SVG gradient now.)
 * elevation only via getGlass helpers / getPlatformShadows, orange identity accent, one
 * focal gradient per screen, dark/light branching, a11y + nav-safety preserved.
 *
 * Existing systems are untouched: auto-loan financing (purchaseVehicleWithAutoLoan
 * → BankApp `Loan.type === 'auto'`), the weekly fuel/condition decay tick, and the
 * politics transportation perk all keep working - this pass is presentation only.
 */

import { useTimerManager } from '@/hooks/useTimerManager';
import React, { useState, useMemo, useCallback } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import {
  Car, ShoppingBag, Shield, Fuel, Wrench, AlertCircle, IdCard,
  ChevronRight, Gauge, Zap, Star, Lock,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Vehicle } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, touchTargets, getAppScreenBottomPadding } from '@/utils/scaling';

import { getGlassCard, getGlassIconContainer } from '@/utils/glassmorphismStyles';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import BuyVehicleModal from '@/components/vehicles/BuyVehicleModal';
import CarOnPlinth, { vehicleArtSource } from '@/components/vehicles/CarOnPlinth';
import {
  getDriversLicense,
  getPilotLicense,
  refuelVehicle,
  repairVehicle,
  sellVehicle,
  setActiveVehicle,
  purchaseInsurance,
  cancelInsurance,
  insuranceCancelRefund,
  INSURANCE_CANCEL_FEE,
  purchaseVehicleWithAutoLoan,
  vehiclePurchaseReputationGain,
  vehicleReputationTakeBack,
  quoteVehicleSale,
  quoteVehiclePurchase,
} from '@/contexts/game/actions/VehicleActions';
import { PILOT_LICENSE, isAircraftVehicleId } from '@/lib/vehicles/aircraft';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { updateStats } from '@/contexts/game/actions/StatsActions';
import {
  VEHICLE_TEMPLATES,
  INSURANCE_PLANS,
  DRIVERS_LICENSE,
  calculateVehicleSellPrice,
  calculateRepairCost,
  calculateRepairCostAfterInsurance,
  calculateFuelCost,
} from '@/lib/vehicles/vehicles';
import { AutoDownTier, AutoTerm } from '@/lib/vehicles/auto';
import { companyIncomePaidWeekly } from '@/lib/economy/passiveIncome';
import { weeklyCareerSalary } from '@/lib/careers/weeklySalary';

import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { cue } from '@/utils/cue';
import { netWorth } from '@/lib/progress/achievements';
import { EmptyCard as EmptyText } from '@/components/ui/EmptyState';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import ProgressBar from '@/components/ui/ProgressBar';
import Chip from '@/components/ui/Chip';
import AppStage from '@/components/stage/AppStage';
import EmptyStage from '@/components/stage/EmptyStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import Button, { type ButtonEmphasis } from '@/components/ui/Button';
import { appStageHue } from '@/lib/config/appIdentity';
import { MODAL_HANDOFF_MS, purchaseGetsMoment, PRESSED_OPACITY } from '@/lib/config/motion';

// Identity (S3 §1.1, Stage 7): the clay hue from APP_IDENTITY lives ONLY in
// the AppStage pool and the active segment icon. It was `accent.amber`, so
// every Buy, filter and "+0 rep" chip read as a warning. Actions use the one
// global accent (tint / tintBorder / brandText); chips are neutral data.
const HUE = appStageHue('vehicle');

interface VehicleAppProps {
  onBack: () => void;
}

type Tab = 'garage' | 'dealership' | 'insurance';
type DealerFilter = 'all' | 'car' | 'sports' | 'luxury' | 'motorcycle';

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'garage',     label: 'Garage',     icon: Car },
  { key: 'dealership', label: 'Dealership', icon: ShoppingBag },
  { key: 'insurance',  label: 'Insurance',  icon: Shield },
];

const DEALER_FILTERS: { id: DealerFilter; label: string }[] = [
  { id: 'all',        label: 'All' },
  { id: 'car',        label: 'Cars' },
  { id: 'sports',     label: 'Sports' },
  { id: 'luxury',     label: 'Luxury' },
  { id: 'motorcycle', label: 'Bikes' },
];

function conditionColor(c: number): string {
  return c >= 70 ? accent.success : c >= 40 ? accent.warning : accent.danger;
}
function fuelColorFor(f: number): string {
  return f >= 50 ? accent.success : f >= 20 ? accent.warning : accent.danger;
}

/**
 * The two vitals on the Garage card and the detail page (S3 §B10): a short
 * NEUTRAL bar while healthy, amber / red only on the same ladder the urgency
 * logic reads, and then with the word, so the colour is never the only signal.
 */
export type VitalKind = 'fuel' | 'condition';
export function vitalTone(
  kind: VitalKind,
  value: number,
  neutral: string,
): { color: string; word: string | null; textColor: string | null } {
  const ladder = kind === 'fuel' ? fuelColorFor(value) : conditionColor(value);
  if (ladder === accent.danger) {
    return { color: accent.danger, word: kind === 'fuel' ? 'Very low' : 'Needs repair', textColor: accent.dangerText };
  }
  if (ladder === accent.warning) {
    return { color: accent.warning, word: kind === 'fuel' ? 'Low' : 'Worn', textColor: accent.warning };
  }
  return { color: neutral, word: null, textColor: null };
}

/**
 * S3 §1.3: a car worth this share of cash or more gets the AcquireSheet; a
 * smaller buy gets the inline garage update and the `moneyOut` cue. The worth
 * is the cash charged now (the down payment), the shared purchaseGetsMoment rule.
 */
export function vehicleBuyGetsSheet(price: number, cashBefore: number): boolean {
  return purchaseGetsMoment(price, cashBefore);
}

/**
 * The refuel and repair buttons, built in ONE place so the garage hero and
 * the detail page can never quote two different costs for the same tap.
 */
function refuelAction(v: Vehicle, cash: number): { label: string; disabled: boolean } {
  const fuelCost = calculateFuelCost(v);
  return { label: fuelCost > 0 ? `Refuel ${formatMoney(fuelCost)}` : 'Refuel', disabled: fuelCost <= 0 || cash < fuelCost };
}
function repairAction(v: Vehicle, cash: number): { label: string; disabled: boolean } {
  const grossRepair = calculateRepairCost(v);
  const repairCost = calculateRepairCostAfterInsurance(v);
  const label = grossRepair <= 0 ? 'Repair' : repairCost <= 0 ? 'Repair · covered' : `Repair ${formatMoney(repairCost)}`;
  return { label, disabled: grossRepair <= 0 || cash < repairCost };
}

/**
 * Which of the two the garage hero should lead with, if either. Urgency is the
 * chips' OWN tint ladder - a chip that would already read amber or red is the
 * one worth a button - so the hero never disagrees with the chip beside it.
 * Red beats amber; on a tie the lower percentage wins.
 */
function urgentVehicleAction(v: Vehicle): 'refuel' | 'repair' | null {
  const fuel = v.fuelLevel ?? 100;
  const cond = v.condition ?? 100;
  const rank = (tone: string) => (tone === accent.danger ? 2 : tone === accent.warning ? 1 : 0);
  const fuelRank = rank(fuelColorFor(fuel));
  const condRank = rank(conditionColor(cond));
  if (fuelRank === 0 && condRank === 0) return null;
  if (fuelRank !== condRank) return fuelRank > condRank ? 'refuel' : 'repair';
  return fuel <= cond ? 'refuel' : 'repair';
}

function VehicleAppInner({ onBack }: VehicleAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  const vehicles: Vehicle[] = gameState.vehicles ?? [];
  const activeVehicleId = gameState.activeVehicleId;
  const activeVehicle = vehicles.find((v) => v.id === activeVehicleId);
  const cash = gameState.stats?.money ?? 0;
  const hasLicense = !!gameState.hasDriversLicense;
  const reputation = gameState.stats?.reputation ?? 0;
  const currentWeek = gameState.weeksLived ?? 0;

  const autoLoans = useMemo(
    () => (gameState.loans ?? []).filter((l) => l.type === 'auto'),
    [gameState.loans]
  );
  const totalAutoDebt = useMemo(
    () => autoLoans.reduce((s, l) => s + l.remaining, 0),
    [autoLoans]
  );
  const totalWeeklyAutoPay = useMemo(
    () => autoLoans.reduce((s, l) => s + (l.weeklyPayment ?? 0), 0),
    [autoLoans]
  );

  // Fleet analytics - surfaced from existing per-vehicle fields the old UI never
  // showed (resale value + weekly running cost).
  const fleetValue = useMemo(
    () => vehicles.reduce((s, v) => s + calculateVehicleSellPrice(v), 0),
    [vehicles]
  );
  const weeklyUpkeep = useMemo(
    () => vehicles.reduce((s, v) => s + (v.weeklyMaintenanceCost ?? 0) + (v.weeklyFuelCost ?? 0), 0),
    [vehicles]
  );
  const insuredCount = useMemo(
    () => vehicles.filter((v) => v.insurance?.active).length,
    [vehicles]
  );
  // Premiums are charged upfront as a 6-month (26-week) term of `monthlyCost * 6`
  // (see purchaseInsurance). The true weekly amortization is therefore
  // (monthlyCost * 6) / 26, NOT monthlyCost / 4 (which assumed a 4-week month and
  // overstated the weekly cost by ~8%).
  const weeklyPremium = useMemo(
    () => vehicles.reduce((s, v) => s + (v.insurance?.active ? ((v.insurance.monthlyCost ?? 0) * 6) / 26 : 0), 0),
    [vehicles]
  );

  const weeklyIncome = useMemo(() => {
    let income = 0;
    // R3-M3: political salaries are ANNUAL; every other ladder is weekly. This
    // read them all as weekly, so an elected player's borrowing capacity was
    // inflated 52x at the DTI gate. One shared helper now encodes the rule.
    income += weeklyCareerSalary(gameState);
    // Company income through the same helper the paycheck uses - the stored
    // `weeklyIncome` is the base before the ceiling and the net-worth soft cap,
    // so summing it inflated borrowing capacity for a large portfolio.
    income += companyIncomePaidWeekly(gameState);
    return income;
  }, [gameState.careers, gameState.currentJob, gameState.companies]);

  const [activeTab, setActiveTab] = useState<Tab>(vehicles.length > 0 ? 'garage' : 'dealership');
  const [buyTarget, setBuyTarget] = useState<typeof VEHICLE_TEMPLATES[number] | null>(null);
  const [dealerFilter, setDealerFilter] = useState<DealerFilter>('all');
  const [detailVehicleId, setDetailVehicleId] = useState<string | null>(null);
  useAppBack(detailVehicleId != null, () => setDetailVehicleId(null));
  // The car AcquireSheet (S3 §1.3). The last buy stays in state after Done so
  // the sheet can animate out with its content.
  const [acquired, setAcquired] = useState<{
    id: string; name: string; before: number; after: number; down: number; weekly: number; rep: number;
  } | null>(null);
  const [acquiredOpen, setAcquiredOpen] = useState(false);
  // The purchase moment opens after the buy modal has closed (MODAL_HANDOFF_MS).
  const { setTimeout: scheduleHandoff } = useTimerManager(); // stable (useCallback inside)

  const detailVehicle = detailVehicleId ? vehicles.find((v) => v.id === detailVehicleId) : undefined;
  const inDetail = !!detailVehicle;

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  const loanFor = useCallback(
    (v: Vehicle) =>
      autoLoans.find((l) => l.vehicleId === v.id) ??
      autoLoans.find((l) => !l.vehicleId && l.name.includes(v.name)),
    [autoLoans]
  );

  // --- Garage actions ----------------------------------------------------
  const handleRefuel = (v: Vehicle) => {
    const result = refuelVehicle(gameState, setGameState, v.id, { updateMoney });
    if (!result.success) gameAlert('Refuel', result.message);
    queueSave();
  };
  const handleRepair = (v: Vehicle) => {
    const result = repairVehicle(gameState, setGameState, v.id, { updateMoney });
    if (!result.success) gameAlert('Repair', result.message);
    queueSave();
  };
  const handleSetActive = (v: Vehicle) => {
    setActiveVehicle(gameState, setGameState, v.id);
    queueSave();
  };
  const handleSell = (v: Vehicle) => {
    // Selling takes back what buying it granted (floored at 0) - the same
    // function the sale reads - so say so before the tap.
    const repBack = vehicleReputationTakeBack(v);
    // ECON-4: the auto loan is repaid out of the proceeds, so quote the cash
    // the player actually receives (the same quote sellVehicle applies).
    const q = quoteVehicleSale(gameState, v.id);
    const financed = !!q && q.loanPayoff > 0;
    const loanLine = q && financed
      ? ` Your ${formatMoney(q.loanPayoff)} auto loan is repaid first, so you receive about ${formatMoney(q.cashReceived)}.` +
        (q.residualDebt > 0 ? ` ${formatMoney(q.residualDebt)} of the loan stays as debt.` : '')
      : '';
    gameAlert(
      'Sell vehicle?',
      `${v.name} - sells for about ${formatMoney(q?.sellPrice ?? calculateVehicleSellPrice(v))} based on age + condition.` +
        loanLine +
        (repBack > 0 ? ` Selling also takes back up to ${repBack} reputation.` : ''),
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sell',
          style: 'destructive',
          onPress: () => {
            const netWorthBefore = netWorth(gameState);
            const result = sellVehicle(gameState, setGameState, v.id, { updateMoney, updateStats });
            if (!result.success) gameAlert('Sell', result.message);
            else {
              // SYSTEM §3.7 `moneyIn` (a sale): the cash the player actually
              // receives after any loan payoff, sound at >= 1% of net worth.
              const received = q ? q.cashReceived : calculateVehicleSellPrice(v);
              if (received > 0) cue('moneyIn', { amount: received, netWorth: netWorthBefore, initiated: 'player', key: `sell:vehicle:${v.id}` });
              if (financed) gameAlert('Sold', result.message);
              if (detailVehicleId === v.id) setDetailVehicleId(null);
            }
            queueSave();
          },
        },
      ]
    );
  };
  const handleBuyInsurance = (v: Vehicle, type: 'basic' | 'comprehensive' | 'premium') => {
    const result = purchaseInsurance(gameState, setGameState, v.id, type, { updateMoney });
    if (!result.success) gameAlert('Insurance', result.message);
    queueSave();
  };
  // APP-16: cancelling used to happen on one tap, silently. Quote the refund
  // (the same function the cancel pays) and the fee first, then say what happened.
  const handleCancelInsurance = (v: Vehicle) => {
    if (!v.insurance) return;
    const refund = insuranceCancelRefund(v.insurance, gameState.weeksLived ?? 0);
    gameAlert(
      'Cancel insurance?',
      refund > 0
        ? `${v.name} - you get ${formatMoney(refund)} back (unused premium, less a ${formatMoney(INSURANCE_CANCEL_FEE)} admin fee). The car is uninsured from now on.`
        : `${v.name} - the policy is near expiry, so there is no refund after the ${formatMoney(INSURANCE_CANCEL_FEE)} admin fee. The car is uninsured from now on.`,
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Cancel policy',
          style: 'destructive',
          onPress: () => {
            const result = cancelInsurance(gameState, setGameState, v.id);
            gameAlert('Insurance', result.message);
            queueSave();
          },
        },
      ]
    );
  };
  const openInsuranceTab = () => {
    setDetailVehicleId(null);
    setActiveTab('insurance');
  };

  // --- License gate -------------------------------------------------------
  // ONE banner (S3 §B10): the requirement is stated once, at the top, and the
  // dealership cards stay at full brightness with only their Buy locked. The
  // CTA is the screen's one primary unless something else on the same view
  // already is (the empty garage's "Go to Dealership"), then it is tonal.
  const renderLicensePrompt = (emphasis: ButtonEmphasis = 'primary') => (
    <View
      testID="vehicle-license-banner"
      style={[getGlassCard(darkMode, 6), styles.licenseCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
    >
      <View style={getGlassIconContainer(darkMode, 40)}>
        <IdCard size={scale(20)} color={theme.textSecondary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.licenseTitle, { color: theme.text }]}>Get your driver&apos;s license</Text>
        <Text style={[styles.licenseSub, { color: theme.textMuted }]}>
          Costs ${DRIVERS_LICENSE.cost} · Required to own any vehicle.
        </Text>
      </View>
      <Button
        label={`Pay $${DRIVERS_LICENSE.cost}`}
        emphasis={emphasis}
        disabled={cash < DRIVERS_LICENSE.cost}
        accessibilityLabel={`Pay ${DRIVERS_LICENSE.cost} dollars for a driver's license`}
        testID="vehicle-license-pay"
        onPress={() => {
          const result = getDriversLicense(gameState, setGameState, { updateMoney });
          if (!result.success) gameAlert('License', result.message);
          queueSave();
        }}
      />
    </View>
  );

  /**
   * Pilot's licence - the gate on both aircraft in the dealership.
   *
   * `getPilotLicense` existed with the full age/cash/atomic-grant treatment and
   * had NO caller anywhere in the app, so `hasPilotLicense` could never become
   * true and the two aircraft were permanently unbuyable - advertised, priced,
   * and unreachable. 2026-07-28 audit reach-1. Note the signature differs from
   * getDriversLicense: no `deps` object.
   */
  const renderPilotLicensePrompt = () => {
    const affordable = cash >= PILOT_LICENSE.cost;
    const oldEnough = (gameState.date?.age ?? 0) >= PILOT_LICENSE.minAge;
    const enabled = affordable && oldEnough;
    return (
      <View
        testID="vehicle-pilot-banner"
        style={[getGlassCard(darkMode, 6), styles.licenseCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <View style={getGlassIconContainer(darkMode, 40)}>
          <IdCard size={scale(20)} color={theme.textSecondary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.licenseTitle, { color: theme.text }]}>Train for your pilot&apos;s license</Text>
          <Text style={[styles.licenseSub, { color: theme.textMuted }]}>
            {oldEnough
              ? `Costs ${formatMoney(PILOT_LICENSE.cost)} · Required to own any aircraft.`
              : `Available from age ${PILOT_LICENSE.minAge}.`}
          </Text>
        </View>
        <Button
          label={`$${PILOT_LICENSE.cost.toLocaleString('en-US')}`}
          emphasis="primary"
          disabled={!enabled}
          accessibilityLabel={`Pay ${PILOT_LICENSE.cost} dollars for a pilot's license`}
          onPress={() => {
            const result = getPilotLicense(gameState, setGameState);
            if (!result.success) gameAlert('License', result.message);
            queueSave();
          }}
        />
      </View>
    );
  };

  // --- Condition + fuel: two short neutral bars, coloured only when low ----
  const renderVitals = (v: Vehicle) => (
    <View style={styles.vitals}>
      {([
        ['condition', 'Condition', v.condition ?? 100],
        ['fuel', 'Fuel', v.fuelLevel ?? 100],
      ] as const).map(([kind, label, raw]) => {
        const value = Math.max(0, Math.min(100, raw));
        const tone = vitalTone(kind, value, theme.textSecondary);
        return (
          <View key={kind} style={styles.vitalRow} testID={`vehicle-vital-${kind}`}>
            <Text style={[styles.vitalLabel, { color: theme.textMuted }]}>{label}</Text>
            <View style={styles.vitalBar}>
              <ProgressBar value={value / 100} color={tone.color} label={`${v.name} ${label.toLowerCase()}`} />
            </View>
            <Text
              style={[styles.vitalValue, { color: tone.textColor ?? theme.textSecondary }]}
              testID={`vehicle-vital-${kind}-value`}
              numberOfLines={1}
            >
              {tone.word ? `${tone.word} · ` : ''}{Math.round(value)}%
            </Text>
          </View>
        );
      })}
    </View>
  );

  // --- Garage: active-vehicle card (a flat e1 card under the AppStage; the
  // car itself stands on the stage's plinth above, so the card carries no art) -
  const renderGarageHero = (v: Vehicle) => {
    const urgent = urgentVehicleAction(v);
    const refuel = refuelAction(v, cash);
    const repair = repairAction(v, cash);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View details for ${v.name}`}
        onPress={() => setDetailVehicleId(v.id)}
        testID="vehicle-active-card"
        style={({ pressed }) => [getGlassCard(darkMode, 6),
          styles.flatCard,
          { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.9 }]}
      >
        <View style={styles.heroInner}>
          <View style={styles.heroTopRow}>
            <Text style={[styles.heroEyebrow, { color: theme.textMuted }]}>Current vehicle</Text>
            <Chip label="Active" selected />
          </View>

          <View style={{ gap: responsiveSpacing.xs }}>
            <Text style={[styles.heroName, { color: theme.text }]} numberOfLines={1}>
              {v.name}
            </Text>
            <Text style={[styles.heroSub, { color: theme.textMuted }]} numberOfLines={1}>
              {v.brand} · {v.year} · {(v.mileage ?? 0).toLocaleString('en-US')} mi
            </Text>
          </View>

          {renderVitals(v)}

          <View style={styles.chipWrap}>
            <Chip icon={<Gauge size={scale(11)} color={theme.textSecondary} />} label={`${v.maxSpeed} mph`} />
            {v.speedBonus > 0 && <Chip icon={<Zap size={scale(11)} color={theme.textSecondary} />} label={`+${v.speedBonus}% speed`} />}
            {v.insurance?.active ? (
              <Chip icon={<Shield size={scale(11)} color={accent.success} />} label={`Insured ${v.insurance.coveragePercent}%`} tint={accent.success} />
            ) : (
              <Chip icon={<Shield size={scale(11)} color={accent.danger} />} label="Uninsured" tint={accent.danger} />
            )}
          </View>

          {/* When a bar above is already amber or red, the details link yields
              to the action it implies: the SAME costed button the detail page renders,
              so the fix is one tap from the garage instead of two. The card
              itself still opens the details. */}
          {urgent === 'refuel' ? (
            <View style={[styles.actionRow, styles.heroAction]}>
              <ActionChip icon={Fuel} label={refuel.label} fill={accent.tint} color={accent.brandText} onPress={() => handleRefuel(v)} a11y={`Refuel ${v.name}`} disabled={refuel.disabled} />
            </View>
          ) : urgent === 'repair' ? (
            <View style={[styles.actionRow, styles.heroAction]}>
              <ActionChip icon={Wrench} label={repair.label} fill={accent.tint} color={accent.brandText} onPress={() => handleRepair(v)} a11y={`Repair ${v.name}`} disabled={repair.disabled} />
            </View>
          ) : (
            <View style={[styles.viewDetails, { borderColor: accent.tintBorder, backgroundColor: accent.tint }]}>
              <Text style={[styles.viewDetailsText, { color: accent.brandText }]}>View details &amp; manage</Text>
              <ChevronRight size={scale(16)} color={accent.brandText} />
            </View>
          )}
        </View>
      </Pressable>
    );
  };

  // --- Garage: fleet card ------------------------------------------------
  // The card answers "what do I own and is it usable"; every ACTION that costs
  // money (refuel / repair / sell) lives on the detail page the card opens, so
  // the same button is never in two places with two costs to keep in step.
  const renderFleetCard = (v: Vehicle) => {
    const cond = v.condition ?? 100;
    const isActive = v.id === activeVehicleId;

    return (
      <View
        key={v.id}
        style={[
          getGlassCard(darkMode, 6),
          styles.fleetCard,
          { backgroundColor: theme.surface, borderColor: isActive ? accent.tintBorder : theme.border },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View details for ${v.name}`}
          onPress={() => setDetailVehicleId(v.id)}
          style={({ pressed }) => [styles.fleetHeader, pressed && { opacity: PRESSED_OPACITY }]}
        >
          <View style={[styles.thumbStage, { backgroundColor: theme.surfaceElevated }]}>
            <CatalogArt family="vehicles" id={v.id} zoom={1.3} style={{ width: '100%', height: '100%' }} />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.fleetNameRow}>
              {/* Two lines: beside the Active chip one line cut the model to
                  "Compact Hatchb…" (acceptance §4). */}
              <Text style={[styles.fleetName, { color: theme.text }]} numberOfLines={2} testID={`fleet-name-${v.id}`}>
                {v.name}
              </Text>
              {isActive && <Chip label="Active" selected />}
            </View>
            <Text style={[styles.fleetSub, { color: theme.textMuted }]} numberOfLines={1}>
              {v.type} · {v.year} · {(v.mileage ?? 0).toLocaleString('en-US')} mi · {v.fuelEfficiency} mpg
            </Text>
          </View>
          <ChevronRight size={scale(18)} color={theme.textMuted} />
        </Pressable>

        <ProgressBar
          value={Math.max(0, Math.min(100, cond)) / 100}
          color={vitalTone('condition', cond, theme.textSecondary).color}
          label={`${v.name} condition ${Math.round(cond)} percent`}
        />

        {!isActive && (
          <View style={styles.actionRow}>
            <ActionChip
              icon={Star}
              label="Set active"
              fill={accent.tint}
              color={accent.brandText}
              onPress={() => handleSetActive(v)}
              a11y={`Set ${v.name} as active`}
            />
          </View>
        )}
      </View>
    );
  };

  const renderGarage = () => {
    const empty = vehicles.length === 0;
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <EconomyEventBanner context="generic" />

        {/* With an empty garage the EmptyStage below owns the one primary. */}
        {!hasLicense && renderLicensePrompt(empty ? 'secondary' : 'primary')}

        {empty ? (
          // S3 §1.4: the stage with nothing on it - the plinth waiting for a car.
          <EmptyStage
            testID="vehicle-empty-stage"
            hue={HUE}
            line="Your first car goes here"
            action={{ label: 'Go to Dealership', onPress: () => setActiveTab('dealership') }}
          />
        ) : (
          // The stage (S3 §B10): fleet value as the one number, then the
          // active car standing on the plinth UNDER the caption (never text
          // over art), the garage count and upkeep as the muted line.
          <View style={{ gap: responsiveSpacing.xs }}>
            <AppStage
              testID="vehicle-stage"
              hue={HUE}
              number={{ value: fleetValue, label: 'Fleet value', testID: 'vehicle-stage-value' }}
            >
              {activeVehicle ? (
                <CarOnPlinth id={activeVehicle.id} width={scale(260)} testID="vehicle-stage-car" style={styles.stageCar} />
              ) : null}
            </AppStage>
            <Text style={[styles.stageLine, { color: theme.textMuted }]}>
              {`${vehicles.length} in garage · ${formatMoney(weeklyUpkeep)}/wk upkeep`}
            </Text>
          </View>
        )}

        {activeVehicle && renderGarageHero(activeVehicle)}

        {totalAutoDebt > 0 && (
          <View style={[getGlassCard(darkMode, 6), styles.infoCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[getGlassIconContainer(darkMode, 40), { backgroundColor: withAlpha(accent.warning, 0.15), borderWidth: 1, borderColor: withAlpha(accent.warning, 0.3) }]}>
              <AlertCircle size={scale(18)} color={accent.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoLabel, { color: theme.textMuted }]}>Outstanding auto debt</Text>
              <Text style={[styles.infoValue, { color: theme.text }]}>{formatMoney(totalAutoDebt)}</Text>
              <Text style={[styles.infoSub, { color: theme.textMuted }]}>
                {autoLoans.length} loan{autoLoans.length === 1 ? '' : 's'} · {formatMoney(totalWeeklyAutoPay)}/wk from checking
              </Text>
            </View>
          </View>
        )}

        {!empty && (
          <View style={{ gap: responsiveSpacing.sm }}>
            <SectionTitle title="Your Vehicles" />
            {vehicles.map((v) => renderFleetCard(v))}
          </View>
        )}
      </View>
    );
  };

  // --- Vehicle detail sub-page --------------------------------------------
  const renderVehicleDetail = (v: Vehicle) => {
    const cond = v.condition ?? 100;
    const fuel = v.fuelLevel ?? 100;
    const isActive = v.id === activeVehicleId;
    const loan = loanFor(v);
    const ins = v.insurance;
    const refuel = refuelAction(v, cash);
    const repair = repairAction(v, cash);
    const sellPrice = calculateVehicleSellPrice(v);
    // ECON-4: the chip states the cash a sale credits (after the auto loan).
    const saleCash = quoteVehicleSale(gameState, v.id)?.cashReceived ?? sellPrice;
    const insWeeksLeft = ins?.active ? Math.max(0, (ins.expiresWeek ?? 0) - currentWeek) : 0;
    const weeksSinceService = v.lastServiceWeek != null ? Math.max(0, currentWeek - v.lastServiceWeek) : null;

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* The stage: resale value as the number, the car on its plinth
            under it. The card below carries the name and the two vitals. */}
        <AppStage
          testID="vehicle-stage"
          hue={HUE}
          number={{ value: sellPrice, label: 'Resale value', testID: 'vehicle-stage-value' }}
        >
          <CarOnPlinth id={v.id} width={scale(260)} testID="vehicle-stage-car" style={styles.stageCar} />
        </AppStage>
        <View
          style={[
            getGlassCard(darkMode, 6),
            styles.flatCard,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.heroInner}>
            <View style={styles.heroTopRow}>
              <Text style={[styles.heroEyebrow, { color: theme.textMuted }]}>{v.type.charAt(0).toUpperCase() + v.type.slice(1)}</Text>
              {isActive && (
                <Chip label="Active" selected />
              )}
            </View>

            <Text style={[styles.heroName, { color: theme.text }]} numberOfLines={1}>{v.name}</Text>
            <Text style={[styles.heroSub, { color: theme.textMuted }]} numberOfLines={1}>
              {v.brand} · {v.model} · {v.year}
            </Text>

            {renderVitals(v)}
          </View>
        </View>

        {/* Active status / set-active */}
        {isActive ? (
          <View style={[styles.activePill, { backgroundColor: accent.tint, borderColor: accent.tintBorder }]}>
            <Star size={scale(14)} color={accent.brandText} />
            <Text style={[styles.activePillText, { color: accent.brandText }]}>Your active vehicle</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Set ${v.name} as active vehicle`}
            onPress={() => handleSetActive(v)}
            style={({ pressed }) => [styles.wideBtn, { backgroundColor: accent.tint, borderColor: accent.tintBorder }, pressed && { opacity: PRESSED_OPACITY }]}
          >
            <Star size={scale(15)} color={accent.brandText} />
            <Text style={[styles.wideBtnText, { color: accent.brandText }]}>Set as active vehicle</Text>
          </Pressable>
        )}

        {/* Actions */}
        <View style={styles.actionRow}>
          <ActionChip icon={Fuel} label={refuel.label} fill={accent.tint} color={accent.brandText} onPress={() => handleRefuel(v)} a11y={`Refuel ${v.name}`} disabled={refuel.disabled} />
          <ActionChip icon={Wrench} label={repair.label} fill={accent.tint} color={accent.brandText} onPress={() => handleRepair(v)} a11y={`Repair ${v.name}`} disabled={repair.disabled} />
          <ActionChip label={`Sell ${formatMoney(saleCash)}`} fill={withAlpha(accent.danger, 0.12)} color={accent.dangerText} onPress={() => handleSell(v)} a11y={`Sell ${v.name}`} />
        </View>

        {/* The four specs that change how the vehicle plays; the full record folds. */}
        <StatStrip
          items={[
            // Neutral while healthy; the same amber / red ladder as the bars.
            { label: 'Condition', value: `${Math.round(cond)}%`, tint: vitalTone('condition', cond, theme.textSecondary).word ? conditionColor(cond) : undefined },
            { label: 'Fuel', value: `${Math.round(fuel)}%`, tint: vitalTone('fuel', fuel, theme.textSecondary).word ? fuelColorFor(fuel) : undefined },
            { label: 'Upkeep/wk', value: formatMoney((v.weeklyMaintenanceCost ?? 0) + (v.weeklyFuelCost ?? 0)) },
          ]}
        />

        <View style={[getGlassCard(darkMode, 6), styles.detailCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <CollapsibleSection id="vehicle-all-specs" title="All specs" compact defaultCollapsed summary={`${v.year} · ${v.maxSpeed} mph`}>
            <View style={styles.detailRows}>
              <DetailRow label="Sticker price" value={formatMoney(v.price)} theme={theme} />
              <DetailRow label="Mileage" value={`${(v.mileage ?? 0).toLocaleString('en-US')} mi`} theme={theme} />
              <DetailRow label="Efficiency" value={`${v.fuelEfficiency} mpg`} theme={theme} />
              <DetailRow label="Fuel tank" value={`${v.fuelCapacity} gal`} theme={theme} />
              <DetailRow label="Top speed" value={`${v.maxSpeed} mph`} theme={theme} />
              <DetailRow label="Speed bonus" value={`+${v.speedBonus}%`} theme={theme} />
              <DetailRow label="Reputation" value={`+${v.reputationBonus}`} theme={theme} />
              <DetailRow label="Weekly maint." value={formatMoney(v.weeklyMaintenanceCost ?? 0)} theme={theme} />
              <DetailRow label="Weekly fuel" value={formatMoney(v.weeklyFuelCost ?? 0)} theme={theme} />
              <DetailRow label="Model year" value={`${v.year}`} theme={theme} />
              <DetailRow
                label="Last service"
                value={weeksSinceService == null ? '-' : weeksSinceService === 0 ? 'This week' : `${weeksSinceService} wk ago`}
                theme={theme}
              />
            </View>
          </CollapsibleSection>
        </View>

        {/* Auto loan */}
        {loan && (
          <View style={{ gap: responsiveSpacing.sm }}>
            <SectionTitle title="Auto loan" />
            <View style={[getGlassCard(darkMode, 6), styles.detailCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <DetailRow label="Original principal" value={formatMoney(loan.principal)} theme={theme} />
              <DetailRow label="Remaining balance" value={formatMoney(loan.remaining)} theme={theme} valueColor={accent.warning} />
              <DetailRow label="APR" value={`${(loan.rateAPR * 100).toFixed(2)}%`} theme={theme} />
              <DetailRow label="Weekly payment" value={formatMoney(loan.weeklyPayment)} theme={theme} />
              <DetailRow label="Weeks remaining" value={`${loan.weeksRemaining}`} theme={theme} />
              <DetailRow label="On-time payments" value={`${loan.onTimePayments ?? 0}`} theme={theme} valueColor={accent.success} />
              {(loan.latePayments ?? 0) > 0 && (
                <DetailRow label="Late payments" value={`${loan.latePayments}`} theme={theme} valueColor={accent.danger} />
              )}
              <DetailRow label="Autopay" value={loan.autoPay ? 'On' : 'Off'} theme={theme} valueColor={loan.autoPay ? accent.success : theme.textMuted} />
              <Text style={[styles.detailNote, { color: theme.textMuted }]}>Managed weekly from your checking account in the Bank app.</Text>
            </View>
          </View>
        )}

        {/* Insurance */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Insurance" />
          <View style={[getGlassCard(darkMode, 6), styles.detailCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {ins?.active ? (
              <>
                <DetailRow label="Status" value="Active" theme={theme} valueColor={accent.success} />
                <DetailRow label="Plan" value={ins.type} theme={theme} capitalize />
                <DetailRow label="Coverage" value={`${ins.coveragePercent}%`} theme={theme} />
                <DetailRow label="Monthly cost" value={formatMoney(ins.monthlyCost ?? 0)} theme={theme} />
                <DetailRow label="Expires" value={`${formatLifeWeek(ins.expiresWeek, gameState.lifeStartWeek)} · ${insWeeksLeft} wk left`} theme={theme} />
              </>
            ) : (
              <DetailRow label="Status" value="No active insurance" theme={theme} valueColor={accent.danger} />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Manage insurance for this vehicle"
              onPress={openInsuranceTab}
              style={({ pressed }) => [styles.manageChip, { backgroundColor: accent.tint, borderColor: accent.tintBorder }, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <Shield size={scale(13)} color={accent.brandText} />
              <Text style={[styles.manageChipText, { color: accent.brandText }]}>Manage insurance</Text>
              <ChevronRight size={scale(14)} color={accent.brandText} />
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  // --- Dealership: art-led listing cards ----------------------------------
  const renderDealership = () => {
    const owned = (t: typeof VEHICLE_TEMPLATES[number]) => vehicles.some((v) => v.id === t.id);
    const available = VEHICLE_TEMPLATES.filter((t) => !owned(t));
    const filtered = available.filter((t) => dealerFilter === 'all' || t.type === dealerFilter);
    const lockedByReputation = (t: typeof VEHICLE_TEMPLATES[number]) => (t.requiredReputation ?? 0) > reputation;

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* The licence requirement, stated ONCE at the top (S3 §B10). The
            cards below stay at full brightness; only their Buy is locked. */}
        {!hasLicense ? renderLicensePrompt('primary') : !gameState.hasPilotLicense ? renderPilotLicensePrompt() : null}

        {/* Marketplace summary + type filter */}
        <View style={[getGlassCard(darkMode, 6), styles.dealerHeadCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.dealerHeadTop}>
            <View style={getGlassIconContainer(darkMode, 40)}>
              <ShoppingBag size={scale(18)} color={theme.textSecondary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.dealerHeadTitle, { color: theme.text }]}>Dealership</Text>
              <Text style={[styles.dealerHeadSub, { color: theme.textMuted }]}>
                {available.length} model{available.length === 1 ? '' : 's'} available · finance or pay cash
              </Text>
            </View>
          </View>
          <View style={styles.filterRow}>
            {DEALER_FILTERS.map((f) => (
              <Chip
                key={f.id}
                label={f.label}
                size="md"
                tint={accent.brand}
                selected={dealerFilter === f.id}
                accessibilityLabel={`Filter: ${f.label}`}
                onPress={() => setDealerFilter(f.id)}
              />
            ))}
          </View>
        </View>

        {filtered.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            {available.length === 0 ? 'You already own every catalog vehicle.' : 'No vehicles in this category.'}
          </EmptyText>
        ) : (
          filtered.map((t) => {
            const locked = lockedByReputation(t);
            // Aircraft need the pilot's licence; the purchase action refuses
            // without it, so the card must not offer a Buy it cannot honour.
            const needsPilot = isAircraftVehicleId(t.id) && !gameState.hasPilotLicense;
            const buyable = hasLicense && !locked && !needsPilot;
            // What buying grants THIS player: the bonus, capped at 100.
            const repGain = Math.round(vehiclePurchaseReputationGain(reputation, t.reputationBonus));
            // One muted spec line from the template's real numbers.
            const spec = [
              t.type,
              t.maxSpeed ? `${t.maxSpeed} mph` : null,
              `${formatMoney(t.weeklyMaintenanceCost)}/wk upkeep`,
              repGain > 0 ? `+${repGain} rep` : null,
            ].filter(Boolean).join(' · ');
            return (
              // The Carvana card: the car on its plinth, the name, the price as
              // the number, one spec line. Full brightness whether or not the
              // player can buy it (the catalogue is for sale, not disabled);
              // the lock lives on the Buy button only. Buy is tonal here: the
              // financing sheet it opens holds the one primary ("Buy with
              // Cash" / "Sign Auto Loan").
              <View
                key={t.id}
                testID={`dealer-card-${t.id}`}
                style={[
                  getGlassCard(darkMode, 6),
                  styles.dealerCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <CarOnPlinth id={t.id} width={scale(220)} testID={`dealer-art-${t.id}`} />

                <View style={styles.dealerBody}>
                  <Text style={[styles.dealerName, { color: theme.text }]} numberOfLines={1}>{t.name}</Text>
                  <Text style={[styles.dealerSub, { color: theme.textMuted }]} numberOfLines={1} testID={`dealer-spec-${t.id}`}>
                    {spec}
                  </Text>

                  <View style={styles.dealerFootRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.dealerPrice, { color: theme.text }]}>{formatMoney(t.price)}</Text>
                      {locked && (
                        <Text style={[styles.dealerLocked, { color: accent.dangerText }]}>Requires reputation ≥ {t.requiredReputation}</Text>
                      )}
                    </View>
                    <Button
                      label={!hasLicense ? 'License needed' : needsPilot ? 'Pilot license needed' : locked ? 'Locked' : 'Buy'}
                      emphasis="secondary"
                      disabled={!buyable}
                      icon={buyable ? <ShoppingBag size={scale(14)} color={accent.brandText} /> : <Lock size={scale(14)} color={accent.brandText} />}
                      accessibilityLabel={`Buy ${t.name} for ${formatMoney(t.price)}${!hasLicense ? ", driver's license needed" : needsPilot ? ", pilot license needed" : locked ? ", locked" : ""}`}
                      testID={`dealer-buy-${t.id}`}
                      onPress={() => setBuyTarget(t)}
                    />
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>
    );
  };

  // --- Insurance: summary strip + grouped policy cards --------------------
  const renderInsurance = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {vehicles.length > 0 && (
        <View style={[getGlassCard(darkMode, 6), styles.summaryCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <StatStrip
            items={[
              { label: 'Insured', value: `${insuredCount}/${vehicles.length}`, tint: insuredCount > 0 ? accent.success : undefined },
              { label: 'Uninsured', value: vehicles.length - insuredCount, tint: vehicles.length - insuredCount > 0 ? accent.danger : undefined },
              { label: 'Weekly premium', value: formatMoney(weeklyPremium) },
            ]}
          />
        </View>
      )}

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="Insurance Plans" />
        {vehicles.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>Buy a vehicle first.</EmptyText>
        ) : (
          vehicles.map((v) => {
            const ins = v.insurance;
            const insWeeksLeft = ins?.active ? Math.max(0, (ins.expiresWeek ?? 0) - currentWeek) : 0;
            return (
              <View key={v.id} style={[getGlassCard(darkMode, 6), styles.insVehicleCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.headerRow}>
                  <View style={getGlassIconContainer(darkMode, 40)}>
                    <Car size={scale(16)} color={theme.textSecondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.insName, { color: theme.text }]}>{v.name}</Text>
                    {ins?.active ? (
                      <Text style={[styles.insStatus, { color: accent.success }]}>
                        {ins.type} · {ins.coveragePercent}% coverage · {insWeeksLeft} wk left
                      </Text>
                    ) : (
                      <Text style={[styles.insStatus, { color: accent.dangerText }]}>No active insurance</Text>
                    )}
                  </View>
                  {ins?.active && (
                    <Chip label="Covered" tint={accent.success} selected icon={<Shield size={scale(11)} color={accent.success} />} />
                  )}
                </View>

                <View style={styles.plansRow}>
                  {/* Hide the buy buttons while a policy is active - the action
                      rejects the purchase anyway; offering three Buy buttons next
                      to an active policy just invited error taps. */}
                  {!ins?.active && INSURANCE_PLANS.map((p) => (
                    <Pressable
                      key={p.type}
                      accessibilityRole="button"
                      accessibilityLabel={`Buy ${p.type} insurance for ${v.name}`}
                      accessibilityState={{ disabled: cash < p.monthlyCost * 6 }}
                      disabled={cash < p.monthlyCost * 6}
                      onPress={() => handleBuyInsurance(v, p.type)}
                      style={({ pressed }) => [styles.planBtn, { backgroundColor: accent.tint, borderColor: accent.tintBorder }, cash < p.monthlyCost * 6 && { opacity: 0.55 }, pressed && { opacity: PRESSED_OPACITY }]}
                    >
                      <Text style={[styles.planType, { color: accent.brandText }]}>{p.type}</Text>
                      <Text style={[styles.planCoverage, { color: theme.text }]}>{p.coveragePercent}% cover</Text>
                      <Text style={[styles.planPrice, { color: theme.textSecondary }]}>${p.monthlyCost * 6} / 6mo</Text>
                    </Pressable>
                  ))}
                  {ins?.active && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel insurance for ${v.name}`}
                      onPress={() => handleCancelInsurance(v)}
                      style={({ pressed }) => [styles.cancelBtn, { backgroundColor: withAlpha(accent.danger, 0.12), borderColor: withAlpha(accent.danger, 0.3) }, pressed && { opacity: PRESSED_OPACITY }]}
                    >
                      <Text style={[styles.planType, { color: accent.dangerText }]}>Cancel policy</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );

  // The launcher tile says Garage, so the app does too (APP-18).
  const headerTitle = inDetail && detailVehicle ? detailVehicle.name : 'Garage';

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      <AppHeader
        title={headerTitle}
        onBack={() => (inDetail ? setDetailVehicleId(null) : onBack())}
        backLabel={inDetail ? 'Back to garage' : 'Back'}
        right={<CashChip value={formatMoney(cash)} />}
      />

      {!inDetail && (
        <SegmentedControl
          segments={TABS}
          value={activeTab}
          onChange={setActiveTab}
          activeColor={HUE}
          style={styles.tabs}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
      >
        {inDetail && detailVehicle
          ? renderVehicleDetail(detailVehicle)
          : (
            <>
              {activeTab === 'garage' && renderGarage()}
              {activeTab === 'dealership' && renderDealership()}
              {activeTab === 'insurance' && renderInsurance()}
            </>
          )}
      </ScrollView>

      <BuyVehicleModal
        visible={!!buyTarget}
        template={buyTarget ? { id: buyTarget.id, name: buyTarget.name, price: buyTarget.price, description: buyTarget.description } : null}
        gameState={gameState}
        weeklyIncome={weeklyIncome}
        darkMode={darkMode}
        onClose={() => setBuyTarget(null)}
        onConfirm={(tier: AutoDownTier, term: AutoTerm) => {
          if (buyTarget) {
            // Presentation only: the same pure quote the action charges from,
            // read on this render's state, gives the sheet its real numbers
            // (cash before / after, the weekly payment). It decides nothing.
            const cashBefore = cash;
            const quote = quoteVehiclePurchase(gameState, buyTarget.id, tier, term, weeklyIncome);
            const repGain = Math.round(vehiclePurchaseReputationGain(reputation, buyTarget.reputationBonus));
            const result = purchaseVehicleWithAutoLoan(gameState, setGameState, {
              templateId: buyTarget.id,
              tier,
              term,
              weeklyIncome,
            });
            // APP-17: a refused purchase keeps the sheet open on the same car,
            // so the player can pick a different deposit or term.
            if (!result.success) {
              gameAlert('Purchase', result.message);
              return;
            }
            queueSave();
            const down = quote.downPaymentUSD ?? 0;
            if (vehicleBuyGetsSheet(down, cashBefore)) {
              // S3 §1.3: a big buy is a moment - the car on its stage, the
              // cash counting down. It replaces gameAlert('New ride').
              setAcquired({
                id: buyTarget.id,
                name: buyTarget.name,
                before: cashBefore,
                after: cashBefore - down,
                down,
                weekly: tier === 'cash' ? 0 : quote.weeklyPayment ?? 0,
                rep: repGain,
              });
              scheduleHandoff(() => setAcquiredOpen(true), MODAL_HANDOFF_MS);
            } else if (down > 0) {
              // A small buy: the garage updates inline, with the money-out cue.
              cue('moneyOut', { amount: down, cash: cashBefore, initiated: 'player', key: `buy:vehicle:${buyTarget.id}` });
            }
            setActiveTab('garage');
          }
          setBuyTarget(null);
        }}
      />

      {/* A big buy: the car on its plinth, the cash counting down. */}
      {acquired ? (
        <AcquireSheet
          visible={acquiredOpen}
          onDone={() => setAcquiredOpen(false)}
          asset={vehicleArtSource(acquired.id) ?? studioNightArt.keys.base}
          assetLabel={acquired.name}
          hue={HUE}
          kicker="Garage"
          title="New ride"
          accentLine={acquired.name}
          cash={{ before: acquired.before, after: acquired.after }}
          stats={[
            { label: 'Paid today', value: formatMoney(acquired.down) },
            ...(acquired.weekly > 0 ? [{ label: 'Loan', value: `${formatMoney(acquired.weekly)}/wk` }] : []),
            ...(acquired.rep > 0 ? [{ label: 'Reputation', value: `+${acquired.rep}` }] : []),
          ]}
          testID="vehicle-acquire"
        />
      ) : null}
    </View>
  );
}

// --- Presentational helpers -----------------------------------------------

function DetailRow({
  label,
  value,
  theme,
  valueColor,
  capitalize,
}: {
  label: string;
  value: string;
  theme: ReturnType<typeof getThemeColors>;
  valueColor?: string;
  capitalize?: boolean;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailRowLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text style={[styles.detailRowValue, { color: valueColor ?? theme.text }, capitalize && { textTransform: 'capitalize' }]}>{value}</Text>
    </View>
  );
}

function ActionChip({
  icon: Icon,
  label,
  fill,
  color,
  onPress,
  a11y,
  disabled,
}: {
  icon?: React.ComponentType<{ size: number; color: string }>;
  label: string;
  fill: string;
  color: string;
  onPress: () => void;
  a11y: string;
  /** Grey out + block taps (unaffordable / nothing to do) - same 0.55 pattern as the dealer buy card. */
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [styles.actionBtn, { backgroundColor: fill }, disabled && { opacity: 0.55 }, pressed && { opacity: PRESSED_OPACITY }]}
    >
      {Icon && <Icon size={scale(12)} color={color} />}
      <Text style={[styles.actionBtnText, { color }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export default function VehicleApp(props: VehicleAppProps) {
  return (
    <ErrorBoundary>
      <VehicleAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginHorizontal: responsiveSpacing.md, marginBottom: responsiveSpacing.sm },
  // Segmented control directly under the top bar - it anchors the screen, so
  // the top bar drops its bottom border.
  licenseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },
  licenseTitle: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  licenseSub: { fontSize: responsiveFontSize.xs, marginTop: 2 },

  // Fleet + insurance summary strip (Recipe A) - dense stat cells.
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
  },

  // Auto-debt status card (Recipe A).
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  infoLabel: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  infoValue: { fontSize: responsiveFontSize['2xl'], fontWeight: '600', fontVariant: ['tabular-nums'] },
  infoSub: { fontSize: responsiveFontSize.xs, marginTop: 2 },

  // The active-vehicle card and the detail card (flat e1).
  flatCard: { borderWidth: 1, borderRadius: responsiveBorderRadius['2xl'] },
  stageLine: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'], paddingHorizontal: responsiveSpacing.md },
  heroInner: {
    borderRadius: responsiveBorderRadius['2xl'],
    overflow: 'hidden',
    padding: responsiveSpacing.lg,
    gap: responsiveSpacing.sm,
  },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
  },
  heroName: { fontSize: responsiveFontSize['2xl'], fontWeight: typography.weight.bold },
  heroSub: { fontSize: responsiveFontSize.xs },
  stageCar: { marginTop: responsiveSpacing.xs },
  vitals: { gap: responsiveSpacing.xs },
  vitalRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  vitalLabel: { width: scale(72), fontSize: responsiveFontSize.xs, fontWeight: '600' },
  // Short bars: the number and the word carry the reading, the bar the shape.
  vitalBar: { flex: 1, maxWidth: scale(140) },
  vitalValue: { fontSize: responsiveFontSize.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  viewDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: responsiveSpacing.xs,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: touchTargets.minimum,
  },
  viewDetailsText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  // Same top gap as the bar it replaces, so the hero's height does not jump
  // when a vehicle crosses the fuel or condition line.
  heroAction: { marginTop: responsiveSpacing.xs },

  // Detail rings.

  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: touchTargets.minimum,
  },
  activePillText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  wideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: touchTargets.minimum,
  },
  wideBtnText: { fontSize: responsiveFontSize.md, fontWeight: '600' },

  // Fleet card.
  fleetCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  fleetHeader: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  thumbStage: {
    width: scale(72),
    height: scale(52),
    borderRadius: responsiveBorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fleetNameRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  fleetName: { fontSize: responsiveFontSize.md, fontWeight: '600', flexShrink: 1 },
  fleetSub: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: responsiveSpacing.xs },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.full,
    minHeight: touchTargets.minimum,
  },
  actionBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  // Detail spec grid.

  // Detail info cards (loan / insurance).
  detailCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.xs,
  },
  detailRows: { gap: responsiveSpacing.xs, paddingTop: responsiveSpacing.xs },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  detailRowLabel: { fontSize: responsiveFontSize.sm },
  detailRowValue: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  detailNote: { fontSize: responsiveFontSize.xs, marginTop: responsiveSpacing.xs, opacity: 0.8 },
  manageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: responsiveSpacing.xs,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: touchTargets.minimum,
  },
  manageChipText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  // Dealership.
  dealerHeadCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.md,
  },
  dealerHeadTop: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  dealerHeadTitle: { fontSize: responsiveFontSize.lg, fontWeight: '600' },
  dealerHeadSub: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  dealerCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  dealerBody: { gap: responsiveSpacing.xs },
  dealerName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  dealerSub: { fontSize: responsiveFontSize.xs },
  dealerFootRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm, marginTop: responsiveSpacing.xs },
  dealerPrice: { fontSize: responsiveFontSize.xl, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dealerLocked: { fontSize: responsiveFontSize.xs, fontWeight: '600', marginTop: 2 },

  // Insurance.
  insVehicleCard: {
    padding: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.xl,
    borderWidth: 1,
    gap: responsiveSpacing.sm,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  insName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  insStatus: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  plansRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  planBtn: {
    flexGrow: 1,
    minWidth: '30%',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: 2,
    minHeight: scale(56),
    justifyContent: 'center',
  },
  planType: { fontSize: responsiveFontSize.xs, fontWeight: '600', textTransform: 'capitalize' },
  planCoverage: { fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  planPrice: { fontSize: responsiveFontSize.xs },
  cancelBtn: {
    flexGrow: 1,
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTargets.minimum,
  },
});
