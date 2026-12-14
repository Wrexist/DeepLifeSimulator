import { uiPalette, getThemeColors, accent, withAlpha, actionColors, typography } from '@/lib/config/theme';
/**
 * PoliticalApp - Remake 5 · Campaign-HQ DNA pass.
 *
 * Same 3-tab loop + mechanics as before, re-skinned into a campaign
 * headquarters rather than a generic "eyebrow hero + rows" template:
 *
 *   - Office: an APPROVAL GAUGE RING masthead, a vertical OFFICE TIMELINE
 *     (held → current → next) with a drill-down to the full career ladder,
 *     a term stat cluster, and the run/campaign/party levers.
 *   - Policies: enacted policies as BILL VOTE CARDS with FOR/AGAINST split
 *     bars (derived from each policy's approvalImpact) that open a full
 *     effect-breakdown page. Enact / lobby delegated to existing actions.
 *   - Influence: PAC pool + LOBBYIST & ALLIANCE ROSTER rows with influence
 *     meters + the scandal list (the Remake 5 mechanics).
 *
 * All game mechanics are unchanged - this pass only re-presents existing
 * PoliticsState data more densely and adds local list→detail sub-views.
 * Weekly tick still lives in lib/politics/weeklyTick.ts.
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import {
  Briefcase,
  ClipboardList,
  TrendingUp,
  Vote,
  Handshake,
  Calendar,
  Trophy,
  Users,
  Check,
  Lock,
  ChevronRight,
  Scale,
  ThumbsUp,
  ThumbsDown,
  Landmark,
  Banknote,
  ShieldAlert,
  LogOut,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, touchTargets, getAppScreenBottomPadding } from '@/utils/scaling';

import { getGlassCard, getGlassButton, getGlassIconContainer, getPlatformShadows } from '@/utils/glassmorphismStyles';

import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import ScandalRow from '@/components/politics/ScandalRow';
import PACCard from '@/components/politics/PACCard';
import AmountInputModal from '@/components/banking/AmountInputModal';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import AppStage from '@/components/stage/AppStage';
import MilestoneSheet from '@/components/stage/MilestoneSheet';
import MomentSheet from '@/components/stage/MomentSheet';
import Button from '@/components/ui/Button';
import { officeStageArt, electionOutcome } from '@/components/politics/officeStage';
import { appStageHue } from '@/lib/config/appIdentity';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import ProgressBar from '@/components/ui/ProgressBar';
import CollapsibleSection from '@/components/ui/CollapsibleSection';

import {
  raisePACClean,
  raisePACDirty,
  spendPACOnCampaign,
  suppressPoliticalScandal,
  enactPolicy,
  runForOffice,
  campaign,
  joinParty,
  hireLobbyist,
  formAlliance,
  availableAppointments,
  takeAppointment,
  resignAppointment,
  embezzleCampaignFunds,
  retireFromPolitics,
} from '@/contexts/game/actions/PoliticalActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { updateStats } from '@/contexts/game/actions/StatsActions';
import { ensurePoliticsHasNewFields } from '@/lib/politics/operations';
import {
  ENDORSEMENT_THRESHOLD,
  POLITICAL_PARTIES,
  facesPrimaryChallenge,
  findParty,
  hasPartyMachine,
  isEndorsed,
  readPartySupport,
  switchParty,
} from '@/lib/politics/parties';
import { appointmentPriceSummary, findAppointment } from '@/lib/politics/appointments';
import {
  maxWeeklySkim,
  readEmbezzlement,
  skimmablePot,
  skimmedThisWeek,
} from '@/lib/politics/embezzlement';
import { calculatePension, retirementBlocker } from '@/lib/politics/retirement';
import { POLITICAL_CAREER, POLITICAL_CAREER_REQUIREMENTS } from '@/lib/careers/political';
import { paidWeeklySalaryForLevel } from '@/lib/careers/weeklySalary';
import { getPolicyById, calculatePolicyEffects } from '@/lib/politics/policies';
import type { Policy } from '@/lib/politics/policies';
import {
  getLobbyistById,
  getAvailableLobbyists,
  describeSpecialties,
  policyDiscountFraction,
} from '@/lib/politics/lobbyists';
import type { Lobbyist, PoliticalAlliance, PoliticsState } from '@/contexts/game/types';
import EnactPolicyModal from '@/components/politics/EnactPolicyModal';

import { formatMoney } from '@/utils/moneyFormatting';
import { gameAlert } from '@/utils/gameAlert';
import { EmptyCard as EmptyText } from '@/components/ui/EmptyState';

// One identity colour, from the shared palette: politics reads as INFO.
// Tints go through withAlpha rather than a private rgba() helper.
// The one global accent (S3 §1.1, Stage 7): Politics is a SYSTEM app, so its
// links, icons and quiet actions wear the accent's text tone, and its fills
// are `actionColors.primary`. It used to borrow the semantic `accent.info`
// blue as its identity, which also failed AA as text on a card (4.4:1). The
// politics hue itself lives only in the stage pool and the active segment.
const LINK = accent.brandText;

// Office rank (careerLevel) → the office you run for NEXT. careerLevel is the
// 1-based rank (0=Citizen … 6=President); index N is the next step up.
const NEXT_OFFICE_KEYS = [
  'council_member', 'mayor', 'state_representative', 'governor', 'senator', 'president',
] as const;
const OFFICE_TITLE: Record<string, string> = {
  council_member: 'Council Member',
  mayor: 'Mayor',
  state_representative: 'State Representative',
  governor: 'Governor',
  senator: 'Senator',
  president: 'President',
};
const CAMPAIGN_COST: Record<string, number> = {
  council_member: 5_000,
  mayor: 20_000,
  state_representative: 50_000,
  governor: 200_000,
  senator: 500_000,
  president: 2_000_000,
};
interface PoliticalAppProps {
  onBack: () => void;
}

type Tab = 'office' | 'career' | 'policies' | 'influence';

// Local list→detail routing. `null` = the tabbed home; anything else takes
// over the scroll body (presentational pages over existing data only).
type SubView =
  | { kind: 'ladder' }
  | { kind: 'policy'; id: string }
  | { kind: 'lobbyist'; id: string }
  | { kind: 'hireLobbyist' }
  | { kind: 'formAlliance' }
  | null;

// Alliance targets the formAlliance action supports (it accepts any
// characterId + name and grants a fixed +10 influence + a small approval bump).
// Defined locally like PARTIES - political blocs/figures the player can court.
const ALLIANCE_TARGETS: { id: string; name: string; role: string; description: string }[] = [
  { id: 'labor_union_coalition', name: 'Labor Union Coalition', role: 'Grassroots bloc', description: 'Organized labor turns out voters and volunteers for allied candidates.' },
  { id: 'business_roundtable', name: 'Business Roundtable', role: 'Corporate bloc', description: 'A coalition of major employers with deep campaign-finance reach.' },
  { id: 'progressive_caucus', name: 'Progressive Caucus', role: 'Legislative bloc', description: 'Reform-minded legislators who move social and environmental bills.' },
  { id: 'senator_blake', name: 'Senator Blake', role: 'Senate power broker', description: 'A senior senator whose endorsement carries weight across the aisle.' },
  { id: 'tech_donor_network', name: 'Tech Donor Network', role: 'Fundraising bloc', description: 'Silicon Valley donors who bankroll data-driven campaigns.' },
  { id: 'veterans_alliance', name: 'Veterans Alliance', role: 'Advocacy bloc', description: 'Veterans’ groups whose backing signals credibility on security.' },
  { id: 'faith_coalition', name: 'Faith Coalition', role: 'Community bloc', description: 'Congregational networks that mobilize values-driven voters.' },
  { id: 'farmers_federation', name: 'Farmers Federation', role: 'Rural bloc', description: 'Agricultural interests that anchor support across rural districts.' },
];

// Fixed alliance influence - mirrors the value formAlliance stamps on each ally.
const ALLIANCE_INFLUENCE = 10;

const TABS: { key: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'office', label: 'Office', icon: Briefcase },
  { key: 'career', label: 'Career', icon: Landmark },
  { key: 'policies', label: 'Policies', icon: ClipboardList },
  { key: 'influence', label: 'Influence', icon: TrendingUp },
];

const OFFICE_NAME: Record<number, string> = {
  0: 'Citizen',
  1: 'Council Member',
  2: 'Mayor',
  3: 'State Representative',
  4: 'Governor',
  5: 'Senator',
  6: 'President',
};

// Rung of the career ladder - one office, its status relative to the player,
// its weekly salary, and the cost + requirement key to run for it.
interface Rung {
  index: number;
  name: string;
  status: 'held' | 'current' | 'next' | 'locked';
  salaryWeekly: number;
  cost: number;
  key: string | null;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/**
 * The "current" rung's line. Rung 0 is Citizen: being on it means holding no
 * office, so it never reads "In office" (CEM-4).
 */
export function rungCurrentLabel(r: Pick<Rung, 'index' | 'salaryWeekly'>): string {
  if (r.index === 0) return 'Not in office';
  return r.salaryWeekly > 0 ? `In office · ${formatMoney(r.salaryWeekly)}/wk` : 'In office';
}

// Approval band label (mirrors components/politics/ApprovalGauge).
function bandLabel(a: number): string {
  if (a >= 75) return 'Beloved';
  if (a >= 55) return 'Popular';
  if (a >= 35) return 'Divisive';
  if (a >= 15) return 'Unpopular';
  return 'Reviled';
}

// Presentational FOR/AGAINST split derived from a policy's approvalImpact.
// approvalImpact is the policy's real approval effect; framing it as a public
// support split is honest re-presentation, not a new mechanic.
function forAgainst(approvalImpact: number): { forPct: number; againstPct: number } {
  const forPct = Math.round(clamp(50 + approvalImpact, 6, 94));
  return { forPct, againstPct: 100 - forPct };
}

