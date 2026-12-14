import { familyPlanningBlock } from '@/lib/dating/familyPlanning';
import React, { createContext, useContext, useCallback, ReactNode, useMemo } from 'react';
import { scaledHappinessGain } from '@/lib/economy/happinessGain';
import {
  executeWedding,
  goOnDate as goOnDateAction,
  giveGift as giveGiftAction,
  fileDivorce as fileDivorceAction,
} from './actions/DatingActions';
import { updateMoney as rawUpdateMoney } from './actions/MoneyActions';
import { updateStats as rawUpdateStats } from './actions/StatsActions';
import { logger } from '@/utils/logger';
import { useSetGameState, useGameStateGetter } from './useGameSelector';
import { useUIUX } from '@/contexts/UIUXContext';
import { makeLifeRoll } from '@/utils/seededRoll';
import { PREGNANCY_DURATION_WEEKS } from '@/lib/config/gameConstants';
import { cue } from '@/utils/cue';

/**
 * Social actions - dating, gifts, weddings, children, divorce.
 *
 * THREE VERBS WERE REMOVED HERE (Program 11), and it is worth saying which and
 * why, because they looked like features:
 *
 *   - `increaseRelationshipLevel(id)` - +5 bond, no cost, no cooldown, no cap.
 *   - `inviteToEvent(id, type)` - +3 bond, +5 happiness, −5 energy, no cooldown.
 *   - `startConversation(id)` - +2 bond, +2 happiness, no cost, no cooldown.
 *
 * A repo-wide search found ZERO callers for all three: no screen, no hook, no
 * test, and nothing in the aggregated `useGameActions` surface either. They
 * were dead. That matters more than tidiness, because the first one is a free
 * uncapped bond faucet and the third a free uncapped happiness faucet - the
 * exact gate-then-grant shape CLAUDE.md §4.4 exists to stop - sitting on a
 * public provider API where the next feature to reach for "raise this bond"
 * would have found them before it found the guarded versions.
 *
 * The guarded versions already exist and are what the UI calls:
 * `recordInteraction` (Call / Hang Out - once per action per week, priced) and
 * `raiseRelationship` (the paid gesture, diminishing, once a week), both in
 * `ContactsActions`. Deleting the unguarded twins leaves one way to do it.
 *
 * TWO MORE went the same way (SOC2-4, 2026-10-23), for the same reason:
 *
 *   - `breakUp(id)` - zero callers, and an unguarded twin of
 *     `GameActions.breakUpWithPartner`, which is what Contacts calls. It had
 *     none of that function's fixes: no pregnancy hold (SOC-8 - it silently
 *     erased an announced baby), no Spark un-promote, its -15 happiness was a
 *     SECOND dispatch outside the updater (a double tap paid it twice, the M1
 *     class), and it removed an engaged partner without a word about the ring
 *     or the paid wedding deposit.
 *   - `startDating(id)` - zero callers, changed nothing, and announced "You
 *     started a new relationship!" all the same. A verb that reports success
 *     for a state change it never makes is worse than no verb.
 */
interface SocialActionsContextType {
  // Dating & Relationships
  executeWedding: (partnerId: string) => void;

  // Social Actions
  goOnDate: (characterId: string) => void;
  giveGift: (characterId: string, giftId: string) => void;

  // Family
  /**
   * Starts a pregnancy. Returns the outcome for the caller to show (WLP-7):
   * the context draws no UI of its own, so the Family tab presents it in the
   * game's alert rather than an OS dialog fired from inside a closing one.
   */
  haveChild: (partnerId: string) => HaveChildResult;
  nameChild: (childId: string, name: string) => void;
  divorce: () => void;
}

/** What "Try for a baby" did, in plain copy the caller shows as-is. */
export interface HaveChildResult {
  success: boolean;
  title: string;
  message: string;
}

/**
 * The announcement for a started pregnancy. Pure, so the copy is tested
 * without a provider: no emoji, no exclamation marks, and the due date read
 * from the constant the weekly birth check uses (TXT-5).
 */
export function pregnancyAnnouncement(partnerName: string, childGender: 'male' | 'female'): HaveChildResult {
  const child = childGender === 'male' ? 'a boy' : 'a girl';
  const pronoun = childGender === 'male' ? 'He' : 'She';
  return {
    success: true,
    title: 'Baby on the way',
    message: `You and ${partnerName} are expecting ${child}. ${pronoun} is due in about ${PREGNANCY_DURATION_WEEKS} weeks.`,
  };
}

