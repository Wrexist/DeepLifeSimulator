/**
 * Hustle Actions — premium business overlay (v17+).
 *
 * Pattern: takes setGameState first, mutates via setGameState(prev => ...),
 * does NOT call saveGame (UI does). Time-stamped fields use weeksLived.
 *
 * Coverage: refresh candidates · hire / fire · launch / cancel campaign ·
 * resolve scandal · IPO launch · accept/decline acquisition · board votes ·
 * supplier deals · notification management.
 *
 * The existing Company[] array and CompanyActions remain canonical for
 * upgrades, employees, R&D, and weekly income. Hustle layers on top.
 */
import React from 'react';
import { GameState } from '../types';
import type {
  HustleCampaign,
  HustleCampaignKind,
  HustleCompanyOverlay,
  HustleScandalKind,
  HustleScandalResolution,
  HustleNotification,
  HustleActiveScandal,
} from '../types';
import { logger } from '@/utils/logger';
import { applyMoneyDelta, MONEY_CEILING } from './MoneyActions';
import { clampStatByKey } from '@/utils/statUtils';
import { companyIncomeMultiplier, MAX_COMPANY_EMPLOYEES } from '../company';
import { WEEKS_PER_YEAR } from '@/lib/config/gameConstants';
import {
  generateCandidates,
  evaluateOffer,
  projectCampaignROI,
  campaignCostFloor,
  brandLiftForCampaign,
  SCANDAL_BASE_SEVERITY,
  SCANDAL_HEADLINES,
  scandalRevenueDrag,
  computeIPOSharePrice,
  ipoOwnershipBlocker,
  createDefaultCompanyOverlay,
  estimateScandalRevenueLoss,
} from '@/lib/business/hustleLogic';
import { capitalizeFirst, withArticle } from '@/utils/grammar';

const log = logger.scope('HustleActions');

const NOTIFICATION_CAP = 80;

/**
 * Energy costs on the two active management verbs (2026-08-24). Business
 * management used to be the only active money path with zero energy cost, so
 * it never competed with anything else the player wanted to do that week.
 * These are the lightweight slice of a time budget: campaigns and interviews
 * now draw on the same +40/week energy pool as street jobs, study and dates.
 * Exported so the Hustle UI quotes the same numbers the charge applies.
 */
export const CAMPAIGN_ENERGY_COST = 8;
export const HIRE_ENERGY_COST = 5;

// ── Internal helpers ─────────────────────────────────────────────────────

// P1-14: apply a reputation delta INSIDE an atomic updater — mirrors updateStats'
// clamp + daily-summary tracking. resolveScandal / fireNamedHire / acceptAcquisition
// previously granted reputation via a trailing updateStats(...) that fired even when the
// in-updater money step bailed (`return prev`), so a same-batch funds race could grant
// free reputation on a deal/resolution that never committed. Folding it in closes that
// vector (same root cause as the P0-2 money fold already applied at each site).
function withReputationDelta(state: GameState, rep: number): GameState {
  if (!rep) return state;
  const newRep = clampStatByKey('reputation', state.stats.reputation + rep);
  const actualDelta = newRep - state.stats.reputation;
  if (!actualDelta) return state;
  return {
    ...state,
    stats: { ...state.stats, reputation: newRep },
    dailySummary: {
      ...state.dailySummary,
      moneyChange: state.dailySummary?.moneyChange ?? 0,
      statsChange: {
        ...(state.dailySummary?.statsChange ?? {}),
        reputation: (state.dailySummary?.statsChange?.reputation ?? 0) + actualDelta,
      },
      events: state.dailySummary?.events ?? [],
    },
  };
}

function ensureHustle(prev: GameState) {
  const existing = prev.hustleApp;
  if (existing) {
    // R2-G: clone lifetimeStats (the writers do `ha.lifetimeStats.totalX += 1`
    // which would mutate `prev` in place — under React 19 StrictMode the
    // updater runs twice, so counters would double. The clone keeps the
    // outer `hustleApp` reference for memo-equality, but isolates the writes.
    return {
      ...existing,
      lifetimeStats: { ...existing.lifetimeStats },
    };
  }
  return {
    companies: {} as Record<string, HustleCompanyOverlay>,
    lifetimeStats: {
      totalCompaniesFounded: 0,
      totalCompaniesSold: 0,
      totalIPOsLaunched: 0,
      totalAcquisitionsCompleted: 0,
      totalScandalsSurvived: 0,
      totalCampaignsRun: 0,
      totalNamedHires: 0,
      totalFires: 0,
      peakBrandScore: 0,
      peakMarketShare: 0,
      peakSharePrice: 0,
    },
  };
}

function ensureOverlay(
  ha: ReturnType<typeof ensureHustle>,
  companyId: string,
  weeksLived: number,
): HustleCompanyOverlay {
  // Single source of truth for the default overlay shape (shared with
  // createCompany + the v17 migration) so they never drift.
  return ha.companies[companyId] ?? createDefaultCompanyOverlay(companyId, weeksLived);
}

/**
 * Named hires ARE employees: apply a headcount delta to the canonical
 * Company record (gameState.companies) and recompute weeklyIncome with the
 * same diminishing-returns multiplier addWorker/removeWorker use. Clamped to
 * [0, MAX_COMPANY_EMPLOYEES] — the same hard cap addWorker enforces and the
 * CompanyDetailScreen STAFF_CAP copy advertises, so named hires can't grow
 * headcount (and its income multiplier) past the limit. No-op when the company
 * is missing (defensive for stale ids) or already at the cap.
 */
