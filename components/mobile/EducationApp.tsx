import { gameAlert } from '@/utils/gameAlert';
import { formatStudyDuration } from '@/utils/educationFormatting';
import { uiPalette, getThemeColors, accent, withAlpha, typography } from '@/lib/config/theme';
/**
 * EducationApp - mobile education screen.
 *
 * Remake 7 + Course-app DNA pass. A 3-tab learning loop wired to:
 *   - lib/education/operations (pure transformers)
 *   - lib/education/gpa, lib/education/scholarships (pure helpers)
 *   - contexts/game/actions/EducationActions (React-aware wrappers)
 *
 * DNA (Coursera / Duolingo course app), immersive Stage 7 (S3 §A7):
 *   - Catalog  = a grouped academic directory (Foundational → Doctoral) of
 *     course cards. The card IS the button: cover (the subject prop on the
 *     slate plinth, no pool per row), title, provider line, muted meta. It
 *     opens the detail sheet (`EnrollModal`), whose ONE primary enrols.
 *   - Enrolled = the course card plus a ProgressRing of weeks done of weeks
 *     total (IM4-10), the weeks left beside it, the GPA / semester chips, and
 *     one Study button.
 *   - Earned   = a credential shelf (IM4-10): each programme is its own
 *     object (backpack, badge, laptop, stethoscope ...) on its plinth with its
 *     part lit, two per row, the name under it; tap for the transcript.
 *   - An enrolment that charges >= 5% of cash opens the `AcquireSheet` with
 *     the real cash before / after; a smaller one cues `moneyOut`.
 *   - Tapping an enrolled course or a diploma opens a full detail page
 *     (list → detail via local useState) that surfaces data the card can't:
 *     enrolled classes, the linked student loan (routed through the bank),
 *     scholarship standing, exam pass-rate, study-session budget.
 *
 * Mechanics are unchanged - this pass only presents existing state more richly.
 */

import React, { useState, useMemo, useCallback } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import {
  GraduationCap, BookOpen, Trophy, Briefcase, Clock, Award, Pause, Play,
  ChevronRight, Shield, Scale, Gavel, Rocket, Cpu, TrendingUp, Stethoscope,
  FlaskConical, CalendarDays, Users, Zap, Banknote, BadgeCheck, CircleCheck,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { Education, GameState, Loan } from '@/contexts/game/types';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, touchTargets, getAppScreenBottomPadding } from '@/utils/scaling';

import { getGlassCard, getPlatformShadows } from '@/utils/glassmorphismStyles';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import ProgressRing from '@/components/ui/ProgressRing';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip, { StatTile } from '@/components/ui/StatStrip';
import Chip from '@/components/ui/Chip';
import SectionTitle from '@/components/ui/SectionTitle';
import BaseModal from '@/components/ui/BaseModal';
import { Card, IconBubble } from '@/components/ui/Card';
import { useToast } from '@/contexts/ToastContext';
import EnrollModal, { EnrollTemplate } from '@/components/education/EnrollModal';
import {
  EDUCATION_PROGRAMS,
  EDUCATION_TIER_LABEL,
  EDUCATION_TIER_ORDER,
  EDUCATION_PREREQUISITES,
  unmetEducationPrerequisite,
  type EducationTierId,
} from '@/lib/education/programs';
import {
  enrollInProgram,
  quoteEnrollment,
  resolveCampusEventChoice,
  studyExtra,
  togglePauseProgram,
  toggleStudyGroup,
  withdrawFromProgram,
} from '@/contexts/game/actions/EducationActions';
import {
  STUDY_GROUP_BENEFITS,
  STUDY_GROUP_JOIN_COST,
  getRandomCampusEvent,
  type CampusEvent,
  type CampusEventChoice,
} from '@/lib/education/educationSystem';
import { highestGpa, meritGpa, gpaLetter, gpaBand, gpaBandLabel, jobOfferMultiplier, GpaBand } from '@/lib/education/gpa';
import { meritRate } from '@/lib/education/scholarships';

import { formatMoney } from '@/utils/moneyFormatting';
import { EmptyCard as EmptyText } from '@/components/ui/EmptyState';
import AppStage from '@/components/stage/AppStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import { appStageHue } from '@/lib/config/appIdentity';
import DepthCard from '@/components/ui/DepthCard';
import AcquireSheet from '@/components/stage/AcquireSheet';
import CourseCover from '@/components/education/CourseCover';
import { MODAL_HANDOFF_MS, purchaseGetsMoment, PRESSED_OPACITY } from '@/lib/config/motion';
import { numberStyles } from '@/lib/config/hierarchy';
import { useTimerManager } from '@/hooks/useTimerManager';
import { cue } from '@/utils/cue';

// Education's identity (S3 §1.1, Stage 7): the sage hue from APP_IDENTITY
// lives ONLY in the AppStage pool and the active segment icon. It used to be
// `accent.info`, which put blue on every Enroll / Study button, price chip and
// ring, and blue text on cards fails AA. Actions now use the one global
// accent (tint / tintBorder / brandText, `fill` for the one primary); chips
// are neutral data.
const HUE = appStageHue('education');

type IconType = React.ComponentType<{ size?: number; color?: string }>;

interface EducationAppProps {
  onBack: () => void;
}

type Tab = 'available' | 'enrolled' | 'completed';

const TABS: { id: Tab; label: string; icon: IconType }[] = [
  { id: 'available', label: 'Catalog',  icon: BookOpen },
  { id: 'enrolled',  label: 'Enrolled', icon: GraduationCap },
  { id: 'completed', label: 'Earned',   icon: Trophy },
];

// --- Academic directory tiers (presentational grouping of the catalog) -------
// The catalogue itself now lives in `lib/education/programs.ts`. It was moved
// there because `lib/` may not import values from `components/` (CLAUDE.md §5),
// which is what kept the two "start with all educations" prestige bonuses dead:
// with no catalogue in scope they completed the player's ENROLMENT list, which
// is empty at the start of every life.
type TierId = EducationTierId;
const TIER_ORDER: TierId[] = EDUCATION_TIER_ORDER;
const TIER_LABEL: Record<TierId, string> = EDUCATION_TIER_LABEL;

type CatalogEntry = EnrollTemplate & { tier: TierId };

const CATALOG: CatalogEntry[] = EDUCATION_PROGRAMS;

// --- Subject identity: a distinct GLYPH per programme, and a tint per FAMILY.
//
// Eleven programmes carried eleven private hexes, so the catalogue read as a
// paint chart while telling the player nothing - two law programmes shared an
// amber that meant "law" to nobody, and none of it was a colour used anywhere
// else in the app. The glyph is what makes a row recognisable; the tint now
// says which family it belongs to, in three shared accents.
const SUBJECT_ICON: Record<string, IconType> = {
  high_school: GraduationCap,
  police_academy: Shield,
  legal_studies: Scale,
  law_school: Gavel,
  entrepreneurship: Rocket,
  business_degree: Briefcase,
  computer_science: Cpu,
  masters_degree: BookOpen,
  mba: TrendingUp,
  medical_school: Stethoscope,
  phd: FlaskConical,
};
// The family tint (info / success / purple) is gone (Stage 7 wave A): it put
// `accent.success` green on every business and law row, a "good" colour that
// meant "law". The glyph is what makes a row recognisable; it is drawn in the
// one neutral icon colour now. Wave B's course covers carry the subject.
const SUBJECT_TINT = accent.muted;
function subjectFor(id: string): { Icon: IconType; tint: string } {
  return { Icon: SUBJECT_ICON[id] ?? GraduationCap, tint: SUBJECT_TINT };
}