/**
 * Deps bundle for DatingActions, which take the MODULE form
 * `updateMoney(setGameState, amount, reason)` - see CLAUDE.md Hard Rule #5.
 *
 * Module scope, not component scope. Both members are imports, so the object
 * never varies between renders; building it inside the provider allocated a
 * fresh one on every render and made `react-hooks/exhaustive-deps` flag four
 * callbacks for omitting it. Adding it to those deps would have been the wrong
 * fix - a new identity each render would rebuild all four callbacks every time,
 * which is the opposite of what the rule is for. Hoisting removes the warning
 * and the allocation at once, and puts the invariance in the type system's
 * hands rather than a comment's.
 */
const DATING_DEPS = { updateMoney: rawUpdateMoney, updateStats: rawUpdateStats } as const;

/** The gift kinds `DatingActions.giveGift` accepts. */
const GIFT_TYPES = ['flowers', 'jewelry', 'trip', 'surprise', 'luxury'] as const;
type GiftType = typeof GIFT_TYPES[number];

const isGiftType = (id: string): id is GiftType =>
  (GIFT_TYPES as readonly string[]).includes(id);

const SocialActionsContext = createContext<SocialActionsContextType | undefined>(undefined);

export function useSocialActions() {
  const context = useContext(SocialActionsContext);
  if (!context) {
    throw new Error('useSocialActions must be used within SocialActionsProvider');
  }
  return context;
}

interface SocialActionsProviderProps {
  children: ReactNode;
}