function withEmployeeDelta(state: GameState, companyId: string, delta: number): GameState {
  const companies = state.companies || [];
  const idx = companies.findIndex((c) => c && c.id === companyId);
  if (idx === -1) return state;
  const company = companies[idx];
  const employees = Math.max(0, Math.min(MAX_COMPANY_EMPLOYEES, (company.employees ?? 0) + delta));
  if (employees === company.employees) return state;
  const updated = {
    ...company,
    employees,
    weeklyIncome: Math.round(
      (company.baseWeeklyIncome ?? 0) * companyIncomeMultiplier(company.workerMultiplier ?? 1.1, employees),
    ),
  };
  const nextCompanies = [...companies];
  nextCompanies[idx] = updated;
  return {
    ...state,
    companies: nextCompanies,
    company: state.company?.id === companyId ? updated : state.company,
  };
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function pushNotif(
  overlay: HustleCompanyOverlay,
  type: HustleNotification['type'],
  text: string,
  weeksLived: number,
  extras: Partial<HustleNotification> = {},
): HustleCompanyOverlay {
  const notif: HustleNotification = {
    id: genId('hn'),
    type,
    text,
    timestamp: Date.now(),
    gameWeek: weeksLived,
    read: false,
    refCompanyId: overlay.companyId,
    ...extras,
  };
  return {
    ...overlay,
    notifications: [notif, ...overlay.notifications].slice(0, NOTIFICATION_CAP),
  };
}

function withOverlay(
  prev: GameState,
  companyId: string,
  weeksLived: number,
  // R-fix: the mutator receives the SAME `ha` clone that withOverlay persists, so
  // `ha.lifetimeStats.totalX += 1` writes land on the object we keep (previously the
  // mutator re-cloned via ensureHustle(prev), and that clone was discarded → lost write).
  mutator: (o: HustleCompanyOverlay, ha: ReturnType<typeof ensureHustle>) => HustleCompanyOverlay,
): GameState {
  const ha = ensureHustle(prev);
  const current = ensureOverlay(ha, companyId, weeksLived);
  const next = mutator(current, ha);
  return {
    ...prev,
    hustleApp: {
      ...ha,
      companies: { ...ha.companies, [companyId]: next },
    },
  };
}

// ── Hiring pipeline ──────────────────────────────────────────────────────

export const refreshCandidates = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
  // Per-open reroll counter mixed into the candidate seed. Refresh within the
  // same game week used to re-emit the identical 3 people (seed = company+week);
  // threading a nonce makes each tap deterministically produce a different set.
  nonce: number = 0,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => ({
      ...o,
      hiringPipeline: {
        ...o.hiringPipeline,
        // Exclude already-hired candidateIds so Refresh can't keep re-emitting a
        // person you already hired (the hire → Refresh → hire-same-person printer).
        candidates: generateCandidates(
          companyId,
          weeksLived,
          3,
          o.hiringPipeline.namedHires.map((h) => h.candidateId),
          nonce,
        ),
      },
    }));
  });
};

export interface HireOfferResult {
  success: boolean;
  message: string;
  accepted: boolean;
  interestScore?: number;
}

/**
 * Make an offer to a candidate. Score >= 70 → guaranteed accept; 50-70
 * deterministic roll; < 50 reject. Pays sign-on bonus immediately on accept.
 */
