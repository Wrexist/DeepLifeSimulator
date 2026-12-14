import PersonalContactActions, { CONTACT_INTERACTIONS } from '@/components/contacts/PersonalContactActions';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { formatMoney } from '@/utils/moneyFormatting';
import { PRESSED_OPACITY } from '@/lib/config/motion';
/**
 * ContactsApp - iOS Contacts as a personal CRM (immersive Stage 7 wave C,
 * audit/S3.md §A2, on top of Remake 11).
 *
 *   - Personal → the "Closest to you" stage (`ClosestStage`: the three
 *     strongest bonds on the slate plinth, the caption "N close" from the
 *     §4.7 ladder in `lib/social/closeness.ts`), a "Needs attention" section
 *     (what the old Attention tab held), then flat iOS-Contacts rows: avatar,
 *     name, relation line, the bond as a small ring with its ladder word.
 *     Tapping a row opens the profile (job, income, dates, gifts, milestones,
 *     goals, gift tastes, borrowing streak, life events, every action).
 *   - Network  → company-badge TILES (2-up grid) + a read-only detail page.
 *   - Favors   → a LEDGER: signed +/- rows in one grouped card, plus history.
 *
 * Colour (S3 §1.1): the lavender identity hue lives only in the stage pool and
 * the active segment icon. Bond rings are the global accent; red only for
 * `estranged`, amber only when contact is overdue. Summary numbers are white;
 * only a signed change (the favour Net) is coloured. ZERO REMOVAL - every
 * action and readout the old file had is still reachable.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, FlatList, Pressable } from 'react-native';
import {
  ArrowLeft,
  Heart,
  Phone,
  Gift,
  DollarSign,
  Coffee,
  MessageCircle,
  Sparkles,
  Users,
  Vote,
  ShieldAlert,
  Briefcase,
  Building2,
  Star,
  ChevronDown,
  ChevronRight,
  AlertTriangle,
  Handshake,
  Award,
  Baby,
  Ban,
  Gem,
  UserMinus,
  UserPlus,
  Pin,
  Target,
  X as XIcon,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTimerManager } from '@/hooks/useTimerManager';
import type { Relationship } from '@/contexts/game/types';
import { aggregateContacts, ContactView, contactsNeedingAttention, contactTagLabel } from '@/lib/contacts/aggregator';
import { withChildBondsFromFamily } from '@/lib/social/childBond';
import {
  netMoneyPosition,
  openFavors,
  FavorLedger,
  Favor,
  isCashOwedByPlayer,
  isCashOwedToPlayer,
  cashDebtDueWeek,
  cashLoanRepayableWeek,
  hasCashDebtDueDate,
  favorPhrase,
} from '@/lib/contacts/favors';
import { goOnDate, giveGift, proposeMarriage, calculateDivorceCosts, DATE_CONFIGS, GIFT_CONFIGS, type DateType } from '@/contexts/game/actions/DatingActions';
import { isPlayerJailed } from '@/contexts/game/actions/_guards';
import {
  currentIntroduction,
  meetBlockedReason,
  MEET_ENERGY_COST,
} from '@/lib/social/meetPeople';
import { pregnancyBlocksSplitMessage } from '@/lib/dating/familyPlanning';
import RingSelectionModal from '@/components/mobile/RingSelectionModal';
import FamilyStepMoment, { type FamilyStep } from '@/components/moments/FamilyStepMoment';
import WeddingPlanningModal from '@/components/mobile/WeddingPlanningModal';
import DivorceConfirmModal from '@/components/mobile/DivorceConfirmModal';
import {
  redeemFavor,
  repayFavor,
  recordInteraction,
  lendMoney,
  borrowMoney,
  borrowBlockedReason,
  lendBlockedReason,
  recordFavor,
  goodwillFavorFor,
  askNetworkFavor,
  meetSomeone,
  removeContact as removeContactAction,
  raiseRelationship as raiseRelationshipAction,
  isFamilyRelationship,
  FAVOR_KIND_BY_CONTACT,
  NETWORK_FAVOR_MIN_STRENGTH,
} from '@/contexts/game/actions/ContactsActions';
import { mindsetEffects, mindsetPrice } from '@/lib/mindset/effects';
import CharacterAvatar from '@/components/avatar/CharacterAvatar';
import { childParentSources } from '@/lib/avatar/family';
import { getMoodLabel } from '@/lib/social/npcDepth';
import { getThemeColors, accent, colors, typography } from '@/lib/config/theme';
import { kicker, rhythm } from '@/lib/config/hierarchy';
import { getGlassCard, getGlassButton } from '@/utils/glassmorphismStyles';
import ProgressRing from '@/components/ui/ProgressRing';
import Button from '@/components/ui/Button';
import { appStageHue } from '@/lib/config/appIdentity';
import { closeCircle, supportCircle } from '@/lib/social/closeness';
import { cue } from '@/utils/cue';
import ClosestStage from '@/components/contacts/ClosestStage';
import BondRing from '@/components/contacts/BondRing';
import { bondRingColor, bondWord, crossedUp, isContactOverdue } from '@/components/contacts/bondPresentation';
import {
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  responsiveBorderRadius as br,
  scale,
  fontScale,
  touchTargets,
  getAppScreenBottomPadding,
} from '@/utils/scaling';
import { gameAlert } from '@/utils/gameAlert';
import AppHeader from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import Chip from '@/components/ui/Chip';
import SectionTitle from '@/components/ui/SectionTitle';
import EmptyState from '@/components/ui/EmptyState';
import CollapsibleSection from '@/components/ui/CollapsibleSection';
import DatePlaceStage from '@/components/social/DatePlaceStage';
import { meetVenuePlace } from '@/lib/social/datePlaces';
import { IconBubble } from '@/components/ui/Card';
import { useToast } from '@/contexts/ToastContext';
import { useTheme } from '@/hooks/useTheme';

/** The identity hue: the stage pool and the active segment icon, nowhere else. */
const HUE = appStageHue('contacts');

type TabType = 'personal' | 'network' | 'favors';

// Date sheet metadata - icon + one-line vibe per tier. Prices are read from
// DATE_CONFIGS (the single source of truth in DatingActions) so the sheet can
// never drift from what goOnDate actually charges. Order: cheapest → most
// lavish. `chat` is the free maintain-the-bond option for broke players.
const DATE_TIER_META: {
  type: DateType;
  label: string;
  vibe: string;
  Icon: React.ComponentType<{ size: number; color: string }>;
}[] = [
  { type: 'chat', label: 'Chat', vibe: 'Free catch-up to keep things warm', Icon: MessageCircle },
  { type: 'casual', label: 'Casual hangout', vibe: 'Low-key time together', Icon: Coffee },
  { type: 'coffee', label: 'Coffee', vibe: 'Quick, cheap and easy', Icon: Coffee },
  { type: 'dinner', label: 'Dinner', vibe: 'A proper sit-down date', Icon: Heart },
  { type: 'romantic', label: 'Romantic', vibe: 'Candlelight and full attention', Icon: Heart },
  { type: 'adventure', label: 'Adventure', vibe: 'A big day out to remember', Icon: Sparkles },
  { type: 'luxury', label: 'Luxury', vibe: 'Spare no expense', Icon: Star },
];

interface ContactsAppProps {
  onBack: () => void;
}

/** Module scope, so it is genuinely stable across renders. */
const personalKeyExtractor = (c: ContactView) => c.id;