const BAND_COLOR: Record<GpaBand, string> = {
  failing: accent.danger,
  atRisk: accent.warning,
  average: accent.info,
  solid: accent.info,
  honors: accent.success,
  topOfClass: accent.purple,
};

// ---------------------------------------------------------------------------
// Pure display helpers
// ---------------------------------------------------------------------------

interface GradeInfo {
  gpa: number;
  band: GpaBand;
  color: string;
  letter: string;
  label: string;
  noRecord: boolean;
}
function gradeInfo(ed: Education): GradeInfo {
  const noRecord = !!ed.completed && ed.gpa == null;
  const gpa = ed.gpa ?? 0;
  const band = noRecord ? 'solid' : gpaBand(gpa);
  return { gpa, band, color: BAND_COLOR[band], letter: gpaLetter(gpa), label: gpaBandLabel(band), noRecord };
}

/**
 * Weeks done of weeks total for an enrolled programme (IM4-10), from the two
 * fields the tick keeps (`duration`, `weeksRemaining`). Pure.
 */
export function courseWeeks(ed: Pick<Education, 'duration' | 'weeksRemaining'>): { done: number; total: number } {
  const total = Math.max(0, Math.round(Number.isFinite(ed.duration) ? ed.duration : 0));
  const remaining = Math.max(0, Math.min(total, Math.round(ed.weeksRemaining ?? total)));
  return { done: total - remaining, total };
}

function progressOf(ed: Education): number {
  const remaining = ed.weeksRemaining ?? ed.duration;
  const p = ed.duration > 0 ? 1 - remaining / ed.duration : 0;
  return Math.max(0, Math.min(1, p));
}

/** The student loan the bank system created for this programme, if any. */
function findStudentLoan(loans: Loan[] | undefined, ed: Education): Loan | undefined {
  if (!loans) return undefined;
  const target = `Student Loan: ${ed.name}`;
  return loans.find((l) => l.name === target);
}

interface StudyState {
  sessionsThisWeek: number;
  capReached: boolean;
  lowEnergy: boolean;
  disabled: boolean;
  label: string;
}
/**
 * Mirror studyExtra's real gates so the button can't silently no-op: it rejects
 * (with only a logger.warn) below 15 energy or past 3 sessions/week, or paused.
 */
function computeStudyState(gameState: GameState, ed: Education): StudyState {
  const sessionsThisWeek = gameState.weeklyStudySessions?.[ed.id] ?? 0;
  const capReached = sessionsThisWeek >= 3;
  const lowEnergy = (gameState.stats?.energy ?? 0) < 15;
  const readyToGraduate = (ed.weeksRemaining ?? ed.duration) <= 0;
  const disabled = !!ed.paused || readyToGraduate || capReached || lowEnergy;
  const label = readyToGraduate ? 'Next week: graduate'
    : ed.paused ? 'Resume to study'
    : capReached
    ? 'Studied 3/3 this week'
    : lowEnergy
      ? 'Too tired (−15 energy)'
      : `Study ${sessionsThisWeek}/3 (−15 energy, −5 happiness)`;
  return { sessionsThisWeek, capReached, lowEnergy, disabled, label };
}

// --- Course card copy (Stage 7 wave C, S3 §A7) -------------------------------
// The provider line is the credential the tier grants: the only "provider"
// fact the catalogue carries. No institution names are invented (Owner).
const TIER_CREDENTIAL: Record<TierId, string> = {
  foundation: 'Diploma',
  certificate: 'Certificate',
  undergrad: "Bachelor's degree",
  graduate: 'Graduate degree',
  professional: 'Professional degree',
};

/** "Undergraduate · Bachelor's degree" for a catalogue id; '' for an unknown one. */
export function courseProviderLine(programId: string): string {
  const entry = CATALOG.find((c) => c.id === programId);
  if (!entry) return '';
  return `${TIER_LABEL[entry.tier]} · ${TIER_CREDENTIAL[entry.tier]}`;
}

/** The muted meta line: "$12K · 30 weeks", or "Free · 104 weeks". */
export function courseMetaLine(cost: number, durationWeeks: number): string {
  return `${cost === 0 ? 'Free' : formatMoney(cost)} · ${formatStudyDuration(durationWeeks)}`;
}

/**
 * What `enrollInProgram` will really do, read from the same quote it re-runs
 * inside its updater (presentation only: picks the moment shown after the
 * tap, the `resolveBuyMiner` pattern). `ok` mirrors the action's two
 * rejections (a blocked quote; cash mode short of the net cost). `charged` is
 * the cash it takes: the net cost after aid and any tuition waiver in cash
 * mode, 0 on a loan (the loan pays tuition directly).
 */
export function resolveEnrollCharge(
  state: GameState,
  template: { id: string; name: string; cost: number; duration: number },
  mode: 'cash' | 'loan',
): {
  ok: boolean;
  charged: number;
  cashBefore: number;
  cashAfter: number;
  aidUSD: number;
  waiverSpentUSD: number;
  durationWeeks: number;
} {
  const q = quoteEnrollment(state, template);
  const cashBefore = q.cash;
  const ok = !q.blockedReason && (mode === 'loan' || cashBefore >= q.netCost);
  const charged = ok && mode === 'cash' ? q.netCost : 0;
  return {
    ok,
    charged,
    cashBefore,
    cashAfter: Math.max(0, cashBefore - charged),
    aidUSD: q.scholarship.totalUSD,
    waiverSpentUSD: q.waiverSpentUSD,
    durationWeeks: q.adjustedDuration,
  };
}

/** S3 §1.3: an enrolment whose cash charge is >= 5% of cash before it gets the AcquireSheet. */
export function enrollGetsSheet(charged: number, cashBefore: number): boolean {
  return purchaseGetsMoment(charged, cashBefore);
}

/** The enrolment the AcquireSheet presents: real cash before / after the charge. */
interface EnrolledMoment {
  name: string;
  before: number;
  after: number;
  aidUSD: number;
  waiverSpentUSD: number;
  durationWeeks: number;
}

// ---------------------------------------------------------------------------
// App shell
// ---------------------------------------------------------------------------