export const hireCandidate = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  candidateId: string,
  offeredSalary: number,
  offeredBonus: number,
): HireOfferResult => {
  if (!Number.isFinite(offeredSalary) || offeredSalary <= 0 || !Number.isFinite(offeredBonus) || offeredBonus < 0) {
    return { success: false, message: 'Choose a positive salary and a non-negative bonus', accepted: false };
  }
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const candidate = overlay?.hiringPipeline.candidates.find((c) => c.id === candidateId);
  if (!overlay || !candidate) return { success: false, message: 'Candidate not found', accepted: false };

  // Already on the roster → nothing to do (idempotent per candidate id).
  if (overlay.hiringPipeline.namedHires.some((h) => h.candidateId === candidateId)) {
    return { success: false, message: 'Already hired', accepted: false };
  }

  // Headcount cap - mirrors addWorker's MAX_COMPANY_EMPLOYEES limit.
  const hiringCompany = gameState.companies?.find((c) => c.id === companyId);
  if (!hiringCompany) return { success: false, message: 'Company not found', accepted: false };
  if ((hiringCompany.employees ?? 0) >= MAX_COMPANY_EMPLOYEES) {
    return { success: false, message: `At the ${MAX_COMPANY_EMPLOYEES}-employee limit`, accepted: false };
  }

  if (offeredBonus > 0 && (gameState.stats?.money ?? 0) < offeredBonus) {
    return { success: false, message: `Insufficient cash for $${offeredBonus} sign-on bonus`, accepted: false };
  }

  // Interviewing costs effort whether or not they say yes (2026-08-24) - the
  // lightweight time-budget slice; see launchCampaign's note.
  if ((gameState.stats?.energy ?? 0) < HIRE_ENERGY_COST) {
    return { success: false, message: `Too tired to run an interview (needs ${HIRE_ENERGY_COST} energy)`, accepted: false };
  }

  const reputation = gameState.stats?.reputation ?? 0;
  const score = evaluateOffer(candidate, offeredSalary, offeredBonus, reputation);

  let accepted: boolean;
  if (score >= 70) {
    accepted = true;
  } else if (score < 50) {
    accepted = false;
  } else {
    // 50-70 → deterministic roll seeded by candidate
    const seed = (candidateId + offeredSalary).split('').reduce((a, c) => (a << 5) - a + c.charCodeAt(0), 0);
    accepted = (Math.abs(seed) % 100) / 100 < (score - 50) / 20;
  }

  const weeksLived = gameState.weeksLived ?? 0;

  setGameState((prev) => {
    // Double-tap guard: if the candidate is already gone from the FRESH
    // pipeline, the offer was already processed - don't hire (or charge) twice.
    const freshPipeline = prev.hustleApp?.companies?.[companyId]?.hiringPipeline;
    const freshCandidate = freshPipeline?.candidates.some((c) => c.id === candidateId);
    if (!freshCandidate || !prev.companies?.some(c => c.id === companyId)) return prev;
    // Energy re-checked against prev like the money - no exhausted interview.
    if ((prev.stats?.energy ?? 0) < HIRE_ENERGY_COST) return prev;
    // The interview's energy cost, applied to whichever outcome commits below.
    const drainOfferEnergy = (s: GameState): GameState => ({
      ...s,
      stats: { ...s.stats, energy: Math.max(0, (s.stats.energy ?? 0) - HIRE_ENERGY_COST) },
    });
    // Idempotent per candidate id: if this candidate is already on the roster,
    // never hire (or charge / bump headcount for) them a second time. Closes the
    // hire → Refresh → hire-same-person duplicate-hire vector at the write side.
    if (accepted && freshPipeline?.namedHires.some((h) => h.candidateId === candidateId)) {
      return prev;
    }
    // Headcount cap: a company can't hire past MAX_COMPANY_EMPLOYEES. Bail before
    // recording a hire that couldn't take a seat (it would cost salary each tick
    // for zero income lift, since withEmployeeDelta is a no-op at the cap).
    if (accepted) {
      const company = prev.companies?.find((c) => c.id === companyId);
      if ((company?.employees ?? 0) >= MAX_COMPANY_EMPLOYEES) return prev;
    }

    let next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      if (!accepted) {
        // Remove the candidate from the pipeline regardless - they took
        // another offer (or stayed at their current job).
        return {
          ...o,
          hiringPipeline: {
            ...o.hiringPipeline,
            candidates: o.hiringPipeline.candidates.filter((c) => c.id !== candidateId),
          },
        };
      }
      // Accepted - move to namedHires and reset weeksSinceLastHire
      const newHire = {
        candidateId: candidate.id,
        hiredWeek: weeksLived,
        role: candidate.role,
        salary: offeredSalary,
        morale: Math.min(100, 60 + Math.floor(score / 5)),
        performance: candidate.skill,
      };
      ha.lifetimeStats.totalNamedHires += 1;
      return pushNotif(
        {
          ...o,
          hiringPipeline: {
            ...o.hiringPipeline,
            candidates: o.hiringPipeline.candidates.filter((c) => c.id !== candidateId),
            namedHires: [...o.hiringPipeline.namedHires, newHire],
            weeksSinceLastHire: 0,
          },
        },
        'candidate_applied',
        `${candidate.name} accepted your offer as ${candidate.role}`,
        weeksLived,
      );
    });
    // Named hires ARE employees - bump the canonical headcount (and income
    // multiplier) in the SAME state update so counts can never drift.
    if (accepted) {
      next = withEmployeeDelta(next, companyId, +1);
    }
    // P0-2: charge the sign-on bonus IN THE SAME updater so a double-tap / low-cash
    // race can't grant the hire while a separate `updateMoney` charge is rejected.
    if (accepted && offeredBonus > 0) {
      const spend = applyMoneyDelta(next, -offeredBonus, `Hustle sign-on bonus: ${candidate.name}`);
      if (!spend) return prev; // unaffordable → abort the hire entirely (no free hire)
      return drainOfferEnergy({ ...next, ...spend });
    }
    return drainOfferEnergy(next);
  });

  log.info(`Offer to ${candidate.name}: score=${score}, accepted=${accepted}`);
  return {
    success: true,
    message: accepted
      ? `${candidate.name} accepted.`
      : `${candidate.name} declined - they wanted $${candidate.salaryAsk}/week`,
    accepted,
    interestScore: score,
  };
};

export const fireNamedHire = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  candidateId: string,
): { success: boolean; message: string; severance: number } => {
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const hire = overlay?.hiringPipeline.namedHires.find((h) => h.candidateId === candidateId);
  if (!overlay || !hire) return { success: false, message: 'Hire not found', severance: 0 };

  const severance = Math.floor(hire.salary * 4); // 4 weeks severance
  if ((gameState.stats?.money ?? 0) < severance) {
    return { success: false, message: `Need $${severance.toLocaleString('en-US')} to cover severance`, severance: 0 };
  }
  const weeksLived = gameState.weeksLived ?? 0;

  setGameState((prev) => {
    // Double-tap guard: if the hire is already gone from FRESH state, the fire
    // already happened - don't pay severance or decrement headcount twice.
    const freshHire = prev.hustleApp?.companies?.[companyId]?.hiringPipeline.namedHires
      .some((h) => h.candidateId === candidateId);
    if (!freshHire) return prev;

    let next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      ha.lifetimeStats.totalFires += 1;
      return pushNotif(
        {
          ...o,
          hiringPipeline: {
            ...o.hiringPipeline,
            namedHires: o.hiringPipeline.namedHires.filter((h) => h.candidateId !== candidateId),
            totalSeverance: o.hiringPipeline.totalSeverance + severance,
          },
        },
        'system',
        `Fired employee. Severance paid: $${severance.toLocaleString('en-US')}`,
        weeksLived,
      );
    });
    // Named hires ARE employees - decrement the canonical headcount (floor 0)
    // in the SAME state update.
    next = withEmployeeDelta(next, companyId, -1);
    // P0-2: pay severance IN THE SAME updater (atomic - closes the fire-without-paying race).
    const spend = applyMoneyDelta(next, -severance, `Hustle severance payout`);
    if (!spend) return prev; // can't cover severance → don't fire
    // P1-14: -1 reputation hit folded into the SAME updater (was a trailing updateStats
    // that docked reputation even when the severance bailed and the fire didn't happen).
    return withReputationDelta({ ...next, ...spend }, -1);
  });

  return { success: true, message: `Fired. Severance: $${severance.toLocaleString('en-US')}`, severance };
};