export default function ContactsApp({ onBack }: ContactsAppProps) {
  const {
    gameState,
    setGameState,
    updateMoney,
    updateStats,
    breakUpWithPartner,
    moveInTogether,
    fileDivorce,
    saveGame,
  } = useGame();
  // Auto-cleaned timers so the feedback-clear flash can't setState after unmount.
  const timers = useTimerManager();
  const { showToast } = useToast();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  // Recipe A - the standard elevated card surface shared by every contact row:
  // solid fill (contrast + Android elevation), one thin border, friendly 16pt radius.
  const cardSurface = [
    styles.card,
    getGlassCard(darkMode, 6),
    { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderRadius: br.xl },
  ];

  // The summary card each tab opens with. One flat surface and one label: the
  // glow blob and the lit hairline it used to carry were decoration on a card
  // whose whole job is to hold three numbers, and the numbers now come from the
  // shared StatStrip - so what a player reads here is the same shape as every
  // other strip in the app.
  const statsHero = (title: string, children: React.ReactNode) => (
    <View
      style={[
        getGlassCard(darkMode, 12),
        {
          backgroundColor: theme.surface,
          borderColor: darkMode ? theme.glassBorder : theme.border,
          borderWidth: 1,
          borderRadius: br['2xl'],
        },
      ]}
    >
      <View style={styles.heroInner}>
        <Text style={[styles.statsTitle, { color: theme.textMuted }]}>{title}</Text>
        {children}
      </View>
    </View>
  );

  const [activeTab, setActiveTab] = useState<TabType>('personal');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ id?: string; message: string } | null>(null);
  const [ringTargetId, setRingTargetId] = useState<string | null>(null);
  const [weddingTargetId, setWeddingTargetId] = useState<string | null>(null);
  const [divorceTargetId, setDivorceTargetId] = useState<string | null>(null);
  // list → detail routing: the network/ally ContactView shown on its own page.
  const [networkDetailId, setNetworkDetailId] = useState<string | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  // Immersive 2 Stage C (IM3-03): an accepted proposal is a moment, not an alert.
  const [familyStep, setFamilyStep] = useState<FamilyStep | null>(null);
  const clearFamilyStep = useCallback(() => setFamilyStep(null), []);

  // Whose faces the children inherit. Memoized because it is passed to every
  // child avatar, and a fresh object each render would defeat their memoization.
  //
  // Narrowed to the two fields `childParentSources` actually reads. Keyed on
  // the whole `gameState` it would return a new object on every stat tick, so
  // every child avatar would rebuild its SVG each week - the exact cost this
  // memo exists to avoid.
  const parentSources = useMemo(
    () => childParentSources(gameState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.userProfile, gameState.relationships]
  );

  // aggregateContacts walks 5+ arrays. Only re-run when the underlying source
  // arrays actually change - not on every gameState mutation (e.g., stat ticks).
  // SOC-6: a child's strength is read through `childBondScore`, the same read
  // the Family tab uses, so one child shows one bond on both screens.
  const allContacts = useMemo(
    () => withChildBondsFromFamily(aggregateContacts(gameState), gameState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      gameState.relationships,
      gameState.family?.children,
      gameState.politics?.lobbyists,
      gameState.politics?.alliances,
      gameState.darkWeb?.vendors,
      gameState.travel?.businessOpportunities,
      gameState.companies,
    ]
  );
  const personalContacts = useMemo(
    () => allContacts.filter((c) => c.kind === 'family' || c.kind === 'partner' || c.kind === 'friend'),
    [allContacts]
  );
  const networkContacts = useMemo(
    () => allContacts.filter((c) => c.kind !== 'family' && c.kind !== 'partner' && c.kind !== 'friend'),
    [allContacts]
  );
  const needAttention = useMemo(() => contactsNeedingAttention(allContacts), [allContacts]);

  const personalCount = personalContacts.length;
  const avgStrength = personalCount
    ? Math.round(personalContacts.reduce((s, c) => s + c.strength, 0) / personalCount)
    : 0;
  // The ladder's own counts (§4.7): who is `close` or better, and who is
  // `trusted`. Read from closeness.ts, never a threshold restated here.
  // The stage stands the same people the caption counts: `closeCircle` leaves
  // children out (their bond supports a life differently), so the plinth does
  // too, or a life of only children read "0 close" under their faces (Codex, #300).
  const stagePeople = useMemo(() => {
    const childIds = new Set(
      (gameState.relationships ?? []).filter((r) => r?.type === 'child').map((r) => r.id)
    );
    return personalContacts.filter((c) => !childIds.has(c.id));
  }, [personalContacts, gameState.relationships]);
  const closeCount = useMemo(
    () => closeCircle(gameState).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.relationships]
  );
  const trustedCount = useMemo(
    () => supportCircle(gameState).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gameState.relationships]
  );
  // "Needs attention" (the old Attention tab, now the top of Personal), sorted
  // worst-first - weakest bond, then longest silence - so the one closest to
  // being lost leads and the rest fold under it.
  const attentionQueue = useMemo(
    () =>
      [...needAttention].sort(
        (a, b) => a.strength - b.strength || (b.weeksSinceContact ?? 0) - (a.weeksSinceContact ?? 0)
      ),
    [needAttention]
  );

  // ---- The catch-up moment (S3 §A2) -----------------------------------------
  // A Call / Hang out / gesture that SUCCEEDED arms a watch on that contact;
  // when the committed bond moves, the row's ring sweeps from the old value to
  // the new one with a white "+N" chip and a light haptic, and crossing a rung
  // of the ladder breathes that person's glow on the stage once. Presentation
  // only: it reads committed state and changes nothing.
  const pendingCatchUp = useRef<{ id: string; before: number } | null>(null);
  const [catchUp, setCatchUp] = useState<{ id: string; from: number; delta: number } | null>(null);
  const [stageBreath, setStageBreath] = useState<{ id: string; key: number } | null>(null);
  const watchCatchUp = useCallback(
    (contactId: string) => {
      const c = personalContacts.find((x) => x.id === contactId);
      if (!c) return;
      pendingCatchUp.current = { id: contactId, before: c.strength };
      // A call that changes nothing (bond already at 100, a no-op) must not
      // stay armed and fire later on weekly decay or a gift (Stage 7C review S1).
      timers.setTimeout(() => {
        if (pendingCatchUp.current?.id === contactId) pendingCatchUp.current = null;
      }, 1000);
    },
    [personalContacts, timers]
  );
  useEffect(() => {
    const pending = pendingCatchUp.current;
    if (!pending) return;
    const now = personalContacts.find((x) => x.id === pending.id);
    // The first commit after the action decides: moved, or nothing to show.
    pendingCatchUp.current = null;
    if (!now || now.strength === pending.before) return;
    const delta = Math.round(now.strength - pending.before);
    setCatchUp({ id: pending.id, from: pending.before, delta });
    timers.setTimeout(() => setCatchUp(null), 2800);
    const key = `contacts:catchup:${pending.id}:${gameState.weeksLived ?? 0}`;
    if (crossedUp(pending.before, now.strength)) {
      setStageBreath({ id: pending.id, key: Date.now() });
      cue('levelUp', { key });
    } else {
      cue('confirm', { key, soundEnabled: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personalContacts]);

  /**
   * Who is around to meet this week, and why not if nobody is.
   *
   * Derived, never stored: `currentIntroduction` is a pure function of the life
   * and the week (`lib/social/meetPeople.ts`), so rendering it every frame costs
   * nothing and a reload cannot change who is standing there.
   */
  const introduction = useMemo(
    () => currentIntroduction(gameState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      gameState.weeksLived,
      gameState.lifeStartWeek,
      gameState.relationships,
      gameState.currentJob,
      gameState.educations,
      gameState.rental,
      gameState.stats?.fitness,
    ]
  );
  const meetBlocked = introduction ? meetBlockedReason(gameState) : null;

  const networkCost = useMemo(
    () => networkContacts.reduce((s, c) => s + (c.costPerWeek ?? 0), 0),
    [networkContacts]
  );

  const ledger: FavorLedger = gameState.favorLedger ?? { favors: [] };
  const open = useMemo(() => openFavors(ledger), [ledger]);
  const settled = useMemo(() => ledger.favors.filter((f) => f.status !== 'open'), [ledger]);
  const moneyPos = useMemo(() => netMoneyPosition(ledger), [ledger]);

  // Map a favor's contactId to a friendly display name where we can resolve it.
  const nameForContactId = useCallback(
    (id: string) => allContacts.find((c) => c.id === id)?.name ?? id,
    [allContacts]
  );

  const detailContact = networkDetailId ? allContacts.find((c) => c.id === networkDetailId) : undefined;
  const inDetail = !!detailContact;
  useAppBack(networkDetailId != null, () => setNetworkDetailId(null));

  const handleBack = useCallback(() => {
    if (networkDetailId) setNetworkDetailId(null);
    else onBack();
  }, [networkDetailId, onBack]);

  const flash = useCallback((message: string, id?: string) => {
    setFeedback({ id, message });
    timers.setTimeout(() => setFeedback(null), 2800);
  }, [timers]);

  const updateMoneyDep = useCallback(
    (_set: any, amount: number, reason: string) => updateMoney(amount, reason),
    [updateMoney]
  );
  const updateStatsDep = useCallback((_set: any, stats: any) => updateStats(stats), [updateStats]);

  // ANNIVERSARY: the grant (happiness + milestone + Pulse post) now runs in the
  // weekly tick (contexts/game/actions/weekly/applyAnniversaries.ts) for every
  // married player regardless of which screen is open - the old ContactsApp
  // useEffect only fired when Contacts happened to be mounted on the exact
  // anniversary week, silently missing the reward otherwise. Removed to keep a
  // single, deterministic code path.

  const handleDate = useCallback(
    (contactId: string, dateType: DateType) => {
      const r = goOnDate(gameState, setGameState, contactId, dateType, {
        updateMoney: updateMoneyDep,
        updateStats: updateStatsDep,
      });
      if (r.success) saveGame();
      flash(r.message, contactId);
    },
    [gameState, setGameState, updateMoneyDep, updateStatsDep, saveGame, flash]
  );

  const handleGift = useCallback(
    (contactId: string, giftType: 'flowers' | 'jewelry' | 'luxury') => {
      const r = giveGift(gameState, setGameState, contactId, giftType, {
        updateMoney: updateMoneyDep,
        updateStats: updateStatsDep,
      });
      if (r.success) {
        saveGame();
        // A generous gift at a strong bond leaves them owing you one - a natural
        // producer of an owed-to-player (non-money) favor, so the Redeem side of
        // the ledger actually populates. One rule in `goodwillFavorFor`: no open
        // favour from them, and a cooldown since the last goodwill favour, so a
        // weekly gift cannot mint a new contact every week (ACT-8).
        const favor = goodwillFavorFor(gameState, contactId);
        if (favor) recordFavor(setGameState, favor);
      }
      flash(r.message, contactId);
    },
    [gameState, setGameState, updateMoneyDep, updateStatsDep, saveGame, flash]
  );

  // Call / Hang Out - routes through the ContactsActions.recordInteraction
  // helper so the UI never mutates state inline (mechanics ground rule #3). The
  // helper stamps lastInteractionWeek + bumps weeklyInteractions atomically, so
  // this warms the recency dot, lights the "This wk" chip, and clears the
  // Attention tab.
  const handleSimple = useCallback(
    (contactId: string, action: string, cost: number, bonus: number) => {
      const r = recordInteraction(gameState, setGameState, contactId, action, cost, bonus);
      if (r.success) watchCatchUp(contactId);
      flash(r.message, contactId);
    },
    [gameState, setGameState, flash, watchCatchUp]
  );

  // Bond / Remove - PLAYER REPORT (BBQ, 2026-08-21): "there needs to be a way
  // to remove or make inactive [contacts]" and "options … to raise the
  // relationship or remove them." Both route through ContactsActions so state
  // is never mutated inline; the action module owns the family guard, the
  // once-per-week gate and the atomic money leg.
  const handleBond = useCallback(
    (contactId: string) => {
      const r = raiseRelationshipAction(gameState, setGameState, contactId);
      if (r.success) watchCatchUp(contactId);
      flash(r.message, contactId);
    },
    [gameState, setGameState, flash, watchCatchUp]
  );

  /**
   * Meet the person this week is offering (Program 11).
   *
   * The card this drives is the only tier-1 way anybody new enters a life -
   * Spark is tier 2 and the network `intro` favour needs a travel contact. It
   * is deliberately on the PERSONAL tab, above the portfolio: the question
   * "where do people come from?" should be answered on the screen that lists
   * the people.
   */
  const handleMeet = useCallback(() => {
    const r = meetSomeone(gameState, setGameState);
    flash(r.message);
    if (r.success) showToast(r.message, 'success');
  }, [gameState, setGameState, flash, showToast]);

  const handleRemoveContact = useCallback(
    (rel: Relationship) => {
      gameAlert(
        'Remove contact',
        `Cut ${rel.name} out of your life? This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => {
              const r = removeContactAction(gameState, setGameState, rel.id);
              if (r.success) saveGame();
              flash(r.message, rel.id);
            },
          },
        ]
      );
    },
    [gameState, setGameState, flash, saveGame]
  );


  // "Ask to borrow" - routed through ContactsActions.borrowMoney, which books
  // the loan as a debt due BORROWED_CASH_TERM_WEEKS later and collects it (with
  // a bond hit) once it is past due. The roll is drawn here and passed in so the
  // action stays a pure preview/commit pair.
  const handleAskMoney = useCallback(
    (contactId: string) => {
      const r = borrowMoney(gameState, setGameState, contactId, Math.random());
      if (r.success) saveGame();
      flash(r.message, contactId);
    },
    [gameState, setGameState, saveGame, flash]
  );

  // "Lend $" - the producer for owed-to-player money favors. Debits the player
  // now and books an IOU the contact repays via the Redeem button (which credits
  // the cash back) once LENT_CASH_TERM_WEEKS have passed. Routed through the
  // ContactsActions.lendMoney helper so the UI never mutates state inline.
  const handleLendMoney = useCallback(
    (contactId: string, amount: number) => {
      const r = lendMoney(gameState, setGameState, contactId, amount);
      if (r.success) saveGame();
      flash(r.message, contactId);
    },
    [gameState, setGameState, saveGame, flash]
  );

  /**
   * X-2: the network half of Contacts had no action at all - hero, Overview,
   * Tags, "Back to network". `askNetworkFavor` is its producer, and the favor it
   * books is redeemed from the Favors tab like any other.
   */
  const handleAskFavor = useCallback(
    (c: ContactView) => {
      const r = askNetworkFavor(gameState, setGameState, {
        id: c.id,
        name: c.name,
        kind: c.kind,
        strength: c.strength,
      });
      if (r.success) saveGame();
      flash(r.message, c.id);
    },
    [gameState, setGameState, saveGame, flash]
  );

  const handleRedeemFavor = useCallback(
    (favorId: string) => {
      const r = redeemFavor(gameState, setGameState, favorId);
      if (r.success) {
        saveGame();
        showToast(r.message, 'success');
      } else {
        gameAlert('Cannot redeem', r.message);
      }
    },
    [gameState, setGameState, saveGame, showToast]
  );

  const handleRepayFavor = useCallback(
    (favorId: string) => {
      const r = repayFavor(gameState, setGameState, favorId);
      if (r.success) {
        saveGame();
        showToast(r.message, 'success');
      } else {
        gameAlert('Cannot repay', r.message);
      }
    },
    [gameState, setGameState, saveGame, showToast]
  );

  const handleSpecial = useCallback(
    (contactId: string, action: 'propose' | 'movein' | 'breakup' | 'divorce') => {
      if (action === 'propose') {
        // Ring-selection flow → canonical proposeMarriage (the old
        // proposeToPartner stub charged a flat $5k and had no ring).
        setRingTargetId(contactId);
        return;
      }
      const rel = gameState.relationships?.find((x) => x.id === contactId);
      // SOC-8: refuse up front, before a confirm or the divorce modal is shown,
      // with the same reason the actions themselves give.
      if ((action === 'divorce' || action === 'breakup') && rel?.isPregnant) {
        flash(pregnancyBlocksSplitMessage(rel.name), contactId);
        return;
      }
      if (action === 'divorce') {
        // Divorce-confirmation flow → DivorceConfirmModal, where the player can
        // hire a lawyer to fight the settlement. The actual fileDivorce call
        // (with the chosen lawyerId) happens in handleConfirmDivorce on confirm.
        setDivorceTargetId(contactId);
        return;
      }
      const run = (fn: typeof moveInTogether | typeof breakUpWithPartner) => {
        const r = fn(contactId);
        if (r) {
          if (r.success) saveGame();
          flash(r.message, contactId);
        }
      };
      if (action === 'movein') {
        // IM3-03: moving in is a family step, shown as the 'moved in' moment
        // (the FamilyTab pattern). A refusal keeps its inline line.
        const r = moveInTogether(contactId);
        if (!r) return;
        if (r.success) {
          saveGame();
          setFamilyStep({ kind: 'movedIn', partnerId: contactId, partnerName: rel?.name });
        } else {
          flash(r.message, contactId);
        }
        return;
      }
      // APP-2: Break up deletes the relationship outright and cannot be undone,
      // so it gets the same destructive confirm as Remove contact - naming what
      // goes with it when they are engaged.
      const name = rel?.name ?? 'them';
      const losses = ['-20 happiness'];
      if (rel?.engagementRing || rel?.engagementWeek != null) losses.push('the engagement');
      if (rel?.weddingPlanned) losses.push('the wedding deposit');
      gameAlert(
        `Break up with ${name}?`,
        `This ends the relationship for good. You lose ${losses.join(', ')}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Break up', style: 'destructive', onPress: () => run(breakUpWithPartner) },
        ]
      );
    },
    [gameState, moveInTogether, breakUpWithPartner, saveGame, flash]
  );

  const handleProposeWithRing = useCallback(
    (ringId: string) => {
      const contactId = ringTargetId;
      setRingTargetId(null);
      if (!contactId) return;
      const r = proposeMarriage(gameState, setGameState, contactId, ringId, {
        updateMoney: updateMoneyDep,
        updateStats: updateStatsDep,
      });
      if (r.success) saveGame();
      if (r.accepted) {
        const who = gameState.relationships?.find((x) => x.id === contactId);
        setFamilyStep({ kind: 'engaged', partnerId: contactId, partnerName: who?.name });
      } else {
        flash(r.message, contactId);
      }
    },
    [ringTargetId, gameState, setGameState, updateMoneyDep, updateStatsDep, saveGame, flash]
  );

  // Divorce confirmation → fileDivorce(spouseId, lawyerId). The useGame() wrapper
  // forwards lawyerId to the backend, so "Fight the Settlement" (lawyer choice in
  // the modal) actually reduces the settlement; a bare confirm passes undefined
  // and divorces at the base settlement. onClose just clears the target.
  const handleConfirmDivorce = useCallback(
    (lawyerId?: string) => {
      const contactId = divorceTargetId;
      setDivorceTargetId(null);
      if (!contactId) return;
      const r: any = fileDivorce(contactId, lawyerId);
      if (r) {
        if (r.success) saveGame();
        flash(r.message, contactId);
      }
    },
    [divorceTargetId, fileDivorce, saveGame, flash]
  );

  // ---- Personal: an iOS Contacts row (avatar, name, relation, bond ring) ----
  const renderPersonalCard = (c: ContactView) => {
    const r = c.raw as Relationship;
    const expanded = expandedId === c.id;
    // The aggregator files BOTH a partner and a spouse under kind 'partner', so
    // `c.kind` answers "is this a romance?" (dates, gifts) and the record's own
    // type answers "is this an unmarried partner?" (move in, propose, plan the
    // wedding, break up). Gating the second set on `c.kind` showed Propose and
    // Break up on every spouse, and both actions refuse a spouse with
    // "Partner not found." (SOC-1).
    const isRomance = c.kind === 'partner';
    const isPartner = r.type === 'partner';
    const rec = recencyMeta(c.weeksSinceContact);
    const word = bondWord(c.strength);
    const ringColor = bondRingColor(c.strength, rec.overdue);
    const sweep = catchUp?.id === c.id ? catchUp : null;
    const innerLine = [styles.innerLifeLine, { color: theme.textSecondary }];
    // Every stamp below is absolute `weeksLived`, which starts at
    // (age - 18) * 52, so an age-25 life read "Married since wk 412" beside
    // "Met at work · week 12". One numbering on the card: the life week
    // (§4.2, SOC-16). `anniversaryWeek` is stamped equal to `marriageWeek` by
    // `buildSpouseRecord`, so it is not printed a second time.
    const lifeStart = gameState.lifeStartWeek;
    const milestone =
      r.marriageWeek != null
        ? `Married since ${formatLifeWeek(r.marriageWeek, lifeStart)}`
        : r.engagementWeek != null
          ? `Engaged since ${formatLifeWeek(r.engagementWeek, lifeStart)}`
          : null;
    return (
      <View
        key={c.id}
        style={[styles.row, expanded && { backgroundColor: theme.surface, borderRadius: br.xl }]}
        testID={`contact-row-${c.id}`}
      >
        {/* iOS Contacts: the whole row is the tap into the profile (the
            chevron it replaces toggled the same panel). */}
        <Pressable
          style={({ pressed }) => [styles.cardHeader, pressed && { opacity: 0.85 }]}
          onPress={() => setExpandedId(expanded ? null : c.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${c.name}, ${expanded ? 'close' : 'open'} profile`}
        >
          <View style={[styles.avatar, { borderColor: theme.glassBorder }]}>
            <CharacterAvatar
              seed={r.id}
              sex={r.gender || 'male'}
              age={r.age || 25}
              // A child's face is INHERITED, and this screen was resolving it
              // from the seed alone - so the same child had one face here and
              // a different one on the Family tab, which passes this. One
              // person with two faces depending on the screen is the exact
              // defect the parameterised avatar exists to remove.
              parents={r.type === 'child' ? parentSources : undefined}
              size={scale(46)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{c.name}</Text>
            <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {c.subtitle}{r.personality ? ` · ${r.personality}` : ''}
              {r.npcMood ? ` · ${getMoodLabel(r.npcMood)}` : ''}
            </Text>
            <Text
              style={[styles.recencyText, { color: rec.overdue ? accent.warning : theme.textMuted }]}
              numberOfLines={1}
              testID={`contact-recency-${c.id}`}
            >
              {rec.label}
            </Text>
            {c.tags && c.tags.length > 0 ? (
              <View style={styles.tagRow}>
                {c.tags.slice(0, 3).map((t) => (
                  <Chip key={t} label={contactTagLabel(t)} />
                ))}
              </View>
            ) : null}
          </View>
          {sweep && sweep.delta !== 0 ? (
            <View
              style={[styles.deltaChip, { backgroundColor: theme.surfaceElevated }]}
              testID={`contact-delta-${c.id}`}
            >
              <Text style={[styles.deltaText, { color: theme.text }]}>
                {sweep.delta > 0 ? `+${sweep.delta}` : `−${Math.abs(sweep.delta)}`}
              </Text>
            </View>
          ) : null}
          <BondRing
            value={c.strength}
            from={sweep?.from}
            color={ringColor}
            word={word}
            wordColor={word === 'estranged' ? accent.dangerText : undefined}
            accessibilityLabel={`${c.name}: bond ${Math.round(c.strength)}, ${word}${rec.overdue ? ', overdue' : ''}`}
            testID={`contact-ring-${c.id}`}
          />
        </Pressable>

        {feedback?.id === c.id ? (
          <Text style={[styles.feedback, { color: theme.textSecondary }]}>{feedback.message}</Text>
        ) : null}

        {expanded && (
          <View style={styles.actionsBox}>
            <PersonalContactActions
              relationship={r} money={gameState.stats?.money ?? 0}
              week={gameState.weeksLived ?? 0} darkMode={darkMode}
              socialCostMult={mindsetEffects(gameState).socialCost}
              blocked={{
                askmoney: borrowBlockedReason(gameState, c.id),
                lendmoney: lendBlockedReason(gameState, c.id),
              }}
              onAction={(action) => {
                if (action === 'call' || action === 'hangout') {
                  const { cost, bonus } = CONTACT_INTERACTIONS[action];
                  handleSimple(c.id, action, cost, bonus);
                } else if (action === 'askmoney') handleAskMoney(c.id);
                else if (action === 'lendmoney') handleLendMoney(c.id, 100);
                else handleBond(c.id);
              }}
            />
            {/* Who they are: nine readouts the NPC-depth tick keeps current.
                All real, none of it a decision - so it folds away by default. */}
            <CollapsibleSection id={`contact-about-${c.id}`} title="About them" defaultCollapsed compact>
            {/* Where you met, as a place (IM2 W9): read from `metAt.venue`, no
                place drawn when the save has no origin for this person. */}
            {(() => {
              const place = meetVenuePlace(r.metAt?.venue);
              return place && r.metAt ? (
                <DatePlaceStage
                  place={place}
                  accessibilityLabel={`Where you met: ${r.metAt.label}.`}
                  testID={`contact-met-place-${c.id}`}
                />
              ) : null;
            })()}
            <View style={styles.factRow}>
              {/* Where the story started. `metAt` (v51) is stamped once, when
                  the relationship is created, and never touched again - unlike
                  `npcMemories`, which `decayMemories` drops after a year, so
                  the one fact a player most wants back was the first thing the
                  game forgot. */}
              {r.metAt ? (
                <Chip
                  // `metAt.week` is already life-relative (weeksInThisLife), so
                  // it is rebased onto the life start for the shared formatter.
                  label={`Met ${r.metAt.label} · ${formatLifeWeek((lifeStart ?? 0) + r.metAt.week, lifeStart)}`}
                />
              ) : null}
              {r.job ? <Chip label={`Job · ${r.job}`} /> : null}
              {/* "/yr". `Relationship.income` is an annual salary copied from the
                  Spark profile; it read "/wk" here and in FamilyTab while the
                  tick added a quarter of it to a WEEKLY total - see
                  `householdPartnerIncome`. */}
              {r.income ? <Chip label={`Income · $${r.income.toLocaleString('en-US')}/yr`} /> : null}
              {typeof r.datesCount === 'number' && r.datesCount > 0 ? <Chip label={`Dates · ${r.datesCount}`} /> : null}
              {typeof r.giftsReceived === 'number' && r.giftsReceived > 0 ? <Chip label={`Gifts · ${r.giftsReceived}`} /> : null}
              {typeof r.weeklyInteractions === 'number' && r.weeklyInteractions > 0 ? <Chip label={`This week · ${r.weeklyInteractions}`} /> : null}
            </View>
            {/* Inner life: the weekly NPC-depth tick evolves opinion (trust/
                attraction/respect), goals, gift tastes, and memories. */}
            {r.npcOpinion ? (
              <View style={styles.opinionRow}>
                <View style={styles.innerLifeRow}>
                  <Handshake size={fontScale(12)} color={theme.textSecondary} />
                  <Text style={[styles.opinionStat, { color: theme.textSecondary }]}>
                    Trust <Text style={{ color: theme.text, fontWeight: '600' }}>{Math.round(r.npcOpinion.trust ?? 0)}</Text>
                  </Text>
                </View>
                <View style={styles.innerLifeRow}>
                  <Heart size={fontScale(12)} color={theme.textSecondary} />
                  <Text style={[styles.opinionStat, { color: theme.textSecondary }]}>
                    Attraction <Text style={{ color: theme.text, fontWeight: '600' }}>{Math.round(r.npcOpinion.attraction ?? 0)}</Text>
                  </Text>
                </View>
                <View style={styles.innerLifeRow}>
                  <Award size={fontScale(12)} color={theme.textSecondary} />
                  <Text style={[styles.opinionStat, { color: theme.textSecondary }]}>
                    Respect <Text style={{ color: theme.text, fontWeight: '600' }}>{Math.round(r.npcOpinion.respect ?? 0)}</Text>
                  </Text>
                </View>
              </View>
            ) : null}
            {milestone ? (
              <View style={styles.innerLifeRow}>
                <Gem size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>{milestone}</Text>
              </View>
            ) : null}
            {r.isPregnant ? (
              <View style={styles.innerLifeRow}>
                <Baby size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  Expecting{r.pregnancyChildName ? ` · ${r.pregnancyChildName}` : ''}
                </Text>
              </View>
            ) : null}
            {/* Current WANT - the actionable "right now" ask (rotates over time).
                Satisfying it via the matching action below gives a bond boost. */}
            {r.npcWant ? (
              <View style={styles.innerLifeRow}>
                <MessageCircle size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  Right now: <Text style={{ color: theme.text, fontWeight: '600' }}>{r.npcWant.label}</Text>
                </Text>
              </View>
            ) : null}
            {(r.npcGoals ?? []).filter((g) => !g.fulfilled).slice(0, 3).map((g) => (
              <View key={g.id} style={styles.innerLifeRow}>
                <Target size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>Dreams of: {g.label}</Text>
              </View>
            ))}
            {r.giftPreferences && r.giftPreferences.length > 0 ? (
              <View style={styles.innerLifeRow}>
                <Gift size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  Loves: {r.giftPreferences.slice(0, 3).join(', ')}
                </Text>
              </View>
            ) : null}
            {r.giftDislikes && r.giftDislikes.length > 0 ? (
              <View style={styles.innerLifeRow}>
                <Ban size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  Dislikes: {r.giftDislikes.slice(0, 3).join(', ')}
                </Text>
              </View>
            ) : null}
            {typeof r.moneyRequestAttempts === 'number' && r.moneyRequestAttempts > 0 ? (
              <View style={styles.innerLifeRow}>
                <DollarSign size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  Asked for money {r.moneyRequestAttempts}× recently{r.moneyRequestAttempts >= 5 ? " · can't refuse next time" : ''}
                </Text>
              </View>
            ) : null}
            {r.lastLifeEvent ? (
              <View style={styles.innerLifeRow}>
                <Pin size={fontScale(12)} color={theme.textSecondary} />
                <Text style={innerLine} numberOfLines={1}>
                  {r.lastLifeEvent.event} ({formatLifeWeek(r.lastLifeEvent.weeksLived, lifeStart)})
                </Text>
              </View>
            ) : null}
            {r.npcMemories && r.npcMemories.length > 0 ? (
              <Text
                style={{ fontSize: fontScale(12), color: theme.textSecondary, fontStyle: 'italic', marginBottom: scale(8) }}
                numberOfLines={2}
              >
                Remembers: {r.npcMemories[r.npcMemories.length - 1].description}
              </Text>
            ) : null}
            </CollapsibleSection>
            {isRomance && (
              <CollapsibleSection id={`contact-dates-${c.id}`} title="Plan a date" defaultCollapsed compact>
                <View style={styles.dateList}>
                  {DATE_TIER_META.map((t) => {
                    // The price `goOnDate` charges (a Socialite pays more).
                    const cost = mindsetPrice(DATE_CONFIGS[t.type].cost, mindsetEffects(gameState).socialCost);
                    const canAfford = (gameState.stats?.money ?? 0) >= cost;
                    const DIcon = t.Icon;
                    return (
                      <Pressable
                        key={t.type}
                        style={({ pressed }) => [styles.dateRow, { backgroundColor: theme.surfaceElevated }, pressed && { opacity: 0.85 }]}
                        onPress={() => handleDate(c.id, t.type)}
                        accessibilityRole="button"
                        accessibilityLabel={`${t.label} date, ${cost === 0 ? 'free' : `$${cost}`} - ${t.vibe}`}
                      >
                        <IconBubble color={accent.brand} style={styles.bubble34}>
                          <DIcon size={scale(16)} color={accent.brand} />
                        </IconBubble>
                        <View style={styles.dateRowBody}>
                          <Text style={[styles.dateRowName, { color: theme.text }]} numberOfLines={1}>{t.label}</Text>
                          <Text style={[styles.dateRowVibe, { color: theme.textMuted }]} numberOfLines={1}>{t.vibe}</Text>
                        </View>
                        <Text
                          style={[
                            styles.dateRowPrice,
                            { color: canAfford ? theme.textSecondary : accent.warning },
                          ]}
                        >
                          {cost === 0 ? 'Free' : `$${cost}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </CollapsibleSection>
            )}
            {/* Where the relationship itself changes shape. Grouped because
                these are the moves you make once, not the ones you make weekly
                - and a "Break up" sitting next to "Hang Out" at the same weight
                is how a mis-tap happens. */}
            {isRomance || !isFamilyRelationship(r) ? (
              <CollapsibleSection id={`contact-relationship-${c.id}`} title="Relationship" defaultCollapsed compact>
                <View style={styles.groupBody}>
                  {/* D16: no gifts from a jail cell - the same guard dates and
                      proposals use, mirrored here so the screen does not offer
                      what `giveGift` refuses. */}
                  {isRomance && isPlayerJailed(gameState) && (
                    <Text style={[styles.dateRowVibe, { color: theme.textMuted }]}>
                      You can't send gifts while you're in jail.
                    </Text>
                  )}
                  {isRomance && !isPlayerJailed(gameState) && (
                    <View style={styles.actionsRow}>
                      <ActionBtn label={`Flowers · ${formatMoney(mindsetPrice(GIFT_CONFIGS.flowers.cost, mindsetEffects(gameState).socialCost))}`} Icon={Gift} onPress={() => handleGift(c.id, 'flowers')} />
                      <ActionBtn label={`Jewelry · ${formatMoney(mindsetPrice(GIFT_CONFIGS.jewelry.cost, mindsetEffects(gameState).socialCost))}`} Icon={Gift} onPress={() => handleGift(c.id, 'jewelry')} />
                    </View>
                  )}
                  {isPartner && (
                    <>
                      {!r.livingTogether && (
                        <ActionBtn label="Move in together" Icon={Handshake} onPress={() => handleSpecial(c.id, 'movein')} wide />
                      )}
                      {r.engagementWeek == null && r.livingTogether && (
                        <ActionBtn label="Propose" Icon={Heart} onPress={() => handleSpecial(c.id, 'propose')} wide />
                      )}
                      {r.engagementWeek != null && !r.weddingPlanned && (
                        <ActionBtn label="Plan Wedding" Icon={Heart} onPress={() => setWeddingTargetId(c.id)} wide />
                      )}
                      <ActionBtn label="Break up" Icon={XIcon} onPress={() => handleSpecial(c.id, 'breakup')} wide subtle />
                    </>
                  )}
                  {r.type === 'spouse' && (
                    <ActionBtn label="File for divorce" Icon={XIcon} onPress={() => handleSpecial(c.id, 'divorce')} wide subtle />
                  )}
                  {/* A partner leaves through Break up, which carries the
                      happiness cost and ends the Spark match. "Remove contact"
                      beside it was a free breakup (SOC-7). */}
                  {!isFamilyRelationship(r) && !isPartner && (
                    <ActionBtn label="Remove contact" Icon={UserMinus} onPress={() => handleRemoveContact(r)} wide subtle />
                  )}
                </View>
              </CollapsibleSection>
            ) : null}
          </View>
        )}
      </View>
    );
  };

  // ---- Network: company-badge tile ------------------------------------------
  const renderNetworkTile = (c: ContactView) => {
    const { Icon, color } = kindMeta(c.kind);
    return (
      <Pressable
        key={c.id}
        style={({ pressed }) => [cardSurface, styles.tile, pressed && { opacity: 0.85 }]}
        onPress={() => setNetworkDetailId(c.id)}
        accessibilityRole="button"
        accessibilityLabel={`View ${c.name}`}
      >
        <View style={styles.tileTop}>
          <IconBubble color={color}>
            <Icon size={scale(20)} color={color} />
          </IconBubble>
          <ProgressRing
            value={c.strength}
            size={40}
            strokeWidth={5}
            ambient={false}
            showPill={false}
            accentColor={accent.brand}
            trackColor={theme.surfaceElevated}
            label={`${c.name} strength`}
          >
            <Text style={[styles.ringNum, { color: theme.text }]}>{Math.round(c.strength)}</Text>
          </ProgressRing>
        </View>
        <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{c.name}</Text>
        {c.subtitle ? (
          <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={2}>{c.subtitle}</Text>
        ) : null}
        <View style={styles.tagRow}>
          {c.tags.slice(0, 2).map((t) => (
            <Chip key={t} label={contactTagLabel(t)} />
          ))}
          {c.costPerWeek ? (
            <Chip label={`$${c.costPerWeek.toLocaleString('en-US')}/wk`} />
          ) : null}
        </View>
        <View style={styles.tileFooter}>
          <Text style={[styles.viewLink, { color: theme.textSecondary }]}>View</Text>
          <ChevronRight size={scale(14)} color={theme.textSecondary} />
        </View>
      </Pressable>
    );
  };

  // ---- Network detail (list → detail page) ----------------------------------
  const renderNetworkDetail = (c: ContactView) => {
    const { Icon, color } = kindMeta(c.kind);
    // Derived once, before the JSX - an IIFE in the tree recomputed these on
    // every render and rebuilt the press handler with them.
    const favorKind = FAVOR_KIND_BY_CONTACT[c.kind];
    const owedFavor = open.find((f) => f.contactId === c.id);
    const tooDistant = c.strength < NETWORK_FAVOR_MIN_STRENGTH;
    const askDisabled = !!owedFavor || tooDistant;
    const onAskFavor = () => handleAskFavor(c);
    return (
      <ScrollView
        style={styles.flex1}
        contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      >
        {statsHero(kindLabel(c.kind), (
          <View style={styles.detailHeroRow}>
            <IconBubble color={color} style={styles.bubble56}>
              <Icon size={scale(26)} color={color} />
            </IconBubble>
            <View style={{ flex: 1 }}>
              <Text style={[styles.detailName, { color: theme.text }]} numberOfLines={2}>{c.name}</Text>
              {c.subtitle ? (
                <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={2}>{c.subtitle}</Text>
              ) : null}
            </View>
            <ProgressRing
              value={c.strength}
              size={64}
              strokeWidth={7}
              ambient={false}
              accentColor={accent.brand}
              trackColor={theme.surfaceElevated}
              surfaceColor={theme.surface}
              borderColor={theme.border}
              inkColor={theme.text}
              label={`${c.name} strength`}
            />
          </View>
        ))}
        <View style={cardSurface}>
          <SectionTitle title="Overview" />
          <DetailRow label="Relationship strength" value={`${Math.round(c.strength)} / 100`} theme={theme} />
          <DetailRow label="Category" value={kindLabel(c.kind)} theme={theme} />
          <DetailRow label="Managed in" value={sourceLabel(c.sourceApp)} theme={theme} />
          {c.costPerWeek ? <DetailRow label="Weekly cost" value={`$${c.costPerWeek.toLocaleString('en-US')}`} theme={theme} /> : null}
          {c.weeksSinceContact != null ? <DetailRow label="Last contact" value={`${c.weeksSinceContact}w ago`} theme={theme} /> : null}
        </View>
        {c.tags.length > 0 ? (
          <View style={cardSurface}>
            <SectionTitle title="Tags" />
            <View style={styles.tagRow}>
              {c.tags.map((t) => (
                <Chip key={t} label={contactTagLabel(t)} />
              ))}
            </View>
          </View>
        ) : null}
        {/* X-2: the one thing you can actually DO with a network contact.
            Everything above this was read-only - the report's complaint was
            that vendors and politicals "can't [be] associate[d] with". */}
        {favorKind ? (
          <View style={cardSurface}>
            <SectionTitle title="Call in a favor" />
            <Text style={[styles.cardSub, { color: theme.textSecondary }]}>
              {owedFavor
                ? `${c.name} already owes you ${favorPhrase(owedFavor.kind)}. Redeem it from the Favors tab.`
                : tooDistant
                  ? `Needs ${NETWORK_FAVOR_MIN_STRENGTH} standing - you are at ${Math.round(c.strength)}.`
                  : `${c.name} can owe you ${favorPhrase(favorKind)}. One at a time.`}
            </Text>
            <Button
              label={owedFavor ? 'Favor outstanding' : `Ask for ${favorPhrase(favorKind)}`}
              onPress={onAskFavor}
              disabled={askDisabled}
              emphasis="secondary"
              fullWidth
              icon={<Handshake size={scale(15)} color={accent.brandText} />}
              accessibilityLabel={`Ask ${c.name} for ${favorPhrase(favorKind)}`}
              style={styles.cardBtn}
            />
          </View>
        ) : null}
        <Button
          label="Back to network"
          onPress={handleBack}
          emphasis="plain"
          fullWidth
          icon={<ArrowLeft size={scale(15)} color={accent.brandText} />}
        />
      </ScrollView>
    );
  };

  // ---- Favors: signed ledger row --------------------------------------------
  const renderFavorRow = (f: Favor, isSettled: boolean) => {
    const amt = favorAmount(f);
    const nowWeek = gameState.weeksLived ?? 0;
    // Cash IOUs carry a TERM derived from `createdWeek` (lib/contacts/favors):
    // lent cash comes back after LENT_CASH_TERM_WEEKS, borrowed cash falls due
    // after BORROWED_CASH_TERM_WEEKS. Shown on the row so the dates the actions
    // enforce are the dates the player reads.
    const repayableWeek = isCashOwedToPlayer(f) ? cashLoanRepayableWeek(f) : null;
    const loanLocked = !isSettled && repayableWeek !== null && nowWeek < repayableWeek;
    // Only termed debts have a due date; one booked before terms existed is
    // repaid whenever the player chooses (`hasCashDebtDueDate`).
    const dueWeek = hasCashDebtDueDate(f) ? cashDebtDueWeek(f) : null;
    const termLabel = isSettled
      ? ''
      : repayableWeek !== null
        ? loanLocked ? ` · repayable ${formatLifeWeek(repayableWeek, gameState.lifeStartWeek)}` : ' · repayable now'
        : dueWeek !== null
          ? nowWeek > dueWeek
            ? ' · overdue'
            : nowWeek === dueWeek
              ? ' · due this week'
              : ` · due ${formatLifeWeek(dueWeek, gameState.lifeStartWeek)}`
          : isCashOwedByPlayer(f) ? ' · repay any time' : '';
    return (
      <View style={styles.ledgerRow}>
        <IconBubble color={accent.brand} style={styles.bubble36}>
          <Handshake size={scale(16)} color={accent.brand} />
        </IconBubble>
        <View style={{ flex: 1 }}>
          <Text style={[styles.ledgerTitle, { color: isSettled ? theme.textSecondary : theme.text }]}>
            {f.direction === 'owed-to-player' ? 'You hold' : 'You owe'} · {favorPhrase(f.kind)}
          </Text>
          <Text style={[styles.cardSub, { color: theme.textMuted }]} numberOfLines={1}>
            {nameForContactId(f.contactId)} · {formatLifeWeek(f.createdWeek, gameState.lifeStartWeek)}{f.expiresWeek ? ` · expires ${formatLifeWeek(f.expiresWeek, gameState.lifeStartWeek)}` : ''}{termLabel}
          </Text>
          {f.note ? (
            <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={1}>{f.note}</Text>
          ) : null}
        </View>
        <View style={styles.ledgerRight}>
          <Text style={[styles.ledgerAmount, { color: isSettled ? theme.textMuted : amt.color }]}>{amt.text}</Text>
          {isSettled ? (
            <Chip label={f.status} />
          ) : loanLocked ? (
            <Chip label="Not yet" />
          ) : f.direction === 'owed-to-player' ? (
            <Button
              label="Redeem"
              onPress={() => handleRedeemFavor(f.id)}
              emphasis="secondary"
              accessibilityLabel="Redeem favor"
            />
          ) : f.kind === 'money' ? (
            <Button
              label="Repay"
              onPress={() => handleRepayFavor(f.id)}
              emphasis="secondary"
              accessibilityLabel="Repay debt"
            />
          ) : null}
        </View>
      </View>
    );
  };

  // ---- Attention: triage card with one primary action -----------------------
  /**
   * "Somebody new" - the tier-1 door into a social life.
   *
   * Renders only when there is actually a person around, so it is not a
   * standing chore: `currentIntroduction` returns null between windows and once
   * the cap is reached, and the card disappears with it. When somebody IS
   * around but the player cannot afford the moment, the button stays visible
   * and says why - a visible gate is a goal, an absent button is a mystery.
   */
  const renderMeetCard = () => {
    if (!introduction) return null;
    const disabled = !!meetBlocked;
    const place = meetVenuePlace(introduction.venue.id);
    return (
      <View style={cardSurface}>
        {/* The place they are, as a scene (IM2 W9). */}
        {place ? (
          <DatePlaceStage
            place={place}
            accessibilityLabel={`Somebody ${introduction.venue.label}.`}
            testID="contacts-meet-place"
          />
        ) : null}
        <View style={styles.cardHeader}>
          <IconBubble color={accent.brand} style={styles.bubble44}>
            <UserPlus size={scale(20)} color={accent.brand} />
          </IconBubble>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={2}>
              {introduction.venue.invitation}
            </Text>
            <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={2}>
              {introduction.name} · {introduction.job} · {introduction.age}
            </Text>
          </View>
        </View>
        {/* The one primary on the Personal tab: the only tier-1 door in. */}
        <Button
          label={
            disabled
              ? (meetBlocked ?? 'Cannot say hello right now')
              : `Say hello · ${MEET_ENERGY_COST} energy${introduction.venue.cost > 0 ? ` · $${introduction.venue.cost}` : ''}`
          }
          onPress={handleMeet}
          disabled={disabled}
          emphasis="primary"
          fullWidth
          icon={<UserPlus size={scale(15)} color={disabled ? theme.textMuted : colors.dark.text} />}
          accessibilityLabel={
            disabled ? (meetBlocked ?? 'Cannot say hello right now') : `Say hello to ${introduction.name}`
          }
          style={styles.cardBtn}
          testID="contacts-meet"
        />
      </View>
    );
  };

  const renderTriageCard = (c: ContactView) => {
    const rec = recencyMeta(c.weeksSinceContact);
    const isPersonal = c.kind === 'family' || c.kind === 'partner' || c.kind === 'friend';
    const word = bondWord(c.strength);
    const calledThisWeek = isPersonal && (c.raw as Relationship).actions?.call === (gameState.weeksLived ?? 0);
    const sweep = catchUp?.id === c.id ? catchUp : null;
    return (
      <View key={c.id} style={cardSurface} testID={`contact-triage-${c.id}`}>
        <View style={styles.cardHeader}>
          <IconBubble color={accent.warning} style={styles.bubble44}>
            <AlertTriangle size={scale(20)} color={accent.warning} />
          </IconBubble>
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1}>{c.name}</Text>
            <Text style={[styles.cardSub, { color: theme.textSecondary }]} numberOfLines={2}>{c.subtitle}</Text>
            <Text
              style={[styles.recencyText, { color: rec.overdue ? accent.warning : theme.textMuted }]}
              numberOfLines={1}
            >
              {rec.label} · strength {Math.round(c.strength)}
            </Text>
          </View>
          <BondRing
            value={c.strength}
            from={sweep?.from}
            color={bondRingColor(c.strength, rec.overdue)}
            word={word}
            wordColor={word === 'estranged' ? accent.dangerText : undefined}
            accessibilityLabel={`${c.name}: bond ${Math.round(c.strength)}, ${word}`}
            testID={`contact-triage-ring-${c.id}`}
          />
        </View>
        {isPersonal ? (
          <Button
            label={calledThisWeek ? 'Called this week. Available next week.' : 'Call to reconnect · Free'}
            onPress={() => handleSimple(c.id, 'call', CONTACT_INTERACTIONS.call.cost, CONTACT_INTERACTIONS.call.bonus)}
            disabled={calledThisWeek}
            emphasis="secondary"
            fullWidth
            icon={<Phone size={scale(15)} color={accent.brandText} />}
            accessibilityLabel={`Call ${c.name} to reconnect`}
            accessibilityHint="Free; no energy cost. Once per week. Bond gain varies with mood and memories."
            style={styles.cardBtn}
          />
        ) : (
          <Button
            label="View profile"
            onPress={() => setNetworkDetailId(c.id)}
            emphasis="secondary"
            fullWidth
            icon={<ChevronRight size={scale(15)} color={accent.brandText} />}
            accessibilityLabel={`View ${c.name}`}
            style={styles.cardBtn}
          />
        )}
        {feedback?.id === c.id ? (
          <Text style={[styles.feedback, { color: theme.textSecondary }]}>{feedback.message}</Text>
        ) : null}
      </View>
    );
  };

  /**
   * "Needs attention" - what the Attention tab used to hold, now the top of
   * Personal with its count as the Personal segment's badge. Every at-risk
   * contact stays one tap from its action: the worst leads, the rest fold
   * under it with the old triage numbers (coldest, average bond).
   */
  const renderNeedsAttention = () => {
    if (attentionQueue.length === 0) return null;
    const [lead, ...rest] = attentionQueue;
    const coldest = attentionQueue.reduce((m, c) => Math.max(m, c.weeksSinceContact ?? 0), 0);
    const attnAvg = Math.round(attentionQueue.reduce((s, c) => s + c.strength, 0) / attentionQueue.length);
    return (
      <View testID="contacts-needs-attention">
        <Text style={[styles.leadKicker, { color: theme.textMuted }]} numberOfLines={1}>
          {`Needs attention · ${attentionQueue.length} · coldest ${coldest}w · avg bond ${attnAvg}`}
        </Text>
        {renderTriageCard(lead)}
        {rest.length > 0 ? (
          <CollapsibleSection
            id="contacts-needs-attention-more"
            title={`${rest.length} more need attention`}
            defaultCollapsed
            compact
          >
            <View style={styles.groupBody}>{rest.map(renderTriageCard)}</View>
          </CollapsibleSection>
        ) : null}
      </View>
    );
  };

  // The personal tab is the one list on this screen with NO upper bound: every
  // friend, colleague, ex, child and grandchild a long life accumulates lands
  // here, and `.map()` inside a ScrollView mounted the lot - each row an avatar,
  // a strength ring and, when expanded, a dense profile. Mount cost tracked
  // relationship count, so it grew for the whole life and never came back down.
  //
  // A FlatList, and it is the tab's OUTER scroller - never nested inside another
  // scroll view - so virtualization actually engages rather than warning. That is
  // only possible because the tab has exactly ONE section above the list: the
  // portfolio hero moves to `ListHeaderComponent` verbatim and the empty state to
  // `ListEmptyComponent`, so no restructuring of the screen was needed. The header
  // stays suppressed at zero contacts (a portfolio summary of nothing), which is
  // what the old `length === 0` branch did.
  //
  // `renderItem` is deliberately NOT wrapped in `useCallback`: `renderPersonalCard`
  // closes over `expandedId`, the theme and every handler, so its identity turns
  // over on most renders and a memo around it would carry the same churn behind
  // one more indirection. Virtualization is the win; `keyExtractor` is hoisted to
  // module scope, where stability is real.
  const renderPersonal = () => (
    <FlatList
      style={styles.flex1}
      contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}
      data={personalContacts}
      keyExtractor={personalKeyExtractor}
      renderItem={({ item }) => renderPersonalCard(item)}
      ItemSeparatorComponent={RowDivider}
      ListEmptyComponent={
        // Was "Date, befriend, or build family ties" while nothing in the game
        // could create a friend. Now it can - and the nudge says WHERE. The
        // empty plinth above is the empty state; this is its one hint line.
        <Text style={[styles.emptyNudge, { color: theme.textMuted }]}>
          No relationships yet. Match on Spark, then start dating or add them as a friend.
        </Text>
      }
      ListHeaderComponent={
        (
          /* The header no longer suppresses itself at zero contacts: the
             "meet someone" card has to be reachable exactly when the book is
             empty, and the empty plinth says who will stand there. */
          <View style={styles.leadWrap}>
            {/* The hero (S3 §A2): "Closest to you", the three strongest bonds
                on the plinth, captioned with the ladder's "N close". Replaces
                the two-mugs SceneCard strip, which said nothing about anyone. */}
            <ClosestStage
              people={stagePeople}
              closeCount={closeCount}
              hue={HUE}
              parentSources={parentSources}
              breath={stageBreath}
            />
            {renderMeetCard()}
            {renderNeedsAttention()}
            {personalContacts.length === 0 ? null : (
              /* Two numbers, white: how many people, and the average bond with
                 the ladder's `trusted` count under it. Neutral on purpose - the
                 bond ladder is not a traffic light (S3 §A2). */
              <StatStrip
                items={[
                  { label: 'People', value: personalCount },
                  { label: 'Avg bond', value: avgStrength, sub: `${trustedCount} trusted` },
                ]}
              />
            )}
          </View>
        )
      }
    />
  );

  const renderNetwork = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      {statsHero('Your network', (
        /* Six per-kind counters were a census, not a decision. The tiles the
           player acts on are how many people there are, what they cost, and
           how many can be leaned on; the per-kind breakdown is on the tiles
           below, which carry the kind on every badge. */
        <StatStrip
          items={[
            { label: 'People', value: networkContacts.length },
            {
              label: 'Cost per week',
              value: networkCost > 0 ? `$${networkCost.toLocaleString('en-US')}` : '$0',
            },
            {
              label: 'Allies',
              value: countByKind(networkContacts, 'alliance') + countByKind(networkContacts, 'lobbyist'),
            },
          ]}
        />
      ))}
      {networkContacts.length === 0 ? (
        <EmptyState
          icon={<Briefcase size={scale(28)} color={theme.textSecondary} />}
          observation="No network contacts yet"
          nudge="Hire lobbyists, invest in travel businesses, or buy from dark-web vendors to build your network."
        />
      ) : (
        <View style={styles.grid}>{networkContacts.map(renderNetworkTile)}</View>
      )}
    </ScrollView>
  );

  const renderFavors = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      {statsHero('IOU position', (
        /* "Open" is the tab's own badge, so it does not need a tile too. */
        <StatStrip
          items={[
            { label: 'Owed to you', value: formatMoney(moneyPos.owedToPlayer) },
            { label: 'You owe', value: formatMoney(moneyPos.owedByPlayer) },
            {
              // The one signed change on the screen: green up, red down, muted at 0.
              label: 'Net',
              value: `${moneyPos.net > 0 ? '+' : moneyPos.net < 0 ? '−' : ''}${formatMoney(Math.abs(moneyPos.net))}`,
              tint: moneyPos.net > 0 ? accent.success : moneyPos.net < 0 ? accent.dangerText : theme.textMuted,
            },
          ]}
        />
      ))}
      {open.length === 0 ? (
        <EmptyState
          icon={<Handshake size={scale(28)} color={theme.textSecondary} />}
          observation="No open favors"
          nudge="Favors get added when you lend, owe, or do business with contacts. Redeem them here when you call them in."
        />
      ) : (
        <View style={cardSurface}>
          {open.map((f, i) => (
            <React.Fragment key={f.id}>
              {i > 0 && <View style={[styles.ledgerDivider, { backgroundColor: theme.border }]} />}
              {renderFavorRow(f, false)}
            </React.Fragment>
          ))}
        </View>
      )}
      {settled.length > 0 ? (
        <View>
          <Pressable
            style={({ pressed }) => [styles.toggleBtn, getGlassButton(darkMode), pressed && { opacity: PRESSED_OPACITY }]}
            onPress={() => setShowSettled((s) => !s)}
            accessibilityRole="button"
            accessibilityLabel={showSettled ? 'Hide settled favors' : 'Show settled favors'}
          >
            <Text style={[styles.toggleText, { color: theme.textSecondary }]}>
              {showSettled ? 'Hide' : 'Show'} settled history · {settled.length}
            </Text>
            <ChevronDown
              size={scale(16)}
              color={theme.textSecondary}
              style={{ transform: [{ rotate: showSettled ? '180deg' : '0deg' }] }}
            />
          </Pressable>
          {showSettled ? (
            <View style={[cardSurface, { marginTop: sp.sm }]}>
              {settled.map((f, i) => (
                <React.Fragment key={f.id}>
                  {i > 0 && <View style={[styles.ledgerDivider, { backgroundColor: theme.border }]} />}
                  {renderFavorRow(f, true)}
                </React.Fragment>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader

        title={inDetail && detailContact ? detailContact.name : 'Contacts'}
        onBack={handleBack}
        backLabel={inDetail ? 'Back to contacts' : 'Back'}
        style={{ backgroundColor: theme.surface }}
      />

      {inDetail && detailContact ? (
        renderNetworkDetail(detailContact)
      ) : (
        <>
          {/* Three segments (S3 §A2). The count rides in the label
              ("Favors 2") rather than as a "· 2" suffix: the shared control
              reads its label out to screen readers verbatim, and a middot is
              not a word. "Attention" is no longer a tab: its count is the
              badge on Personal, and its cards lead the Personal tab. */}
          <SegmentedControl
            style={styles.tabs}
            activeColor={HUE}
            value={activeTab}
            onChange={setActiveTab}
            segments={[
              {
                key: 'personal' as TabType,
                label: needAttention.length > 0 ? `Personal ${needAttention.length}` : 'Personal',
                icon: Users,
              },
              { key: 'network' as TabType, label: 'Network', icon: Briefcase },
              { key: 'favors' as TabType, label: open.length > 0 ? `Favors ${open.length}` : 'Favors', icon: Handshake },
            ]}
          />

          {activeTab === 'personal' && renderPersonal()}
          {activeTab === 'network' && renderNetwork()}
          {activeTab === 'favors' && renderFavors()}
        </>
      )}

      {(() => {
        const ringTarget = ringTargetId
          ? gameState.relationships?.find((rel) => rel.id === ringTargetId)
          : undefined;
        return ringTarget ? (
          <RingSelectionModal
            visible
            onClose={() => setRingTargetId(null)}
            partnerName={ringTarget.name}
            relationshipScore={ringTarget.relationshipScore}
            datesCount={ringTarget.datesCount || 0}
            livingTogether={ringTarget.livingTogether || false}
            onPropose={handleProposeWithRing}
          />
        ) : null;
      })()}
      <FamilyStepMoment
        step={familyStep}
        onDone={clearFamilyStep}
        relationships={gameState.relationships}
        userProfile={gameState.userProfile}
        playerAge={gameState.date?.age ?? 0}
      />
      {(() => {
        const weddingTarget = weddingTargetId
          ? gameState.relationships?.find((rel) => rel.id === weddingTargetId)
          : undefined;
        return weddingTarget ? (
          <WeddingPlanningModal
            visible
            onClose={() => setWeddingTargetId(null)}
            partnerId={weddingTarget.id}
            partnerName={weddingTarget.name}
          />
        ) : null;
      })()}
      {(() => {
        // Only actual spouses can be divorced (fileDivorce requires type
        // 'spouse'); the "File for divorce" button is already gated the same way.
        const divorceTarget = divorceTargetId
          ? gameState.relationships?.find((rel) => rel.id === divorceTargetId && rel.type === 'spouse')
          : undefined;
        if (!divorceTarget) return null;
        // Preview numbers come from calculateDivorceCosts - the SAME helper path
        // fileDivorce uses for its base settlement (calculateDivorceNetWorth ×
        // the deterministic spouse-hash ratio) and base lawyer fee
        // (DIVORCE_LAWYER_BASE_FEE), so the modal's estimate matches the actual
        // divorce. No formula is duplicated here.
        const costs = calculateDivorceCosts(gameState, divorceTarget.id);
        if (!costs) return null;
        return (
          <DivorceConfirmModal
            visible
            onClose={() => setDivorceTargetId(null)}
            onConfirm={handleConfirmDivorce}
            spouseName={divorceTarget.name}
            estimatedSettlement={costs.settlement}
            lawyerFees={costs.lawyerFees}
            liquidity={costs.liquidity}
            currentGems={gameState.stats.gems}
            netWorth={costs.netWorth}
            isDarkMode={darkMode}
          />
        );
      })()}
    </View>
  );
}

function ActionBtn({
  label,
  Icon,
  onPress,
  wide,
  subtle,
}: {
  label: string;
  Icon: React.ComponentType<{ size: number; color: string }>;
  onPress: () => void;
  wide?: boolean;
  subtle?: boolean;
}) {
  // One global accent (S3 §1.1). Destructive (Break up / File for divorce /
  // Remove contact): the destructive skin, never a filled red button. The one
  // loud action per profile (Move in / Propose / Plan Wedding, mutually
  // exclusive): the primary. Everything else: secondary.
  if (subtle) {
    return (
      <Button
        label={label}
        onPress={onPress}
        emphasis="destructive"
        icon={<Icon size={scale(14)} color={accent.dangerText} />}
        fullWidth
        style={styles.wideBtn}
      />
    );
  }
  if (wide) {
    return (
      <Button
        label={label}
        onPress={onPress}
        emphasis="primary"
        icon={<Icon size={scale(16)} color={colors.dark.text} />}
        fullWidth
        style={styles.wideBtn}
      />
    );
  }
  return (
    <Button
      label={label}
      onPress={onPress}
      emphasis="secondary"
      icon={<Icon size={scale(14)} color={accent.brandText} />}
      style={styles.actionChip}
    />
  );
}

/** Key/value row for the network detail page. */
function DetailRow({
  label,
  value,
  theme,
}: {
  label: string;
  value: string;
  theme: ReturnType<typeof getThemeColors>;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={[styles.detailKey, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.detailVal, { color: theme.text }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function countByKind(contacts: ContactView[], kind: ContactView['kind']): number {
  return contacts.filter((c) => c.kind === kind).length;
}

/**
 * The glyph for a contact's kind. The colour is the one accent for every kind:
 * the glyph carries the category, and the semantic tokens (warning, success,
 * info) the old badges borrowed are kept for what they mean (S3 §1.1).
 */
function kindMeta(kind: ContactView['kind']): {
  Icon: React.ComponentType<{ size: number; color: string }>;
  color: string;
} {
  const color = accent.brand;
  switch (kind) {
    case 'lobbyist':
    case 'alliance':
      return { Icon: Vote, color };
    case 'vendor':
      return { Icon: ShieldAlert, color };
    case 'business':
      return { Icon: Briefcase, color };
    case 'employee':
      return { Icon: Building2, color };
    case 'family':
    case 'partner':
    case 'friend':
    default:
      return { Icon: Users, color };
  }
}

function kindLabel(kind: ContactView['kind']): string {
  switch (kind) {
    case 'lobbyist': return 'Lobbyist';
    case 'alliance': return 'Political ally';
    case 'vendor': return 'Dark-web vendor';
    case 'business': return 'Business partner';
    case 'employee': return 'Company team';
    case 'family': return 'Family';
    case 'partner': return 'Partner';
    case 'friend': return 'Friend';
    default: return 'Contact';
  }
}

function sourceLabel(source: ContactView['sourceApp']): string {
  switch (source) {
    case 'politics': return 'Politics';
    case 'darkweb': return 'Onion (dark web)';
    case 'travel': return 'Travel';
    case 'company': return 'Companies';
    default: return 'Contacts';
  }
}

/** Signed +/- transaction amount for the favor ledger. */
function favorAmount(f: Favor): { text: string; color: string } {
  const sign = f.direction === 'owed-to-player' ? '+' : '−';
  const color = f.direction === 'owed-to-player' ? accent.success : accent.dangerText;
  const val = f.kind === 'money' ? `$${f.value.toLocaleString('en-US')}` : `${f.value} pts`;
  return { text: `${sign}${val}`, color };
}

/**
 * Last-contact recency → label, and whether the contact is OVERDUE (the app's
 * stale rule, `isContactOverdue`). Overdue is the only state with a colour
 * (amber); everything else reads muted.
 */
function recencyMeta(weeks: number | undefined): { label: string; overdue: boolean } {
  const overdue = isContactOverdue(weeks);
  if (weeks === undefined) return { label: 'No recent contact', overdue };
  if (weeks <= 0) return { label: 'Contacted this week', overdue };
  if (weeks <= 3) return { label: `Contacted ${weeks}w ago`, overdue };
  if (weeks <= 8) return { label: `${weeks}w since contact`, overdue };
  return { label: `${weeks}w - going cold`, overdue };
}

/** The hairline between two contact rows (a structural divider, Hard Rule #7). */
function RowDivider() {
  const { theme } = useTheme();
  return <View style={[styles.rowDivider, { backgroundColor: theme.border }]} />;
}

/**
 * A favour kind as a phrase with its article. The copy used to splice the raw
 * kind id into "can owe you a intro".
 */
const styles = StyleSheet.create({
  root: { flex: 1 },
  flex1: { flex: 1 },
  scrollPad: { padding: sp.md, gap: sp.lg, paddingBottom: sp['3xl'] },
  tabs: { marginHorizontal: sp.md, marginBottom: sp.sm },
  card: { padding: sp.md },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: sp.md },
  cardName: { fontSize: fs.md, fontWeight: '600' },
  cardSub: { fontSize: fs.sm, marginTop: 2 },
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', width: scale(48), height: scale(48), borderRadius: scale(24), borderWidth: 1 },
  recencyText: { fontSize: fs.xs, fontWeight: '600', marginTop: sp.xs },
  // An iOS Contacts row: no card, a hairline between rows; the open profile
  // sits on the surface so it reads as one place.
  row: { paddingVertical: sp.sm, paddingHorizontal: sp.sm },
  rowDivider: { height: StyleSheet.hairlineWidth, marginLeft: scale(48) + sp.md + sp.sm },
  // The catch-up "+3": white text on a raised chip, never green.
  deltaChip: { paddingHorizontal: sp.sm, paddingVertical: scale(2), borderRadius: br.full },
  deltaText: { fontSize: fs.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  emptyNudge: { fontSize: fs.sm },
  cardBtn: { marginTop: sp.sm },
  wideBtn: { flexBasis: '100%' },
  // Number that sits inside a compact strength ring (row/tile/triage).
  ringNum: { fontSize: fontScale(13), fontWeight: '600', fontVariant: ['tabular-nums'] },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: sp.xs, marginTop: sp.xs },
  actionsBox: { gap: sp.sm, marginTop: sp.md },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  // Body of a folded group inside an expanded card.
  groupBody: { gap: sp.sm },
  // Date sheet: one tappable row per tier (icon + name/vibe + price).
  dateList: { gap: sp.xs },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: sp.md,
    paddingHorizontal: sp.sm,
    paddingVertical: sp.sm,
    borderRadius: br.md,
    minHeight: touchTargets.minimum,
  },
  dateRowBody: { flex: 1 },
  dateRowName: { fontSize: fs.sm, fontWeight: '600' },
  dateRowVibe: { fontSize: fs.xs, marginTop: 1 },
  dateRowPrice: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  opinionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  opinionStat: { fontSize: fontScale(11) },
  innerLifeLine: { flex: 1, fontSize: fontScale(12) },
  // Icon + text row for the inner-life readouts (lucide glyphs, not emoji).
  innerLifeRow: { flexDirection: 'row', alignItems: 'center', gap: scale(5) },
  // Fact chips (job / income / dates / gifts) inside "About them".
  factRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  // Tinted icon bubbles at the sizes this screen uses; IconBubble owns the
  // fill/rim recipe, these only set the box.
  bubble34: { width: scale(34), height: scale(34) },
  bubble36: { width: scale(36), height: scale(36) },
  bubble44: { width: scale(44), height: scale(44) },
  bubble56: { width: scale(56), height: scale(56) },
  // A secondary gift action: half the row each.
  actionChip: { flex: 1, minWidth: scale(90) },
  feedback: { fontSize: fs.xs, fontStyle: 'italic', marginTop: sp.xs },
  // Summary-card interior: clipped so the fill stays inside the radius.
  heroInner: { borderRadius: br.lg, overflow: 'hidden', padding: sp.md },
  // The Personal tab's lead slot: the kicker sits `micro` off the card it
  // labels, and the whole promotion sits `major` off the portfolio strip - a
  // hierarchy change, not another card in the band.
  leadWrap: { gap: rhythm.tight },
  leadKicker: { ...kicker, marginBottom: rhythm.micro },
  statsTitle: { fontSize: fs.xs, fontWeight: '600', marginBottom: sp.sm },
  // Network badge-tile grid.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.md },
  tile: { flexBasis: '47%', flexGrow: 1, minWidth: scale(150), gap: sp.xs },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  tileFooter: { flexDirection: 'row', alignItems: 'center', gap: scale(2), marginTop: sp.xs },
  viewLink: { fontSize: fs.sm, fontWeight: '600' },
  // Favor ledger rows.
  ledgerRow: { flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingVertical: sp.sm },
  ledgerDivider: { height: StyleSheet.hairlineWidth },
  ledgerTitle: { fontSize: fs.md, fontWeight: '600', textTransform: 'capitalize' },
  ledgerRight: { alignItems: 'flex-end', gap: sp.xs },
  ledgerAmount: { fontSize: fs.md, fontWeight: '600', fontVariant: ['tabular-nums'] },
  toggleBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: sp.xs, paddingVertical: sp.sm, paddingHorizontal: sp.md, borderRadius: br.full, minHeight: touchTargets.minimum },
  toggleText: { fontSize: fs.sm, fontWeight: '600' },
  // Network detail page.
  detailHeroRow: { flexDirection: 'row', alignItems: 'center', gap: sp.md },
  detailName: { fontSize: fs.xl, fontWeight: typography.weight.bold },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: sp.md, paddingVertical: sp.sm },
  detailKey: { fontSize: fs.sm },
  detailVal: { fontSize: fs.sm, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
