import { weeksInThisLife } from '@/lib/progress/lifeChapters';
import { accent, colors, uiPalette, withAlpha } from '@/lib/config/theme';
import React, { createContext, useCallback, useContext, useMemo, useRef, useState, useEffect, lazy, Suspense } from 'react';
import { View, Text, Image, Pressable, ScrollView } from 'react-native';
import Sheet from '@/components/ui/Sheet';
import { ChevronLeft, ChevronRight, DollarSign, Star, Heart, TrendingUp, Crown, Brain, History, X, Flame, Home, Building2, Smartphone, FlaskConical, Sparkles, Gamepad2, CreditCard, Zap, Car, Utensils, Scale } from 'lucide-react-native';
import { getKarmaColor, getKarmaLabel, getKarmaTier, karmaEffectLines } from '@/lib/karma/karmaSystem';
import { MINDSET_TRAITS } from '@/lib/mindset/config';
import { traitPanelEntries } from '@/lib/mindset/characterTraits';
import { getCosmetic } from '@/lib/cosmetics/cosmetics';
import { scale, fontScale } from '@/utils/scaling';
import { styles } from '@/components/IdentityCardStyles';
import { PLAYER_RENT_RATE_WEEKLY } from '@/lib/economy/constants';
import { MINER_POWER_UNITS, minerFleetWeeklyPowerCost } from '@/lib/economy/minerPower';
import { propertyTaxWeekly } from '@/lib/realEstate/carryingCosts';
import { useGameSelector, shallowEqual } from '@/contexts/game/useGameSelector';
import type { GameState } from '@/contexts/game/types';
import { scenarios } from '@/src/features/onboarding/scenarioData';
import { calcWeeklyPassiveIncome, companyIncomeShareOfPassive } from '@/lib/economy/passiveIncome';
import { companyPayrollTaxDeduction } from '@/lib/business/hustleTick';
import { applyContentMemberships, membershipSoftCapEfficiency } from '@/contexts/game/actions/weekly/applyContentMemberships';
import { householdPartnerIncome, computeWeeklyIncome } from '@/contexts/game/actions/weekly/applyIncome';
import { paidWeeklyCareerSalary } from '@/lib/careers/weeklySalary';
import { getRetirementIncomeWeekly } from '@/lib/retirement/pension';
import { getWeeklyLoanPayment } from '@/lib/banking/loanPayment';
import { calcWeeklyExpenses } from '@/lib/economy/expenses';
import { getTotalLuxuryYield } from '@/lib/luxury/operations';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { perks as allPerks } from '@/src/features/onboarding/perksData';
import { useTranslation } from '@/hooks/useTranslation';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { formatMoney } from '@/utils/moneyFormatting';
import { getUpgradeTier, getUpgradeUpkeepBonus } from '@/lib/realEstate/housing';
import { getReputationStanding } from '@/lib/reputation/reputationTier';
import { hasRememberedLives, readLifeArchiveCount } from '@/utils/lifeArchive';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { hitSlopToMinTarget, CLOSE_BUTTON_A11Y } from '@/utils/touchTargets';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import { activeMindsetIds, mindsetEffectLines, mindsetEffects, weeksWithoutTrip } from '@/lib/mindset/effects';
import { NET_WORTH_SCOPE, PROJECTED_CASH_LABEL } from '@/components/homeMoneyLabels';
import { duration, PRESSED_OPACITY } from '@/lib/config/motion';
import { youthPillCountLabel, youthPillTargetAge, youthPillWouldChangeAge } from '@/lib/progress/youthPill';
import { countOf } from '@/utils/grammar';
// Rarely-opened modals - lazy-loaded and only mounted when open, so their
// code + element tree isn't built on every home-tab render.
const YouthPillModal = lazy(() => import('./YouthPillModal'));
const LegacyTimeline = lazy(() => import('./LegacyTimeline'));
const NetWorthBreakdownModal = lazy(() => import('./NetWorthBreakdownModal'));

// Using the utility function from utils/characterImages.ts

interface InfoModalProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  darkMode: boolean;
  children: React.ReactNode;
  t: (key: string) => string;
}

/**
 * True inside the `sheets` variant's Details sheet: the info panels (Cash
 * Flow, Perks, Traits, ...) render IN that sheet, swapping its body, instead
 * of presenting a second Modal over it (the iOS stacked-modal hazard
 * SettingsModal's store bridge documents).
 */
const EmbeddedPanelContext = createContext(false);

function InfoModal({ visible, title, onClose, darkMode, children, t }: InfoModalProps) {
  const embedded = useContext(EmbeddedPanelContext);
  if (!visible) return null;
  
  // Get appropriate icon based on title
  const getIcon = () => {
    if (title.includes('Cash Flow') || title.includes('cash')) return DollarSign;
    if (title.includes('Perk')) return Star;
    if (title.includes('Trait')) return Heart;
    if (title.includes('Modifier')) return TrendingUp;
    return DollarSign;
  };
  
  const Icon = getIcon();
  const iconColor = title.includes('Cash Flow') || title.includes('cash') ? accent.success :
                    title.includes('Perk') ? accent.warning :
                    title.includes('Trait') ? accent.danger :
                    title.includes('Modifier') ? accent.info : accent.success;
  
  if (embedded) {
    // Inside the Details sheet: the sheet's own X closes everything, the back
    // chevron returns to the Details list.
    return (
      <View testID="identity-info-panel">
        <View style={styles.modalHeaderNew}>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.modalCloseButton, pressed && { opacity: PRESSED_OPACITY }]}
            hitSlop={hitSlopToMinTarget(scale(40))}
            accessibilityRole="button"
            accessibilityLabel="Back to details"
          >
            <ChevronLeft size={scale(24)} color={darkMode ? colors.dark.text : colors.light.text} />
          </Pressable>
          <View style={styles.modalHeaderContent}>
            <Icon size={scale(24)} color={iconColor} />
            <Text style={[styles.modalTitleNew, darkMode && styles.modalTitleNewDark]} numberOfLines={1} ellipsizeMode="tail">
              {title}
            </Text>
          </View>
        </View>
        <View style={styles.modalContentContainer}>{children}</View>
      </View>
    );
  }

  return (
    // Sheet owns scrim, surface and motion (Stage 2 S2D). Back and the X
    // close; a tap outside never did.
    <Sheet
      visible={visible}
      onClose={onClose}
      variant="center"
      hideCloseButton
      dismissOnScrim={false}
      scrollable={false}
      flush
      containerStyle={styles.modal}
      testID="identity-info-sheet"
    >
      {/* Header */}
      <View style={styles.modalHeaderNew}>
        <View style={styles.modalHeaderContent}>
          <Icon size={scale(24)} color={iconColor} />
          <Text style={[styles.modalTitleNew, darkMode && styles.modalTitleNewDark]} numberOfLines={1} ellipsizeMode="tail">
            {title}
          </Text>
        </View>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.modalCloseButton, pressed && { opacity: PRESSED_OPACITY }]}
          hitSlop={hitSlopToMinTarget(scale(40))}
          {...CLOSE_BUTTON_A11Y}
        >
          <X size={scale(24)} color={darkMode ? uiPalette.white : colors.palette.black} />
        </Pressable>
      </View>
      
      <ScrollView 
        style={styles.modalContent} 
        showsVerticalScrollIndicator={true}
        contentContainerStyle={styles.modalContentContainer}
        nestedScrollEnabled={true}
      >
        {children}
      </ScrollView>
    </Sheet>
  );
}

interface IdentityCardProps {
  /** Home gives the next action priority; Profile retains the full record. */
  compact?: boolean;
  /**
   * Opens the Prestige Shop. Optional so the card still renders standalone (the
   * render smoke test mounts it with no props); when it is absent the prestige
   * badge is a plain, non-interactive View rather than a button that does
   * nothing. Wired from `app/(tabs)/home.tsx`, which already owns the
   * `PrestigeShopModal` instance - the badge reuses it instead of mounting a
   * second copy of that modal's graph.
   */
  onOpenPrestigeShop?: () => void;
  /**
   * `strip` (default): the identity strip with its inline Details section.
   * `sheets`: no strip at all - only the sheets, opened by the caller. Home
   * (immersive Stage 5) shows the life as a stage and opens Details from the
   * avatar and the Net Worth breakdown from the number, so it mounts the card
   * in this mode and keeps every sheet behind them.
   */
  variant?: 'strip' | 'sheets';
  /** `sheets` only: the Details sheet is open. */
  detailsOpen?: boolean;
  onCloseDetails?: () => void;
  /** `sheets` only: the Net Worth breakdown is open. */
  netWorthOpen?: boolean;
  onCloseNetWorth?: () => void;
}

/** A stable "never changed" comparator, so a dormant card's selectors keep their value. */
const ALWAYS_EQUAL = (): boolean => true;