// ── Campaigns ────────────────────────────────────────────────────────────

/** True while `companyId` has an active campaign of `kind`. */
export function hasActiveCampaignOfKind(state: GameState, companyId: string, kind: HustleCampaignKind): boolean {
  return (state.hustleApp?.companies?.[companyId]?.activeCampaigns ?? []).some((c) => c && c.active !== false && c.kind === kind);
}

export const launchCampaign = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  kind: HustleCampaignKind,
  spendPerWeek: number,
  durationWeeks: number,
): { status: 'queued' | 'rejected'; message: string; campaignId?: string; projectedROI?: number } => {
  if (!Number.isFinite(spendPerWeek) || !Number.isSafeInteger(durationWeeks) || durationWeeks < 1) {
    return { status: 'rejected', message: 'Enter a valid spend and whole number of weeks' };
  }
  const floor = campaignCostFloor(kind);
  if (spendPerWeek < floor) {
    return { status: 'rejected', message: `Min spend for ${kind} campaign is $${floor.toLocaleString('en-US')}/week` };
  }
  const company = gameState.companies?.find((c) => c.id === companyId);
  if (!company) return { status: 'rejected', message: 'Company not found' };
  // One running campaign per kind per company (APP-1): stacking the same kind
  // was how a pile of cheap launches farmed the up-front brand lift.
  if (hasActiveCampaignOfKind(gameState, companyId, kind)) {
    return { status: 'rejected', message: `${capitalizeFirst(withArticle(kind))} campaign is already running for this company.` };
  }

  const upfront = spendPerWeek;
  if ((gameState.stats?.money ?? 0) < upfront) {
    return { status: 'rejected', message: 'Insufficient cash for first week of spend' };
  }
  // Running a campaign is WORK (2026-08-24): the owner briefs creative, signs
  // off spend, watches the numbers. Charging energy puts business management
  // inside the same weekly budget street jobs, study and dates draw on -
  // the lightweight slice of a time economy, without touching passive income.
  if ((gameState.stats?.energy ?? 0) < CAMPAIGN_ENERGY_COST) {
    return { status: 'rejected', message: `Too tired to run a campaign (needs ${CAMPAIGN_ENERGY_COST} energy)` };
  }

  const campaignId = genId('camp');
  const projectedROI = projectCampaignROI(kind, spendPerWeek, company.weeklyIncome ?? 0);

  setGameState((prev) => {
    if (!prev.companies?.some(c => c.id === companyId)) return prev;
    if (prev.hustleApp?.companies?.[companyId]?.activeCampaigns.some(c => c.id === campaignId)) return prev;
    if (hasActiveCampaignOfKind(prev, companyId, kind)) return prev;
    const weeksLived = prev.weeksLived ?? 0;
    const next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      ha.lifetimeStats.totalCampaignsRun += 1;
      const campaign: HustleCampaign = {
        id: campaignId,
        kind,
        spendPerWeek,
        startedWeek: weeksLived,
        durationWeeks,
        projectedROI,
        active: true,
      };
      const brandLift = brandLiftForCampaign(kind, durationWeeks);
      const liftedScore = Math.min(100, o.brand.score + brandLift);
      // Recorded so a cancel takes back what was GIVEN, not the nominal lift.
      campaign.brandLiftGranted = Math.max(0, liftedScore - o.brand.score);
      return pushNotif(
        {
          ...o,
          activeCampaigns: [...o.activeCampaigns, campaign],
          brand: {
            score: liftedScore,
            trend: 'rising',
            lastUpdatedWeek: weeksLived,
          },
        },
        'campaign_complete',
        `${kind} campaign launched: $${spendPerWeek}/wk for ${durationWeeks} weeks`,
        weeksLived,
      );
    });
    // P0-2: charge the first-week spend IN THE SAME updater (atomic - no free campaign).
    const spend = applyMoneyDelta(next, -upfront, `${kind} campaign first-week spend`);
    if (!spend) return prev; // unaffordable → don't launch
    // Energy re-checked against prev like the money - no exhausted launch.
    if ((prev.stats?.energy ?? 0) < CAMPAIGN_ENERGY_COST) return prev;
    const charged = { ...next, ...spend };
    return {
      ...charged,
      stats: { ...charged.stats, energy: Math.max(0, (charged.stats.energy ?? 0) - CAMPAIGN_ENERGY_COST) },
    };
  });

  // Queued is not success: the caller acknowledges this ID only after a React commit.
  return { status: 'queued', message: 'Launching campaign', campaignId, projectedROI };
};