export function SocialActionsProvider({ children }: SocialActionsProviderProps) {
  const setGameState = useSetGameState();
  const { showError, showInfoBanner } = useUIUX();

  // M4: read the LIVE state on demand instead of mirroring it into a ref.
  // The old idiom (`useRef(gameState)` + a post-commit `useEffect`) forced this
  // provider to subscribe to the ENTIRE GameState purely to keep the ref fresh,
  // and still handed callbacks a snapshot that was one commit stale - the
  // staleness the gate->grant class (CLAUDE.md 4.4) exploits. `useGameStateGetter`
  // returns a stable getter over the same store, so callbacks stay stable, the
  // memoized context value keeps its identity, and the provider no longer
  // re-renders on every mutation. Reads are still OUTSIDE the updater, so the
  // authoritative re-check inside `setGameState(prev => ...)` stays mandatory.
  const getGameState = useGameStateGetter();

  // --- Dating & Relationships Actions ---

  const executeWeddingAction = useCallback((partnerId: string) => {
    const state = getGameState();
    if (!state) return;

    const result = executeWedding(state, setGameState, partnerId, DATING_DEPS);
    if (result?.success) {
      cue('landmark'); // Wedding - major life event!
      showInfoBanner('Wedding Success', result.message || 'You got married.');
    } else {
      showError('Wedding Failed', result?.message || 'Could not get married');
    }
  }, [setGameState, showError, showInfoBanner]);

  // --- Social Actions ---

  const goOnDate = useCallback((characterId: string) => {
    const state = getGameState();
    if (!state) return;

    const result = goOnDateAction(state, setGameState, characterId, 'casual', DATING_DEPS);
    if (result?.success) {
      showInfoBanner('Date', result.message || 'You had a great date.');
    } else {
      showError('Date Failed', result?.message || 'Could not go on date.');
    }
  }, [setGameState, showError, showInfoBanner]);

  const giveGift = useCallback((characterId: string, giftId: string) => {
    const state = getGameState();
    if (!state) return;

    // Map giftId to DatingActions gift types; default to 'flowers'.
    // `isGiftType` narrows instead of casting: `includes` wants its argument to
    // already BE the union, which is what the old `giftId as any` was working
    // around - and that cast also silenced the second one on the result. A
    // predicate does the same job with the narrowing the compiler can check.
    const giftType = isGiftType(giftId) ? giftId : 'flowers';

    const result = giveGiftAction(state, setGameState, characterId, giftType, DATING_DEPS);
    if (result?.success) {
      showInfoBanner('Gift', result.message || 'Your gift was appreciated.');
    } else {
      showError('Gift Failed', result?.message || 'Could not give gift.');
    }
  }, [setGameState, showError, showInfoBanner]);

  // --- Family Actions ---

  const haveChild = useCallback((partnerId: string): HaveChildResult => {
    const state = getGameState();
    if (!state) return { success: false, title: 'Family planning', message: 'Your game is still loading. Try again in a moment.' };

    const partner = state.relationships?.find(r => r.id === partnerId && (r.type === 'partner' || r.type === 'spouse'));
    if (!partner) {
      logger.error('Partner not found for having child:', partnerId);
      return { success: false, title: 'Family planning', message: 'You need a partner or spouse before having children.' };
    }

    const blocked = familyPlanningBlock(state, partnerId);
    if (blocked) {
      return { success: false, title: 'Family planning', message: blocked };
    }

    // Determine child gender and name at conception
    const childNames = {
      male: ['Alexander', 'Benjamin', 'Charles', 'Daniel', 'Edward', 'Felix', 'Gabriel', 'Henry', 'Isaac', 'Jacob', 'Kevin', 'Liam', 'Matthew', 'Nathan', 'Oliver', 'Patrick', 'Quentin', 'Ryan', 'Samuel', 'Thomas', 'Ulysses', 'Victor', 'William', 'Xavier', 'Yosef', 'Zachary'],
      female: ['Abigail', 'Beatrice', 'Catherine', 'Delilah', 'Elizabeth', 'Felicity', 'Gabriella', 'Hannah', 'Isabella', 'Jessica', 'Katherine', 'Lily', 'Madison', 'Natalie', 'Olivia', 'Penelope', 'Quinn', 'Rebecca', 'Sophia', 'Taylor', 'Ursula', 'Victoria', 'Willow', 'Xanthe', 'Yasmine', 'Zoe']
    };

    // Seeded on the life, the week and the partner (CLAUDE.md §4.3, Program
    // 14), not an unseeded draw: the gender and name are written into the save
    // and announced, so a reload must not re-roll them - and the same life
    // replayed must conceive the same child.
    const roll = makeLifeRoll(state, state.weeksLived || 0);
    const childGender: 'male' | 'female' = roll(`conceive:${partnerId}:gender`) < 0.5 ? 'male' : 'female';
    const namePool = childNames[childGender];
    const childName = namePool[Math.min(namePool.length - 1, Math.floor(roll(`conceive:${partnerId}:name`) * namePool.length))];

    // Start pregnancy instead of instant child creation
    setGameState(prev => {
      if (familyPlanningBlock(prev, partnerId)) return prev;

      return {
      ...prev,
      stats: {
        ...prev.stats,
        happiness: Math.min(100, (prev.stats.happiness || 0)
        + scaledHappinessGain(prev.stats.happiness || 0, 20)),
      },
      relationships: (prev.relationships || []).map(r =>
        r.id === partnerId ? {
          ...r,
          isPregnant: true,
          pregnancyStartWeek: prev.weeksLived || 0,
          pregnancyChildGender: childGender,
          pregnancyChildName: childName,
        } : r
      ),
      // R2-B: cap to 200 milestones.
      lifeMilestones: [
        ...(prev.lifeMilestones || []),
        {
          id: `pregnancy_${prev.weeksLived || 0}_${partnerId}`,
          type: 'pregnancy_start' as const,
          week: prev.weeksLived || 0,
          year: prev.date?.year || 0,
          partnerId,
          details: { childName, childGender },
        },
      ].slice(-200),
      };
    });

    // No cue here: the one caller (FamilyTab) opens the 'expecting'
    // FamilyStepMoment on success, and that fires its own cue at the land.
    // One beat for the step, not a tap cue and a land cue.
    logger.info(`Pregnancy started: ${childName} (${childGender}) with ${partner.name}`);

    return pregnancyAnnouncement(partner.name, childGender);
  }, [setGameState]);

  const nameChild = useCallback((childId: string, name: string) => {
    const state = getGameState();
    if (!state) return;

    setGameState(prev => ({
      ...prev,
      relationships: (prev.relationships || []).map(r =>
        r.id === childId ? { ...r, name } : r
      ),
      family: {
        ...prev.family,
        children: (prev.family?.children || []).map((c: any) =>
          c.id === childId ? { ...c, name } : c
        ),
      },
    }));
    logger.info('Named child:', { childId, name });
  }, [setGameState]);

  const divorce = useCallback(() => {
    const state = getGameState();
    if (!state) return;

    const spouse = state.relationships?.find(r => r.type === 'spouse');
    if (!spouse) {
      showError('Error', 'You are not married.');
      return;
    }

    const result = fileDivorceAction(state, setGameState, spouse.id, DATING_DEPS);
    if (result?.success) {
      showInfoBanner('Divorce', result.message || 'The divorce was finalized.');
    } else {
      showError('Divorce Failed', result?.message || 'Could not file for divorce.');
    }
  }, [setGameState, showError, showInfoBanner]);

  const value = useMemo<SocialActionsContextType>(() => ({
    executeWedding: executeWeddingAction,
    goOnDate,
    giveGift,
    haveChild,
    nameChild,
    divorce,
  }), [executeWeddingAction, goOnDate, giveGift, haveChild, nameChild, divorce]);

  return (
    <SocialActionsContext.Provider value={value}>
      {children}
    </SocialActionsContext.Provider>
  );
}