// Flatten a policy's rich effects object into labeled rows for the detail page.
function describeEffects(policy: Policy): { label: string; value: string; tone: 'pos' | 'neg' | 'neutral' }[] {
  const out: { label: string; value: string; tone: 'pos' | 'neg' | 'neutral' }[] = [];
  const e = policy.effects;
  const sign = (n: number) => (n > 0 ? '+' : '');
  const push = (label: string, value: string, tone: 'pos' | 'neg' | 'neutral' = 'neutral') => out.push({ label, value, tone });

  // R4-X7: the rows below deliberately omit `INERT_POLICY_KEYS`
  // (lib/politics/policies.ts) - effects that are declared and priced but have
  // no system behind them. See that constant's note for the list and reasoning.
  //
  // effects.money is a ONE-TIME treasury delta applied at enactment
  // (PoliticalActions enactPolicy), never a weekly stream - label it honestly.
  if (e.money) push('One-time cash', `${sign(e.money)}${formatMoney(e.money)}`, e.money > 0 ? 'pos' : 'neg');
  if (e.happiness) push('Happiness', `${sign(e.happiness)}${e.happiness}`, e.happiness > 0 ? 'pos' : 'neg');
  if (e.health) push('Health', `${sign(e.health)}${e.health}`, e.health > 0 ? 'pos' : 'neg');
  if (e.reputation) push('Reputation', `${sign(e.reputation)}${e.reputation}`, e.reputation > 0 ? 'pos' : 'neg');
  // `inflationRate` now reaches `applyWeeklyInflation` (R4-X7). `priceIndex` is
  // NOT rendered: no policy in the catalogue carries it, and nothing consumes
  // it, so the row could only ever have been an empty promise.
  if (e.economy?.inflationRate) push('Inflation', `${sign(e.economy.inflationRate)}${(e.economy.inflationRate * 100).toFixed(1)}%`, e.economy.inflationRate > 0 ? 'neg' : 'pos');

  const s = e.stocks;
  if (s?.volatilityModifier) push('Stock volatility', `×${s.volatilityModifier}`, s.volatilityModifier < 1 ? 'pos' : 'neg');
  if (s?.dividendBonus) push('Dividend bonus', `+${(s.dividendBonus * 100).toFixed(1)}%`, 'pos');
  if (s?.companyBoost?.length) push('Boosts', s.companyBoost.join(', '), 'pos');

  const re = e.realEstate;
  // `rentModifier` is live (lib/economy/passiveIncome.ts). `priceModifier` and
  // `propertyTaxRate` are NOT rendered - see the note above `INERT_POLICY_KEYS`.
  if (re?.rentModifier) push('Rental income', `×${re.rentModifier}`, re.rentModifier >= 1 ? 'pos' : 'neg');

  const ed = e.education;
  if (ed?.weeksReduction) push('Education time', `−${ed.weeksReduction} wks`, 'pos');
  if (ed?.costReduction) push('Tuition', `−${ed.costReduction}%`, 'pos');
  if (ed?.scholarshipAmount) push('Scholarship', formatMoney(ed.scholarshipAmount), 'pos');

  const c = e.crypto;
  // `miningBonus` is live (lib/economy/passiveIncome.ts). `priceStability` and
  // `regulationLevel` are NOT rendered - see `INERT_POLICY_KEYS`.
  if (c?.miningBonus) push('Mining rate', `+${c.miningBonus}%`, 'pos');

  // The whole `technology` block is NOT rendered - see `INERT_POLICY_KEYS`.

  const h = e.healthcare;
  if (h?.healthBonus) push('Health / week', `+${h.healthBonus}`, 'pos');
  if (h?.medicalCostReduction) push('Medical costs', `−${h.medicalCostReduction}%`, 'pos');

  const tr = e.transportation;
  if (tr?.travelCostReduction) push('Travel costs', `−${tr.travelCostReduction}%`, 'pos');
  if (tr?.commuteTimeReduction) push('Commute time', `−${tr.commuteTimeReduction}%`, 'pos');

  return out;
}