/** Brand points a cancel takes back: the unfinished share of the lift granted. */
export function campaignBrandTakeBack(
  campaign: Pick<HustleCampaign, 'active' | 'startedWeek' | 'durationWeeks' | 'brandLiftGranted'>,
  weeksLived: number,
): number {
  const granted = campaign.brandLiftGranted;
  if (!campaign.active || typeof granted !== 'number' || !isFinite(granted) || granted <= 0) return 0;
  const duration = Math.max(1, campaign.durationWeeks);
  const remaining = Math.max(0, Math.min(duration, duration - (weeksLived - campaign.startedWeek)));
  return Math.round(granted * (remaining / duration));
}

export const cancelCampaign = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
  campaignId: string,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => {
      const campaign = o.activeCampaigns.find((c) => c.id === campaignId);
      if (!campaign) return o;
      // The brand lift is paid at launch for the whole run, so a campaign
      // cancelled before it finishes gives it back (exploit sweep, 2026-10-19):
      // launch -> cancel a $100 guerrilla campaign ten times took brand from
      // 50 to 100 for $1,000, which also lifts income and the IPO price.
      // Only the unfinished share, and only of the lift this launch actually
      // gave (`brandLiftGranted`; a pre-v56 campaign has none and keeps its lift).
      const takeBack = campaignBrandTakeBack(campaign, weeksLived);
      const brand = takeBack > 0
        ? { ...o.brand, score: Math.max(0, o.brand.score - takeBack), lastUpdatedWeek: weeksLived }
        : o.brand;
      return { ...o, brand, activeCampaigns: o.activeCampaigns.filter((c) => c.id !== campaignId) };
    });
  });
};

// ── Scandals ─────────────────────────────────────────────────────────────

export const triggerScandal = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
  kind: HustleScandalKind,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => {
      if (o.activeScandal) return o; // one at a time
      const severity = SCANDAL_BASE_SEVERITY[kind];
      const headlines = SCANDAL_HEADLINES[kind];
      const headline = headlines[Math.floor(Math.random() * headlines.length)];
      const scandal: HustleActiveScandal = {
        id: genId('scn'),
        kind,
        severity,
        startedWeek: weeksLived,
        weeksRemaining: 6,
        headline,
        revenueDragPercent: scandalRevenueDrag(severity),
      };
      return pushNotif(
        {
          ...o,
          activeScandal: scandal,
          brand: {
            score: Math.max(0, o.brand.score - 15),
            trend: 'declining',
            lastUpdatedWeek: weeksLived,
          },
        },
        'scandal_alert',
        `⚠ ${headline}`,
        weeksLived,
        { refId: scandal.id },
      );
    });
  });
};

export interface ScandalRecoveryResult {
  success: boolean;
  message: string;
  reputationDelta: number;
  costPaid: number;
}

export const resolveScandal = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  method: HustleScandalResolution,
): ScandalRecoveryResult => {
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const scandal = overlay?.activeScandal;
  if (!overlay || !scandal) {
    return { success: false, message: 'No active scandal', reputationDelta: 0, costPaid: 0 };
  }
  // ONE response per scandal. The free apology (-25 severity, +2 rep, $0) used
  // to be repeatable - three taps cleared a scandal for nothing and banked +6
  // reputation, which made every paid fix (up to $200k) pointless. A partial
  // response stamps `resolutionMethod`; from then on the scandal runs its
  // course (an apology keeps its faster weekly decay in the hustle tick).
  if (scandal.resolutionMethod) {
    return {
      success: false,
      message: 'You already responded to this scandal - it has to run its course now.',
      reputationDelta: 0,
      costPaid: 0,
    };
  }
  const scandalId = scandal.id;

  const COSTS_AND_EFFECTS: Record<HustleScandalResolution, { cost: number; rep: number; severityDrop: number; msg: string }> = {
    apology:    { cost: 0,      rep: 2,  severityDrop: 25, msg: 'You issued a public apology. Severity drops faster.' },
    recall:     { cost: 50_000, rep: 4,  severityDrop: 40, msg: 'Product recall executed. Customers appreciated the honesty.' },
    lawsuit:    { cost: 100_000, rep: -3, severityDrop: 50, msg: 'Legal team aggressively defended. Scandal contained but rep took a hit.' },
    cover_up:   { cost: 25_000, rep: -1, severityDrop: 30, msg: 'You quietly buried the story. 30% chance of resurge.' },
    restructure: { cost: 200_000, rep: 8, severityDrop: 70, msg: 'Leadership reshuffle + new policies. Strongest path back.' },
  };
  const { cost, rep, severityDrop, msg } = COSTS_AND_EFFECTS[method];

  if (cost > 0 && (gameState.stats?.money ?? 0) < cost) {
    return { success: false, message: `Need $${cost.toLocaleString('en-US')} for ${method}`, reputationDelta: 0, costPaid: 0 };
  }

  const weeksLived = gameState.weeksLived ?? 0;

  setGameState((prev) => {
    // §4.4: re-check the gate against `prev`. The scandal must still be the one
    // the player is answering, and still unanswered. Without this, the first tap
    // of a same-batch double tap resolved it and the second - finding no
    // scandal - left the overlay alone but STILL charged the cost and granted
    // the reputation below: Restructure billed $400,000 and paid +16 rep.
    const live = prev.hustleApp?.companies?.[companyId]?.activeScandal;
    if (!live || live.id !== scandalId || live.resolutionMethod) return prev;

    const next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      if (!o.activeScandal) return o;
      const newSeverity = Math.max(0, o.activeScandal.severity - severityDrop);

      if (newSeverity <= 0) {
        ha.lifetimeStats.totalScandalsSurvived += 1;
        // Real ledger value (was hardcoded 0): reconstruct the drag over the
        // scandal's active life from its initial (base) severity, weeks active,
        // and current company income.
        const initialSeverity = SCANDAL_BASE_SEVERITY[o.activeScandal.kind] ?? o.activeScandal.severity;
        const weeksActive = Math.max(1, weeksLived - o.activeScandal.startedWeek);
        const companyIncome = prev.companies?.find((c) => c.id === companyId)?.weeklyIncome ?? 0;
        const totalRevenueLoss = estimateScandalRevenueLoss(initialSeverity, weeksActive, companyIncome);
        return pushNotif(
          {
            ...o,
            activeScandal: null,
            scandalHistory: [
              ...o.scandalHistory,
              {
                id: o.activeScandal.id,
                kind: o.activeScandal.kind,
                severity: o.activeScandal.severity,
                survivedAtWeek: weeksLived,
                finalReputationLoss: rep < 0 ? -rep : 0,
                totalRevenueLoss,
                resolutionMethod: method,
              },
            ],
            brand: {
              score: Math.min(100, o.brand.score + 5),
              trend: 'rising',
              lastUpdatedWeek: weeksLived,
            },
          },
          'scandal_alert',
          'Scandal resolved.',
          weeksLived,
        );
      }
      // Partial recovery
      return {
        ...o,
        activeScandal: { ...o.activeScandal, severity: newSeverity, resolutionMethod: method },
      };
    });
    // P0-2: pay the resolution cost IN THE SAME updater (atomic - no free resolution).
    // P1-14: fold the reputation delta in too, so a money-bail can't grant free
    // reputation on a scandal that never resolved.
    let resolved: GameState;
    if (cost > 0) {
      const spend = applyMoneyDelta(next, -cost, `Hustle scandal ${method}`);
      if (!spend) return prev; // unaffordable → don't resolve (and don't grant rep)
      resolved = { ...next, ...spend };
    } else {
      resolved = next;
    }
    return withReputationDelta(resolved, rep);
  });

  return { success: true, message: msg, reputationDelta: rep, costPaid: cost };
};