function EducationAppInner({ onBack }: EducationAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  const educations: Education[] = gameState.educations ?? [];
  const cash = gameState.stats?.money ?? 0;

  const enrolled = useMemo(() => educations.filter((e) => !e.completed), [educations]);
  const completed = useMemo(() => educations.filter((e) => e.completed), [educations]);
  const availableForCatalog = useMemo(
    () => CATALOG.filter((t) => !educations.some((e) => e.id === t.id)),
    [educations]
  );
  const catalogByTier = useMemo(() => {
    const groups: Record<TierId, CatalogEntry[]> = {
      foundation: [], certificate: [], undergrad: [], graduate: [], professional: [],
    };
    for (const e of availableForCatalog) groups[e.tier].push(e);
    return groups;
  }, [availableForCatalog]);

  // One memo for both GPA bases: `bestGpa` (overall - drives hiring) and
  // `scholarshipGpa` (PAID programmes only - the merit basis; the $0 High
  // School GPA farm no longer discounts tuition, see meritGpa's docblock).
  const { bestGpa, scholarshipGpa } = useMemo(
    () => ({ bestGpa: highestGpa(educations), scholarshipGpa: meritGpa(educations) }),
    [educations]
  );
  const hiringMult = useMemo(() => jobOfferMultiplier(bestGpa), [bestGpa]);
  const bestGradeColor = BAND_COLOR[gpaBand(bestGpa)];

  const studentLoans = useMemo(
    () => (gameState.loans ?? []).filter((l) => l.name.startsWith('Student Loan:')),
    [gameState.loans]
  );
  const weeklyLoanPayment = useMemo(
    () => studentLoans.reduce((s, l) => s + (l.weeklyPayment || 0), 0),
    [studentLoans]
  );
  const honorsCount = useMemo(
    () => completed.filter((e) => {
      const g = gradeInfo(e);
      return !g.noRecord && (g.band === 'honors' || g.band === 'topOfClass');
    }).length,
    [completed]
  );
  const totalExamsPassed = useMemo(
    () => completed.reduce((s, e) => s + (e.examsPassed ?? 0), 0),
    [completed]
  );

  const [activeTab, setActiveTab] = useState<Tab>(enrolled.length > 0 ? 'enrolled' : 'available');
  const [enrollTarget, setEnrollTarget] = useState<EnrollTemplate | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The enrolment moment (S3 §1.3). `enrolledMoment` stays in state after
  // Done so the sheet can play its exit; `enrolledOpen` drives visibility.
  const [enrolledMoment, setEnrolledMoment] = useState<EnrolledMoment | null>(null);
  const [enrolledOpen, setEnrolledOpen] = useState(false);
  // The moment opens after the detail sheet has closed (MODAL_HANDOFF_MS).
  const { setTimeout: scheduleHandoff } = useTimerManager();

  const selectedCourse = useMemo(
    () => (selectedId ? educations.find((e) => e.id === selectedId) ?? null : null),
    [educations, selectedId]
  );
  const inDetail = selectedCourse != null;
  useAppBack(selectedId != null, () => setSelectedId(null));

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  const handleStudy = useCallback((id: string) => {
    studyExtra(setGameState, id);
    queueSave();
  }, [setGameState, queueSave]);

  const handleTogglePause = useCallback((id: string) => {
    togglePauseProgram(setGameState, id);
    queueSave();
  }, [setGameState, queueSave]);

  const handleWithdraw = useCallback((id: string) => {
    gameAlert('Withdraw from program?', 'Course progress will be lost and tuition is not refunded. Any student loan remains payable. You can pause instead to keep your progress.', [
      { text: 'Keep studying', style: 'cancel' },
      { text: 'Withdraw', style: 'destructive', onPress: () => {
        withdrawFromProgram(setGameState, id);
        queueSave();
        setSelectedId((cur) => (cur === id ? null : cur));
      } },
    ]);
  }, [setGameState, queueSave]);

  const handleToggleStudyGroup = useCallback((id: string) => {
    toggleStudyGroup(setGameState, id);
    queueSave();
  }, [setGameState, queueSave]);

  // Campus events: the weekly tick flags `pendingCampusEventEducationId` when
  // one fires. The flag only carries the education id, so the UI draws the
  // concrete event ONCE when the flag appears (stable across re-renders) and
  // presents its real choices - each applies stat/money effects via
  // resolveCampusEventChoice, restoring the decision mechanic instead of the
  // old consequence-free "something happened" dismiss banner.
  const pendingCampusEventId = gameState.pendingCampusEventEducationId;
  const pendingCampusEventName = useMemo(
    () => educations.find((e) => e.id === pendingCampusEventId)?.name,
    [educations, pendingCampusEventId]
  );
  const [activeCampusEvent, setActiveCampusEvent] = useState<CampusEvent | null>(null);
  React.useEffect(() => {
    if (pendingCampusEventId) {
      setActiveCampusEvent((cur) => cur ?? getRandomCampusEvent());
    } else {
      setActiveCampusEvent(null);
    }
  }, [pendingCampusEventId]);
  const handleCampusEventChoice = useCallback((choice: CampusEventChoice) => {
    resolveCampusEventChoice(setGameState, choice);
    queueSave();
    // The outcome used to be a second hand-rolled floating card with its own
    // dismiss timer. It is one line of text with a lifetime - which is a toast,
    // and the app already has one.
    showToast(choice.resultText, 'info');
  }, [setGameState, queueSave, showToast]);

  // --- Tab bodies --------------------------------------------------------
  const renderAvailable = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {/* The stage (Stage 7 wave A): the grad cap on the sage pool, the
          catalogue size as the caption above the art, the old SceneCard's
          subtitle as the muted line. Wave B rebuilds the course cards. */}
      <View style={{ gap: responsiveSpacing.xs }}>
        <AppStage
          testID="education-stage"
          hue={HUE}
          source={studioNightArt.gradCap.base}
          accessibilityLabel="A graduation cap"
          number={{
            value: availableForCatalog.length,
            label: 'Back to class',
            format: (n) => `${n} program${n === 1 ? '' : 's'} open`,
            testID: 'education-stage-number',
          }}
        />
        <Text style={[styles.stageLine, { color: theme.textMuted }]}>Compare tuition, study time and entry requirements.</Text>
      </View>
      <EconomyEventBanner context="generic" />
      {availableForCatalog.length === 0 ? (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Catalog" />
          <EmptyText theme={theme} darkMode={darkMode}>You&apos;ve enrolled in every program in the catalog.</EmptyText>
        </View>
      ) : (
        TIER_ORDER.map((tier) => {
          const items = catalogByTier[tier];
          if (items.length === 0) return null;
          return (
            <View key={tier} style={{ gap: responsiveSpacing.sm }}>
              <SectionTitle title={TIER_LABEL[tier]} right={<Chip label={String(items.length)} />} />
              {items.map((entry) => (
                <CatalogCard
                  key={entry.id}
                  entry={entry}
                  theme={theme}
                  requirement={EDUCATION_PREREQUISITES[entry.id]?.label}
                  requirementMet={!unmetEducationPrerequisite(entry.id, educations)}
                  onOpen={() => setEnrollTarget(entry)}
                />
              ))}
            </View>
          );
        })
      )}
    </View>
  );

  const renderEnrolled = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {bestGpa > 0 && (
        // Six numbers became three: the GPA a player studies to raise, how many
        // programmes are running, and what the loans cost every week. Energy is
        // on the HUD already, and the letter grade, the band and the hiring
        // multiplier are all restatements of the GPA - so they ride as its
        // sub-line and one chip rather than as three more tiles.
        <View style={{ gap: responsiveSpacing.sm }}>
          {/* The stage (Stage 7 wave A): the grad cap, the GPA as the one
              number (white: a GPA is a level, not a change). Replaces the
              icon-bubble standing row. */}
          <AppStage
            testID="education-stage"
            hue={HUE}
            source={studioNightArt.gradCap.base}
            accessibilityLabel="A graduation cap"
            number={{
              value: bestGpa,
              label: 'Academic standing',
              format: (n) => `${n.toFixed(2)} · ${gpaLetter(n)}`,
              testID: 'education-stage-number',
            }}
          />
          <View style={styles.chipRow}>
            <Chip
              label={gpaBandLabel(gpaBand(bestGpa))}
              icon={<Award size={scale(11)} color={bestGradeColor} />}
              tint={bestGradeColor}
            />
          </View>
          <Card style={styles.heroCard}>
          <StatStrip
            items={[
              {
                label: 'GPA',
                value: bestGpa.toFixed(2),
                sub: `×${hiringMult.toFixed(2)} on job offers`,
              },
              { label: 'Enrolled', value: enrolled.length },
              { label: 'Loans / wk', value: formatMoney(weeklyLoanPayment) },
            ]}
          />
          </Card>
        </View>
      )}

      <View style={{ gap: responsiveSpacing.md }}>
        {enrolled.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>
            Not enrolled in anything. Pick a program from the Catalog tab.
          </EmptyText>
        ) : (
          enrolled.map((e) => (
            <CourseCard
              key={e.id}
              ed={e}
              theme={theme}
              darkMode={darkMode}
              study={computeStudyState(gameState, e)}
              onOpen={() => setSelectedId(e.id)}
              onStudy={() => handleStudy(e.id)}
            />
          ))
        )}
      </View>
    </View>
  );

  const renderCompleted = () => (
    <View style={{ gap: responsiveSpacing.lg }}>
      {completed.length > 0 && (
        <View style={{ gap: responsiveSpacing.sm }}>
          {/* The stage (Stage 7 wave A): the diploma, its wax seal lit (the
              seal keeps the global accent's light; the sage is the pool),
              credentials earned as the one number. Wave B brings the wall. */}
          <AppStage
            testID="education-stage"
            hue={HUE}
            source={studioNightArt.diploma.base}
            masks={[{ part: 'seal', source: studioNightArt.diploma.masks.seal, active: true, hue: accent.brand }]}
            accessibilityLabel="A diploma with its seal lit"
            number={{
              value: completed.length,
              label: 'Transcript',
              format: (n) => `${n} ${n === 1 ? 'credential' : 'credentials'}`,
              testID: 'education-stage-number',
            }}
          />
          <Card style={styles.heroCard}>
          <StatStrip
            items={[
              // No graded programme yet reads "-", not a red "0.00" beside a
              // wall of credentials (diplomas granted outright carry no GPA).
              bestGpa > 0
                ? { label: 'Best GPA', value: bestGpa.toFixed(2) }
                : { label: 'Best GPA', value: '-' },
              {
                label: 'Honors',
                value: honorsCount,
                sub: `${totalExamsPassed} exams passed`,
              },
            ]}
          />
          </Card>
        </View>
      )}

      <View style={{ gap: responsiveSpacing.sm }}>
        {completed.length === 0 ? (
          <EmptyText theme={theme} darkMode={darkMode}>No completed programs yet.</EmptyText>
        ) : (
          <>
            <SectionTitle title="Your credentials" />
            {/* S3 §A7: each degree is the diploma on its plinth with the seal
                lit, two per row, the name UNDER the art (never over it). */}
            <View style={styles.wall} testID="education-diploma-wall">
              {completed.map((e) => (
                <DiplomaTile key={e.id} ed={e} theme={theme} onOpen={() => setSelectedId(e.id)} />
              ))}
            </View>
          </>
        )}
      </View>
    </View>
  );

  const goBack = inDetail ? () => setSelectedId(null) : onBack;
  const headerTitle = inDetail && selectedCourse ? selectedCourse.name : 'Education';

  return (
    <View style={[styles.root, { backgroundColor: theme.background, paddingTop: 0 }]}>
      {/* Renders unconditionally; back returns to the list from a detail page,
          or exits the app from the tab list. The cash chip is now read out to
          screen readers, which the hand-rolled one never was. */}
      <AppHeader
        title={headerTitle}
        onBack={goBack}
        backLabel={inDetail ? 'Back to courses' : 'Back'}
        right={<CashChip value={formatMoney(cash)} />}
      />

      {inDetail && selectedCourse ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
        >
          <CourseDetail
            ed={selectedCourse}
            theme={theme}
            darkMode={darkMode}
            bestGpa={bestGpa}
            scholarshipGpa={scholarshipGpa}
            study={computeStudyState(gameState, selectedCourse)}
            loan={findStudentLoan(gameState.loans, selectedCourse)}
            onStudy={() => handleStudy(selectedCourse.id)}
            onTogglePause={() => handleTogglePause(selectedCourse.id)}
            onToggleStudyGroup={() => handleToggleStudyGroup(selectedCourse.id)}
            onWithdraw={() => handleWithdraw(selectedCourse.id)}
            canAffordStudyGroup={cash >= STUDY_GROUP_JOIN_COST}
          />
        </ScrollView>
      ) : (
        <>
          <SegmentedControl
            style={styles.tabs}
            activeColor={HUE}
            value={activeTab}
            onChange={setActiveTab}
            segments={TABS.map((t) => ({ key: t.id, label: t.label, icon: t.icon }))}
          />

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
          >
            {activeTab === 'available' && renderAvailable()}
            {activeTab === 'enrolled' && renderEnrolled()}
            {activeTab === 'completed' && renderCompleted()}
          </ScrollView>
        </>
      )}

      <EnrollModal
        visible={!!enrollTarget}
        template={enrollTarget}
        gameState={gameState}
        darkMode={darkMode}
        onClose={() => setEnrollTarget(null)}
        onConfirm={(mode, classIds) => {
          if (enrollTarget) {
            // Presentation only: read before the action, to pick the moment
            // shown after it. The action itself, its gating and its failures
            // are unchanged (it re-quotes inside its updater).
            const charge = resolveEnrollCharge(gameState, enrollTarget, mode);
            enrollInProgram(setGameState, {
              templateId: enrollTarget.id,
              name: enrollTarget.name,
              description: enrollTarget.description,
              cost: enrollTarget.cost,
              duration: enrollTarget.duration,
              mode,
              classIds,
            });
            queueSave();
            setActiveTab('enrolled');
            if (charge.ok && enrollGetsSheet(charge.charged, charge.cashBefore)) {
              setEnrolledMoment({
                name: enrollTarget.name,
                before: charge.cashBefore,
                after: charge.cashAfter,
                aidUSD: charge.aidUSD,
                waiverSpentUSD: charge.waiverSpentUSD,
                durationWeeks: charge.durationWeeks,
              });
              scheduleHandoff(() => setEnrolledOpen(true), MODAL_HANDOFF_MS);
            } else if (charge.ok && charge.charged > 0) {
              // A small charge still gets the money-out cue; the inline
              // success is the Enrolled tab the screen moves to.
              cue('moneyOut', {
                amount: charge.charged,
                cash: charge.cashBefore,
                initiated: 'player',
                key: `enroll:${enrollTarget.id}`,
              });
            }
          }
          setEnrollTarget(null);
        }}
      />

      {enrolledMoment ? (
        <AcquireSheet
          visible={enrolledOpen}
          onDone={() => setEnrolledOpen(false)}
          asset={studioNightArt.gradCap.base}
          assetLabel="A graduation cap"
          hue={HUE}
          kicker="New program"
          title="Enrolled"
          accentLine={enrolledMoment.name}
          cash={{ before: enrolledMoment.before, after: enrolledMoment.after }}
          stats={[
            { label: 'Study time', value: formatStudyDuration(enrolledMoment.durationWeeks) },
            ...(enrolledMoment.aidUSD - enrolledMoment.waiverSpentUSD > 0
              ? [{ label: 'Scholarship', value: `−${formatMoney(enrolledMoment.aidUSD - enrolledMoment.waiverSpentUSD)}` }]
              : []),
            ...(enrolledMoment.waiverSpentUSD > 0
              ? [{ label: 'Tuition credit', value: `−${formatMoney(enrolledMoment.waiverSpentUSD)}` }]
              : []),
          ]}
          testID="education-enroll-acquire"
        />
      ) : null}

      {/* The campus event was a hand-rolled absolutely-positioned card - some
          48 lines of inline style reimplementing a dialog. It is a centred
          BaseModal now: same choices, same handlers, same effects. */}
      <BaseModal
        visible={!!(pendingCampusEventId && activeCampusEvent)}
        // No dismiss. The event is a decision with effects and the card it
        // replaces had no way out either; `hideCloseButton` keeps that true
        // rather than offering an X that would do nothing.
        onClose={() => {}}
        hideCloseButton
        title={activeCampusEvent?.title ?? 'Campus event'}
        subtitle={pendingCampusEventName}
        variant="center"
      >
        {activeCampusEvent ? (
          <View style={{ gap: responsiveSpacing.sm }}>
            <Text style={[styles.eventBody, { color: theme.textSecondary }]}>
              {activeCampusEvent.description}
            </Text>
            <View style={styles.actionRow}>
              {activeCampusEvent.choices.map((choice) => (
                <Pressable
                  key={choice.label}
                  onPress={() => handleCampusEventChoice(choice)}
                  accessibilityRole="button"
                  accessibilityLabel={choice.label}
                  style={({ pressed }) => [styles.actionBtn,
                    {
                      flex: 1,
                      backgroundColor: accent.tint,
                      borderWidth: 1,
                      borderColor: accent.tintBorder,
                    }, pressed && { opacity: PRESSED_OPACITY }]}
                >
                  <Text style={[styles.actionBtnText, { color: accent.brandText }]}>{choice.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </BaseModal>

    </View>
  );
}

// ---------------------------------------------------------------------------
// Signature components
// ---------------------------------------------------------------------------

/** Join / leave a study group - the missing writer for `studyGroupActive`.
 *  Active: leave (free). Inactive: join for a one-time cost, gated on affordability. */
function StudyGroupButton({ ed, theme, canAfford, onPress }: {
  ed: Education;
  theme: ReturnType<typeof getThemeColors>;
  canAfford: boolean;
  onPress: () => void;
}) {
  const active = !!ed.studyGroupActive;
  // Inactive + unaffordable is the only disabled case (leaving is always allowed).
  const disabled = !active && !canAfford;
  // Joined = a real state (success); joining = the global accent's secondary.
  const tint = active ? accent.success : accent.brand;
  const ink = active ? accent.success : accent.brandText;
  const label = active
    ? 'Leave study group'
    : `Join study group · ${formatMoney(STUDY_GROUP_JOIN_COST)}`;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.actionBtn,
        disabled
          ? { backgroundColor: theme.surfaceElevated }
          : { backgroundColor: withAlpha(tint, 0.14), borderWidth: 1, borderColor: withAlpha(tint, 0.30) }, pressed && { opacity: PRESSED_OPACITY }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
    >
      <Users size={scale(14)} color={disabled ? theme.textMuted : ink} />
      <Text style={[styles.actionBtnText, { color: disabled ? theme.textMuted : ink }]} numberOfLines={1}>
        {disabled ? `Study group · need ${formatMoney(STUDY_GROUP_JOIN_COST)}` : label}
      </Text>
    </Pressable>
  );
}

/**
 * Enrolled course - the course card (cover, provider) plus a ring with weeks
 * left as its number, two chips, one Study button.
 *
 * Everything this card used to carry as well (the study group, Pause,
 * Withdraw, the loan balance, the exam record) is on the course page, one tap
 * away through the head. Nothing was removed - a list of three programmes was
 * offering twelve equally-weighted buttons, and the weekly action was one of
 * them.
 */
function CourseCard({ ed, theme, darkMode, study, onOpen, onStudy }: {
  ed: Education;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  study: StudyState;
  onOpen: () => void;
  onStudy: () => void;
}) {
  const grade = gradeInfo(ed);
  const pct = progressOf(ed);
  const weeksLeft = Math.max(0, Math.round(ed.weeksRemaining ?? ed.duration));
  const weeks = courseWeeks(ed);
  const provider = courseProviderLine(ed.id);

  return (
    <DepthCard level="e1" padding="none" testID={`education-enrolled-${ed.id}`}>
      {/* The course card (cover, title, provider) is the head: tap it to open
          the full course page. Study stays a sibling, never nested inside
          another button, so a screen reader reaches both. */}
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open ${ed.name}`} style={({ pressed }) => pressed && { opacity: 0.85 }}
      >
        <CourseCover programId={ed.id} hue={HUE} testID={`education-enrolled-${ed.id}-cover`} />
        <View style={styles.courseHead}>
          {/* IM4-10: the ring is weeks DONE of weeks TOTAL - the fill and
              the number say the same thing. Weeks left is the line beside it. */}
          <ProgressRing
            value={pct * 100}
            size={68}
            strokeWidth={6}
            state="active"
            accentColor={accent.brand}
            trackColor={withAlpha(theme.textMuted, darkMode ? 0.22 : 0.30)}
            surfaceColor={theme.surface}
            borderColor={theme.border}
            inkColor={theme.text}
            showPill={false}
            ambient={false}
            label={`${ed.name}, ${weeks.done} of ${weeks.total} weeks done, ${weeksLeft} ${weeksLeft === 1 ? 'week' : 'weeks'} left`}
          >
            <View style={styles.ringCenter} testID={`education-enrolled-${ed.id}-weeks`}>
              <Text style={[numberStyles.medium, { color: theme.text }]} maxFontSizeMultiplier={1.2}>{weeks.done}</Text>
              <Text style={[styles.ringUnit, { color: theme.textMuted }]}>of {weeks.total} wks</Text>
            </View>
          </ProgressRing>

          <View style={{ flex: 1, gap: responsiveSpacing.xs }}>
            <Text style={[styles.courseName, { color: theme.text }]} numberOfLines={2}>{ed.name}</Text>
            {provider ? (
              <Text style={[styles.providerLine, { color: theme.textSecondary }]} numberOfLines={1}>{provider}</Text>
            ) : null}
            <Text style={[styles.metaLine, { color: theme.textMuted }]} testID={`education-enrolled-${ed.id}-left`}>
              {weeksLeft === 0 ? 'Graduates next week' : `${weeksLeft} ${weeksLeft === 1 ? 'week' : 'weeks'} left`}
            </Text>
            {/* How it is going, and whether it is running at all. A paused
                programme says so here because that changes what Study does. */}
            <View style={styles.chipRow}>
              <Chip label={`${grade.letter} ${grade.gpa.toFixed(2)}`} tint={grade.color} />
              {ed.paused ? (
                <Chip icon={<Pause size={scale(11)} color={accent.warning} />} label="Paused" tint={accent.warning} />
              ) : (
                <Chip icon={<CalendarDays size={scale(11)} color={theme.textMuted} />} label={`Sem ${ed.semesterNumber ?? 1}`} />
              )}
            </View>
          </View>

          <ChevronRight size={scale(18)} color={theme.textMuted} />
        </View>
      </Pressable>

      {/* ONE action on the card - the one taken every week. Study spans the
          full row so its gated label (sessions / energy / reason) stays
          legible. */}
      <View style={styles.courseFoot}>
        <Pressable
          disabled={study.disabled}
          onPress={onStudy}
          style={({ pressed }) => [styles.actionBtn,
            study.disabled
              ? { backgroundColor: theme.surfaceElevated }
              : { backgroundColor: accent.tint, borderWidth: 1, borderColor: accent.tintBorder }, pressed && { opacity: PRESSED_OPACITY }]}
          accessibilityRole="button"
          accessibilityLabel={study.label}
          accessibilityState={{ disabled: study.disabled }}
        >
          <Zap size={scale(14)} color={study.disabled ? theme.textMuted : accent.brandText} />
          <Text style={[styles.actionBtnText, { color: study.disabled ? theme.textMuted : accent.brandText }]} numberOfLines={1}>
            {study.label}
          </Text>
        </Pressable>
      </View>
    </DepthCard>
  );
}

/**
 * Catalogue course card (S3 §A7): the card IS the button. Cover = the
 * subject prop on the plinth (no pool per row), then the title, the provider
 * line and the muted meta. No per-row Enroll: the tap opens the detail sheet
 * (`EnrollModal`), whose one primary enrols through the same handler with the
 * same gating. The entry requirement stays on the card because it changes
 * what the sheet will allow.
 */
function CatalogCard({ entry, theme, requirement, requirementMet, onOpen }: {
  entry: CatalogEntry;
  theme: ReturnType<typeof getThemeColors>;
  /** LIFE-16: the entry requirement in words, if the programme has one. */
  requirement?: string;
  requirementMet: boolean;
  onOpen: () => void;
}) {
  const provider = courseProviderLine(entry.id);
  const meta = courseMetaLine(entry.cost, entry.duration);
  return (
    <DepthCard
      level="e1"
      padding="none"
      onPress={onOpen}
      accessibilityLabel={`${entry.name}, ${meta}. View details`}
      testID={`education-course-${entry.id}`}
    >
      <CourseCover programId={entry.id} hue={HUE} testID={`education-course-${entry.id}-cover`} />
      <View style={styles.cardBody}>
        {/* Two lines: one truncated "High School Diplo…" on a row with room
            to spare (VIS-15). */}
        <Text style={[styles.courseName, { color: theme.text }]} numberOfLines={2}>{entry.name}</Text>
        {provider ? (
          <Text style={[styles.providerLine, { color: theme.textSecondary }]} numberOfLines={1}>{provider}</Text>
        ) : null}
        <Text style={[styles.metaLine, { color: theme.textMuted }]} numberOfLines={1}>{meta}</Text>
        {requirement ? (
          <View style={styles.chipRow}>
            <Chip
              tone={requirementMet ? 'success' : 'warning'}
              label={requirementMet ? 'Requirement met' : `Needs ${requirement}`}
            />
          </View>
        ) : null}
      </View>
    </DepthCard>
  );
}

/**
 * Completed credential - its object on the plinth with its part lit (light
 * means earned), the name under it, the grade muted below. Tap for the
 * transcript page.
 */
function DiplomaTile({ ed, theme, onOpen }: {
  ed: Education;
  theme: ReturnType<typeof getThemeColors>;
  onOpen: () => void;
}) {
  const grade = gradeInfo(ed);
  const gradeLine = grade.noRecord ? 'On record' : `${grade.letter} ${grade.gpa.toFixed(2)} · ${grade.label}`;
  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.wallCell, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`View transcript for ${ed.name}, ${gradeLine}`}
      testID={`education-diploma-${ed.id}`}
    >
      <CourseCover programId={ed.id} lit hue={HUE} testID={`education-diploma-${ed.id}-cover`} />
      <Text style={[styles.wallName, { color: theme.text }]} numberOfLines={2}>{ed.name}</Text>
      <Text style={[styles.metaLine, { color: theme.textMuted }]} numberOfLines={1}>{gradeLine}</Text>
    </Pressable>
  );
}

/** Full course / transcript detail page (presentational sub-view). */
function CourseDetail({ ed, theme, darkMode, bestGpa, scholarshipGpa, study, loan, onStudy, onTogglePause, onToggleStudyGroup, onWithdraw, canAffordStudyGroup }: {
  ed: Education;
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  bestGpa: number;
  /** Best GPA among PAID programmes - the merit-scholarship basis. */
  scholarshipGpa: number;
  study: StudyState;
  loan?: Loan;
  onStudy: () => void;
  onTogglePause: () => void;
  onToggleStudyGroup: () => void;
  onWithdraw: () => void;
  canAffordStudyGroup: boolean;
}) {
  const grade = gradeInfo(ed);
  const pct = progressOf(ed);
  const { Icon: SubjIcon, tint: subjTint } = subjectFor(ed.id);
  const weeksLeft = ed.weeksRemaining ?? ed.duration;
  const passed = ed.examsPassed ?? 0;
  const failed = ed.examsFailed ?? 0;
  const exams = passed + failed;
  const passRate = exams > 0 ? Math.round((passed / exams) * 100) : null;
  // Same basis the enrolment quote charges (meritGpa - paid programmes only),
  // so the advertised rate equals the applied rate.
  const currentMerit = Math.round(meritRate(scholarshipGpa) * 100);
  const classes = ed.enrolledClasses ?? [];

  return (
    <View style={{ gap: responsiveSpacing.lg }}>
      <Card style={styles.heroCard}>
        <View style={styles.detailHeroRow}>
          <ProgressRing
            value={pct * 100}
            size={104}
            strokeWidth={8}
            state={ed.completed ? 'done' : 'active'}
            accentColor={accent.brand}
            positiveColor={grade.color}
            trackColor={withAlpha(theme.textMuted, darkMode ? 0.22 : 0.30)}
            surfaceColor={theme.surface}
            borderColor={theme.border}
            inkColor={theme.text}
            ambient={false}
            label={`${ed.name}, ${Math.round(pct * 100)} percent complete`}
          >
            <SubjIcon size={scale(34)} color={subjTint} />
          </ProgressRing>
          <View style={{ flex: 1, gap: responsiveSpacing.xs }}>
            <Text style={[styles.heroLabel, { color: theme.textMuted }]}>
              {ed.completed ? 'Credential' : 'In progress'}
            </Text>
            <Text style={[styles.detailTitle, { color: theme.text }]} numberOfLines={2}>{ed.name}</Text>
            <View style={styles.chipRow}>
              <Chip icon={<Award size={scale(11)} color={grade.color} />} label={grade.noRecord ? 'Graduated' : `${grade.letter} ${grade.gpa.toFixed(2)}`} tint={grade.color} />
              <Chip label={grade.noRecord ? 'On record' : grade.label} tint={grade.color} />
            </View>
            {ed.completed ? (
              <View style={styles.chipRow}>
                <Chip icon={<BadgeCheck size={scale(11)} color={accent.success} />} label="Earned" tint={accent.success} />
              </View>
            ) : (
              <View style={styles.chipRow}>
                <Chip icon={<Clock size={scale(11)} color={theme.textMuted} />} label={`${formatStudyDuration(weeksLeft)} left`} />
                <Chip icon={<CalendarDays size={scale(11)} color={theme.textMuted} />} label={`Sem ${ed.semesterNumber ?? 1}`} />
              </View>
            )}
          </View>
        </View>
      </Card>

      {/* Stat grid - surfaces record fields the list rows can't fit. */}
      <View style={styles.detailGrid}>
        <DetailCard theme={theme} darkMode={darkMode}>
          <StatTile align="left" label="Progress" value={`${Math.round(pct * 100)}%`} sub={`${formatStudyDuration(weeksLeft)} left of ${formatStudyDuration(ed.duration)}`} />
        </DetailCard>
        <DetailCard theme={theme} darkMode={darkMode}>
          <StatTile align="left" label="GPA" value={grade.noRecord ? '-' : grade.gpa.toFixed(2)} sub={grade.noRecord ? 'no grade on file' : `${grade.letter} · ${grade.label}`} />
        </DetailCard>
        <DetailCard theme={theme} darkMode={darkMode}>
          <StatTile
            align="left"
            label="Exams"
            value={exams > 0 ? `${passed} of ${exams}` : 'None yet'}
            sub={passRate != null ? `${passRate}% pass rate` : 'no exams taken'}
          />
        </DetailCard>
        <DetailCard theme={theme} darkMode={darkMode}>
          <StatTile align="left" label="Semester" value={String(ed.semesterNumber ?? 1)} sub={ed.studyGroupActive ? 'study group active' : 'solo study'} />
        </DetailCard>
        {!ed.completed && (
          <DetailCard theme={theme} darkMode={darkMode}>
            <StatTile align="left" label="Study budget" value={`${study.sessionsThisWeek}/3`} sub="sessions this week" />
          </DetailCard>
        )}
        <DetailCard theme={theme} darkMode={darkMode}>
          <StatTile align="left" label="Scholarship rate" value={`${currentMerit}%`} sub="at your best paid-program GPA" />
        </DetailCard>
      </View>

      {/* Enrolled classes - richest previously-hidden data. */}
      {classes.length > 0 && (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Classes" right={<Chip label={String(classes.length)} />} />
          <View
            style={[
              getGlassCard(darkMode, 6),
              { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: responsiveBorderRadius.xl },
            ]}
          >
            <View style={styles.classList}>
              {classes.map((c, i) => (
                <View key={c.id} style={[styles.classRow, i > 0 && { borderTopWidth: 1, borderTopColor: theme.border }]}>
                  <View style={[styles.classDot, { backgroundColor: c.completed ? accent.success : theme.textMuted }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.className, { color: theme.text }]} numberOfLines={1}>{c.name}</Text>
                    <Text style={[styles.classMeta, { color: theme.textMuted }]} numberOfLines={1}>
                      {c.category} · difficulty {c.difficulty}/3
                    </Text>
                  </View>
                  {c.completed ? (
                    <CircleCheck size={scale(16)} color={accent.success} />
                  ) : (
                    <Text style={[styles.classPending, { color: theme.textMuted }]}>In progress</Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* Linked student loan - cross-system readout (routed through the bank). */}
      {loan && (
        <View style={{ gap: responsiveSpacing.sm }}>
          <SectionTitle title="Student loan" />
          <View
            style={[
              getGlassCard(darkMode, 6),
              { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: responsiveBorderRadius.xl },
            ]}
          >
            <View style={styles.loanInner}>
              <View style={styles.loanTopRow}>
                <IconBubble color={theme.textSecondary}>
                  <Banknote size={scale(18)} color={theme.textSecondary} />
                </IconBubble>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.loanBalance, { color: theme.text }]}>{formatMoney(loan.remaining)}</Text>
                  <Text style={[styles.loanSub, { color: theme.textMuted }]}>remaining of {formatMoney(loan.principal)}</Text>
                </View>
                {loan.autoPay && <Chip icon={<CircleCheck size={scale(11)} color={accent.success} />} label="Auto-pay" tint={accent.success} />}
              </View>
              <StatStrip
                items={[
                  { label: 'Weekly', value: formatMoney(loan.weeklyPayment) },
                  { label: 'APR', value: `${(loan.rateAPR * 100).toFixed(1)}%` },
                  { label: 'Weeks left', value: loan.weeksRemaining },
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* Description */}
      <View style={{ gap: responsiveSpacing.sm }}>
        <SectionTitle title="About" />
        <View
          style={[
            getGlassCard(darkMode, 6),
            { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: responsiveBorderRadius.xl },
          ]}
        >
          <Text style={[styles.aboutText, { color: theme.textSecondary }]}>{ed.description}</Text>
        </View>
      </View>

      {/* Actions - only for in-progress programmes. */}
      {!ed.completed && (
        <View style={{ gap: responsiveSpacing.sm }}>
          {/* Recipe D primary CTA: outer wrap carries solid fill + shadow (so
              Android elevation & the flat fallback both read correct); inner
              clipped view carries the gradient wash + content. */}
          <Pressable
            disabled={study.disabled}
            onPress={onStudy}
            accessibilityRole="button"
            accessibilityLabel={study.label}
            accessibilityState={{ disabled: study.disabled }}
            style={({ pressed }) => [styles.primaryCtaWrap,
              { backgroundColor: study.disabled ? theme.surfaceElevated : accent.fill },
              !study.disabled && getPlatformShadows(5, 0.3, 2, 8), pressed && { opacity: 0.85 }]}
          >
            {/* The wrap above carries the solid fill; the gradient that used to
                sit here ran from the identity colour to a second shade of
                itself, which is decoration on a button that is already one
                colour. */}
            <View style={styles.primaryCta}>
              <Zap size={scale(16)} color={study.disabled ? theme.textMuted : uiPalette.white} />
              <Text style={[styles.primaryCtaText, { color: study.disabled ? theme.textMuted : uiPalette.white }]} numberOfLines={1}>
                {study.label}
              </Text>
            </View>
          </Pressable>

          <StudyGroupButton
            ed={ed}
            theme={theme}
            canAfford={canAffordStudyGroup}
            onPress={onToggleStudyGroup}
          />
          {/**
           * C-12. The button asked for money and named no benefit, which is
           * partly why nobody noticed `extraProgress` was never wired up. Read
           * from the constant so the copy cannot drift from the effect.
           */}
          <Text style={[styles.aboutText, { color: theme.textMuted }]}>
            {`Study group: +${Math.round(STUDY_GROUP_BENEFITS.examBonus * 100)}% exam pass chance, `}
            {`+${STUDY_GROUP_BENEFITS.extraProgress} extra week per study session, `}
            {`+${STUDY_GROUP_BENEFITS.weeklyHappiness} happiness and `}
            {`−${STUDY_GROUP_BENEFITS.weeklyEnergyCost} energy each week.`}
          </Text>

          <View style={styles.actionRow}>
            <Pressable
              onPress={onTogglePause}
              style={({ pressed }) => [styles.actionBtn, { flex: 1, backgroundColor: theme.surfaceElevated }, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="button"
              accessibilityLabel={ed.paused ? 'Resume program' : 'Pause program'}
            >
              {ed.paused ? <Play size={scale(14)} color={accent.success} /> : <Pause size={scale(14)} color={accent.warning} />}
              <Text style={[styles.actionBtnText, { color: ed.paused ? accent.success : accent.warning }]}>
                {ed.paused ? 'Resume' : 'Pause'}
              </Text>
            </Pressable>
            <Pressable
              onPress={onWithdraw}
              style={({ pressed }) => [styles.actionBtn,
                { flex: 1, backgroundColor: withAlpha(accent.danger, darkMode ? 0.10 : 0.08), borderWidth: 1, borderColor: withAlpha(accent.danger, 0.30) }, pressed && { opacity: PRESSED_OPACITY }]}
              accessibilityRole="button"
              accessibilityLabel="Withdraw from program"
            >
              <Text style={[styles.actionBtnText, { color: accent.dangerText }]}>Withdraw</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

/** The card shell around one detail statistic. */
function DetailCard({ theme, darkMode, children }: {
  theme: ReturnType<typeof getThemeColors>;
  darkMode: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        getGlassCard(darkMode, 6),
        styles.detailStatCard,
        { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: responsiveBorderRadius.xl },
      ]}
    >
      {children}
    </View>
  );
}

export default function EducationApp(props: EducationAppProps) {
  return (
    <ErrorBoundary>
      <EducationAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // The segmented control sits directly under the header, which anchors the
  // screen - so the header carries no bottom border.
  tabs: {
    marginHorizontal: responsiveSpacing.md,
    marginTop: responsiveSpacing.sm,
    marginBottom: responsiveSpacing.sm,
  },

  // --- Hero ---
  // The shared Card, minus its own outer margins: this screen's ScrollView
  // already pads the content.
  heroCard: { marginHorizontal: 0, marginBottom: 0 },
  heroLabel: {
    fontSize: responsiveFontSize.xs,
    fontWeight: '600',
  },
  stageLine: { fontSize: responsiveFontSize.xs, paddingHorizontal: responsiveSpacing.md },


  // --- Chips ---
  chipRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: scale(6) },

  // --- Course card (enrolled) ---
  courseHead: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md, padding: responsiveSpacing.md },
  courseName: { fontSize: responsiveFontSize.md, fontWeight: '600' },

  // --- Course card (catalogue + enrolled) ---
  cardBody: { paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.md, gap: scale(4) },
  providerLine: { fontSize: responsiveFontSize.sm },
  metaLine: { fontSize: responsiveFontSize.xs, fontVariant: ['tabular-nums'] },
  courseFoot: { paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.md },
  ringCenter: { alignItems: 'center' },
  ringUnit: { fontSize: responsiveFontSize.xs },

  // --- Diploma wall (two per row) ---
  wall: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: responsiveSpacing.lg },
  wallCell: { width: '48%', alignItems: 'center', gap: scale(4) },
  wallName: { fontSize: responsiveFontSize.sm, fontWeight: '600', textAlign: 'center' },

  // --- Actions ---
  actionRow: { flexDirection: 'row', gap: responsiveSpacing.xs },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: touchTargets.minimum,
    paddingVertical: responsiveSpacing.sm,
    paddingHorizontal: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.lg,
  },
  actionBtnText: { fontSize: responsiveFontSize.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },

  // --- Detail ---
  detailHeroRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.lg },
  detailTitle: { fontSize: responsiveFontSize.xl, fontWeight: typography.weight.bold },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: responsiveSpacing.sm },
  detailStatCard: {
    flexGrow: 1,
    flexBasis: '47%',
    padding: responsiveSpacing.md,
    gap: 4,
  },

  classList: { padding: responsiveSpacing.md, paddingVertical: 0 },
  classRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.sm, paddingVertical: responsiveSpacing.sm },
  classDot: { width: scale(8), height: scale(8), borderRadius: scale(4) },
  className: { fontSize: responsiveFontSize.sm, fontWeight: '600' },
  classMeta: { fontSize: responsiveFontSize.xs, marginTop: 1, textTransform: 'capitalize' },
  classPending: { fontSize: responsiveFontSize.xs, fontWeight: '600' },

  loanInner: { padding: responsiveSpacing.md, gap: responsiveSpacing.md },
  loanTopRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  loanBalance: { fontSize: responsiveFontSize.xl, fontWeight: typography.weight.bold, fontVariant: ['tabular-nums'] },
  loanSub: { fontSize: responsiveFontSize.xs, marginTop: 1, fontVariant: ['tabular-nums'] },

  aboutText: { fontSize: responsiveFontSize.sm, lineHeight: scale(20), padding: responsiveSpacing.md },
  // The same body copy inside a modal, which brings its own padding.
  eventBody: { fontSize: responsiveFontSize.sm, lineHeight: scale(20) },

  primaryCtaWrap: { borderRadius: responsiveBorderRadius.full },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: scale(48),
    borderRadius: responsiveBorderRadius.full,
    overflow: 'hidden',
    paddingHorizontal: responsiveSpacing.md,
  },
  primaryCtaText: { fontSize: responsiveFontSize.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