function PoliticalAppInner({ onBack }: PoliticalAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  const politics = useMemo(
    () => ensurePoliticsHasNewFields(gameState.politics ?? ({} as PoliticsState)),
    [gameState.politics]
  );

  const [activeTab, setActiveTab] = useState<Tab>('office');
  const [subView, setSubView] = useState<SubView>(null);
  // Android back closes a detail page before it leaves the app (APP-2).
  useAppBack(subView != null, () => setSubView(null));
  const [showRaiseClean, setShowRaiseClean] = useState(false);
  const [showRaiseDirty, setShowRaiseDirty] = useState(false);
  const [showPACSpend, setShowPACSpend] = useState(false);
  const [suppressTargetId, setSuppressTargetId] = useState<string | null>(null);
  const [showEnactPolicy, setShowEnactPolicy] = useState(false);
  const [showCampaign, setShowCampaign] = useState(false);
  const [showEmbezzle, setShowEmbezzle] = useState(false);
  // Election night (S3 B8): the result of a run the player tapped here, shown
  // as a moment. `approvalBefore` is read at the tap so the sheet can count up
  // to the approval the win committed. Gate refusals keep their alert.
  const [electionNight, setElectionNight] = useState<
    { outcome: 'won' | 'lost'; officeTitle: string; message: string; approvalBefore: number } | null
  >(null);
  // IM3-14: standing down on a pension is the retirement moment (the ElderCard
  // pattern), not an alert. Read at the tap, before the retire clears the
  // seat, so the sheet names the office that was held. Kept after Done so the
  // sheet paints it through its exit.
  const [retiredMoment, setRetiredMoment] = useState<
    { pension: number; officeTitle: string; terms: number; art: ReturnType<typeof officeStageArt> } | null
  >(null);
  const [retiredOpen, setRetiredOpen] = useState(false);

  const cash = gameState.stats?.money ?? 0;
  const btcOwned = useMemo(
    () => (gameState.cryptos ?? []).find((c) => c.id === 'btc')?.owned ?? 0,
    [gameState.cryptos]
  );
  const btcPrice = useMemo(
    () => (gameState.cryptos ?? []).find((c) => c.id === 'btc')?.price ?? 0,
    [gameState.cryptos]
  );

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  const activeScandals = (politics.scandals ?? []).filter((s) => s.active);
  const pastScandals = (politics.scandals ?? []).filter((s) => !s.active);
  const lobbyists = politics.lobbyists ?? [];
  const alliances = politics.alliances ?? [];
  const lobbyistInfluence = lobbyists.reduce((t, l) => t + (l.active ? (l.influence ?? 0) : 0), 0);

  const careerLevel = politics.careerLevel ?? 0;
  const officeName = OFFICE_NAME[careerLevel] ?? `Office Lv ${careerLevel}`;
  const officeArt = useMemo(() => officeStageArt(careerLevel), [careerLevel]);
  // `POLITICAL_CAREER.levels[].salary` is ANNUAL - 800 for a Local Council
  // Member up to 100,000 for a President - while every figure on this screen is
  // labelled "/wk". Reading it raw put "In office · $100K/wk" in front of a
  // President the tick actually pays $1,923, and it did the same to every rung
  // of the ladder below, which is the screen a player uses to decide whether an
  // office is worth its campaign cost: a 52x salary against a real cost.
  //
  // Third screen to fall into this field. `weeklyCareerSalary` closed it for the
  // four loan/DTI gates (2026-07-31) and `paidWeeklyCareerSalary` closed it for
  // the home tab's Cash Flow panel; both went looking for callers of the bug
  // rather than readers of the field. `paidWeeklySalaryForLevel` owns the
  // conversion - and deliberately applies no boosts to political pay, because
  // office money is credited by `calcWeeklyPassiveIncome`, which applies none.
  //
  // The `>= 1` guards stay: `careerLevel` is the 1-based office RANK (0 =
  // Citizen), and the helper CLAMPS an out-of-range index rather than returning
  // 0, so rank 0 would otherwise read as a council member's pay.
  const salaryWeekly = careerLevel >= 1
    ? paidWeeklySalaryForLevel(gameState, POLITICAL_CAREER, careerLevel - 1)
    : 0;
  const weeksToElection = politics.nextElectionWeek != null
    ? Math.max(0, politics.nextElectionWeek - gameState.weeksLived)
    : null;
  // Next office up: careerLevel is the 1-based rank, indexing directly into the
  // "run for" list (0 → council, 5 → president). At rank 6 there's nothing higher.
  const nextOfficeKey: string | null = careerLevel < NEXT_OFFICE_KEYS.length
    ? NEXT_OFFICE_KEYS[careerLevel]
    : null;

  // Full 7-rung career ladder (Citizen → President), each rung tagged with its
  // status, weekly salary and campaign cost. Powers both the compact Office
  // timeline and the full ladder detail page.
  const ladder = useMemo<Rung[]>(() => {
    return [0, 1, 2, 3, 4, 5, 6].map((index): Rung => {
      const key = index >= 1 ? NEXT_OFFICE_KEYS[index - 1] : null;
      const status: Rung['status'] =
        index < careerLevel ? 'held'
        : index === careerLevel ? 'current'
        : index === careerLevel + 1 ? 'next'
        : 'locked';
      return {
        index,
        name: OFFICE_NAME[index] ?? `Office Lv ${index}`,
        status,
        salaryWeekly: index >= 1 ? paidWeeklySalaryForLevel(gameState, POLITICAL_CAREER, index - 1) : 0,
        cost: key ? (CAMPAIGN_COST[key] ?? 0) : 0,
        key,
      };
    });
  }, [careerLevel, gameState]);

  // Compact 3-rung window around the current office (held → current → next).
  const compactRungs = useMemo(() => {
    const lo = Math.max(0, careerLevel - 1);
    const hi = Math.min(6, careerLevel + 1);
    return ladder.filter((r) => r.index >= lo && r.index <= hi);
  }, [ladder, careerLevel]);

  const handleRunForOffice = useCallback(() => {
    if (!nextOfficeKey) return;
    const approvalBefore = Math.round(gameState.politics?.approvalRating ?? 50);
    const result = runForOffice(gameState, setGameState, nextOfficeKey as Parameters<typeof runForOffice>[2], { updateMoney });
    const outcome = electionOutcome(result);
    if (outcome === 'refused') {
      gameAlert('Cannot run yet', result.message);
      return;
    }
    setElectionNight({ outcome, officeTitle: OFFICE_TITLE[nextOfficeKey] ?? 'office', message: result.message, approvalBefore });
    if (result.success) queueSave();
  }, [gameState, setGameState, nextOfficeKey, queueSave]);

  const commitJoinParty = useCallback((party: 'democratic' | 'republican' | 'independent') => {
    const result = joinParty(gameState, setGameState, party);
    // Crossing the floor costs approval and standing, so the outcome is
    // reported either way rather than silently applied.
    gameAlert(result.success ? 'Party membership' : 'Could not join', result.message);
    if (result.success) queueSave();
  }, [gameState, setGameState, queueSave]);

  // A first join is free; a SWITCH is irreversible and costs more each time,
  // so it asks first with the exact price (APP-11), read from the same
  // `switchParty` the action applies.
  const handleJoinParty = useCallback((party: 'democratic' | 'republican' | 'independent') => {
    const politics = gameState.politics;
    if (!politics?.party) {
      commitJoinParty(party);
      return;
    }
    const preview = switchParty({
      currentParty: politics.party,
      currentSupport: politics.partySupport,
      switches: politics.partySwitches,
      target: party,
    });
    const name = findParty(party)?.name ?? party;
    const standing = hasPartyMachine(party) ? ` Party standing starts at ${preview.support}.` : '';
    gameAlert(
      `Cross the floor to ${name}?`,
      `Approval ${preview.approvalDelta}.${standing} Every switch costs more than the last.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Switch', style: 'destructive', onPress: () => commitJoinParty(party) },
      ],
    );
  }, [gameState.politics, commitJoinParty]);

  const handleTakeAppointment = useCallback((appointmentId: string) => {
    const result = takeAppointment(gameState, setGameState, appointmentId);
    gameAlert(result.success ? 'Appointment' : 'Not offered', result.message);
    if (result.success) queueSave();
  }, [gameState, setGameState, queueSave]);

  const handleResignAppointment = useCallback(() => {
    const result = resignAppointment(gameState, setGameState);
    if (result.success) queueSave();
    else gameAlert('Appointment', result.message);
  }, [gameState, setGameState, queueSave]);

  /**
   * Retiring is irreversible - the seat is gone and only a new election gets it
   * back - so it asks first, with the pension named in the prompt.
   */
  const handleRetire = useCallback(() => {
    const politicalCareer = (gameState.careers ?? []).find((c) => c.id === 'political');
    const weeksInOffice = typeof politicalCareer?.startedWeeksLived === 'number'
      ? Math.max(0, (gameState.weeksLived ?? 0) - politicalCareer.startedWeeksLived)
      : (politicalCareer?.progress ?? 0);
    const blocker = retirementBlocker({
      careerLevel: gameState.politics?.careerLevel,
      termsServed: gameState.politics?.electionsWon,
      weeksInOffice,
    });
    if (blocker) {
      gameAlert('Cannot retire yet', blocker);
      return;
    }
    const pension = calculatePension({
      officeLevel: gameState.politics?.careerLevel,
      termsServed: gameState.politics?.electionsWon,
      approvalRating: gameState.politics?.approvalRating,
    });
    gameAlert(
      'Stand down?',
      `You will leave office for good and draw ${formatMoney(pension)}/wk for life. `
      + 'Getting the seat back means winning another election.',
      [
        { text: 'Stay in office', style: 'cancel' },
        {
          text: 'Retire',
          style: 'destructive',
          onPress: () => {
            const level = gameState.politics?.careerLevel ?? 0;
            const result = retireFromPolitics(gameState, setGameState);
            if (!result.success) {
              gameAlert('Could not retire', result.message);
              return;
            }
            // The sheet's `levelUp` cue at its land is the one beat.
            setRetiredMoment({
              pension,
              // The title the retirement record keeps (`buildRetirement`).
              officeTitle: POLITICAL_CAREER.levels[level - 1]?.name ?? OFFICE_NAME[level] ?? 'Public Servant',
              terms: gameState.politics?.electionsWon ?? 0,
              art: officeStageArt(level),
            });
            setRetiredOpen(true);
            queueSave();
          },
        },
      ],
    );
  }, [gameState, setGameState, queueSave]);

  const handleEnactPolicy = useCallback((policyId: string) => {
    const result = enactPolicy(gameState, setGameState, policyId, { updateMoney, updateStats });
    gameAlert(result.success ? 'Policy enacted' : 'Could not enact', result.message);
    if (result.success) {
      setShowEnactPolicy(false);
      queueSave();
    }
  }, [gameState, setGameState, queueSave]);

  // Hire a lobbyist from the 15-strong catalog - the action charges the retainer
  // and raises policy influence by the lobbyist's rating (atomic, in one updater).
  const handleHireLobbyist = useCallback((lobbyistId: string) => {
    const result = hireLobbyist(gameState, setGameState, lobbyistId, { updateMoney });
    gameAlert(result.success ? 'Lobbyist hired' : 'Cannot hire', result.message);
    if (result.success) {
      queueSave();
      setSubView(null);
    }
  }, [gameState, setGameState, queueSave]);

  // Form a political alliance - grants a fixed +10 influence ally + a small
  // approval bump (formAlliance). Targets come from the local ALLIANCE_TARGETS bloc.
  const handleFormAlliance = useCallback((characterId: string, characterName: string) => {
    const result = formAlliance(gameState, setGameState, characterId, characterName);
    gameAlert(result.success ? 'Alliance formed' : 'Cannot form alliance', result.message);
    if (result.success) {
      queueSave();
      setSubView(null);
    }
  }, [gameState, setGameState, queueSave]);

  // --- Office tab --------------------------------------------------------
  const renderOffice = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      <EconomyEventBanner context="generic" />

      {/* The office stage (S3 §1.2 / B8): where you work - the briefcase
          while you campaign, the desk with its lamp on once you hold a seat
          (`officeStageArt`). Approval and its band word are the caption ABOVE
          the art; the masthead line (office, party, pay, wins) sits under the
          stage, never over the art. */}
      <AppStage
        testID="political-stage"
        hue={appStageHue('political')}
        source={officeArt.source}
        masks={officeArt.masks}
        accessibilityLabel={officeArt.accessibilityLabel}
        number={
          careerLevel === 0
            ? // CEM-4: a private citizen holds no office, so there is no
              // approval rating to show; the default 50 read "Divisive 50%".
              { value: 0, label: 'Approval', format: () => 'No rating yet', testID: 'political-stage-approval' }
            : {
                value: Math.round(politics.approvalRating ?? 50),
                label: `Approval · ${bandLabel(politics.approvalRating ?? 50)}`,
                format: (n) => `${n}%`,
                testID: 'political-stage-approval',
              }
        }
        style={styles.stage}
      />
      <Text style={[styles.stageLine, { color: theme.textSecondary }]}>
        {[
          officeName,
          politics.party ? politics.party.charAt(0).toUpperCase() + politics.party.slice(1) : null,
          salaryWeekly > 0 ? `${formatMoney(salaryWeekly)}/wk` : null,
          `${politics.electionsWon ?? 0} won`,
        ].filter(Boolean).join(' · ')}
      </Text>

      {weeksToElection != null && (
        <View style={[getGlassCard(darkMode, 6), styles.electionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[getGlassIconContainer(darkMode, 30), styles.inlineBubble, { backgroundColor: withAlpha(accent.warning, 0.15), borderColor: withAlpha(accent.warning, 0.3) }]}>
            <Calendar size={scale(15)} color={accent.warning} />
          </View>
          <Text style={[styles.electionText, { color: theme.text }]}>
            Next election in {weeksToElection} {weeksToElection === 1 ? 'week' : 'weeks'}
          </Text>
        </View>
      )}

      {/* Signature office timeline: held → current → next, with a drill-down. */}
      <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.cardHeadRow}>
          <Landmark size={scale(15)} color={LINK} />
          <Text style={[styles.cardHeadText, { color: theme.text }]}>Career ladder</Text>
        </View>
        <OfficeTimeline rungs={compactRungs} theme={theme} renderContent={(r) => (
          <View>
            <Text style={[styles.rungName, { color: theme.text }]} numberOfLines={1}>
              {r.name}
            </Text>
            <Text style={[styles.rungMeta, { color: theme.textMuted }]} numberOfLines={1}>
              {r.status === 'held' && 'Previously held'}
              {r.status === 'current' && rungCurrentLabel(r)}
              {r.status === 'next' && (r.cost > 0 ? `Next office · ${formatMoney(r.cost)} to run` : 'Next office')}
              {r.status === 'locked' && 'Requires higher office first'}
            </Text>
          </View>
        )} />
        <Pressable
          onPress={() => setSubView({ kind: 'ladder' })}
          style={({ pressed }) => [getGlassButton(darkMode), styles.linkBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="View the full career ladder"
        >
          <Landmark size={scale(14)} color={LINK} />
          <Text style={[styles.linkBtnText, { color: LINK }]}>View full career ladder</Text>
          <ChevronRight size={scale(15)} color={LINK} />
        </Pressable>
      </View>

      <StatStrip
        items={[
          { label: 'Lobbyists', value: lobbyists.length },
          { label: 'Alliances', value: alliances.length },
          { label: 'Influence', value: Math.round(politics.policyInfluence ?? 0) },
          { label: 'Policies', value: (politics.policiesEnacted ?? []).length },
        ]}
      />

      {/* Primary action: run for the next office up (or the first office as a
          citizen). runForOffice enforces age / reputation / education / cash and
          rolls the election; its message explains any gate. */}
      {nextOfficeKey ? (
        // S3 B8: the area's last gradient CTA is the shared flat `Button`
        // primary, the ONE primary on this tab. Its press cue is silenced:
        // election night carries the outcome's own cue (levelUp / failure).
        <Button
          label={`Run for ${OFFICE_TITLE[nextOfficeKey]} · ${formatMoney(CAMPAIGN_COST[nextOfficeKey])}`}
          onPress={handleRunForOffice}
          emphasis="primary"
          size="lg"
          fullWidth
          cue={null}
          icon={<Vote size={scale(16)} color={uiPalette.white} />}
          accessibilityLabel={`Run for ${OFFICE_TITLE[nextOfficeKey]}`}
          testID="politics-run"
        />
      ) : (
        <View style={[getGlassCard(darkMode, 6), styles.electionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[getGlassIconContainer(darkMode, 30), styles.inlineBubble, { backgroundColor: withAlpha(accent.warning, 0.15), borderColor: withAlpha(accent.warning, 0.3) }]}>
            <Trophy size={scale(15)} color={accent.warning} />
          </View>
          <Text style={[styles.electionText, { color: theme.text }]}>You hold the highest office in the land.</Text>
        </View>
      )}

      {/* Everything that is not "the seat you hold right now" is one loud CTA
          less: a named group of quiet rows under the primary action. */}
      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="More" />
        <View style={styles.chipRow}>
          <Chip
            label="Fund a campaign push"
            size="md"
            icon={<TrendingUp size={scale(13)} color={LINK} />}
            tint={LINK}
            onPress={() => setShowCampaign(true)}
            accessibilityLabel="Fund a campaign push to raise approval"
          />
          <Chip
            label={politics.party ? `${findParty(politics.party)?.name ?? politics.party} Party` : 'Join a party'}
            size="md"
            icon={<Landmark size={scale(13)} color={LINK} />}
            tint={LINK}
            onPress={() => setActiveTab('career')}
            accessibilityLabel="Open your political career: party, appointments and retirement"
          />
        </View>
      </View>
    </View>
  );

  // --- Career tab --------------------------------------------------------
  //
  // Everything a political life is made of that is not the seat itself: the
  // party machine that backs you, the appointed posts that pay when you are out
  // of office, the war chest (and the temptation it represents), and the exit.
  const renderCareer = () => {
    const party = politics.party;
    const partyDef = findParty(party);
    const support = readPartySupport(party, politics.partySupport);
    const endorsed = isEndorsed(party, politics.partySupport);
    const challenged = facesPrimaryChallenge(party, politics.partySupport);

    const appointment = findAppointment(politics.appointment?.id);
    const offers = availableAppointments(gameState);

    const embezzlement = readEmbezzlement(politics.embezzlement);
    const pot = skimmablePot({ campaignFunds: politics.campaignFunds, pacCleanUSD: politics.pac?.cleanUSD });
    const skimAllowance = maxWeeklySkim(pot);
    const skimmedAlready = skimmedThisWeek(embezzlement, gameState.weeksLived);
    const divertLine = skimmedAlready
      ? 'Already moved money this week'
      : skimAllowance > 0
        ? `Divert funds (up to ${formatMoney(skimAllowance)} this week)`
        : 'Not enough in the chest to be worth the risk';

    const politicalCareer = (gameState.careers ?? []).find((c) => c.id === 'political');
    const weeksInOffice = typeof politicalCareer?.startedWeeksLived === 'number'
      ? Math.max(0, (gameState.weeksLived ?? 0) - politicalCareer.startedWeeksLived)
      : (politicalCareer?.progress ?? 0);
    const retireBlocker = retirementBlocker({
      careerLevel,
      termsServed: politics.electionsWon,
      weeksInOffice,
    });
    const retired = politics.retirement;

    // One section carries a decision the player can act on today; that one
    // opens, the rest stay folded with a one-line summary. Priority is the
    // order a political life actually forces the choice.
    const liveSection: 'party' | 'appointments' | 'warchest' | 'retirement' =
      !party ? 'party'
      : challenged ? 'party'
      : !appointment && offers.some((o) => !o.blocker) ? 'appointments'
      : skimAllowance > 0 && !skimmedAlready ? 'warchest'
      : !retired && !retireBlocker ? 'retirement'
      : 'party';

    return (
      <View style={{ gap: responsiveSpacing.md }}>
        {/* ── Party ──────────────────────────────────────────────────── */}
        <CollapsibleSection
          id="politics-party"
          title={party ? 'Your party' : 'Choose a party'}
          tint={LINK}
          defaultCollapsed={liveSection !== 'party'}
          summary={party ? `${partyDef?.name ?? party} · standing ${support}/100` : 'No party backing you'}
        >
          <View style={{ gap: responsiveSpacing.sm }}>
            {party ? (
              <View style={[getGlassCard(darkMode, 6), styles.lifeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.lifeCardTitle, { color: theme.text }]}>{partyDef?.name ?? party} Party</Text>
                {hasPartyMachine(party) ? (
                  <>
                    <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>
                      Standing {support}/100 · {endorsed
                        ? 'endorsed - the machine is behind you'
                        : challenged
                          ? 'the party is shopping for another candidate'
                          : `${ENDORSEMENT_THRESHOLD - support} more for an endorsement`}
                    </Text>
                    <ProgressBar
                      value={support / 100}
                      color={endorsed ? accent.success : challenged ? accent.danger : LINK}
                      height={scale(6)}
                      label="Party standing"
                    />
                    <Text style={[styles.helperText, { color: theme.textMuted }]}>
                      An endorsement moves election odds and pays into your war chest every week. Enacting
                      the platform raises standing; scandals cost it.
                    </Text>
                  </>
                ) : (
                  <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>
                    No platform to answer to, and nobody to call when you need money.
                  </Text>
                )}
              </View>
            ) : null}

            <View style={styles.partyRow}>
              {POLITICAL_PARTIES.map((p) => {
                const isCurrent = party === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => handleJoinParty(p.id)}
                    disabled={isCurrent}
                    style={({ pressed }) => [getGlassButton(darkMode), styles.partyBtn, isCurrent && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: isCurrent, selected: isCurrent }}
                    accessibilityLabel={isCurrent ? `Already in the ${p.name} Party` : `Join the ${p.name} Party`}
                  >
                    <Text style={[styles.partyBtnText, { color: theme.text }]}>{p.name}</Text>
                  </Pressable>
                );
              })}
            </View>
            {party ? (
              <Text style={[styles.helperText, { color: theme.textMuted }]}>
                Crossing the floor costs public approval - more every time - and drops you to the bottom of
                the new party&apos;s pecking order.
              </Text>
            ) : null}
          </View>
        </CollapsibleSection>

        {/* ── Appointments ───────────────────────────────────────────── */}
        <CollapsibleSection
          id="politics-appointments"
          title="Appointed positions"
          tint={LINK}
          defaultCollapsed={liveSection !== 'appointments'}
          summary={
            appointment
              ? `${appointment.title} · ${formatMoney(appointment.weeklySalary)}/wk`
              : `${offers.filter((o) => !o.blocker).length} open to you`
          }
        >
          <View style={{ gap: responsiveSpacing.sm }}>
            {appointment ? (
              <View style={[getGlassCard(darkMode, 6), styles.lifeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.lifeCardTitle, { color: theme.text }]}>{appointment.title}</Text>
                <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>
                  {formatMoney(appointment.weeklySalary)}/wk · serving since {formatLifeWeek(politics.appointment?.startedWeek, gameState.lifeStartWeek).toLowerCase()}
                </Text>
                <Pressable
                  onPress={handleResignAppointment}
                  style={({ pressed }) => [getGlassButton(darkMode), styles.secondaryCta, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Step down as ${appointment.title}`}
                >
                  <LogOut size={scale(15)} color={theme.textSecondary} />
                  <Text style={[styles.secondaryCtaText, { color: theme.textSecondary }]}>Step down</Text>
                </Pressable>
              </View>
            ) : null}

            {offers.map((offer) => {
              const held = politics.appointment?.id === offer.id;
              if (held) return null;
              // The price beside the pay - the private posts pay well BECAUSE
              // they cost reputation, which the card never used to say.
              const price = appointmentPriceSummary(findAppointment(offer.id), {
                partyMachine: hasPartyMachine(party),
              });
              return (
                <Pressable
                  key={offer.id}
                  onPress={() => handleTakeAppointment(offer.id)}
                  disabled={!!offer.blocker}
                  style={({ pressed }) => [getGlassCard(darkMode, 6),
                    styles.lifeCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    !!offer.blocker && { opacity: 0.55 }, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !!offer.blocker }}
                  accessibilityLabel={
                    offer.blocker
                      ? `${offer.title}, unavailable: ${offer.blocker}`
                      : `Accept the position of ${offer.title}, ${formatMoney(offer.weeklySalary)} per week${price ? `. ${price}` : ''}`
                  }
                >
                  <View style={styles.lifeCardHeader}>
                    <Text style={[styles.lifeCardTitle, { color: theme.text }]}>{offer.title}</Text>
                    <Text style={[styles.lifeCardPay, { color: theme.text }]}>{formatMoney(offer.weeklySalary)}/wk</Text>
                  </View>
                  <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>{offer.blurb}</Text>
                  {price ? (
                    <Text style={[styles.helperText, { color: theme.textMuted }]}>{price}</Text>
                  ) : null}
                  {offer.blocker ? (
                    <Text style={[styles.helperText, { color: accent.warning }]}>{offer.blocker}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </CollapsibleSection>

        {/* ── The war chest ──────────────────────────────────────────── */}
        <CollapsibleSection
          id="politics-warchest"
          title="The war chest"
          tint={LINK}
          defaultCollapsed={liveSection !== 'warchest'}
          summary={`${formatMoney(pot)} · exposure ${embezzlement.heat}%`}
        >
          <View style={[getGlassCard(darkMode, 6), styles.lifeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.lifeCardHeader}>
              <Text style={[styles.lifeCardTitle, { color: theme.text }]}>{formatMoney(pot)}</Text>
              <Text style={[styles.lifeCardPay, { color: embezzlement.heat > 50 ? accent.danger : theme.textSecondary }]}>
                Exposure {embezzlement.heat}%
              </Text>
            </View>
            <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>
              Campaign funds plus clean PAC money. Nobody audits it every week.
            </Text>
            {embezzlement.totalUSD > 0 ? (
              <Text style={[styles.helperText, { color: theme.textMuted }]}>
                {formatMoney(embezzlement.totalUSD)} diverted so far. Exposure feeds the scandal that ends careers -
                it only cools in a week you keep your hands out.
              </Text>
            ) : null}
            <Pressable
              onPress={() => setShowEmbezzle(true)}
              disabled={skimAllowance <= 0 || skimmedAlready}
              style={({ pressed }) => [getGlassButton(darkMode),
                styles.secondaryCta,
                (skimAllowance <= 0 || skimmedAlready) && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: skimAllowance <= 0 || skimmedAlready }}
              // A11Y-7: the label carries what the face shows (the cap, or why it is off).
              accessibilityLabel={`Divert campaign funds into your personal accounts. ${divertLine}`}
            >
              <Banknote size={scale(15)} color={accent.warning} />
              <Text style={[styles.secondaryCtaText, { color: accent.warning }]}>{divertLine}</Text>
            </Pressable>
          </View>
        </CollapsibleSection>

        {/* ── The exit ───────────────────────────────────────────────── */}
        <CollapsibleSection
          id="politics-retirement"
          title="Retirement"
          tint={LINK}
          defaultCollapsed={liveSection !== 'retirement'}
          summary={
            retired
              ? `Retired as ${retired.title}`
              : (retireBlocker ?? 'Eligible to stand down')
          }
        >
          <View style={{ gap: responsiveSpacing.sm }}>
            {retired ? (
              <View style={[getGlassCard(darkMode, 6), styles.lifeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.lifeCardTitle, { color: theme.text }]}>Retired as {retired.title}</Text>
                <Text style={[styles.lifeCardMeta, { color: theme.textSecondary }]}>
                  {retired.termsServed} election win{retired.termsServed === 1 ? '' : 's'} ·
                  {' '}{formatMoney(retired.weeklyPension)}/wk pension for life
                </Text>
              </View>
            ) : null}
            <Pressable
              onPress={handleRetire}
              disabled={!!retireBlocker}
              style={({ pressed }) => [getGlassButton(darkMode), styles.secondaryCta, !!retireBlocker && { opacity: 0.45 }, pressed && { opacity: 0.85 }]}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!retireBlocker }}
              accessibilityLabel="Stand down from office with a pension"
            >
              <ShieldAlert size={scale(15)} color={theme.textSecondary} />
              <Text style={[styles.secondaryCtaText, { color: theme.textSecondary }]}>
                {retireBlocker ?? 'Stand down with a pension'}
              </Text>
            </Pressable>
            <Text style={[styles.helperText, { color: theme.textMuted }]}>
              Retiring keeps your title and pays a pension scaled by the office you held, the elections you
              won and how the public saw you on the way out. You can still take appointments afterwards.
            </Text>
          </View>
        </CollapsibleSection>
      </View>
    );
  };

  // --- Policies tab ------------------------------------------------------
  const renderPolicies = () => {
    const enacted = politics.policiesEnacted ?? [];
    const agg = calculatePolicyEffects(enacted);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* The legislative stage: bills passed as the number, the summed
            effects as one muted line (signed, never coloured). */}
        <AppStage
          testID="political-stage"
          hue={appStageHue('political')}
          number={{ value: enacted.length, label: 'Bills passed', format: (n) => `${n}` }}
          style={styles.stage}
        >
          <Text style={[styles.stageLine, { color: theme.textSecondary }]}>
            {`${agg.money > 0 ? '+' : ''}${formatMoney(agg.money)} one-time cash · ${agg.reputation > 0 ? '+' : ''}${agg.reputation} reputation · ${agg.happiness > 0 ? '+' : ''}${agg.happiness} happiness`}
          </Text>
        </AppStage>

        {/* Primary action: enact a new policy (gate explained at level 0). */}
        <Pressable
          onPress={() => setShowEnactPolicy(true)}
          disabled={careerLevel === 0}
          style={({ pressed }) => [styles.ctaShadow, careerLevel !== 0 && getPlatformShadows(5, 0.3, 2, 8), pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: careerLevel === 0 }}
          accessibilityLabel={careerLevel === 0 ? 'Win an election to enact policies' : 'Enact a policy'}
        >
          <View style={[styles.ctaFill, { backgroundColor: careerLevel === 0 ? theme.surfaceElevated : actionColors.primary }]}>
            {careerLevel !== 0 && <ClipboardList size={scale(16)} color="white" />}
            <Text style={[styles.enactCtaText, careerLevel === 0 && { color: theme.textMuted }]}>
              {careerLevel === 0 ? 'Win an election to enact policies' : 'Enact a policy'}
            </Text>
          </View>
        </Pressable>

        <SectionTitle title="Bills on the books" />
        {enacted.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            No policies enacted yet. Win an office, then push your first bill.
          </EmptyText>
        ) : (
          enacted.map((pid: string) => (
            <VoteCard
              key={pid}
              policyId={pid}
              theme={theme}
              darkMode={darkMode}
              onPress={() => setSubView({ kind: 'policy', id: pid })}
            />
          ))
        )}
        <Text style={[styles.helperText, { color: theme.textMuted }]}>
          Each contentious policy you enact slightly raises your scandal risk. See the Influence tab for suppression options.
        </Text>
      </View>
    );
  };

  // --- Influence tab -----------------------------------------------------
  const renderInfluence = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      <PACCard
        pac={politics.pac ?? { cleanUSD: 0, dirtyUSD: 0, lifetimeDirtyUSD: 0 }}
        darkMode={darkMode}
        onRaiseClean={() => setShowRaiseClean(true)}
        onRaiseDirty={btcOwned > 0 ? () => setShowRaiseDirty(true) : undefined}
        onSpend={() => setShowPACSpend(true)}
      />

      <View style={{ gap: responsiveSpacing.sm }}>
        <View style={styles.rosterHeadRow}>
          <SectionTitle title="Lobbyist roster" />
          {lobbyists.length > 0 && (
            <Chip label={`+${lobbyistInfluence} influence`} />
          )}
        </View>
        {lobbyists.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>No lobbyists on retainer.</EmptyText>
        ) : (
          lobbyists.map((l) => (
            <LobbyistRow
              key={l.id}
              lobbyist={l}
              theme={theme}
              darkMode={darkMode}
              onPress={() => setSubView({ kind: 'lobbyist', id: l.id })}
            />
          ))
        )}
        <Pressable
          onPress={() => setSubView({ kind: 'hireLobbyist' })}
          style={({ pressed }) => [getGlassButton(darkMode), styles.secondaryCta, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Hire a lobbyist from the catalog"
        >
          <Handshake size={scale(15)} color={LINK} />
          <Text style={[styles.secondaryCtaText, { color: LINK }]}>Hire a lobbyist</Text>
        </Pressable>
      </View>

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="Alliances" />
        {alliances.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>No political alliances formed.</EmptyText>
        ) : (
          alliances.map((a) => <AllyRow key={a.id} ally={a} theme={theme} darkMode={darkMode} lifeStartWeek={gameState.lifeStartWeek} />)
        )}
        <Pressable
          onPress={() => setSubView({ kind: 'formAlliance' })}
          style={({ pressed }) => [getGlassButton(darkMode), styles.secondaryCta, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel="Form a political alliance"
        >
          <Users size={scale(15)} color={LINK} />
          <Text style={[styles.secondaryCtaText, { color: LINK }]}>Form an alliance</Text>
        </Pressable>
      </View>

      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="Active scandals" />
        {activeScandals.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>No active scandals. Keep it clean.</EmptyText>
        ) : (
          activeScandals.map((s) => (
            <ScandalRow
              key={s.id}
              scandal={s}
              darkMode={darkMode}
              onSuppress={() => setSuppressTargetId(s.id)}
            />
          ))
        )}
      </View>

      {pastScandals.length > 0 && (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Past scandals" />
          {pastScandals.slice(0, 5).map((s) => (
            <ScandalRow key={s.id} scandal={s} darkMode={darkMode} />
          ))}
        </View>
      )}
    </View>
  );

  // --- Detail sub-views (presentational pages over existing data) --------
  const renderLadderDetail = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.cardHeadRow}>
          <Landmark size={scale(15)} color={LINK} />
          <Text style={[styles.cardHeadText, { color: theme.text }]}>The full ladder</Text>
        </View>
        <Text style={[styles.cardSubText, { color: theme.textMuted }]}>
          From local council to the White House. Each office lists its weekly salary and what it takes to run.
        </Text>
        <OfficeTimeline rungs={ladder} theme={theme} renderContent={(r) => {
          const reqs = r.key ? POLITICAL_CAREER_REQUIREMENTS[r.key] : undefined;
          return (
            <View style={{ gap: responsiveSpacing.xs }}>
              <View style={styles.ladderTitleRow}>
                <Text style={[styles.rungName, { color: theme.text }]} numberOfLines={1}>
                  {r.name}
                </Text>
                <Chip
                  label={r.status === 'held' ? 'Held' : r.status === 'current' ? (r.index === 0 ? 'Not in office' : 'In office') : r.status === 'next' ? 'Next' : 'Locked'}
                  tint={r.status === 'current' ? LINK : r.status === 'held' ? accent.success : undefined}
                />
              </View>
              <View style={styles.reqChipRow}>
                {r.salaryWeekly > 0 && <Chip label={`${formatMoney(r.salaryWeekly)}/wk`} />}
                {r.cost > 0 && <Chip label={`${formatMoney(r.cost)} to run`} />}
                {reqs?.minAge != null && <Chip label={`Age ${reqs.minAge}+`} />}
                {reqs?.minReputation != null && <Chip label={`Rep ${reqs.minReputation}+`} />}
                {reqs?.education?.length ? <Chip label={reqs.education.map((e) => e.replace(/_/g, ' ')).join(', ')} /> : null}
                {reqs?.minWeeksInPrevious != null && <Chip label={`${Math.round(reqs.minWeeksInPrevious / 52)}yr in prev`} />}
                {reqs?.specialEvent && <Chip label="Special election" />}
              </View>
              {r.status === 'next' && r.key && (
                <Button
                  label={`Run for ${OFFICE_TITLE[r.key]}`}
                  onPress={handleRunForOffice}
                  emphasis="primary"
                  fullWidth
                  cue={null}
                  icon={<Vote size={scale(15)} color={uiPalette.white} />}
                  accessibilityLabel={`Run for ${OFFICE_TITLE[r.key]}`}
                  style={styles.ladderRunBtn}
                />
              )}
            </View>
          );
        }} />
      </View>
    </View>
  );

  const renderPolicyDetail = (id: string) => {
    const policy = getPolicyById(id);
    if (!policy) {
      return (
        <EmptyText theme={theme} darkMode={darkMode}>Details unavailable for this policy.</EmptyText>
      );
    }
    const { forPct, againstPct } = forAgainst(policy.approvalImpact);
    const effects = describeEffects(policy);

    // The price the player will actually be charged, from the SAME helper
    // `enactPolicy` prices with - quoting the sticker cost here while charging a
    // discounted one is how a targeted discount stays invisible, which is the
    // defect this whole change is undoing. Now that a matching lobbyist is worth
    // a further 15%, the roster the player hired has to be legible on the screen
    // where they choose a bill.
    const discount = policyDiscountFraction(
      politics.policyInfluence,
      lobbyists.map((l) => l?.id).filter((lid): lid is string => typeof lid === 'string'),
      policy.type,
    );
    const sticker = policy.implementationCost || 0;
    const payable = Math.max(0, Math.round(sticker * (1 - discount)));
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* Bill header */}
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHeadRow}>
            <View style={[getGlassIconContainer(darkMode, 40), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
              <Scale size={scale(18)} color={LINK} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.detailTitle, { color: theme.text }]}>{policy.name}</Text>
              <View style={[styles.typeTag, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={[styles.typeTagText, { color: theme.textSecondary }]}>{policy.type}</Text>
              </View>
            </View>
          </View>
          <Text style={[styles.detailDesc, { color: theme.textSecondary }]}>{policy.description}</Text>
        </View>

        {/* FOR / AGAINST public support split */}
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardHeadText, { color: theme.text }]}>Projected public support</Text>
          <View style={styles.voteLabelRow}>
            <View style={styles.voteSide}>
              <ThumbsUp size={scale(14)} color={accent.success} />
              <Text style={[styles.voteBig, { color: accent.success }]}>{forPct}%</Text>
              <Text style={[styles.voteSideLabel, { color: theme.textMuted }]}>For</Text>
            </View>
            <View style={[styles.voteSide, { alignItems: 'flex-end' }]}>
              <Text style={[styles.voteSideLabel, { color: theme.textMuted }]}>Against</Text>
              <Text style={[styles.voteBig, { color: accent.dangerText }]}>{againstPct}%</Text>
              <ThumbsDown size={scale(14)} color={accent.danger} />
            </View>
          </View>
          <View style={[styles.splitTrack, { backgroundColor: theme.border }]}>
            <View style={{ flex: forPct, backgroundColor: accent.success }} />
            <View style={{ flex: againstPct, backgroundColor: accent.danger }} />
          </View>
          <Text style={[styles.cardSubText, { color: theme.textMuted }]}>
            Approval impact {policy.approvalImpact > 0 ? '+' : ''}{policy.approvalImpact} · {policy.duration ? `${policy.duration} wks` : 'Permanent'} · Cost {formatMoney(payable)}
          </Text>
          {discount > 0 && (
            <Text style={[styles.cardSubText, { color: accent.success }]}>
              {Math.round(discount * 100)}% off {formatMoney(sticker)} - your influence and lobbyists
            </Text>
          )}
        </View>

        {/* Full effect breakdown */}
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.cardHeadText, { color: theme.text }]}>Effects</Text>
          {effects.length === 0 ? (
            <Text style={[styles.cardSubText, { color: theme.textMuted }]}>No measurable ongoing effects.</Text>
          ) : (
            effects.map((eff, i) => (
              <View key={`${eff.label}-${i}`} style={[styles.effectRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.border }]}>
                <Text style={[styles.effectLabel, { color: theme.textSecondary }]}>{eff.label}</Text>
                <Text style={[styles.effectValue, { color: eff.tone === 'pos' ? accent.success : eff.tone === 'neg' ? accent.danger : theme.text }]}>
                  {eff.value}
                </Text>
              </View>
            ))
          )}
        </View>
      </View>
    );
  };

  const renderLobbyistDetail = (id: string) => {
    const cat = getLobbyistById(id);
    const held = lobbyists.find((l) => l.id === id);
    const name = held?.name ?? cat?.name ?? 'Lobbyist';
    const influence = held?.influence ?? cat?.influence ?? 0;
    const cost = held?.cost ?? cat?.cost ?? 0;
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHeadRow}>
            <View style={[getGlassIconContainer(darkMode, 40), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
              <Handshake size={scale(18)} color={LINK} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.detailTitle, { color: theme.text }]}>{name}</Text>
              {cat?.specialties && (
                <View style={[styles.typeTag, { backgroundColor: theme.surfaceElevated }]}>
                  <Text style={[styles.typeTagText, { color: theme.textSecondary }]}>
                    {describeSpecialties(cat.specialties)}
                  </Text>
                </View>
              )}
            </View>
            <Chip label={held?.active ? 'Active' : 'Inactive'} tone={held?.active ? 'success' : 'neutral'} />
          </View>
          {cat?.description && <Text style={[styles.detailDesc, { color: theme.textSecondary }]}>{cat.description}</Text>}
        </View>

        <StatStrip
          items={[
            { label: 'Influence', value: `+${influence}` },
            { label: 'Retainer', value: formatMoney(cost) },
          ]}
        />
      </View>
    );
  };

  // Hire-lobbyist picker - the full catalog minus already-hired, each with cost,
  // specialty, effect, and affordability-gated Hire. Delegates to hireLobbyist.
  const renderHireLobbyist = () => {
    // Only CURRENTLY engaged lobbyists are "hired". A retired row (every
    // lobbyist is retired to `active: false` on an office exit) otherwise
    // removed that person from the catalogue permanently, so a returning
    // official could never rebuild the roster they lost.
    const hiredIds = lobbyists.filter((l) => l.active !== false).map((l) => l.id);
    const available = getAvailableLobbyists(hiredIds);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHeadRow}>
            <Handshake size={scale(15)} color={LINK} />
            <Text style={[styles.cardHeadText, { color: theme.text }]}>Hire a lobbyist</Text>
          </View>
          <Text style={[styles.cardSubText, { color: theme.textMuted }]}>
            Lobbyists raise your policy influence, making bills cheaper and easier to pass. Each charges a one-time retainer.
          </Text>
        </View>
        {available.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>You&apos;ve hired every lobbyist in the catalog.</EmptyText>
        ) : (
          available.map((lob) => {
            const affordable = cash >= lob.cost;
            return (
              <View key={lob.id} style={[getGlassCard(darkMode, 6), styles.rosterRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={[getGlassIconContainer(darkMode, 38), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
                  <Handshake size={scale(17)} color={LINK} />
                </View>
                <View style={styles.pickerRowText}>
                  <Text style={[styles.rosterName, { color: theme.text }]} numberOfLines={1}>{lob.name}</Text>
                  <Text style={[styles.rosterMeta, { color: theme.textSecondary }]} numberOfLines={1}>{describeSpecialties(lob.specialties)} · +{lob.influence} influence</Text>
                  <Text style={[styles.cardSubText, { color: theme.textMuted }]} numberOfLines={2}>{lob.description}</Text>
                </View>
                <Pressable
                  onPress={() => handleHireLobbyist(lob.id)}
                  disabled={!affordable}
                  style={({ pressed }) => [styles.pickerBtn,
                    affordable
                      ? { backgroundColor: withAlpha(LINK, 0.16), borderColor: withAlpha(LINK, 0.3) }
                      : { backgroundColor: theme.surfaceElevated, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Hire ${lob.name} for ${formatMoney(lob.cost)}`}
                  accessibilityState={{ disabled: !affordable }}
                >
                  <Text style={[styles.pickerBtnText, { color: affordable ? LINK : theme.textMuted }]}>{formatMoney(lob.cost)}</Text>
                </Pressable>
              </View>
            );
          })
        )}
      </View>
    );
  };

  // Form-alliance picker - political blocs the player can court (ALLIANCE_TARGETS),
  // minus any already allied. No cash cost; grants a fixed influence ally.
  const renderFormAlliance = () => {
    const alliedIds = new Set(alliances.map((a) => a.characterId));
    const available = ALLIANCE_TARGETS.filter((t) => !alliedIds.has(t.id));
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <View style={[getGlassCard(darkMode, 6), styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.cardHeadRow}>
            <Users size={scale(15)} color={LINK} />
            <Text style={[styles.cardHeadText, { color: theme.text }]}>Form an alliance</Text>
          </View>
          <Text style={[styles.cardSubText, { color: theme.textMuted }]}>
            Allies lend you their influence (+{ALLIANCE_INFLUENCE} each) and a small approval bump. Court a bloc below.
          </Text>
        </View>
        {available.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>You&apos;ve allied with every available bloc.</EmptyText>
        ) : (
          available.map((t) => (
            <View key={t.id} style={[getGlassCard(darkMode, 6), styles.rosterRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[getGlassIconContainer(darkMode, 38), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
                <Users size={scale(17)} color={LINK} />
              </View>
              <View style={styles.pickerRowText}>
                <Text style={[styles.rosterName, { color: theme.text }]} numberOfLines={1}>{t.name}</Text>
                <Text style={[styles.rosterMeta, { color: theme.textSecondary }]} numberOfLines={1}>{t.role} · +{ALLIANCE_INFLUENCE} influence</Text>
                <Text style={[styles.cardSubText, { color: theme.textMuted }]} numberOfLines={2}>{t.description}</Text>
              </View>
              <Pressable
                onPress={() => handleFormAlliance(t.id, t.name)}
                style={({ pressed }) => [styles.pickerBtn, { backgroundColor: withAlpha(LINK, 0.16), borderColor: withAlpha(LINK, 0.3) }, pressed && { opacity: 0.85 }]}
                accessibilityRole="button"
                accessibilityLabel={`Form an alliance with ${t.name}`}
              >
                <Text style={[styles.pickerBtnText, { color: LINK }]}>Ally</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    );
  };

  const renderDetail = () => {
    if (!subView) return null;
    if (subView.kind === 'ladder') return renderLadderDetail();
    if (subView.kind === 'policy') return renderPolicyDetail(subView.id);
    if (subView.kind === 'lobbyist') return renderLobbyistDetail(subView.id);
    if (subView.kind === 'hireLobbyist') return renderHireLobbyist();
    if (subView.kind === 'formAlliance') return renderFormAlliance();
    return null;
  };

  const detailTitle =
    subView?.kind === 'ladder' ? 'Career Ladder'
    : subView?.kind === 'policy' ? 'Bill Detail'
    : subView?.kind === 'lobbyist' ? 'Lobbyist'
    : subView?.kind === 'hireLobbyist' ? 'Hire Lobbyist'
    : subView?.kind === 'formAlliance' ? 'Form Alliance'
    : 'Politics';

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      <AppHeader
        title={detailTitle}
        onBack={() => (subView ? setSubView(null) : onBack())}
        backLabel={subView ? 'Back to Politics' : 'Back'}
        right={<CashChip value={formatMoney(cash)} />}
      />

      {!subView && (
        <SegmentedControl
          segments={TABS}
          value={activeTab}
          onChange={setActiveTab}
          activeColor={appStageHue('political')}
          style={styles.tabs}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
      >
        {subView
          ? renderDetail()
          : (
            <>
              {activeTab === 'office' && renderOffice()}
              {activeTab === 'career' && renderCareer()}
              {activeTab === 'policies' && renderPolicies()}
              {activeTab === 'influence' && renderInfluence()}
            </>
          )}
      </ScrollView>

      <AmountInputModal
        visible={showRaiseClean}
        title="Raise PAC funds"
        subtitle={`Clean donation from cash. Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Donate"
        maxAmount={cash}
        presets={[5_000, 25_000, 100_000]}
        darkMode={darkMode}
        onClose={() => setShowRaiseClean(false)}
        onConfirm={(amt) => {
          raisePACClean(setGameState, amt);
          queueSave();
          setShowRaiseClean(false);
        }}
      />

      <AmountInputModal
        visible={showRaiseDirty}
        title="Funnel BTC through PAC"
        subtitle={`Higher conversion than direct campaign. Permanently raises scandal risk. BTC owned: ${btcOwned.toFixed(4)} (~${formatMoney(btcOwned * btcPrice)})`}
        confirmLabel="Funnel"
        maxAmount={btcOwned}
        // BTC-denominated input: ₿ prefix/presets and a decimal-preserving Max
        // (the default USD mode floored a sub-1 BTC Max to a useless 0).
        currency="btc"
        presets={[0.1, 0.5, 1]}
        darkMode={darkMode}
        onClose={() => setShowRaiseDirty(false)}
        onConfirm={(amt) => {
          gameAlert(
            'Confirm dirty funnel',
            `This adds ~${formatMoney(amt * btcPrice)} to the PAC, but ${formatMoney(amt * btcPrice)} of dirty money gets logged against you forever. Continue?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Funnel',
                style: 'destructive',
                onPress: () => {
                  raisePACDirty(setGameState, amt);
                  queueSave();
                  setShowRaiseDirty(false);
                },
              },
            ]
          );
        }}
      />

      <AmountInputModal
        visible={showPACSpend}
        title="Spend PAC on campaign"
        subtitle={`Pulls from clean first, then dirty. PAC pool: ${formatMoney((politics.pac?.cleanUSD ?? 0) + (politics.pac?.dirtyUSD ?? 0))}`}
        confirmLabel="Push"
        maxAmount={(politics.pac?.cleanUSD ?? 0) + (politics.pac?.dirtyUSD ?? 0)}
        presets={[10_000, 50_000, 250_000]}
        darkMode={darkMode}
        onClose={() => setShowPACSpend(false)}
        onConfirm={(amt) => {
          spendPACOnCampaign(setGameState, amt);
          queueSave();
          setShowPACSpend(false);
        }}
      />

      <AmountInputModal
        visible={!!suppressTargetId}
        title="Suppress scandal"
        subtitle={`PR + legal + opp research. Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Spend"
        maxAmount={cash}
        presets={[5_000, 25_000, 100_000]}
        darkMode={darkMode}
        onClose={() => setSuppressTargetId(null)}
        onConfirm={(amt) => {
          if (suppressTargetId) {
            suppressPoliticalScandal(setGameState, suppressTargetId, amt);
            queueSave();
          }
          setSuppressTargetId(null);
        }}
      />

      <AmountInputModal
        visible={showCampaign}
        title="Fund a campaign push"
        subtitle={`Spend from cash to raise your approval rating (diminishing returns). Cash on hand: ${formatMoney(cash)}`}
        confirmLabel="Spend"
        maxAmount={cash}
        presets={[5_000, 25_000, 100_000]}
        darkMode={darkMode}
        onClose={() => setShowCampaign(false)}
        onConfirm={(amt) => {
          const result = campaign(gameState, setGameState, amt, { updateMoney });
          if (result.success) queueSave();
          else gameAlert('Campaign', result.message);
          setShowCampaign(false);
        }}
      />

      <AmountInputModal
        visible={showEmbezzle}
        title="Divert campaign funds"
        subtitle={
          `Move money out of the war chest and into your own accounts. Auditors notice - every dollar `
          + `raises your exposure, and exposure is what turns into the scandal that ends careers. `
          + `Available this week: ${formatMoney(maxWeeklySkim(skimmablePot({ campaignFunds: politics.campaignFunds, pacCleanUSD: politics.pac?.cleanUSD })))}`
        }
        confirmLabel="Move it"
        maxAmount={maxWeeklySkim(skimmablePot({ campaignFunds: politics.campaignFunds, pacCleanUSD: politics.pac?.cleanUSD }))}
        presets={[5_000, 25_000, 100_000]}
        darkMode={darkMode}
        onClose={() => setShowEmbezzle(false)}
        onConfirm={(amt) => {
          const result = embezzleCampaignFunds(gameState, setGameState, amt);
          if (result.success) queueSave();
          gameAlert(result.success ? 'Funds moved' : 'Cannot move that', result.message);
          setShowEmbezzle(false);
        }}
      />

      <EnactPolicyModal
        visible={showEnactPolicy}
        darkMode={darkMode}
        careerLevel={careerLevel}
        enactedIds={politics.policiesEnacted ?? []}
        cash={cash}
        onClose={() => setShowEnactPolicy(false)}
        onEnact={handleEnactPolicy}
      />

      {/* Election night (S3 B8). A win is the celebrate moment on the seat you
          just took (the desk, its lamp lighting), approval counting up to what
          the win committed, `levelUp` at the land. A loss is a quiet frame with
          no light and the `failure` cue. Both are moments the player started
          (a tap), so neither claims the interruption queue. */}
      <MilestoneSheet
        id="politics-election-won"
        visible={electionNight?.outcome === 'won'}
        interrupt={false}
        onClose={() => setElectionNight(null)}
        tone="celebrate"
        cue="levelUp"
        asset={officeArt.source}
        masks={officeArt.masks}
        assetLabel={officeArt.accessibilityLabel}
        hue={appStageHue('political')}
        kicker="Election night"
        number={{
          value: Math.round(politics.approvalRating ?? 50),
          from: electionNight?.approvalBefore ?? 0,
          format: (n) => `${Math.round(n)}%`,
          label: 'Approval',
        }}
        title={`Elected ${electionNight?.officeTitle ?? ''}`}
        accentLine={electionNight?.message}
        stats={[
          { label: 'Office', value: officeName },
          { label: 'Elections won', value: String(politics.electionsWon ?? 0) },
        ]}
        testID="politics-election-won"
      />
      {retiredMoment ? (
        <MilestoneSheet
          id="politics-retired"
          visible={retiredOpen}
          interrupt={false}
          onClose={() => setRetiredOpen(false)}
          tone="celebrate"
          cue="levelUp"
          asset={retiredMoment.art.source}
          assetLabel={retiredMoment.art.accessibilityLabel}
          hue={appStageHue('political')}
          kicker="Retired from office"
          number={{ value: retiredMoment.pension, from: 0, format: (n) => `${formatMoney(n)}/wk`, label: 'Pension' }}
          title="You stood down"
          accentLine={`You keep the title of former ${retiredMoment.officeTitle}.`}
          stats={[
            { label: 'Last office', value: retiredMoment.officeTitle },
            { label: 'Elections won', value: String(retiredMoment.terms) },
          ]}
          testID="politics-retired"
        />
      ) : null}
      <MomentSheet
        shown={electionNight?.outcome === 'lost'}
        mode="solemn"
        cue="failure"
        onPrimary={() => setElectionNight(null)}
        primaryLabel="Continue"
        dismissible
        asset={officeArt.source}
        assetLabel={officeArt.accessibilityLabel}
        hue={appStageHue('political')}
        kicker="Election night"
        number={{ value: Math.round(politics.approvalRating ?? 50), format: (n) => `${Math.round(n)}%`, label: 'Approval' }}
        title={`Lost the race for ${electionNight?.officeTitle ?? 'office'}`}
        accentLine={electionNight?.message}
        testID="politics-election-lost"
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Presentational sub-components
// ---------------------------------------------------------------------------

// Vertical office timeline with node dots + auto-connecting segments. The
// `renderContent` prop lets the same skeleton drive both the compact Office
// card and the full ladder detail page.
function OfficeTimeline({
  rungs,
  theme,
  renderContent,
}: {
  rungs: Rung[];
  theme: ReturnType<typeof getThemeColors>;
  renderContent: (r: Rung) => React.ReactNode;
}) {
  return (
    <View style={styles.timeline}>
      {rungs.map((r, i) => {
        const isFirst = i === 0;
        const isLast = i === rungs.length - 1;
        const topReached = r.status === 'held' || r.status === 'current';
        const bottomReached = r.status === 'held';
        return (
          <View key={r.index} style={styles.rungRow}>
            <View style={styles.nodeCol}>
              <View style={[styles.connector, { backgroundColor: topReached ? withAlpha(LINK, 0.5) : theme.border }, isFirst && styles.connectorHidden]} />
              <View style={[styles.node, nodeStyle(r.status, theme)]}>
                {r.status === 'held' && <Check size={scale(13)} color={uiPalette.white} />}
                {r.status === 'current' && <Landmark size={scale(13)} color={uiPalette.white} />}
                {r.status === 'next' && <Vote size={scale(12)} color={LINK} />}
                {r.status === 'locked' && <Lock size={scale(12)} color={theme.textMuted} />}
              </View>
              <View style={[styles.connector, { backgroundColor: bottomReached ? withAlpha(LINK, 0.5) : theme.border }, isLast && styles.connectorHidden]} />
            </View>
            <View style={styles.rungContent}>{renderContent(r)}</View>
          </View>
        );
      })}
    </View>
  );
}

function nodeStyle(status: Rung['status'], theme: ReturnType<typeof getThemeColors>) {
  if (status === 'held') return { backgroundColor: withAlpha(LINK, 0.85), borderColor: withAlpha(LINK, 0.85) };
  if (status === 'current') return { backgroundColor: LINK, borderColor: withAlpha(LINK, 0.4) };
  if (status === 'next') return { backgroundColor: 'transparent', borderColor: LINK };
  return { backgroundColor: theme.surfaceElevated, borderColor: theme.border };
}

// A single enacted bill as a vote card with a FOR/AGAINST split bar.
function VoteCard({
  policyId,
  theme,
  darkMode,
  onPress,
}: {
  policyId: string;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  onPress: () => void;
}) {
  const policy = getPolicyById(policyId);
  const name = policy?.name ?? policyId;
  const impact = policy?.approvalImpact ?? 0;
  const { forPct, againstPct } = forAgainst(impact);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.voteCard, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`View ${name} details`}
    >
      <View style={styles.voteHeadRow}>
        <View style={[getGlassIconContainer(darkMode, 34), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
          <Scale size={scale(15)} color={LINK} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.voteName, { color: theme.text }]} numberOfLines={1}>{name}</Text>
          <View style={styles.voteMetaRow}>
            {policy?.type && (
              <View style={[styles.typeTag, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={[styles.typeTagText, { color: theme.textSecondary }]}>{policy.type}</Text>
              </View>
            )}
            <Text style={[styles.voteMetaText, { color: theme.textMuted }]}>
              {policy ? formatMoney(policy.implementationCost) : ''}
            </Text>
          </View>
        </View>
        <ChevronRight size={scale(18)} color={theme.textMuted} />
      </View>

      <View style={styles.voteSplitLabels}>
        <View style={styles.voteInline}>
          <ThumbsUp size={scale(11)} color={accent.success} />
          <Text style={[styles.voteSplitText, { color: accent.success }]}>{forPct}%</Text>
        </View>
        <View style={styles.voteInline}>
          <Text style={[styles.voteSplitText, { color: accent.dangerText }]}>{againstPct}%</Text>
          <ThumbsDown size={scale(11)} color={accent.danger} />
        </View>
      </View>
      <View style={[styles.splitTrack, { backgroundColor: theme.border }]}>
        <View style={{ flex: forPct, backgroundColor: accent.success }} />
        <View style={{ flex: againstPct, backgroundColor: accent.danger }} />
      </View>
    </Pressable>
  );
}

// A hired lobbyist as a roster row with an influence meter. Enriched with the
// catalog's specialty via getLobbyistById. Tappable → lobbyist detail page.
function LobbyistRow({
  lobbyist,
  theme,
  darkMode,
  onPress,
}: {
  lobbyist: Lobbyist;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  onPress: () => void;
}) {
  const cat = getLobbyistById(lobbyist.id);
  const meterPct = clamp((lobbyist.influence / 50) * 100, 6, 100);
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [getGlassCard(darkMode, 6), styles.rosterRow, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`View ${lobbyist.name}`}
    >
      <View style={[getGlassIconContainer(darkMode, 38), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
        <Handshake size={scale(17)} color={LINK} />
      </View>
      <View style={{ flex: 1, gap: scale(4) }}>
        <View style={styles.rosterNameRow}>
          <Text style={[styles.rosterName, { color: theme.text }]} numberOfLines={1}>{lobbyist.name}</Text>
          {lobbyist.active && <View style={[styles.liveDot, { backgroundColor: accent.success }]} />}
        </View>
        <Text style={[styles.rosterMeta, { color: theme.textMuted }]} numberOfLines={1}>
          {describeSpecialties(cat?.specialties)} · {formatMoney(lobbyist.cost)}
        </Text>
        <ProgressBar value={meterPct / 100} color={LINK} height={scale(5)} label="Influence" style={styles.meterBar} />
      </View>
      <View style={styles.rosterRight}>
        <Text style={[styles.rosterInfluence, { color: theme.text }]}>+{lobbyist.influence}</Text>
        <Text style={[styles.rosterInfluenceLabel, { color: theme.textMuted }]}>infl.</Text>
        <ChevronRight size={scale(16)} color={theme.textMuted} />
      </View>
    </Pressable>
  );
}

// A political alliance as a roster row with an influence meter.
function AllyRow({
  ally,
  theme,
  darkMode,
  lifeStartWeek,
}: {
  ally: PoliticalAlliance;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  lifeStartWeek?: number;
}) {
  const meterPct = clamp((ally.influence / 50) * 100, 6, 100);
  return (
    <View style={[getGlassCard(darkMode, 6), styles.rosterRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <View style={[getGlassIconContainer(darkMode, 38), styles.inlineBubble, { backgroundColor: withAlpha(LINK, 0.15), borderColor: withAlpha(LINK, 0.3) }]}>
        <Users size={scale(17)} color={LINK} />
      </View>
      <View style={{ flex: 1, gap: scale(4) }}>
        <Text style={[styles.rosterName, { color: theme.text }]} numberOfLines={1}>{ally.name}</Text>
        <Text style={[styles.rosterMeta, { color: theme.textMuted }]} numberOfLines={1}>
          Ally since {formatLifeWeek(ally.formedWeek, lifeStartWeek).toLowerCase()}
        </Text>
        <ProgressBar value={meterPct / 100} color={LINK} height={scale(5)} label="Influence" style={styles.meterBar} />
      </View>
      <View style={styles.rosterRight}>
        <Text style={[styles.rosterInfluence, { color: theme.text }]}>+{ally.influence}</Text>
        <Text style={[styles.rosterInfluenceLabel, { color: theme.textMuted }]}>infl.</Text>
      </View>
    </View>
  );
}

export default function PoliticalApp(props: PoliticalAppProps) {
  return (
    <ErrorBoundary>
      <PoliticalAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginHorizontal: responsiveSpacing.md, marginBottom: responsiveSpacing.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm },
  meterBar: { marginTop: 2 },

  // --- The app stage (full-bleed: undoes the scroll's inset) ------------
  stage: { marginHorizontal: -responsiveSpacing.md },
  stageLine: { fontSize: responsiveFontSize.sm, paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.sm },

  // --- Aggregate policy effect strip -------------------------------------

  // --- Primary CTA (Recipe D) --------------------------------------------
  ctaShadow: {
    borderRadius: responsiveBorderRadius.full,
    backgroundColor: actionColors.primary,
  },
  ctaFill: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    minHeight: touchTargets.minimum,
    paddingHorizontal: responsiveSpacing.md,
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },
  enactCtaText: {
    color: 'white',
    fontSize: responsiveFontSize.md,
    fontWeight: '600',
  },

  // --- Secondary CTA (glass button) --------------------------------------
  secondaryCta: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: responsiveSpacing.xs,
    minHeight: touchTargets.minimum,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
  },
  secondaryCtaText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: touchTargets.minimum,
    gap: responsiveSpacing.xs,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.md,
    marginTop: responsiveSpacing.xs,
  },
  linkBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  partyRow: { flexDirection: 'row', gap: responsiveSpacing.sm },
  // Career-tab cards. Full four-sided hairline (Hard Rule #7 - no one-sided
  // decorative accent bars anywhere in the app).
  lifeCard: {
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.lg,
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.xs,
  },
  lifeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: responsiveSpacing.sm,
  },
  lifeCardTitle: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  lifeCardPay: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  lifeCardMeta: { fontSize: responsiveFontSize.sm, lineHeight: responsiveFontSize.lg },
  // The party-standing bar reuses the lobbyist roster's `meterTrack`/`meterFill`
  // further down rather than declaring a second pair at a different height.
  partyBtn: {
    flex: 1,
    minHeight: touchTargets.minimum,
    paddingVertical: responsiveSpacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partyBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600' },

  // --- Section cards -----------------------------------------------------
  sectionCard: {
    padding: responsiveSpacing.md,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.xl,
    gap: responsiveSpacing.sm,
  },
  cardHeadRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  cardHeadText: { fontSize: responsiveFontSize.md, fontWeight: '600', letterSpacing: 0.2 },
  cardSubText: { fontSize: responsiveFontSize.xs, lineHeight: responsiveFontSize.lg },

  // --- Office timeline ---------------------------------------------------
  timeline: { marginTop: responsiveSpacing.xs },
  rungRow: { flexDirection: 'row', gap: responsiveSpacing.sm },
  nodeCol: { width: scale(30), alignItems: 'center' },
  connector: { width: scale(2), flex: 1, minHeight: scale(8) },
  connectorHidden: { backgroundColor: 'transparent' },
  node: {
    width: scale(26),
    height: scale(26),
    borderRadius: scale(13),
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rungContent: {
    flex: 1,
    paddingVertical: responsiveSpacing.sm,
    justifyContent: 'center',
  },
  rungName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  rungMeta: { fontSize: responsiveFontSize.xs, marginTop: 2 },
  ladderTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: responsiveSpacing.sm },
  reqChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.xs },
  ladderRunBtn: { marginTop: responsiveSpacing.xs },

  // --- Top bar + tabs ----------------------------------------------------

  inlineBubble: { borderWidth: 1 },
  electionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.xl,
  },
  electionText: { flex: 1, fontSize: responsiveFontSize.sm, fontWeight: '600' },


  // --- Vote card ---------------------------------------------------------
  voteCard: {
    padding: responsiveSpacing.md,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.xl,
    gap: responsiveSpacing.sm,
  },
  voteHeadRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm },
  voteName: { fontSize: responsiveFontSize.md, fontWeight: '600' },
  voteMetaRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs, marginTop: 3 },
  voteMetaText: { fontSize: responsiveFontSize.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  voteSplitLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  voteInline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  voteSplitText: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  splitTrack: {
    flexDirection: 'row',
    height: scale(8),
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
  },

  // --- Vote / policy detail ----------------------------------------------
  detailTitle: { fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold },
  detailDesc: { fontSize: responsiveFontSize.sm, lineHeight: responsiveFontSize.xl },
  typeTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: responsiveSpacing.sm,
    paddingVertical: 2,
    borderRadius: responsiveBorderRadius.full,
    marginTop: 3,
  },
  typeTagText: { fontSize: responsiveFontSize.xs, fontWeight: '600', textTransform: 'capitalize' },
  voteLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  voteSide: { gap: 2 },
  voteBig: { fontSize: responsiveFontSize['2xl'], fontWeight: '600', fontVariant: ['tabular-nums'] },
  voteSideLabel: { fontSize: responsiveFontSize.xs, fontWeight: '600' },
  effectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: responsiveSpacing.sm,
  },
  effectLabel: { fontSize: responsiveFontSize.sm, flex: 1 },
  effectValue: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // --- Roster rows -------------------------------------------------------
  rosterHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: responsiveSpacing.sm },
  rosterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.xl,
  },
  rosterNameRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.xs },
  rosterName: { fontSize: responsiveFontSize.md, fontWeight: '600', flexShrink: 1 },
  rosterMeta: { fontSize: responsiveFontSize.xs, textTransform: 'capitalize' },
  liveDot: { width: scale(7), height: scale(7), borderRadius: scale(4) },
  rosterRight: { alignItems: 'flex-end', gap: 1 },
  rosterInfluence: { fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rosterInfluenceLabel: { fontSize: responsiveFontSize.xs },

  // --- Hire-lobbyist / form-alliance picker rows -------------------------
  pickerRowText: { flex: 1, gap: scale(3) },
  pickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.xs,
    borderRadius: responsiveBorderRadius.full,
    borderWidth: 1,
    minHeight: touchTargets.minimum,
  },
  pickerBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },

  helperText: { fontSize: responsiveFontSize.xs, fontStyle: 'italic', lineHeight: responsiveFontSize.lg },

});