// ── IPO ──────────────────────────────────────────────────────────────────

export interface IPOResult {
  success: boolean;
  message: string;
  cashRaised: number;
  ownershipKept: number;
  sharePrice: number;
}

export const quoteIPO = (
  gameState: GameState,
  companyId: string,
  /** How much of the company to sell as float (10-40%). */
  floatPercent: number = 25,
): IPOResult => {
  if (!Number.isFinite(floatPercent) || floatPercent < 10 || floatPercent > 40) {
    return { success: false, message: 'Choose a float between 10% and 40%', cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  }
  const company = gameState.companies?.find((c) => c.id === companyId);
  const overlay = gameState.hustleApp?.companies?.[companyId];
  if (!company || !overlay) {
    return { success: false, message: 'Company not found', cashRaised: 0, ownershipKept: 0, sharePrice: 0 };
  }
  if (overlay.ipo.status === 'public') {
    return { success: false, message: 'Already public', cashRaised: 0, ownershipKept: overlay.ipo.ownershipPercent, sharePrice: overlay.ipo.sharePrice };
  }
  if (!Number.isFinite(company.weeklyIncome) || (company.weeklyIncome ?? 0) < 10_000) {
    return { success: false, message: 'Need at least $10K/week revenue to IPO', cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  }
  if (overlay.activeScandal) {
    return { success: false, message: 'Cannot IPO during an active scandal', cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  }
  const ownershipBlock = ipoOwnershipBlocker(company, gameState.weeksLived ?? 0, gameState.ipoListedCompanyIds);
  if (ownershipBlock) {
    return { success: false, message: ownershipBlock, cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  }

  const sharesK = 100;
  const sharePrice = computeIPOSharePrice(company, overlay, sharesK);
  const sharesSold = Math.floor(sharesK * 1000 * (floatPercent / 100));
  const cashRaised = Math.floor(sharesSold * sharePrice);
  const ownershipKept = 100 - floatPercent;
  if (!Number.isFinite(cashRaised) || cashRaised <= 0) return { success: false, message: 'Unable to quote this IPO', cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  if (!Number.isFinite(gameState.stats.money) || cashRaised > MONEY_CEILING - gameState.stats.money) return { success: false, message: 'Not enough cash capacity for IPO proceeds', cashRaised: 0, ownershipKept: 100, sharePrice: 0 };
  return { success: true, message: 'IPO eligible', cashRaised, ownershipKept, sharePrice };
};

export const launchIPO = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  floatPercent: number = 25,
): IPOResult => {
  const quote = quoteIPO(gameState, companyId, floatPercent);
  if (!quote.success) return quote;
  setGameState((prev) => {
    const fresh = quoteIPO(prev, companyId, floatPercent);
    if (!fresh.success) return prev;
    const { cashRaised, ownershipKept, sharePrice } = fresh;
    const company = prev.companies!.find(c => c.id === companyId)!;
    const weeksLived = prev.weeksLived ?? 0;
    const sharesK = 100;

    const next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      ha.lifetimeStats.totalIPOsLaunched += 1;
      ha.lifetimeStats.peakSharePrice = Math.max(ha.lifetimeStats.peakSharePrice, sharePrice);
      return pushNotif(
        {
          ...o,
          ipo: {
            status: 'public',
            listedWeek: weeksLived,
            ownershipPercent: ownershipKept,
            sharePrice,
            sharesOutstandingK: sharesK,
            lastEarningsWeek: weeksLived,
            recentEarnings: [],
          },
        },
        'ipo_milestone',
        `IPO complete. Raised $${cashRaised.toLocaleString('en-US')} at $${sharePrice}/share`,
        weeksLived,
      );
    });
    // P1-7: credit cashRaised + reputation IN THE SAME updater (was a trailing
    // updateMoney/updateStats → a double-tap double-credited the float proceeds).
    const credit = applyMoneyDelta(next, cashRaised, `IPO float (${floatPercent}%) of ${company.name}`);
    if (!credit) return prev;
    // Recorded in the same updater as the payout: selling and refounding the
    // company reuses its id, and this is what refuses a second float.
    const ipoListedCompanyIds = Array.from(new Set([...(prev.ipoListedCompanyIds ?? []), companyId]));
    return withReputationDelta({ ...next, ...credit, ipoListedCompanyIds }, 8);
  });

  // Preflight eligibility is not a commit receipt; the UI observes public status.
  return quote;
};

// ── Acquisitions ─────────────────────────────────────────────────────────

/**
 * Sanity ceiling on a target's stated annual revenue.
 *
 * `isFinite` alone rejects `NaN` and `Infinity` but accepts `1e300`, which
 * survives the division and lands on `baseWeeklyIncome` as a permanent absurd
 * number. Well above any realistic target - generated offers top out orders of
 * magnitude below it - so it never binds on real data and only catches
 * corruption. `companyIncomeCap` separately caps each company's income when it
 * reaches passive income ($200k/wk base + $5k per employee).
 */
export const MAX_ACQUISITION_ANNUAL_REVENUE = 100_000_000;

/**
 * Sanity ceiling on a target's stated synergy percentage.
 *
 * Generated offers quote 8–30, so this never binds on real data; it exists for
 * the same reason as the revenue ceiling - `isFinite` accepts absurd finite
 * values, and this one is persisted into `marketSharePercent`.
 */
export const MAX_ACQUISITION_SYNERGY_PERCENT = 30;

/**
 * Weekly income an acquisition actually adds - the ONE definition.
 *
 * `AcquireModal` advertises this figure and `acceptAcquisition` pays it, and the
 * modal's own comment claims the two share their arithmetic. They did not: the
 * action validated `estimatedAnnualRevenue` before dividing, the modal divided
 * it raw. A malformed offer therefore rendered `+$NaN` on the card and then
 * granted 0 on accept - the display and the payout disagreeing in exactly the
 * way the comment promised they could not.
 *
 * A non-finite or non-positive revenue yields 0, which is the honest answer:
 * "this offer adds nothing", shown before the money is spent rather than
 * discovered after.
 */
export const acquisitionWeeklyGain = (estimatedAnnualRevenue: unknown): number => {
  const annual =
    typeof estimatedAnnualRevenue === 'number' && isFinite(estimatedAnnualRevenue) && estimatedAnnualRevenue > 0
      ? Math.min(estimatedAnnualRevenue, MAX_ACQUISITION_ANNUAL_REVENUE)
      : 0;
  return Math.max(0, Math.round(annual / WEEKS_PER_YEAR));
};

/**
 * Market-share points an acquisition's synergy actually delivers.
 *
 * `synergyBonusPercent` is quoted at 8–30 but only a QUARTER of it reaches
 * market share, so the raw field overstates the effect 4× (H-3). Same guard,
 * same reason as above.
 */
export const acquisitionSharePoints = (synergyBonusPercent: unknown): number => {
  const pct =
    typeof synergyBonusPercent === 'number' && isFinite(synergyBonusPercent) && synergyBonusPercent > 0
      ? Math.min(synergyBonusPercent, MAX_ACQUISITION_SYNERGY_PERCENT)
      : 0;
  return pct / 4;
};

export const acceptAcquisition = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  gameState: GameState,
  companyId: string,
  offerId: string,
): { success: boolean; message: string } => {
  const overlay = gameState.hustleApp?.companies?.[companyId];
  const offer = overlay?.pendingAcquisitions.find((a) => a.id === offerId);
  if (!overlay || !offer || !gameState.companies?.some(c => c.id === companyId)) return { success: false, message: 'Offer not found' };
  if (!Number.isFinite(offer.askingPrice) || offer.askingPrice <= 0) return { success: false, message: 'Invalid acquisition price' };

  if ((gameState.stats?.money ?? 0) < offer.askingPrice) {
    return { success: false, message: `Need $${offer.askingPrice.toLocaleString('en-US')} to close` };
  }

  setGameState((prev) => {
    /**
     * R4-X8: the offer must still be PENDING in `prev`.
     *
     * `offer` above comes from the stale outer `gameState`, and P0-2/P1-14
     * re-checked affordability and folded the reputation in - but nothing
     * re-checked that the deal was still open. `AcquireModal` has no in-flight
     * guard, so two taps in one React batch both ran: the second's
     * `pendingAcquisitions.filter` was a no-op (the offer was already gone) yet
     * it still charged `askingPrice` a second time, added another +3 reputation
     * and another synergy bump, and double-counted
     * `totalAcquisitionsCompleted`. Acquisition prices run to seven figures.
     * CLAUDE.md §4.4.
     */
    const offer = prev.hustleApp?.companies?.[companyId]
      ?.pendingAcquisitions?.find((a) => a.id === offerId);
    if (!offer || !prev.companies?.some(c => c.id === companyId) || !Number.isFinite(offer.askingPrice) || offer.askingPrice <= 0) return prev;
    const weeksLived = prev.weeksLived ?? 0;

    const next = withOverlay(prev, companyId, weeksLived, (o, ha) => {
      ha.lifetimeStats.totalAcquisitionsCompleted += 1;
      return pushNotif(
        {
          ...o,
          pendingAcquisitions: o.pendingAcquisitions.filter((a) => a.id !== offerId),
          // Synergy bonus: +X% to weekly market share; tick will recompute
          // earnings. Through the SHARED helper - this site read the raw field
          // while the modal read the validated one, so a NaN `synergyBonusPercent`
          // would have been persisted into `marketSharePercent` by
          // `Math.min(85, x + NaN)` and poisoned the overlay for the whole save.
          marketSharePercent: Math.min(
            85,
            o.marketSharePercent + acquisitionSharePoints(offer.synergyBonusPercent),
          ),
        },
        'acquisition_offer',
        `Acquired ${offer.targetName} for $${offer.askingPrice.toLocaleString('en-US')}`,
        weeksLived,
      );
    });

    /**
     * The acquired business brings its REVENUE with it.
     *
     * PLAYER REPORT (BBQ, 2026-08-11): "Acquisition of another company did not
     * make any changes to the company. Synergy another hidden element that
     * needs elaboration?"
     *
     * He was right that nothing visible changed. The only mechanical payload was
     * `marketSharePercent + synergyBonusPercent / 4`, which reaches money as
     * `share / 200` in `companyIncomeFactors` - so a headline "+24% synergy"
     * delivered +6 share points and about **+3% weekly income**, for a
     * seven-figure price. Worse, `companyIncomeFactors` clamps at
     * `COMPANY_FACTOR_MAX` (1.6), so a mature company already at the cap got
     * literally nothing for the purchase.
     *
     * Buying a company that earns money should earn you money. The target's
     * weekly revenue is added to `baseWeeklyIncome` - the stored base both
     * Hustle surfaces render and the one the overlay multiplier scales - and
     * `weeklyIncome` is recomputed through the same headcount multiplier
     * `buyCompanyUpgrade` and `adjustEmployees` use, so the three cannot
     * disagree about what a company earns.
     *
     * The synergy share bump is KEPT: it is the part that models two businesses
     * being worth more together than apart, and it is now the smaller half of a
     * real payload rather than the whole of a token one.
     *
     * NOTE for balance review: `askingPrice` is 4–10× the target's annual
     * revenue, so simple payback is 208–520 game weeks. That is a realistic
     * multiple and a slow one; it is left alone deliberately because changing it
     * is an economy decision, not a correctness fix. Company income is also
     * capped PER COMPANY by `companyIncomeCap` in passiveIncome ($200k/wk base
     * + $5k per employee), so past a target's own ceiling an acquisition buys
     * market share and valuation rather than cash.
     */
    // Validate before arithmetic: a malformed offer (NaN / Infinity) would
    // otherwise be divided, rounded and PERSISTED onto `baseWeeklyIncome`,
    // poisoning the company's income for the rest of the save. Shared with the
    // modal so the advertised figure and the paid one cannot diverge.
    const weeklyRevenueGain = acquisitionWeeklyGain(offer.estimatedAnnualRevenue);
    const companies = next.companies ?? [];
    const cIdx = companies.findIndex((c) => c?.id === companyId);
    let withIncome = next;
    if (cIdx !== -1 && weeklyRevenueGain > 0) {
      const target = companies[cIdx];
      const nextBase = (target.baseWeeklyIncome ?? 0) + weeklyRevenueGain;
      const nextCompanies = [...companies];
      nextCompanies[cIdx] = {
        ...target,
        baseWeeklyIncome: nextBase,
        weeklyIncome: Math.round(
          nextBase * companyIncomeMultiplier(target.workerMultiplier ?? 1.1, target.employees ?? 0),
        ),
      };
      // `state.company` is a SECOND reference to the same record, and screens
      // read it directly. `withEmployeeDelta` in this file already syncs it on
      // every headcount change; leaving it stale here meant an acquisition
      // raised the income on the companies list while the currently-selected
      // company card kept showing the old number.
      withIncome = {
        ...next,
        companies: nextCompanies,
        company: next.company?.id === companyId ? nextCompanies[cIdx] : next.company,
      };
    }

    // P0-2: pay the acquisition price IN THE SAME updater (atomic - no free acquisition).
    const spend = applyMoneyDelta(withIncome, -offer.askingPrice, `Acquisition: ${offer.targetName}`);
    if (!spend) return prev; // unaffordable → don't close the deal
    // P1-14: +3 reputation folded into the SAME updater (was a trailing updateStats
    // that granted reputation even when the price bailed and the deal didn't close).
    // Spread `withIncome`, NOT `next` - spreading the pre-acquisition state here
    // would silently drop the revenue gain computed above.
    return withReputationDelta({ ...withIncome, ...spend }, 3);
  });

  return { success: true, message: `Closed: ${offer.targetName} is now part of your empire` };
};

export const declineAcquisition = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
  offerId: string,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => ({
      ...o,
      pendingAcquisitions: o.pendingAcquisitions.filter((a) => a.id !== offerId),
    }));
  });
};

// ── Notifications ────────────────────────────────────────────────────────

export const markHustleNotificationRead = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
  notificationId: string,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => ({
      ...o,
      notifications: o.notifications.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
    }));
  });
};

export const clearHustleNotifications = (
  setGameState: React.Dispatch<React.SetStateAction<GameState>>,
  companyId: string,
): void => {
  setGameState((prev) => {
    const weeksLived = prev.weeksLived ?? 0;
    return withOverlay(prev, companyId, weeksLived, (o) => ({
      ...o,
      notifications: [],
    }));
  });
};