function IdentityCard({
  onOpenPrestigeShop,
  compact = false,
  variant = 'strip',
  detailsOpen = false,
  onCloseDetails,
  netWorthOpen = false,
  onCloseNetWorth,
}: IdentityCardProps) {
  const sheetsOnly = variant === 'sheets';
  // Sprint 2 perf: subscribe only to the slices this card reads (directly,
  // through the destructure below, in the cash-flow modal JSX, and via the
  // economy helpers) instead of the whole gameState. One shallow-equal
  // composite means the card re-renders only when one of these top-level
  // slices changes identity - not on every stat-decay tick.
  // OSM-2: whether a pill would take any years off, and the age it resets to
  // (Long Road aware). Two primitives, so the selector stays cheap.
  // The two full Modals this card can present after Details closes. Declared
  // before the selectors because they decide whether the card is live.
  const [showYouthPillModal, setShowYouthPillModal] = useState(false);
  const [showLegacyTimeline, setShowLegacyTimeline] = useState(false);
  // U1-4 / PERF-1: Home mounts this card on the first open of either sheet and
  // keeps it mounted. While nothing it owns is open it shows nothing, so its
  // selectors hold their last value instead of recomputing net worth, passive
  // income and expenses on every commit. The first open re-selects fresh.
  const dormant = sheetsOnly && !detailsOpen && !netWorthOpen && !showYouthPillModal && !showLegacyTimeline;
  const holdWhileDormant = <T,>(eq: (a: T, b: T) => boolean): ((a: T, b: T) => boolean) => (dormant ? ALWAYS_EQUAL : eq);
  const youthPillUseful = useGameSelector((s) => youthPillWouldChangeAge(s), holdWhileDormant<boolean>(Object.is));
  const youthPillAge = useGameSelector((s) => youthPillTargetAge(s), holdWhileDormant<number>(Object.is));
  const gameState = useGameSelector(
    (s) => ({
      stats: s?.stats,
      bankSavings: s?.bankSavings,
      items: s?.items,
      companies: s?.companies,
      realEstate: s?.realEstate,
      userProfile: s?.userProfile,
      relationships: s?.relationships,
      careers: s?.careers,
      currentJob: s?.currentJob,
      perks: s?.perks,
      scenarioId: s?.scenarioId,
      dietPlans: s?.dietPlans,
      date: s?.date,
      youthPills: s?.youthPills,
      settings: s?.settings,
      vehicles: s?.vehicles,
      loans: s?.loans,
      warehouse: s?.warehouse,
      activeVehicleId: s?.activeVehicleId,
      diseases: s?.diseases,
      healthZeroWeeks: s?.healthZeroWeeks,
      happinessZeroWeeks: s?.happinessZeroWeeks,
      equippedCosmetics: s?.equippedCosmetics,
      loginStreak: s?.loginStreak,
      mindset: s?.mindset,
      // The karma row (LATE-15).
      karma: s?.karma,
      // The Traits panel lists the scenario traits THIS life holds.
      activeTraits: s?.activeTraits,
      previousLives: s?.previousLives,
      prestige: s?.prestige,
      // Needed by calcWeeklyPassiveIncome (read via gameState below):
      stocks: s?.stocks,
      stocksOwned: s?.stocksOwned,
      socialMedia: s?.socialMedia,
      politics: s?.politics,
      travel: s?.travel,
      gamingStreaming: s?.gamingStreaming,
      economy: s?.economy,
      week: s?.week,
      weeksLived: s?.weeksLived,
      version: s?.version,
      // Economy helpers also need these inputs. Omitting a field is not a
      // subscription optimization: it makes the helper see an incomplete save.
      rental: s?.rental,
      educations: s?.educations,
      pets: s?.pets,
      luxuryItems: s?.luxuryItems,
      luxuryHoldings: s?.luxuryHoldings,
      sparkApp: s?.sparkApp,
      goldUpgrades: s?.goldUpgrades,
      unlockedLifeSkills: s?.unlockedLifeSkills,
      lifeStartWeek: s?.lifeStartWeek,
      jailWeeks: s?.jailWeeks,
      banking: s?.banking,
      cryptos: s?.cryptos,
      overdueBalance: s?.overdueBalance,
      darkWeb: s?.darkWeb,
      familyBusinesses: s?.familyBusinesses,
      hustleApp: s?.hustleApp,
      isRetired: s?.isRetired,
      pensionWeekly: s?.pensionWeekly,
      lifetimeStatistics: s?.lifetimeStatistics,
    }),
    holdWhileDormant(shallowEqual)
  ) as unknown as GameState;
  const isDarkMode = gameState.settings?.darkMode ?? false;
  const { t } = useTranslation();
  
  const {
    stats,
    userProfile,
    relationships,
    careers,
    currentJob,
    perks,
    scenarioId,
    dietPlans,
    date,
    youthPills
  } = gameState;

  const scenario = (scenarios || []).find(s => s.id === scenarioId);

  // P0-7: userProfile can be absent on degraded/migrating state (TopStatsBar
  // early-returns on the same condition). IdentityCard renders unconditionally on
  // the home tab, so raw access here crashed the whole tab. Guard every access.
  const sex = userProfile?.sex || userProfile?.gender || 'male';
  const name =
    [userProfile?.firstName, userProfile?.lastName].filter(Boolean).join(' ') ||
    userProfile?.name;
  // Prefer the spouse: a partner earlier in the array must not mask a spouse.
  const partner =
    (relationships || []).find(r => r.type === 'spouse') ??
    (relationships || []).find(r => r.type === 'partner');
  const relationshipStatus = partner
    ? partner.type === 'spouse'
      ? 'Married'
      : partner.engagementWeek != null
        ? 'Engaged'
        : 'In Relationship'
    : 'Single';
  const currentCareer = (careers || []).find(c => c.id === currentJob);
  const job = currentCareer && currentCareer.levels && currentCareer.levels[currentCareer.level]
    ? currentCareer.levels[currentCareer.level].name
    : 'Unemployed';
  // Reputation standing (Unknown → Icon) - makes the hidden reputation stat legible.
  //
  // PLAYER REPORT (1.4): "Reputation stat is not viewable anywhere". The tier
  // word alone was not what they asked for and not what the game gates on:
  // the political ladder needs 30 for council, 50 for mayor, 95 for president,
  // and vehicles have their own thresholds. "Respected" cannot tell a player
  // whether the next office is one week away or forty, so the raw 0-100 value
  // is shown beside the word.
  const reputationValue = Math.max(0, Math.round(
    typeof stats?.reputation === 'number' && Number.isFinite(stats.reputation) ? stats.reputation : 0,
  ));
  const reputationStanding = getReputationStanding(reputationValue);

  // The CANONICAL net worth - the same figure prestige, the leaderboard,
  // ambitions, bail cost and the stats screen read.
  //
  // This card used to build its own asset list and run it through
  // computeNetWorth: no stocks, no luxury, property at PURCHASE price,
  // liabilities hardcoded to `[]` (so loans and mortgages simply did not
  // count), and a 1% "transaction fee" haircut that made a fresh $200 save
  // read $198. It was a sixth divergent basis on the most prominent number in
  // the game. 2026-07-28 audit UX-3.
  //
  // netWorth() is identity-key memoised internally, so calling it per render is
  // a pointer compare in the common case.
  const netWorth = canonicalNetWorth(gameState);

  // What the tick will actually credit for the job - NOT `levels[level].salary`,
  // which is the listed base and was wrong here in two independent ways.
  //
  // It ignored every multiplier the paycheck applies (raise premium, Work Pay
  // Boost, life skills, DeepLife+), so this panel disagreed with both the work
  // tab and the promotion modal - "unsure of what the income is, usually the
  // case with every job, conflicting numbers".
  //
  // And it read the POLITICAL ladder, which is stored ANNUAL, as a weekly
  // figure: a President's Job Income line said $100,000/wk instead of $1,923.
  // Office pay is credited by `calcWeeklyPassiveIncome`, so that 52x figure was
  // also being added ON TOP of the passive line that already contained it, and
  // then handed to `calcWeeklyExpenses` as the basis for the tax estimate.
  // `paidWeeklyCareerSalary` splits the two so office pay is shown under Job
  // Income (where a player looks for it) and netted out of Passive (where it is
  // actually credited) - counted once, either way.
  //
  // It also guards the level index the way `job` (line ~153) does: a
  // stale/migrated save can carry a `level` out of bounds for `levels`, which
  // used to crash the home tab with `.salary of undefined`.
  const jobPay = useMemo(() => paidWeeklyCareerSalary(gameState), [gameState]);
  const passiveInfo = useMemo(() => calcWeeklyPassiveIncome(gameState), [gameState]);
  // Office pay is credited by `calcWeeklyPassiveIncome`, but a player in office
  // looks for it under Job Income, not under Passive. Move it across rather
  // than counting it twice - and take the figure from `breakdown.political`
  // rather than from `jobPay.fromOffice`, because the breakdown is what is
  // actually inside `passiveInfo.total` (per-source caps applied), so the two
  // rows sum to the same money the week loop pays no matter what the cap does.
  const officePay = passiveInfo.breakdown.political;
  const jobIncome = jobPay.fromPayroll + officePay;

  // Luxury yield - charter fees, vintage sales, a season dividend - is credited
  // every week by `applyLuxuryItems`, and is NOT part of `calcWeeklyPassiveIncome`.
  // Added here rather than there on purpose: the weekly tick consumes
  // `calcWeeklyPassiveIncome(...).total` directly (`applyIncome.ts`), so folding
  // luxury into it would credit the yield twice. This panel is the only reader
  // that needs the combined figure.
  //
  // Its cost side now sits in `calcWeeklyExpenses` (breakdown.luxury), so the
  // two halves arrive together - showing a $301,200/wk yield without the
  // $556,820/wk upkeep beneath it would be a worse lie than showing neither.
  const luxuryYield = getTotalLuxuryYield(
    Array.isArray(gameState.luxuryItems) ? gameState.luxuryItems : [],
  );
  // Channel memberships (YouVideo + Streamly) are credited in the tick's taxed
  // cash line, so they belong in the projection and its tax base. The same pure
  // call the tick makes for next week; 0 once this week's payout is stamped.
  const membershipIncome = useMemo(
    () => applyContentMemberships({
      gamingStreaming: gameState.gamingStreaming,
      currentWeek: (gameState.weeksLived || 0) + 1,
      softCapEfficiency: membershipSoftCapEfficiency(gameState),
    }).cashDelta,
    [gameState],
  );
  const passive = Math.max(0, passiveInfo.total - officePay) + luxuryYield + membershipIncome;

  // Partner / spouse weekly income (counts even after marriage) - 25% of the
  // HIGHEST-earning qualifying partner. Reads the SAME `householdPartnerIncome`
  // the paycheck credits (it exists precisely because a hand-rolled copy of
  // this rule produced the 7× FamilyTab overstatement its docblock records;
  // this card carried another copy - identical today, drift waiting to happen).
  const partnerIncome = useMemo(
    () => householdPartnerIncome(relationships),
    [relationships]
  );

  /**
   * What the week loop will actually take.
   *
   * Income is threaded in so the figure can include income TAX, which the tick
   * charges (`weeklyBillsDue` = tax + rent + housing + food + education) and
   * which this card never showed. Same for student loans, charged through
   * education progression. Before this, "Weekly Expenses" was a subset of the
   * real bill and the Cash Flow beneath it was correspondingly optimistic.
   *
   * Declared after the income pieces because it now depends on them.
   */
  // The PROJECTED weekly income, through the SAME model the tick pays and
  // taxes (`computeWeeklyIncome`) - prestige/gold/perk multipliers and the
  // macro-event modifier included, partner income computed inside it from the
  // same source the paycheck uses. The old base here was the raw
  // jobIncome + passive + partnerIncome sum, which skips every multiplier, so
  // for a boosted player both the headline Cash Flow and the income-tax line
  // understated reality (2026-08-25 audit leftover - the last
  // displayed-vs-applied item). Luxury yield stays OUTSIDE the multiplied base,
  // exactly as the tick adds it. Pulse earnings are left at 0: a projection
  // can't know next week's impressions, and omitting them only understates.
  const retirementIncome = getRetirementIncomeWeekly(gameState);
  const projectedIncome = useMemo(() => {
    const projected = computeWeeklyIncome({
      prevState: gameState,
      careerSalary: jobPay.fromPayroll,
      passiveIncome: passiveInfo.total,
      pulseEarnings: 0,
      retirementIncome,
      weeksLivedNow: gameState.weeksLived || 0,
      unlockedBonuses: gameState.prestige?.unlockedBonuses || [],
      economyIncomeMultiplier: gameState.economy?.economyEvents?.modifiers?.incomeMultiplier,
    }).totalIncome;
    return projected + luxuryYield + membershipIncome;
  }, [gameState, jobPay, passiveInfo, luxuryYield, retirementIncome, membershipIncome]);

  // Company payroll comes off the income-tax base, up to the company income
  // the week pays (0 while jailed) - the tick's `companyPayrollTaxDeduction`.
  // Without it this card billed a staffed company owner tax on wages the tick
  // does not tax.
  const payrollTaxDeduction = useMemo(() => {
    if ((gameState.jailWeeks ?? 0) > 0) return 0;
    // The same ceiling the tick uses: the company slice of the SOFT-CAPPED
    // passive total, real estate excluded as the tick excludes it.
    const companyIncome = companyIncomeShareOfPassive(calcWeeklyPassiveIncome(gameState, { excludeRealEstate: true }));
    return companyPayrollTaxDeduction(gameState, companyIncome);
  }, [gameState]);

  // MP08: warehouse mining power is deducted from mined crypto by the tick
  // (`applyMiningCryptos`), so it never leaves `stats.money`. It is an economic
  // cost, not a cash debit. The wallet forecast (and the Cash Flow beneath it)
  // opts it out, while the breakdown row below still names it, labelled for
  // what it is. Company miner power is already netted inside passive income.
  // `includeArrears`: the tick settles standing old debt FIRST out of
  // cash + income (`applyArrears`), so the wallet forecast must show it or the
  // Cash Flow below reads healthier than the week will actually be.
  const expenseInfo = useMemo(
    () =>
      calcWeeklyExpenses(gameState, projectedIncome, {
        excludeMiningPower: true,
        includeArrears: true,
        taxDeduction: payrollTaxDeduction,
      }),
    [gameState, projectedIncome, payrollTaxDeduction]
  );

  const expenses = expenseInfo.total;
  const cashFlow = projectedIncome - expenses;

  const [showCash, setShowCash] = useState(false);
  const [showPerks, setShowPerks] = useState(false);
  const [showTraits, setShowTraits] = useState(false);
  const [showModifiers, setShowModifiers] = useState(false);
  const [showMindset, setShowMindset] = useState(false);
  const [showKarma, setShowKarma] = useState(false);
  // Lives remembered outside this dynasty (a heirless death archives the life
  // rather than erasing it). Read once on mount: without this the archive's
  // only surface stays hidden for exactly the players it exists for.
  const [archivedLifeCount, setArchivedLifeCount] = useState(0);
  useEffect(() => {
    let cancelled = false;
    readLifeArchiveCount()
      .then((n) => { if (!cancelled) setArchivedLifeCount(n); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const [showNetWorth, setShowNetWorth] = useState(false);

  // The `sheets` variant's plumbing. Closing Details also closes whichever
  // info panel it was showing, so it reopens on the list.
  const closeAllPanels = useCallback(() => {
    setShowCash(false);
    setShowPerks(false);
    setShowTraits(false);
    setShowModifiers(false);
    setShowMindset(false);
    setShowKarma(false);
  }, []);
  const closeDetails = useCallback(() => {
    closeAllPanels();
    onCloseDetails?.();
  }, [closeAllPanels, onCloseDetails]);
  // The Youth Pill and Legacy Timeline are full Modals of their own. From the
  // Details SHEET they open only after it has left (its exit is
  // `duration.fast`, the Modal unmounts when it lands): presenting a Modal
  // while another is still presented or dismissing is the iOS stacked-modal
  // hazard. In the strip they open at once, as before.
  const handoffTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (handoffTimer.current) clearTimeout(handoffTimer.current);
  }, []);
  const openAfterDetails = useCallback((open: () => void) => {
    if (!sheetsOnly) {
      open();
      return;
    }
    closeDetails();
    if (handoffTimer.current) clearTimeout(handoffTimer.current);
    handoffTimer.current = setTimeout(() => {
      handoffTimer.current = null;
      open();
    }, duration.reveal);
  }, [sheetsOnly, closeDetails]);
  const netWorthVisible = sheetsOnly ? netWorthOpen : showNetWorth;
  const closeNetWorth = useCallback(() => {
    if (sheetsOnly) onCloseNetWorth?.();
    else setShowNetWorth(false);
  }, [sheetsOnly, onCloseNetWorth]);
  const anyPanelOpen = showCash || showPerks || showTraits || showModifiers || showMindset || showKarma;

  const activePerks = useMemo(() => allPerks.filter(p => perks?.[p.id as keyof typeof perks]), [perks]);
  
  /**
   * The Traits panel. Every line is DERIVED from what the game does, through
   * `lib/mindset/characterTraits.ts`.
   *
   * It used to be a hand-written table of bonuses nothing applied: "healthy"
   * promised "+15% salary bonus, +8 energy per week, Immunity to sickness"
   * (payroll has no stat term, there is no weekly energy grant, and illness
   * rolls at any health), and the scenario traits it listed - read from
   * `scenario.start.traits`, so an heir inherited the founder's - were written
   * to `activeTraits` and read by nothing. Stat traits now describe job
   * performance, illness risk and recovery, the happiness curve and the
   * zero-stat rule as the tick applies them; scenario traits describe the real
   * start and street-job effects they now have, and only for the life that
   * holds them.
   */
  const traitEntries = useMemo(
    () => traitPanelEntries({ activeTraits: gameState.activeTraits, stats }),
    [gameState.activeTraits, stats],
  );

  const weeklyModifiers = useMemo(() => {
    const modifiers: { label: string; changes: Record<string, number> }[] = [];

    /**
     * C-4. There used to be a "Sickness" row here, claiming -10 health,
     * -15 energy and -10 happiness per week whenever health fell to 30.
     *
     * No tick ever applied it. The weekly health change is a flat decay
     * (`effectiveDecayRate * 0.6` in the week loop) that does not vary with
     * how low health already is, and the only health-driven death is health
     * at ZERO for four consecutive weeks. Nothing in `actions/weekly/`, in
     * `applyDiseases`, or in the week loop keys off a 30 threshold at all.
     *
     * It is removed rather than implemented. A -10 health/week penalty that
     * switches on at 30 is a compounding death spiral, and no save has ever
     * behaved that way - inventing it to match a label would be a balance
     * change disguised as a bug fix. The card also warns about this exact
     * state honestly a few lines down: `healthIssues` raises "Low health"
     * on the SAME `health <= 30` test, with the fix attached and no invented
     * numbers. This row was false and redundant with it.
     *
     * Everything left in this list is a real, applied weekly effect.
     */
    const activeDietPlan = (dietPlans || []).find(plan => plan.active);
    if (activeDietPlan) {
      /**
       * The COST is per day and the tick charges seven of them; the GAINS are
       * already per week and the tick applies each exactly once
       * (`applyDietPlan.ts`, one call site per tick). Multiplying both by 7 was
       * right for one and wrong for the other three.
       *
       * The Athlete Diet ($10,000/day) advertised "+84 health, +56 energy, +35
       * happiness per week" against an actual +12 / +8 / +5 - a stat pump one
       * seventh the size of the number on the card, at a correctly-stated
       * price. Same shape as the Family Income x7 a player reported.
       */
      const changes: Record<string, number> = {
        money: -activeDietPlan.dailyCost * 7,
        health: activeDietPlan.healthGain,
        energy: activeDietPlan.energyGain,
      };
      if (activeDietPlan.happinessGain) {
        changes.happiness = activeDietPlan.happinessGain;
      }
      modifiers.push({
        label: `${activeDietPlan.name} Diet`,
        changes,
      });
    }

    return modifiers;
    // `stats.health` was a dependency only for the removed Sickness row. It
    // decays every tick, so keeping it here rebuilt this list on every week
    // advance for a body that no longer reads it.
  }, [dietPlans]);

  // Health issues surfaced passively on the player card. This replaces the
  // interruptive week-advance popups (sickness modal + zero-stat warning):
  // every active problem is listed here alongside how to fix it.
  const perksCount = activePerks.length;
  const karmaScore = typeof gameState.karma?.score === 'number' && isFinite(gameState.karma.score) ? gameState.karma.score : 0;
  const karmaTier = getKarmaTier(karmaScore);
  const karmaLabel = getKarmaLabel(karmaTier);
  const karmaColor = getKarmaColor(karmaTier);
  const karmaLines = karmaEffectLines(gameState.karma);
  const traitsCount = traitEntries.length;

  const capitalize = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  // Equipped Legacy Pass cosmetics: frame → avatar ring color, theme → glow tint.
  const equippedFrame = gameState.equippedCosmetics?.frame
    ? getCosmetic(gameState.equippedCosmetics.frame)
    : undefined;
  const equippedTheme = gameState.equippedCosmetics?.theme
    ? getCosmetic(gameState.equippedCosmetics.theme)
    : undefined;

  // The one number that moves week to week rides under net worth, signed
  // and coloured by direction; the breakdown stays one tap away in Details.
  const cashFlowLabel = `${cashFlow >= 0 ? '+' : '-'}${formatMoney(Math.abs(cashFlow))}`;
  const cashFlowColor = cashFlow > 0 ? colors.palette.successLight : cashFlow < 0 ? accent.dangerText : uiPalette.muted;

  const detailsBody = (
      <>
        <Text style={[styles.stripMeta, styles.scenarioNote]}>
          Starting scenario: {scenario?.title || t('common.unknown')}
        </Text>
        <View style={styles.statsGrid}>
          <View style={styles.statItem}>
            <Text style={[styles.statLabel, styles.statLabelDark]}>
              {t('game.age')}
            </Text>
            <Text style={[styles.statValue, styles.statValueDark]} numberOfLines={1}>
              {Math.floor(date?.age ?? 18)}
            </Text>
            {youthPills > 0 && (
              <Pressable accessibilityRole="button"
                style={({ pressed }) => [styles.youthPillButton, pressed && { opacity: PRESSED_OPACITY }]}
                onPress={() => openAfterDetails(() => setShowYouthPillModal(true))}
                accessibilityLabel={`Youth Pills: ${youthPillCountLabel(youthPills, gameState.settings?.unlimitedYouthPills)}`}
                accessibilityHint={
                  youthPillUseful
                    ? 'Opens the Youth Pill sheet'
                    : `You are already ${youthPillAge}, so a pill would not change your age`
                }
              >
                <Image
                  source={studioNightArt.pill.base}
                  style={styles.youthPillIcon}
                  resizeMode="contain"
                />
                <Text style={styles.youthPillButtonText}>
                  {youthPillCountLabel(youthPills, gameState.settings?.unlimitedYouthPills)}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statLabel, styles.statLabelDark]}>
              {t('game.sex')}
            </Text>
            <Text style={[styles.statValue, styles.statValueDark]} numberOfLines={1}>
              {capitalize(sex)}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statLabel, styles.statLabelDark]}>
              {t('game.relationshipStatus')}
            </Text>
            <Text style={[styles.statValue, styles.statValueDark]} numberOfLines={1}>
              {relationshipStatus}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statLabel, styles.statLabelDark]}>
              {t('game.job')}
            </Text>
            <Text style={[styles.statValue, styles.statValueDark]} numberOfLines={1}>
              {job}
            </Text>
          </View>
          <View style={styles.statItem}>
            <Text style={[styles.statLabel, styles.statLabelDark]}>
              Reputation
            </Text>
            <Text
              style={[styles.statValue, styles.statValueDark, { color: reputationStanding.color }]}
              numberOfLines={1}
            >
              {reputationValue} · {reputationStanding.label}
            </Text>
          </View>
        </View>
      <View style={[styles.list, { backgroundColor: colors.dark.surfaceInset }]}>
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowCash(true)}>
          <View style={styles.listItemContent}>
            <DollarSign size={20} color="#10B981" />
            <Text style={[styles.listLabel, styles.listLabelDark]}>
              {t('game.weeklyCashFlow')}: {formatMoney(cashFlow)}
            </Text>
          </View>
          <ChevronRight size={20} color={uiPalette.muted} />
        </Pressable>
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowPerks(true)}>
          <View style={styles.listItemContent}>
            <Star size={20} color="#F59E0B" />
            <Text style={[styles.listLabel, styles.listLabelDark]}>
              {perksCount} {t('game.perks')}
            </Text>
          </View>
          <ChevronRight size={20} color={uiPalette.muted} />
        </Pressable>
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowTraits(true)}>
          <View style={styles.listItemContent}>
            <Heart size={20} color="#EF4444" />
            <Text style={[styles.listLabel, styles.listLabelDark]}>
              {traitsCount} {t('game.traits')}
            </Text>
          </View>
          <ChevronRight size={20} color={uiPalette.muted} />
        </Pressable>
        {gameState.mindset?.activeTraitId && (
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowMindset(true)}>
            <View style={styles.listItemContent}>
              <Brain size={20} color="#8B5CF6" />
              <Text style={[styles.listLabel, styles.listLabelDark]}>
                Mindset: {MINDSET_TRAITS.find(t => t.id === gameState.mindset?.activeTraitId)?.name || 'Unknown'}
              </Text>
            </View>
            <ChevronRight size={20} color={uiPalette.muted} />
          </Pressable>
        )}
        {/* LATE-15: karma moved election odds, bond growth, street-crime
            success and scandal risk with no surface at all. */}
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowKarma(true)}>
          <View style={styles.listItemContent}>
            <Scale size={20} color={karmaColor} />
            <Text style={[styles.listLabel, styles.listLabelDark]}>
              Karma: {karmaLabel}
            </Text>
          </View>
          <ChevronRight size={20} color={uiPalette.muted} />
        </Pressable>
        {hasRememberedLives(gameState.previousLives, archivedLifeCount) && (
          <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => openAfterDetails(() => setShowLegacyTimeline(true))}>
            <View style={styles.listItemContent}>
              <History size={20} color="#8B5CF6" />
              <Text style={[styles.listLabel, styles.listLabelDark]}>
                {(gameState.previousLives?.length ?? 0) > 0
                  ? `Legacy Timeline (${gameState.previousLives!.length} generation${gameState.previousLives!.length !== 1 ? 's' : ''})`
                  : `Remembered lives (${archivedLifeCount})`}
              </Text>
            </View>
            <ChevronRight size={20} color={uiPalette.muted} />
          </Pressable>
        )}
        <Pressable accessibilityRole="button" style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]} onPress={() => setShowModifiers(true)}>
          <View style={styles.listItemContent}>
            <TrendingUp size={20} color="#3B82F6" />
            <Text style={[styles.listLabel, styles.listLabelDark]}>
              {t('game.weeklyModifiers')}
            </Text>
          </View>
          <ChevronRight size={20} color={uiPalette.muted} />
        </Pressable>
      </View>
      </>
  );

  const infoPanels = (
    <>
      <InfoModal
        visible={showCash}
        title={t('game.weeklyCashFlow')}
        onClose={() => setShowCash(false)}
        darkMode={isDarkMode}
        t={t}
      >
        {/* Only BUILD the heavy cash-flow breakdown (these IIFEs walk every
            property/loan/vehicle/miner) when the modal is actually open -
            otherwise this whole subtree was computed on every home-tab render. */}
        {showCash && (
        <>
        <View style={styles.modalSection}>
          <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
            Income sources
          </Text>
          <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
            <DollarSign size={scale(18)} color="#10B981" />
            <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
              Job income: {formatMoney(jobIncome)}
            </Text>
          </View>
          {retirementIncome > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <DollarSign size={scale(18)} color="#10B981" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Retirement pension: {formatMoney(retirementIncome)}
              </Text>
            </View>
          )}
          {partnerIncome > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <DollarSign size={scale(18)} color="#10B981" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Partner income: {formatMoney(partnerIncome)}
              </Text>
            </View>
          )}
          <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
            <DollarSign size={scale(18)} color="#10B981" />
            <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
              Passive income: {formatMoney(passive)}
            </Text>
          </View>
        </View>

        <View style={styles.modalSection}>
          <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
            Passive breakdown
          </Text>
          {passiveInfo.breakdown.stocks > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <TrendingUp size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Stocks: {formatMoney(passiveInfo.breakdown.stocks)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.realEstate > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Home size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                  Real estate: {formatMoney(passiveInfo.breakdown.realEstate)}
                </Text>
                {/* MP08: this line is the deterministic list-rent base. The tick
                    pays REALIZED tenant rent (occupancy, cycle variance, carrying
                    costs) through `runRealEstateWeeklyTick`, so the week's actual
                    figure can differ. Label the estimate rather than implying
                    parity the projection cannot have. */}
                <Text
                  style={[
                    styles.modalSubText,
                    isDarkMode && styles.modalSubTextDark,
                    { fontSize: fontScale(11), opacity: 0.75 },
                  ]}
                >
                  Estimate; actual rent varies with occupancy
                </Text>
              </View>
            </View>
          )}
          {passiveInfo.breakdown.companies > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Building2 size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Companies: {formatMoney(passiveInfo.breakdown.companies)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.cryptoMining > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                ₿ Crypto Mining: {formatMoney(passiveInfo.breakdown.cryptoMining)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.socialMedia > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Smartphone size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Social media: {formatMoney(passiveInfo.breakdown.socialMedia)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.patents > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <FlaskConical size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Patents: {formatMoney(passiveInfo.breakdown.patents)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.businessOpportunities > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Sparkles size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Business opportunities: {formatMoney(passiveInfo.breakdown.businessOpportunities)}
              </Text>
            </View>
          )}
          {/* Office pay is reported under Job Income above and netted out of
              `passive`, so it must not also appear here - the breakdown would
              list money the section total no longer contains. */}
          {luxuryYield > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Sparkles size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Luxury yield: {formatMoney(luxuryYield)}
              </Text>
            </View>
          )}
          {passiveInfo.breakdown.gamingStreaming > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Gamepad2 size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Gaming/Streaming: {formatMoney(passiveInfo.breakdown.gamingStreaming)}
              </Text>
            </View>
          )}
          {membershipIncome > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Gamepad2 size={14} color={isDarkMode ? uiPalette.muted : uiPalette.lightMuted} />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Channel memberships: {formatMoney(membershipIncome)}
              </Text>
            </View>
          )}
          {passiveInfo.skillBonus > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Sparkles size={14} color="#10B981" />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Wealth Mastery: +{formatMoney(passiveInfo.skillBonus)}
              </Text>
            </View>
          )}
          {/*
            The rows above are per-source figures after their own caps but
            BEFORE the net-worth soft cap, which above $10M can remove most of
            the total. Leaving that out is what made the drag invisible: the
            rows added up to one number and the paycheck paid another, with
            nothing on screen explaining the gap. Name it, then restate the
            total the tick actually credits.
          */}
          {passiveInfo.overhead > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <TrendingUp size={14} color="#EF4444" />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Operating overhead: -{formatMoney(passiveInfo.overhead)} ({Math.round(passiveInfo.efficiency * 100)}% efficiency above $10M net worth)
              </Text>
            </View>
          )}
          {passiveInfo.overhead > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <DollarSign size={14} color="#10B981" />
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                Passive after overhead: {formatMoney(passiveInfo.total)}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.modalSection}>
          <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
            Expenses
          </Text>
          
          {/* Total Expenses */}
          <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
            <DollarSign size={scale(18)} color="#EF4444" />
            <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
              Total expenses: {formatMoney(expenses)}
            </Text>
          </View>
          
          {/* Arrears, listed first because the tick pays them first. Standing
              debt is settled off the top of cash + income before this week's
              bills, so omitting it made the Cash Flow optimistic. */}
          {expenseInfo.breakdown.arrears > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <DollarSign size={scale(18)} color="#F59E0B" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Arrears (old debt): {formatMoney(expenseInfo.breakdown.arrears)}
              </Text>
            </View>
          )}

          {/* Property Upkeep - Individual Properties */}
          {expenseInfo.breakdown.upkeep > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Home size={scale(18)} color="#EF4444" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Property upkeep: {formatMoney(expenseInfo.breakdown.upkeep)}
                </Text>
              </View>
              {(() => {
                const propertyExpenses: { name: string; cost: number }[] = [];
                const realEstate = gameState.realEstate || [];

                realEstate.forEach(property => {
                  if (!property || !property.owned) return;
                  const upgradeLevel = typeof property.upgradeLevel === 'number' && isFinite(property.upgradeLevel) && property.upgradeLevel >= 0 ? property.upgradeLevel : 0;
                  const tier = getUpgradeTier(upgradeLevel) || getUpgradeTier(0);
                  if (!tier) return;
                  
                  const propertyUpkeep = typeof property.upkeep === 'number' && isFinite(property.upkeep) && property.upkeep >= 0 ? property.upkeep : 0;
                  const tierUpkeepBonus = getUpgradeUpkeepBonus(tier, property);
                  const totalUpkeep = propertyUpkeep + tierUpkeepBonus;
                  
                  if (isFinite(totalUpkeep) && totalUpkeep > 0) {
                    propertyExpenses.push({
                      name: property.name || property.id,
                      cost: totalUpkeep,
                    });
                  }
                });
                
                return propertyExpenses.length > 0 ? (
                  <View style={styles.modalSubSection}>
                    {propertyExpenses.map((prop, idx) => {
                      const property = realEstate.find(p => (p.name || p.id) === prop.name);
                      const upgradeLevel = property ? (typeof property.upgradeLevel === 'number' && isFinite(property.upgradeLevel) && property.upgradeLevel >= 0 ? property.upgradeLevel : 0) : 0;
                      const propertyUpkeep = property ? (typeof property.upkeep === 'number' && isFinite(property.upkeep) && property.upkeep >= 0 ? property.upkeep : 0) : 0;
                      const tier = property ? (getUpgradeTier(upgradeLevel) || getUpgradeTier(0)) : null;
                      const tierUpkeepBonus = tier && property ? getUpgradeUpkeepBonus(tier, property) : 0;
                      
                      return (
                        <View key={idx} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                          <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                            • {prop.name}: {formatMoney(prop.cost)}/week
                          </Text>
                          {(propertyUpkeep > 0 || tierUpkeepBonus > 0) && (
                            <View style={styles.modalSubItemDetails}>
                              {propertyUpkeep > 0 && (
                                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                  {'  '}Base upkeep: {formatMoney(propertyUpkeep)}/week
                                </Text>
                              )}
                              {tierUpkeepBonus > 0 && (
                                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                  {'  '}Upgrade tier {upgradeLevel} bonus: {formatMoney(tierUpkeepBonus)}/week
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                ) : null;
              })()}
            </>
          )}

          {/* Property Tax - the named, wealth-scaling bill (1.2%/yr of value,
              lib/realEstate/carryingCosts.ts). Charged by the tick through the
              housing bills line; shown as its OWN row so buying a home never
              reads as "upkeep quietly jumped". */}
          {expenseInfo.breakdown.propertyTax > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Home size={scale(18)} color="#EF4444" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Property tax: {formatMoney(expenseInfo.breakdown.propertyTax)}
                </Text>
              </View>
              <View style={styles.modalSubSection}>
                {(gameState.realEstate || [])
                  .filter((property) => property?.owned && propertyTaxWeekly(property) > 0)
                  .map((property, idx) => (
                    <View key={idx} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                      <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                        • {property.name || property.id}: {formatMoney(propertyTaxWeekly(property))}/week
                      </Text>
                    </View>
                  ))}
              </View>
            </>
          )}
          
          {/* Loan Payments - Individual Loans */}
          {expenseInfo.breakdown.loans > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <CreditCard size={scale(18)} color="#EF4444" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Loan payments: {formatMoney(expenseInfo.breakdown.loans)}
                </Text>
              </View>
              {(() => {
                const loanExpenses = (gameState.loans || []).flatMap((loan, index) => {
                  const terms = getWeeklyLoanPayment(loan);
                  return terms.paymentDue > 0 ? [{
                    id: loan.id,
                    name: loan.name || `Loan #${index + 1}`,
                    cost: terms.paymentDue,
                    remaining: terms.remaining,
                    interestRate: terms.aprDecimal * 100,
                  }] : [];
                });

                return loanExpenses.length > 0 ? (
                  <View style={styles.modalSubSection}>
                    {loanExpenses.map((loan, idx) => {
                      const { remaining, interestRate } = loan;
                      return (
                        <View key={`${loan.id}-${idx}`} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                          <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                            • {loan.name}: {formatMoney(loan.cost)}/week
                          </Text>
                          {(remaining > 0 || interestRate > 0) && (
                            <View style={styles.modalSubItemDetails}>
                              {remaining > 0 && (
                                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                  {'  '}Remaining balance: {formatMoney(remaining)}
                                </Text>
                              )}
                              {interestRate > 0 && (
                                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                  {'  '}Interest rate: {interestRate.toFixed(2)}% APR
                                </Text>
                              )}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                ) : null;
              })()}
            </>
          )}
          
          {/* Mining Power, paid from mined crypto, not cash. The tick deducts
              it inside `applyMiningCryptos`, so it is deliberately NOT in the
              cash total above; it stays visible as an economic cost with an
              explicit label rather than reading as an unpaid cash bill. */}
          {expenseInfo.breakdown.miningPower > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Zap size={scale(18)} color="#F59E0B" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Mining power (paid from mined crypto): {formatMoney(expenseInfo.breakdown.miningPower)}
                </Text>
              </View>
              {(() => {
                // Warehouse rigs only - company miner power is now CHARGED
                // (netted inside the company mining income row in
                // `calcWeeklyPassiveIncome`), so it no longer appears in the
                // expense breakdown: the passive-income figure is already net
                // of it, and listing it here too would double-count. The rate
                // and per-miner power table come from the one shared source,
                // `lib/economy/minerPower.ts` - this block used to carry its
                // own literal copies at rates the tick never charged.
                const miningExpenses: { name: string; cost: number; power?: number; miners?: { type: string; count: number; power: number }[] }[] = [];

                if (gameState.warehouse?.miners && Object.keys(gameState.warehouse.miners).length > 0) {
                  const weeklyPowerCost = minerFleetWeeklyPowerCost(gameState.warehouse.miners);
                  if (weeklyPowerCost > 0) {
                    const minerCounts: { type: string; count: number; power: number }[] = [];
                    let totalPower = 0;
                    Object.entries(gameState.warehouse.miners).forEach(([id, count]) => {
                      const minerPower = MINER_POWER_UNITS[id] || 0;
                      const minerCount = typeof count === 'number' && isFinite(count) && count >= 0 ? count : 0;
                      if (minerCount > 0 && minerPower > 0) {
                        totalPower += minerPower * minerCount;
                        minerCounts.push({
                          type: id.charAt(0).toUpperCase() + id.slice(1),
                          count: minerCount,
                          power: minerPower * minerCount,
                        });
                      }
                    });

                    miningExpenses.push({
                      name: 'Warehouse Mining',
                      cost: weeklyPowerCost,
                      power: totalPower,
                      miners: minerCounts,
                    });
                  }
                }

                return miningExpenses.length > 0 ? (
                  <View style={styles.modalSubSection}>
                    {miningExpenses.map((mining, idx) => (
                      <View key={idx} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                        <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                          • {mining.name}: {formatMoney(mining.cost)}/week
                        </Text>
                        {mining.power && mining.power > 0 && (
                          <View style={styles.modalSubItemDetails}>
                            <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                              {'  '}Total power consumption: {mining.power.toLocaleString('en-US')} kW
                            </Text>
                            {mining.miners && mining.miners.length > 0 && (
                              <>
                                {mining.miners.map((miner, mIdx) => (
                                  <Text key={mIdx} style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                    {'  '}{miner.type} miners: {miner.count}x ({miner.power.toLocaleString('en-US')} kW each)
                                  </Text>
                                ))}
                              </>
                            )}
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ) : null;
              })()}
            </>
          )}
          
          {/* Vehicle Costs - Individual Vehicles */}
          {expenseInfo.breakdown.vehicles > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Car size={scale(18)} color="#EF4444" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Vehicle costs: {formatMoney(expenseInfo.breakdown.vehicles)}
                </Text>
              </View>
              {(() => {
                const vehicleExpenses: { name: string; maintenance: number; fuel: number; insurance: number; total: number }[] = [];
                const vehicles = gameState.vehicles || [];
                
                vehicles.forEach(vehicle => {
                  if (!vehicle) return;
                  
                  const maintenanceCost = typeof vehicle.weeklyMaintenanceCost === 'number' && isFinite(vehicle.weeklyMaintenanceCost) && vehicle.weeklyMaintenanceCost >= 0 ? vehicle.weeklyMaintenanceCost : 0;
                  // Fuel is paid at the pump (Refuel), not billed weekly (LIFE-7).
                  const fuelCost = 0;
                  const insuranceCost = (vehicle.insurance?.active && typeof vehicle.insurance.monthlyCost === 'number' && isFinite(vehicle.insurance.monthlyCost) && vehicle.insurance.monthlyCost >= 0) ? Math.round(vehicle.insurance.monthlyCost / 4) : 0;
                  
                  const total = maintenanceCost + fuelCost + insuranceCost;
                  if (total > 0) {
                    vehicleExpenses.push({
                      name: vehicle.name || vehicle.id,
                      maintenance: maintenanceCost,
                      fuel: fuelCost,
                      insurance: insuranceCost,
                      total: total,
                    });
                  }
                });
                
                return vehicleExpenses.length > 0 ? (
                  <View style={styles.modalSubSection}>
                    {vehicleExpenses.map((vehicle, idx) => (
                      <View key={idx} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                        <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                          • {vehicle.name}: {formatMoney(vehicle.total)}/week
                        </Text>
                        {(vehicle.maintenance > 0 || vehicle.fuel > 0 || vehicle.insurance > 0) && (
                          <View style={styles.modalSubItemDetails}>
                            {vehicle.maintenance > 0 && (
                              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                {'  '}Maintenance: {formatMoney(vehicle.maintenance)}/wk
                              </Text>
                            )}
                            {vehicle.fuel > 0 && (
                              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                {'  '}Fuel: {formatMoney(vehicle.fuel)}/wk {gameState.activeVehicleId === vehicles.find(v => (v.name || v.id) === vehicle.name)?.id ? '(Active)' : ''}
                              </Text>
                            )}
                            {vehicle.insurance > 0 && (
                              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { fontSize: fontScale(13) }]}>
                                {'  '}Insurance: {formatMoney(vehicle.insurance)}/wk
                              </Text>
                            )}
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                ) : null;
              })()}
            </>
          )}
          
          {/* Diet Plan Costs */}
          {expenseInfo.breakdown.dietPlans > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Utensils size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Diet plan: {formatMoney(expenseInfo.breakdown.dietPlans)}
              </Text>
              {(() => {
                const activeDietPlan = (gameState.dietPlans || []).find(plan => plan && plan.active);
                if (activeDietPlan) {
                  return (
                    <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark, { marginTop: scale(4), fontSize: fontScale(13) }]}>
                      {activeDietPlan.name} ({formatMoney(activeDietPlan.dailyCost)}/day × 7 = {formatMoney(activeDietPlan.dailyCost * 7)}/week)
                    </Text>
                  );
                }
                return null;
              })()}
            </View>
          )}
          
          {/* Rent Costs */}
          {expenseInfo.breakdown.rent > 0 && (
            <>
              <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Home size={scale(18)} color="#EF4444" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  Rent: {formatMoney(expenseInfo.breakdown.rent)}
                </Text>
              </View>
              {(() => {
                const rentExpenses: { name: string; cost: number }[] = [];
                const realEstate = gameState.realEstate || [];
                
                realEstate.forEach(property => {
                  if (!property) return;
                  if ('status' in property && property.status === 'rented' && !property.owned) {
                    const propertyPrice = typeof property.price === 'number' && isFinite(property.price) && property.price >= 0 ? property.price : 0;
                    if (propertyPrice > 0) {
                      const rent = Math.round(propertyPrice * PLAYER_RENT_RATE_WEEKLY);
                      if (isFinite(rent) && rent > 0) {
                        rentExpenses.push({
                          name: property.name || property.id,
                          cost: rent,
                        });
                      }
                    }
                  }
                });
                
                return rentExpenses.length > 0 ? (
                  <View style={styles.modalSubSection}>
                    {rentExpenses.map((rent, idx) => (
                      <View key={idx} style={[styles.modalSubItem, isDarkMode && styles.modalSubItemDark]}>
                        <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                          • {rent.name}: {formatMoney(rent.cost)}/week
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null;
              })()}
            </>
          )}

          {/* The five lines the tick charges that this breakdown never named.
              Luxury, pets and subscriptions were missing from the TOTAL as well
              - a full collection alone owes $556,820/wk - while student loans
              and income tax were counted in the total but had no row, so the
              itemisation did not add up to the number above it. */}
          {expenseInfo.breakdown.luxury > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Sparkles size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Luxury upkeep: {formatMoney(expenseInfo.breakdown.luxury)}
              </Text>
            </View>
          )}
          {expenseInfo.breakdown.pets > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Heart size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Pet food: {formatMoney(expenseInfo.breakdown.pets)}
              </Text>
            </View>
          )}
          {expenseInfo.breakdown.subscriptions > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Smartphone size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Subscriptions: {formatMoney(expenseInfo.breakdown.subscriptions)}
              </Text>
            </View>
          )}
          {expenseInfo.breakdown.studentLoans > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <CreditCard size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Student loans: {formatMoney(expenseInfo.breakdown.studentLoans)}
              </Text>
            </View>
          )}
          {expenseInfo.breakdown.incomeTax > 0 && (
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <DollarSign size={scale(18)} color="#EF4444" />
              <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                Income tax: {formatMoney(expenseInfo.breakdown.incomeTax)}
              </Text>
            </View>
          )}
        </View>
        </>
        )}
      </InfoModal>
      <InfoModal
        visible={showPerks}
        title={t('game.perks')}
        onClose={() => setShowPerks(false)}
        darkMode={isDarkMode}
        t={t}
      >
        {activePerks.length > 0 ? (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              Active perks ({activePerks.length})
            </Text>
            {activePerks.map(p => (
              <View key={p.id} style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Star size={scale(18)} color="#F59E0B" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  {p.title}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              No active perks
            </Text>
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                {t('game.noPerks')}
              </Text>
            </View>
          </View>
        )}
      </InfoModal>

      <InfoModal
        visible={showTraits}
        title={t('game.traits')}
        onClose={() => setShowTraits(false)}
        darkMode={isDarkMode}
        t={t}
      >
        {traitEntries.length > 0 ? (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              Character traits ({traitEntries.length})
            </Text>
            {traitEntries.map(entry => (
              <View key={entry.id} style={[styles.traitContainer, isDarkMode && styles.traitContainerDark]}>
                <View style={styles.traitHeader}>
                  <Heart size={scale(18)} color="#EF4444" />
                  <Text style={[styles.traitName, isDarkMode && styles.traitNameDark]}>
                    {entry.name}
                  </Text>
                </View>
                <View style={styles.traitBonuses}>
                  {entry.lines.map((line, index) => (
                    <View key={index} style={styles.bonusItem}>
                      <Text style={[styles.bonusText, isDarkMode && styles.bonusTextDark]}>
                        {line}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              No character traits
            </Text>
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                No traits acquired yet
              </Text>
            </View>
          </View>
        )}
      </InfoModal>

      <InfoModal
        visible={showMindset}
        title="Mindset"
        onClose={() => setShowMindset(false)}
        darkMode={isDarkMode}
        t={t}
      >
        {activeMindsetIds(gameState).length > 0 ? (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              Active mindset
            </Text>
            {(() => {
              // The canonical reader (the same one every system applies), so the
              // Mindset shown here is the Mindset in force.
              const activeId = activeMindsetIds(gameState)[0];
              const activeMindset = MINDSET_TRAITS.find(t => t.id === activeId);
              if (!activeMindset) return null;
              const live = mindsetEffects(gameState);

              return (
                <View style={[styles.traitContainer, isDarkMode && styles.traitContainerDark]}>
                  <View style={styles.traitHeader}>
                    <Brain size={scale(18)} color="#8B5CF6" />
                    <Text style={[styles.traitName, isDarkMode && styles.traitNameDark]}>
                      {activeMindset.name}
                    </Text>
                  </View>
                  <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                    {activeMindset.tagline}
                  </Text>
                  <View style={styles.traitBonuses}>
                    {/* Generated from the Mindset table: exactly what the game applies. */}
                    {mindsetEffectLines(activeMindset.id).map((line) => (
                      <View key={line.text} style={styles.bonusItem}>
                        <Text style={[styles.bonusText, { color: line.upside ? accent.success : accent.warning }]}>
                          {line.upside ? '+ ' : '− '}{line.text}
                        </Text>
                      </View>
                    ))}
                    {live.restless && (
                      <View style={styles.bonusItem}>
                        <Text style={[styles.bonusText, { color: accent.warning }]}>
                          Restless right now: {weeksWithoutTrip(gameState)} weeks since your last trip.
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              );
            })()}
          </View>
        ) : (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              No active mindset
            </Text>
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                No mindset is active. You can pick one on the Perks step when you start a new life; an heir keeps their parent's mindset.
              </Text>
            </View>
          </View>
        )}
      </InfoModal>

      <InfoModal
        visible={showKarma}
        title="Karma"
        onClose={() => setShowKarma(false)}
        darkMode={isDarkMode}
        t={t}
      >
        <View style={styles.modalSection}>
          <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
            {karmaLabel} ({Math.round(karmaScore)})
          </Text>
          <View style={[styles.traitContainer, isDarkMode && styles.traitContainerDark]}>
            <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
              Karma runs from -100 to 100 and moves with the choices you make: charity, honesty, crime and loyalty.
            </Text>
            <View style={styles.traitBonuses}>
              {/* Generated from the modifiers the game applies (lib/karma). */}
              {karmaLines.length > 0 ? karmaLines.map((line) => (
                <View key={line.text} style={styles.bonusItem}>
                  <Text style={[styles.bonusText, { color: line.upside ? accent.success : accent.warning }]}>
                    {line.upside ? '+ ' : '− '}{line.text}
                  </Text>
                </View>
              )) : (
                <View style={styles.bonusItem}>
                  <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                    Neutral karma changes nothing right now.
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </InfoModal>

      <InfoModal
        visible={showModifiers}
        title={t('game.weeklyModifiers')}
        onClose={() => setShowModifiers(false)}
        darkMode={isDarkMode}
        t={t}
      >
        {weeklyModifiers.length > 0 ? (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              Active modifiers ({weeklyModifiers.length})
            </Text>
            {weeklyModifiers.map(mod => (
              <View key={mod.label} style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <TrendingUp size={scale(18)} color="#3B82F6" />
                <Text style={[styles.modalText, isDarkMode && styles.modalTextDark]}>
                  {mod.label}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              No active modifiers
            </Text>
            <View style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
              <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                No modifiers this week
              </Text>
            </View>
          </View>
        )}
        
        {weeklyModifiers.length > 0 && (
          <View style={styles.modalSection}>
            <Text style={[styles.modalSectionTitle, isDarkMode && styles.modalSectionTitleDark]}>
              Effects breakdown
            </Text>
            {weeklyModifiers.map(mod => (
              <View key={`${mod.label}-effects`} style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                <Text style={[styles.modalSubText, isDarkMode && styles.modalSubTextDark]}>
                  <Text style={{ fontWeight: '600' }}>{mod.label}:</Text>
                </Text>
                {Object.entries(mod.changes).map(([stat, value]) => {
                  const formattedValue =
                    stat === 'money'
                      ? formatMoney(Math.abs(value))
                      : Math.abs(value);
                  return (
                    <View key={stat} style={[styles.modalItem, isDarkMode && styles.modalItemDark]}>
                      <Text
                        style={[
                          styles.modalSubText,
                          isDarkMode && styles.modalSubTextDark,
                          value >= 0 ? styles.positiveText : styles.negativeText,
                        ]}
                      >
                        {`${stat.charAt(0).toUpperCase() + stat.slice(1)}: ${
                          value > 0 ? '+' : ''
                        }${formattedValue}`}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
          </View>
        )}
      </InfoModal>

    </>
  );

  const prestigeLevel = gameState?.prestige?.prestigeLevel ?? 0;

  return (
    <View style={sheetsOnly ? undefined : styles.cardContainer}>
      {sheetsOnly && (
        <Sheet
          visible={detailsOpen}
          // Android back inside an info panel steps back to the list, like the
          // visible back chevron, instead of closing the whole sheet (review N5).
          onClose={anyPanelOpen ? closeAllPanels : closeDetails}
          title="Details"
          testID="identity-details-sheet"
          hero={
            <View
              style={[styles.avatar, equippedFrame ? { borderColor: equippedFrame.color } : null]}
            >
              <CharacterAvatar
                source={userProfile}
                seed={name}
                sex={sex}
                age={date?.age ?? 0}
                size={scale(72)}
                circular={false}
                alive
              />
            </View>
          }
        >
          <EmbeddedPanelContext.Provider value>
            {anyPanelOpen ? infoPanels : (
              <>
                <Text style={[styles.name, styles.nameDark]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  {name}
                </Text>
                <Text style={styles.stripMeta} numberOfLines={2}>
                  Age {Math.floor(date?.age ?? 18)} · {job} · {relationshipStatus}
                </Text>
                {(gameState?.loginStreak ?? 0) >= 2 && (
                  <View style={styles.streakBadge}>
                    <Flame size={fontScale(12)} color={accent.amber} />
                    <Text style={styles.streakBadgeText}>
                      {t('game.loginStreak')}: {countOf(gameState.loginStreak ?? 0, 'day')}
                    </Text>
                  </View>
                )}
                {prestigeLevel > 0 && onOpenPrestigeShop && (
                  <Pressable
                    style={({ pressed }) => [styles.listItem, pressed && { opacity: PRESSED_OPACITY }]}
                    onPress={() => openAfterDetails(onOpenPrestigeShop)}
                    accessibilityRole="button"
                    accessibilityLabel={`Prestige level ${prestigeLevel}`}
                    accessibilityHint="Opens the Prestige Shop"
                  >
                    <View style={styles.listItemContent}>
                      <Crown size={20} color={accent.warning} />
                      <Text style={[styles.listLabel, styles.listLabelDark]}>Prestige {prestigeLevel} · Shop</Text>
                    </View>
                    <ChevronRight size={20} color={uiPalette.muted} />
                  </Pressable>
                )}
                {detailsBody}
              </>
            )}
          </EmbeddedPanelContext.Provider>
        </Sheet>
      )}
      {!sheetsOnly && (<>
      {/* A strip, not a hero. This card used to open the feed with a centred
          80pt avatar, a 2xl name and five equal tiles - a permanent dominant
          element that never changed with the player's situation, so the one
          thing on Home that SHOULD lead (the goal, the promotion, the crisis)
          sat a full screen down. Identity is orientation: tier 2, left
          aligned, one line of facts, and the one number that moves (net
          worth, with this week's cash flow under it). Everything that is
          reference lives behind Details, closed by default. */}
      <View style={[styles.card, styles.strip, compact && styles.compactStrip]}>
        {/* VIS-21: no LifeLine backdrop here. The strip is text from edge to
            edge (the net-worth row is full width), so there is no column the
            line art could sit in without running behind the numbers. */}
        {!compact && <View style={styles.recordHeader}>
          <Text style={styles.recordLabel}>DeepLife</Text>
          <Text style={styles.recordLabel}>Week {weeksInThisLife(gameState) + 1}</Text>
        </View>}
        <View style={styles.stripAvatar}>
          {/* The ring lives on a wrapper: the avatar is an SVG, so a border on
              the element itself would not follow the circular clip. */}
          <View
            style={[styles.avatar, compact && styles.compactAvatar, equippedFrame ? { borderColor: equippedFrame.color } : null]}
          >
            <CharacterAvatar
              source={userProfile}
              seed={name}
              sex={sex}
              age={date?.age ?? 0}
              size={scale(compact ? 48 : 64)}
              circular={false}
              alive
            />
          </View>
          <View
            style={[styles.avatarGlow, compact && styles.compactAvatarGlow, equippedTheme ? { backgroundColor: withAlpha(equippedTheme.color, 0.2) } : null]}
          />
          {gameState?.prestige?.prestigeLevel !== undefined && (gameState?.prestige?.prestigeLevel ?? 0) > 0 && (
            /* The badge used to be a TouchableOpacity whose onPress was an empty
               body with a comment admitting it did nothing - it dimmed on press
               and read as a button while going nowhere. It now opens the
               Prestige Shop through `onOpenPrestigeShop`, and degrades to a
               plain View when no handler is supplied. */
            onOpenPrestigeShop ? (
              <Pressable
                style={({ pressed }) => [styles.prestigeBadge, pressed && { opacity: 0.8 }]}
                onPress={onOpenPrestigeShop}
                accessibilityRole="button"
                accessibilityLabel={`Prestige level ${gameState?.prestige?.prestigeLevel ?? 0}`}
                accessibilityHint="Opens the Prestige Shop"
              >
                <View style={[styles.prestigeBadgeGradient, { backgroundColor: accent.warning }]}>
                  <Crown size={14} color={uiPalette.white} />
                  <Text style={styles.prestigeBadgeText}>P{gameState?.prestige?.prestigeLevel ?? 0}</Text>
                </View>
              </Pressable>
            ) : (
              <View style={styles.prestigeBadge}>
                <View style={[styles.prestigeBadgeGradient, { backgroundColor: accent.warning }]}>
                  <Crown size={14} color={uiPalette.white} />
                  <Text style={styles.prestigeBadgeText}>P{gameState?.prestige?.prestigeLevel ?? 0}</Text>
                </View>
              </View>
            )
          )}
        </View>
        <View style={[styles.stripText, compact && styles.compactText]}>
          {/* Player-typed name - clamp to one line so a long one cannot push
              the facts under it out of the strip. */}
          <Text style={[styles.name, styles.nameDark]} numberOfLines={1} maxFontSizeMultiplier={1.4}>
            {name}
          </Text>
          <Text style={styles.stripMeta} numberOfLines={2}>
            Age {Math.floor(date?.age ?? 18)} · {job} · {relationshipStatus}
          </Text>
          {/* Login-streak badge - surfaces the daily-reward streak outside the
              popup so loss aversion can do its job. */}
          {(gameState?.loginStreak ?? 0) >= 2 && (
            <View style={styles.streakBadge}>
              <Flame size={fontScale(12)} color="#FB923C" />
              <Text style={styles.streakBadgeText}>
                {t('game.loginStreak')}: {countOf(gameState.loginStreak ?? 0, 'day')}
              </Text>
            </View>
          )}
        </View>
        <Pressable
          style={({ pressed }) => [styles.stripWorth, pressed && { opacity: PRESSED_OPACITY }]}
          onPress={() => setShowNetWorth(true)}
          accessibilityRole="button"
          accessibilityLabel={`${t('game.netWorth')} ${formatMoney(netWorth)}, ${NET_WORTH_SCOPE}. ${PROJECTED_CASH_LABEL} ${cashFlowLabel}`}
          accessibilityHint="Opens the net worth breakdown"
        >
          {/* Stage 0 task B: two different quantities share this row, and
              they used to read as one. The big number is NET WORTH (cash,
              savings and every holding at today's price, minus loans), which
              moves with market prices. The signed number is the PROJECTED
              CASH change for next week (`projectedIncome - expenses`, after
              tax), which knows nothing about prices. "+$9,313/wk forecast"
              sat directly under "Net Worth" while net worth fell, so each
              figure now names what it measures. */}
          <Text style={styles.stripWorthValue} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {formatMoney(netWorth)}
          </Text>
          <Text style={styles.stripWorthLabel} numberOfLines={1}>
            {t('game.netWorth')} ({NET_WORTH_SCOPE})
          </Text>
          <Text style={[styles.stripWorthLabel, styles.stripFlow]} numberOfLines={1}>
            {PROJECTED_CASH_LABEL}{' '}
            <Text style={{ color: cashFlowColor }}>{cashFlowLabel}</Text>
          </Text>
        </Pressable>
      </View>

      {/* Reference, not news: the five identity facts and the breakdown
          rows. Closed on first view - a player who knows their own age and
          sex should not scroll past them to reach the goal card - and the
          Home keeps the life week in the summary. The starting scenario is
          explicitly labelled inside, separate from the player's current job. */}
      <CollapsibleSection
        id="identity.facts"
        title="Details"
        compact
        defaultCollapsed
        summary={compact ? `Week ${weeksInThisLife(gameState) + 1}` : `Starting scenario: ${scenario?.title || t('common.unknown')}`}
        style={compact ? styles.compactDetails : undefined}
      >
        {detailsBody}
      </CollapsibleSection>
      </>)}

      {/* Health issues moved to the Health screen (components/health/
          HealthIssuesCard) - "how healthy am I?" was answered on four surfaces
          and the list with treatment guidance belongs where the treatments
          are. The HUD's ring + disease badge stay the at-a-glance answer. */}

      {showLegacyTimeline && (
        <Suspense fallback={null}>
          <LegacyTimeline
            visible={showLegacyTimeline}
            onClose={() => setShowLegacyTimeline(false)}
          />
        </Suspense>
      )}

      {netWorthVisible && (
        <Suspense fallback={null}>
          <NetWorthBreakdownModal
            visible={netWorthVisible}
            onClose={closeNetWorth}
          />
        </Suspense>
      )}

      {!sheetsOnly && infoPanels}

      {/* Youth Pill Modal */}
      {showYouthPillModal && (
        <Suspense fallback={null}>
          <YouthPillModal
            visible={showYouthPillModal}
            onClose={() => setShowYouthPillModal(false)}
          />
        </Suspense>
      )}
    </View>
  );
}


export default React.memo(IdentityCard);

