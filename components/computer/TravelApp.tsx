import CatalogArt from '@/components/ui/CatalogArt';
/**
 * Travel App.
 *
 * Four tabs on the shared primitives (AppHeader, SegmentedControl, StatStrip,
 * Chip, SectionTitle, EmptyState, BaseModal):
 *   - Destinations = a departures summary + a grid of destination tiles, each
 *     opening a rich detail page (list→detail sub-view).
 *   - My Trip = where you are, when you get back, and the Return home button.
 *   - Business = storefront cards with a passive-income summary.
 *   - Passport = the stamps of every trip taken, plus frequent-flyer milestones.
 *
 * It shows what the old UI hid: stress-relief + reputation benefits, the full
 * per-destination event pool, fare/duration breakdowns, trip progress, absolute
 * depart/return weeks, times-visited counts, passive-income totals.
 *
 * My Trip is a boarding pass again (Stage 7 wave C, S3 §B7, Wallet pass DNA),
 * but only with REAL data: the destination code as the hero, home -> there,
 * the departure and return game weeks, the fare class and the fare. The old
 * pass printed a FLIGHT / GATE / SEAT grid and a barcode hashed from the
 * destination id - noise no action could change - and none of that returns.
 *
 * Destinations are Airbnb cards: the art bleeds to the card's top edge, then
 * the title, the country muted, and "$2,800 · 1 wk" as the one white number.
 * The whole card opens the detail; Book on the detail is the one primary. A
 * big booking (>= MONEY_OUT_LARGE_SHARE of cash) ends on the AcquireSheet
 * ("Bon voyage"); a small one gets the `moneyOut` cue and an inline line.
 *
 * ZERO REMOVAL of behaviour - every prior action stays reachable.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { useAppBack } from '@/hooks/useAppBack';
import { View, Text, StyleSheet, ScrollView, Image, Pressable } from 'react-native';
import {
  ArrowRight,
  Plane,
  Ticket,
  MapPin,
  Heart,
  Zap,
  Battery,
  Globe,
  Clock,
  CheckCircle,
  Store,
  Stamp,
  Compass,
  Star,
  Award,
  DollarSign,
  Sparkles,
  Car,
  Vote,
  Skull,
  Coins,
  AlertTriangle,
  TrendingUp,
  Utensils,
  Mountain,
  Landmark,
  Music,
  ShoppingBag,
  CheckCircle2,
  Lock,
} from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DESTINATIONS, TravelDestination } from '@/lib/travel/destinations';
import { transportationMods } from '@/lib/travel/transportation';
import { quoteTrip, deriveExperienceStats, tripFare, tripHappiness } from '@/lib/travel/operations';
import { mindsetEffects } from '@/lib/mindset/effects';
import { TravelEventDef, eligibleTripEvents } from '@/lib/travel/events';
import { TRAVEL_MILESTONE_TIERS } from '@/lib/travel/milestones';
import { BUSINESS_OPPORTUNITY_ANNUAL_YIELD, businessOpportunityWeeklyIncome } from '@/lib/travel/businessOpportunity';
import {
  activitiesForDestination,
  quoteActivity,
  netActivityEnergy,
  TravelActivity,
  TravelActivityCategory,
} from '@/lib/travel/activities';
import {
  travelTo,
  returnFromTrip,
  purchasePassport,
  passportPurchasePrice,
  investInBusinessOpportunity,
  doTravelActivity,
  TripReturnResult,
} from '@/contexts/game/actions/TravelActions';
import { updateMoney } from '@/contexts/game/actions/MoneyActions';
import { updateStats } from '@/contexts/game/actions/StatsActions';
import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import ProgressRing from '@/components/ui/ProgressRing';
import AppHeader, { CashChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import StatStrip from '@/components/ui/StatStrip';
import SectionTitle from '@/components/ui/SectionTitle';
import Chip from '@/components/ui/Chip';
import EmptyState from '@/components/ui/EmptyState';
import AppStage from '@/components/stage/AppStage';
import AcquireSheet from '@/components/stage/AcquireSheet';
import { studioNightArt } from '@/components/stage/studioNightArt';
import EmptyStage from '@/components/stage/EmptyStage';
import TravelMap from '@/components/travel/TravelMap';
import { passportStamps, boardingPassFor, type BoardingPassData } from '@/lib/travel/passportBook';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import DepthCard from '@/components/ui/DepthCard';
import NumberHero from '@/components/ui/NumberHero';
import Button, { BUTTON_SKINS } from '@/components/ui/Button';
import MotionPressable from '@/components/ui/MotionPressable';
import { TRAVEL_ART } from '@/lib/content/lifeArtAssets';
import { MODAL_HANDOFF_MS, purchaseGetsMoment } from '@/lib/config/motion';
import { cue } from '@/utils/cue';
import { useTimerManager } from '@/hooks/useTimerManager';
import { useToast } from '@/contexts/ToastContext';
import { acquireArtFor, acquireCopy } from '@/lib/market/acquireMoment';
import PossessionArt, { possessionMasks } from '@/components/market/PossessionArt';
import { appStageHue } from '@/lib/config/appIdentity';
import BaseModal from '@/components/ui/BaseModal';
import { getThemeColors, accent, withAlpha, uiPalette, typography } from '@/lib/config/theme';
import {
  responsiveFontSize as fs,
  responsiveSpacing as sp,
  responsiveBorderRadius as br,
  scale,
  touchTargets,
  getAppScreenBottomPadding,
  responsiveBorderRadius,
} from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import {
  getGlassCard,
  getGlassIconContainer,
} from '@/utils/glassmorphismStyles';
import { gameAlert } from '@/utils/gameAlert';

/**
 * ONE identity colour, from the shared `accent` scale.
 *
 * This app used to carry a private palette - a teal `#14B8A6` plus a darker
 * `IDENTITY_PAIR` for gradients, a `tint()` helper, an 8-digit-hex
 * `softFill`/`softRim` pair, and `vibeTint`, which coloured each of the 17
 * destinations its own hue. Seventeen categorical colours means colour carries
 * no meaning: nothing about Paris is rose and nothing about Tokyo is purple, so
 * the tint could not be read, only noticed. Semantic colour (visited = success,
 * passport missing = warning, milestones = gold) is kept, because that colour
 * IS the information. `withAlpha` is the one tint helper.
 */
//
// Stage 7 wave A (S3 §1.1): the sky hue from APP_IDENTITY now lives ONLY in
// the AppStage pool and the active segment icon. It was `accent.info`, which
// put a blue border on all 17 destination tiles (so every one read as
// selected), blue airport codes as card text (fails AA) and a blue Book
// button. Actions use the one global accent; glyphs and codes are neutral.
const HUE = appStageHue('travel');

const HOME_CODE = 'HOM';

// Per-destination boarding-pass flavor + vibe. IATA codes and vibe hues are
// presentation only (deterministic, no game state). Missing entries fall back
// to a derived 3-letter code / identity teal.
const DEST_META: Record<string, { code: string }> = {
  local_resort: { code: 'RST' },
  paris: { code: 'CDG' },
  tokyo: { code: 'HND' },
  bali: { code: 'DPS' },
  new_york: { code: 'JFK' },
  swiss_alps: { code: 'ZRH' },
  london: { code: 'LHR' },
  dubai: { code: 'DXB' },
  rome: { code: 'FCO' },
  thailand: { code: 'BKK' },
  sydney: { code: 'SYD' },
  cancun: { code: 'CUN' },
  iceland: { code: 'KEF' },
  safari: { code: 'NBO' },
  maldives: { code: 'MLE' },
  camping_trip: { code: 'CMP' },
  road_trip: { code: 'RTR' },
};
const metaFor = (id: string) =>
  DEST_META[id] || { code: id.slice(0, 3).toUpperCase() };

// Per-category glyph for the in-trip activities list. The glyph alone tells
// the categories apart; the per-category hues (info / warning / success /
// purple / danger / amber borrowed as category colours) are gone - semantic
// colour means good / bad / warning only (S3 §1.5, Stage 7 wave C).
const ACTIVITY_META: Record<
  TravelActivityCategory,
  { Icon: React.ComponentType<{ size: number; color: string }> }
> = {
  sightseeing: { Icon: Compass },
  cuisine: { Icon: Utensils },
  adventure: { Icon: Mountain },
  culture: { Icon: Landmark },
  nightlife: { Icon: Music },
  shopping: { Icon: ShoppingBag },
  relaxation: { Icon: Sparkles },
};

/** A signed stat change: green up, `dangerText` down, muted at 0 (S3 §1.5). */
const signedColor = (n: number, muted: string) =>
  n > 0 ? accent.success : n < 0 ? accent.dangerText : muted;

// The flight number, gate, seat, booking reference and barcode were all hashes
// of the destination id: stable-looking noise that carried no state, could not
// change, and told the player nothing. They are gone, and the FNV-1a hash that
// generated them with them.
const classForCost = (c: number) => (c >= 5000 ? 'First' : c >= 2500 ? 'Business' : 'Economy');

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

// Non-zero benefit descriptors - shows exactly what `returnFromTrip` applies.
// GameStats has no `stress`/`intelligence` field: those advertised benefits are
// folded into happiness/energy by deriveExperienceStats on return, so the
// preview folds them the same way rather than showing phantom stat chips.
// `core` limits to the four headline stats for compact grid tiles.
function benefitDescriptors(
  b: TravelDestination['benefits'],
  core = false,
  /** The Mindset's trip-happiness multiplier, so the card shows what the trip pays. */
  joyMult = 1,
): { Icon: React.ComponentType<{ size: number; color: string }>; value: string; key: string }[] {
  // Stat category hues (heart red, battery green, bolt amber, star gold) are
  // gone: the glyph names the stat, the sign carries the direction (S3 §1.5).
  const out = [] as { Icon: React.ComponentType<{ size: number; color: string }>; value: string; key: string }[];
  // Fold stress-relief + intelligence enrichment into the concrete happiness/
  // energy deltas the game actually models (matches deriveExperienceStats).
  const experience = deriveExperienceStats(b);
  const happiness = tripHappiness(b, joyMult);
  const energy = (b?.energy ?? 0) + experience.energy;
  if (happiness) out.push({ Icon: Heart, value: `${happiness > 0 ? '+' : ''}${happiness}`, key: 'hap' });
  if (b.health) out.push({ Icon: Battery, value: `${b.health > 0 ? '+' : ''}${b.health}`, key: 'hp' });
  if (energy) out.push({ Icon: Zap, value: `${energy > 0 ? '+' : ''}${energy}`, key: 'en' });
  if (core) return out;
  if (b.reputation) out.push({ Icon: Star, value: `+${b.reputation} rep`, key: 'rep' });
  if (b.partnerHappiness) out.push({ Icon: Heart, value: `+${b.partnerHappiness} with partner`, key: 'partner' });
  return out;
}

/**
 * S3 §1.3: a booking whose fare is >= MONEY_OUT_LARGE_SHARE of cash before
 * the booking ends on the AcquireSheet ("Bon voyage"); a smaller one gets the
 * `moneyOut` cue and an inline line. The shared purchaseGetsMoment rule.
 */
export function bookingGetsMoment(fare: number, cashBefore: number): boolean {
  return purchaseGetsMoment(fare, cashBefore);
}

/** The destination's painted art (the bundled travel set), or undefined. */
const destinationArt = (id: string) =>
  Object.prototype.hasOwnProperty.call(TRAVEL_ART, id) ? TRAVEL_ART[id] : undefined;

type TabType = 'destinations' | 'trip' | 'business' | 'history';

const TABS: { key: TabType; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { key: 'destinations', label: 'Destinations', icon: Compass },
  { key: 'trip', label: 'My Trip', icon: Ticket },
  { key: 'business', label: 'Business', icon: Store },
  { key: 'history', label: 'Passport', icon: Stamp },
];

interface TravelAppProps {
  onBack: () => void;
}

export default function TravelApp({ onBack }: TravelAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);

  // A trip in flight is the one thing happening; land on it rather than on
  // the board of places to go next (Program 4).
  const [activeTab, setActiveTab] = useState<TabType>(() =>
    gameState.travel?.currentTrip ? 'trip' : 'destinations'
  );
  const [returnEvents, setReturnEvents] = useState<TripReturnResult | null>(null);
  // list → detail sub-view: presents existing destination data on its own page.
  const [detailId, setDetailId] = useState<string | null>(null);
  useAppBack(detailId != null, () => setDetailId(null));
  // The booking moment (S3 §1.3). The last booking stays in state after Done
  // so the sheet can animate out with its content.
  const [voyage, setVoyage] = useState<{
    id: string; name: string; code: string; before: number; after: number; fare: number; weeks: number;
  } | null>(null);
  const [voyageOpen, setVoyageOpen] = useState(false);
  // A small booking's inline confirmation on My Trip (no sheet).
  const [bookedLine, setBookedLine] = useState<string | null>(null);
  // The sheet opens after the confirm alert has closed (MODAL_HANDOFF_MS).
  const { setTimeout: scheduleHandoff } = useTimerManager(); // stable (useCallback inside)
  // IM3-04: the passport moment. Kept after Done so the sheet paints it out.
  const [passportMoment, setPassportMoment] = useState<{ before: number; after: number; price: number } | null>(null);
  const [passportOpen, setPassportOpen] = useState(false);
  const { showSuccess } = useToast();

  const travel = gameState.travel || {
    visitedDestinations: [],
    passportOwned: false,
    businessOpportunities: {},
    travelHistory: [],
  };
  const currentTrip = travel.currentTrip;
  const week = gameState.weeksLived || 0;
  const money = gameState.stats?.money ?? 0;

  const passportItem = gameState.items?.find((i) => i.id === 'passport');
  const ownsPassport = !!(travel.passportOwned || passportItem?.owned);
  // ECON-1: the figure purchasePassport charges (inflation, prestige, mindset).
  const passportPrice = passportPurchasePrice(gameState);

  const mods = useMemo(() => transportationMods(gameState), [gameState]);
  const activeVehicle = (gameState.vehicles || []).find((v) => v.id === gameState.activeVehicleId);

  const visitedCount = travel.visitedDestinations?.length || 0;
  const historyCount = travel.travelHistory?.length || 0;

  const handleBook = useCallback(
    (dest: TravelDestination) => {
      const quote = quoteTrip(dest.id, gameState, week);
      if (!quote.ok) {
        gameAlert('Cannot book', quote.message);
        return;
      }
      gameAlert(
        `Travel to ${dest.name}?`,
        `Cost ${formatMoney(quote.adjustedCost)} • ${quote.adjustedDuration} week${quote.adjustedDuration > 1 ? 's' : ''}` +
          (quote.adjustedCost !== quote.baseCost
            ? `\n(base ${formatMoney(quote.baseCost)} - policy savings)`
            : ''),
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Book trip',
            onPress: () => {
              // Read-only preview for the moment (cash before / after). It
              // decides nothing: travelTo charges and books exactly as before.
              const cashBefore = gameState.stats?.money ?? 0;
              const r = travelTo(gameState, setGameState, dest.id, { updateMoney, updateStats });
              if (r.success) {
                saveGame();
                setDetailId(null);
                setActiveTab('trip');
                const fare = r.adjustedCost ?? quote.adjustedCost;
                const weeks = r.adjustedDuration ?? quote.adjustedDuration;
                if (bookingGetsMoment(fare, cashBefore)) {
                  // A big booking is a moment: the destination on its stage,
                  // the cash counting down. It replaces nothing that gated.
                  setBookedLine(null);
                  setVoyage({
                    id: dest.id,
                    name: dest.name,
                    code: metaFor(dest.id).code,
                    before: cashBefore,
                    after: cashBefore - fare,
                    fare,
                    weeks,
                  });
                  scheduleHandoff(() => setVoyageOpen(true), MODAL_HANDOFF_MS);
                } else {
                  // A small booking: the inline line on My Trip and the cue.
                  if (fare > 0) {
                    cue('moneyOut', { amount: fare, cash: cashBefore, initiated: 'player', key: `buy:trip:${dest.id}` });
                  }
                  setBookedLine(`Booked ${dest.name} · ${formatMoney(fare)}`);
                }
              } else {
                gameAlert('Error', r.message);
              }
            },
          },
        ]
      );
    },
    [gameState, setGameState, saveGame, week, scheduleHandoff]
  );

  const handleReturn = useCallback(() => {
    if (!currentTrip) return;
    const r = returnFromTrip(gameState, setGameState, { updateStats, updateMoney });
    if (r.success) {
      saveGame();
      setBookedLine(null);
      setReturnEvents(r);
    } else {
      gameAlert('Still traveling', r.message);
    }
  }, [currentTrip, gameState, setGameState, saveGame]);

  const handlePassport = useCallback(() => {
    gameAlert('Purchase passport?', `Costs ${formatMoney(passportPrice)} and unlocks international destinations.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Buy',
        onPress: () => {
          // Read-only preview for the moment (cash before / after). It decides
          // nothing: purchasePassport gates and charges exactly as before.
          const cashBefore = gameState.stats?.money ?? 0;
          const r = purchasePassport(gameState, setGameState, { updateMoney });
          if (r.success) {
            saveGame();
            // IM3-04: the passport used to end in silence. The one shared
            // size rule decides: a big share of cash gets the AcquireSheet
            // after the confirm has closed; a small one the money-out cue
            // and a toast.
            if (purchaseGetsMoment(passportPrice, cashBefore)) {
              setPassportMoment({ before: cashBefore, after: Math.max(0, cashBefore - passportPrice), price: passportPrice });
              scheduleHandoff(() => setPassportOpen(true), MODAL_HANDOFF_MS);
            } else {
              cue('moneyOut', { amount: passportPrice, cash: cashBefore, initiated: 'player', key: 'buy:passport' });
              showSuccess('Passport issued. International destinations are open.');
            }
          } else gameAlert('Error', r.message);
        },
      },
    ]);
  }, [gameState, setGameState, saveGame, passportPrice, scheduleHandoff, showSuccess]);

  const handleInvest = useCallback(
    (opportunityId: string) => {
      const opp = travel.businessOpportunities?.[opportunityId];
      if (!opp) return;
      gameAlert(
        `Invest in ${opp.name}?`,
        `${formatMoney(opp.cost)} for ${formatMoney(businessOpportunityWeeklyIncome(opp))}/week passive (${Math.round(BUSINESS_OPPORTUNITY_ANNUAL_YIELD * 100)}% a year).`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Invest',
            onPress: () => {
              const r = investInBusinessOpportunity(gameState, setGameState, opportunityId, {
                updateMoney,
              });
              if (r.success) saveGame();
              else gameAlert('Error', r.message);
            },
          },
        ]
      );
    },
    [gameState, setGameState, saveGame, travel.businessOpportunities]
  );

  const handleActivity = useCallback(
    (activity: TravelActivity) => {
      const q = quoteActivity(activity.id, gameState);
      if (!q.ok) {
        gameAlert('Cannot do this yet', q.message);
        return;
      }
      const costLine = activity.cost > 0 ? formatMoney(activity.cost) : 'Free';
      const energyLine = activity.energyCost > 0 ? ` • −${activity.energyCost} energy` : '';
      gameAlert(
        activity.name,
        `${activity.description}\n\n${costLine}${energyLine}`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Do it',
            onPress: () => {
              const r = doTravelActivity(gameState, setGameState, activity.id, {
                updateStats,
                updateMoney,
              });
              if (r.success) {
                saveGame();
                if (r.souvenir) gameAlert(r.activityName || 'Souvenir', r.souvenir);
              } else {
                gameAlert('Error', r.message);
              }
            },
          },
        ]
      );
    },
    [gameState, setGameState, saveGame]
  );

  // ---- In-trip activities: things to DO at the destination (list on My Trip). --
  const renderActivities = (destinationId: string) => {
    const list = activitiesForDestination(destinationId);
    if (list.length === 0) return null;
    const doneIds = new Set(currentTrip?.activitiesDone ?? []);
    const dest = DESTINATIONS.find((d) => d.id === destinationId);
    return (
      <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.edgeTitleRow}>
          <View style={[getGlassIconContainer(darkMode, 30), styles.edgeGlyph]}>
            <Sparkles size={scale(14)} color={theme.textSecondary} />
          </View>
          <Text style={[styles.edgeTitle, { color: theme.text }]}>
            Things to do{dest ? ` in ${dest.name}` : ''}
          </Text>
        </View>
        <Text style={[styles.cardHint, { color: theme.textMuted }]}>
          One of each per trip. A fun spend of cash + energy for a memory.
        </Text>
        {list.map((a) => {
          const meta = ACTIVITY_META[a.category];
          const q = quoteActivity(a.id, gameState);
          const done = doneIds.has(a.id);
          const disabled = done || !q.ok;
          const netEnergy = netActivityEnergy(a);
          const payoff = [
            a.effects.happiness ? `+${a.effects.happiness} happiness` : null,
            a.effects.health ? `${a.effects.health > 0 ? '+' : ''}${a.effects.health} health` : null,
            netEnergy > 0 ? `+${netEnergy} energy` : null,
            a.effects.reputation ? `+${a.effects.reputation} rep` : null,
          ]
            .filter(Boolean)
            .join(' · ');
          // Reason label when it can't be done (and isn't already done).
          const blockedLabel =
            !q.ok && !done
              ? q.reason === 'needs-money'
                ? 'Need cash'
                : q.reason === 'needs-energy'
                ? 'Low energy'
                : 'Unavailable'
              : null;
          return (
            <View key={a.id} style={[styles.actRow, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}>
              <View style={[styles.actGlyph, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <meta.Icon size={scale(16)} color={theme.textSecondary} />
              </View>
              <View style={styles.actBody}>
                <Text style={[styles.actName, { color: theme.text }]} numberOfLines={1}>{a.name}</Text>
                <Text style={[styles.actDesc, { color: theme.textSecondary }]} numberOfLines={2}>{a.description}</Text>
                {/* Price and energy are the two numbers this row is decided on, so
                    they get chips; the stat payoff is a sentence, because six chips
                    on one row is a wall a player reads as texture, not as figures. */}
                <View style={styles.actChips}>
                  {a.cost > 0 ? (
                    <Chip label={formatMoney(a.cost)} icon={<DollarSign size={scale(11)} color={theme.textSecondary} />} />
                  ) : null}
                  {a.energyCost > 0 ? (
                    <Chip label={`−${a.energyCost} energy`} icon={<Zap size={scale(11)} color={theme.textSecondary} />} />
                  ) : null}
                </View>
                {payoff ? (
                  <Text style={[styles.actDesc, { color: theme.textMuted }]} numberOfLines={1}>{payoff}</Text>
                ) : null}
              </View>
              <Pressable
                onPress={() => handleActivity(a)}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={done ? `${a.name} already done` : `Do ${a.name}`}
                accessibilityState={{ disabled }}
                style={({ pressed }) => [styles.actBtn,
                  q.ok && !done
                    ? { backgroundColor: accent.tint, borderColor: accent.tintBorder }
                    : { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
              >
                {done ? (
                  <>
                    <CheckCircle2 size={scale(13)} color={theme.textSecondary} />
                    <Text style={[styles.actBtnText, { color: theme.textSecondary }]}>Done</Text>
                  </>
                ) : q.ok ? (
                  <Text style={[styles.actBtnText, { color: accent.brandText }]}>Do it</Text>
                ) : (
                  <Text style={[styles.actBtnText, { color: theme.textMuted }]}>{blockedLabel}</Text>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
    );
  };

  // ---- Travel-edge card (was "transportation"): keeps every readout, adds the
  // applied fare/speed multipliers as chips. Renders unconditionally now so the
  // multipliers are always visible (density). ----------------------------------
  const renderTravelEdge = () => {
    const vBonus = mods.breakdown.vehicleSpeedBonusPct;
    const pCost = mods.breakdown.politicsCostReductionPct;
    const pCommute = mods.breakdown.politicsCommuteReductionPct;
    const farePct = Math.round((1 - mods.costMultiplier) * 100);
    const speedPct = Math.round((1 - mods.durationMultiplier) * 100);
    const hasEdge = vBonus > 0 || pCost > 0 || pCommute > 0;
    return (
      <View style={[getGlassCard(darkMode, 6), styles.edgeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.edgeTitleRow}>
          <View style={[getGlassIconContainer(darkMode, 30), styles.edgeGlyph]}>
            <TrendingUp size={scale(14)} color={theme.textSecondary} />
          </View>
          <Text style={[styles.edgeTitle, { color: theme.text }]}>Your travel edge</Text>
        </View>
        <View style={styles.edgeChipsRow}>
          <View style={[styles.edgeChip, { backgroundColor: farePct > 0 ? withAlpha(accent.success, 0.15) : theme.surfaceElevated, borderColor: farePct > 0 ? withAlpha(accent.success, 0.3) : theme.border }]}>
            <DollarSign size={scale(12)} color={farePct > 0 ? accent.success : theme.textMuted} />
            <Text style={[styles.edgeChipLabel, { color: theme.textSecondary }]}>Fares</Text>
            <Text style={[styles.edgeChipValue, { color: farePct > 0 ? accent.success : theme.text }]}>
              {farePct > 0 ? `${farePct}% off` : 'Standard'}
            </Text>
          </View>
          <View style={[styles.edgeChip, { backgroundColor: speedPct > 0 ? withAlpha(accent.success, 0.15) : theme.surfaceElevated, borderColor: speedPct > 0 ? withAlpha(accent.success, 0.3) : theme.border }]}>
            <Clock size={scale(12)} color={speedPct > 0 ? accent.success : theme.textMuted} />
            <Text style={[styles.edgeChipLabel, { color: theme.textSecondary }]}>Trip speed</Text>
            <Text style={[styles.edgeChipValue, { color: speedPct > 0 ? accent.success : theme.text }]}>
              {speedPct > 0 ? `${speedPct}% faster` : 'Standard'}
            </Text>
          </View>
        </View>
        {hasEdge ? (
          <View style={styles.edgeSources}>
            {vBonus > 0 && activeVehicle ? (
              <View style={styles.edgeRow}>
                <Car size={scale(13)} color={theme.textSecondary} />
                <Text style={[styles.edgeLine, { color: theme.textSecondary }]} numberOfLines={1}>
                  {activeVehicle.name || 'Vehicle'}: {vBonus}% faster trips
                </Text>
              </View>
            ) : null}
            {pCost > 0 ? (
              <View style={styles.edgeRow}>
                <Vote size={scale(13)} color={theme.textSecondary} />
                <Text style={[styles.edgeLine, { color: theme.textSecondary }]} numberOfLines={1}>
                  Transport policy: {Math.round(pCost)}% off all fares
                </Text>
              </View>
            ) : null}
            {pCommute > 0 ? (
              <View style={styles.edgeRow}>
                <Vote size={scale(13)} color={theme.textSecondary} />
                <Text style={[styles.edgeLine, { color: theme.textSecondary }]} numberOfLines={1}>
                  Transport policy: {Math.round(pCommute)}% shorter trips
                </Text>
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={[styles.edgeLine, { color: theme.textMuted }]}>
            Own a vehicle or pass a transport policy to unlock cheaper, faster trips.
          </Text>
        )}
      </View>
    );
  };

  // ---- Destinations: departures board + vibe grid --------------------------
  const renderDestinations = () => (
    <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
      <EconomyEventBanner context="travel" />

      {/* The stage (Stage 7 wave A): number-only until wave B, destinations
          visited as the one number, trips taken as the muted line. It
          replaces the departures-board card (same three facts). */}
      <View style={styles.stageBlock}>
        <AppStage
          testID="travel-stage"
          hue={HUE}
          number={{
            value: visitedCount,
            label: 'Destinations visited',
            format: (n) => `${n} / ${DESTINATIONS.length}`,
            testID: 'travel-stage-visited',
          }}
        />
        <Text style={[styles.stageLine, { color: theme.textMuted }]}>
          {historyCount} trip{historyCount === 1 ? '' : 's'} taken
        </Text>
        <View style={styles.chipRow}>
          {/* Neutral: owning a passport (or not) is a fact, not good or bad. */}
          <Chip
            label={ownsPassport ? 'Passport active' : 'No passport · domestic only'}
            icon={ownsPassport
              ? <Globe size={scale(11)} color={theme.textSecondary} />
              : <Lock size={scale(11)} color={theme.textSecondary} />}
          />
        </View>
      </View>

      {/* IM4-02: the map. Lit pins are the places this life has been. */}
      <TravelMap
        testID="travel-map"
        visited={travel.visitedDestinations || []}
        currentId={currentTrip?.destinationId}
        mutedColor={theme.textMuted}
      />

      {renderTravelEdge()}

      {!ownsPassport && (
        <Pressable
          onPress={handlePassport}
          accessibilityRole="button"
          accessibilityLabel={`Purchase passport for ${formatMoney(passportPrice)}`}
          style={({ pressed }) => [getGlassCard(darkMode, 6), styles.passportCard, { backgroundColor: theme.surface, borderColor: theme.border }, pressed && { opacity: 0.85 }]}
        >
          <View style={getGlassIconContainer(darkMode, 44)}>
            <Globe size={scale(22)} color={theme.textSecondary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.passportTitle, { color: theme.text }]}>Buy a passport</Text>
            <Text style={[styles.passportSub, { color: theme.textSecondary }]}>{formatMoney(passportPrice)} for a passport · international destinations</Text>
          </View>
          <View style={[styles.passportBadge, { backgroundColor: accent.fill }]}>
            <Sparkles size={scale(14)} color="white" />
          </View>
        </Pressable>
      )}

      <SectionTitle title="Where to next" subtitle="Tap a destination for fares, effects and what can happen." />

      <View style={styles.grid}>
        {DESTINATIONS.map((dest) => {
          const quote = quoteTrip(dest.id, gameState, week);
          const meta = metaFor(dest.id);
          const visited = travel.visitedDestinations?.includes(dest.id);
          const adjusted = quote.ok ? quote.adjustedCost : tripFare(dest.cost, gameState).fare;
          const adjustedDuration = quote.ok ? quote.adjustedDuration : Math.max(1, Math.ceil(dest.duration * mods.durationMultiplier));
          const passportRequired = dest.requirements?.items?.includes('passport');
          const locked = passportRequired && !ownsPassport;
          const art = destinationArt(dest.id);
          const priceLine = `${formatMoney(adjusted)} · ${adjustedDuration} wk${adjustedDuration > 1 ? 's' : ''}`;

          return (
            // An Airbnb card (S3 §B7): the art bleeds to the card's top edge
            // (the card's own radius clips it), then the title, the country
            // muted, and the fare · length as the one white number. The whole
            // card opens the detail; there is no button inside it, and no glow
            // per card (S3 §1.6: glow belongs to the top stage only).
            // Hard Rule #7: a full four-sided NEUTRAL border, never a stripe.
            <View key={dest.id} style={styles.tileCell}>
              <MotionPressable
                testID={`travel-card-${dest.id}`}
                onPress={() => setDetailId(dest.id)}
                accessibilityRole="button"
                accessibilityLabel={`${dest.name}, ${dest.country}, ${priceLine}${locked ? ', passport needed' : ''}${visited ? ', visited' : ''}. View details`}
                style={[styles.tile, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <View style={styles.tileArtFrame}>
                  {art ? (
                    <Image
                      testID={`travel-card-art-${dest.id}`}
                      source={art}
                      resizeMode="cover"
                      resizeMethod="resize"
                      style={styles.tileArt}
                      accessible={false}
                    />
                  ) : (
                    <MapPin size={scale(24)} color={theme.textSecondary} />
                  )}
                </View>

                <View style={styles.tileBody}>
                  <View style={styles.tileTitleRow}>
                    <Text style={[styles.tileName, { color: theme.text }]} numberOfLines={1}>{dest.name}</Text>
                    <Text style={[styles.tileCodeText, { color: theme.textMuted }]}>{meta.code}</Text>
                  </View>
                  <Text style={[styles.tileCountry, { color: theme.textMuted }]} numberOfLines={1}>{dest.country}</Text>
                  <Text testID={`travel-card-price-${dest.id}`} style={[styles.tilePrice, { color: theme.text }]} numberOfLines={1}>
                    {priceLine}
                  </Text>
                  {locked || visited ? (
                    <View style={styles.tileFacts}>
                      {locked ? (
                        // The passport requirement: a small lock + muted word,
                        // no chip fill (S3 §1.5 - amber on every card is gone).
                        <View testID={`travel-card-passport-${dest.id}`} style={styles.tileRow}>
                          <Lock size={scale(10)} color={theme.textMuted} />
                          <Text style={[styles.tileMeta, { color: theme.textMuted }]}>Passport</Text>
                        </View>
                      ) : null}
                      {visited ? (
                        <View style={styles.tileRow}>
                          <CheckCircle size={scale(10)} color={theme.textMuted} />
                          <Text style={[styles.tileMeta, { color: theme.textMuted }]}>Visited</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </MotionPressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );

  // ---- Destination detail (sub-view page) ----------------------------------
  const renderDetail = (dest: TravelDestination) => {
    const meta = metaFor(dest.id);
    const quote = quoteTrip(dest.id, gameState, week);
    const baseCost = dest.cost;
    // The fare `quoteTrip` charges (transport/policy x the Mindset), split so
    // the breakdown can name each saving.
    const { fare: adjustedCost, policyFare } = tripFare(baseCost, gameState);
    const baseDuration = Math.max(1, dest.duration);
    const adjustedDuration = Math.max(1, Math.ceil(baseDuration * mods.durationMultiplier));
    const savings = baseCost - adjustedCost;
    const policySavings = baseCost - policyFare;
    const mindsetSavings = policyFare - adjustedCost;
    const visited = travel.visitedDestinations?.includes(dest.id);
    const visits = (travel.travelHistory || []).filter((h) => h.destinationId === dest.id);
    const lastVisit = visits[visits.length - 1];
    const opp = travel.businessOpportunities?.[`business_${dest.id}`];
    // Same pool the on-return roll draws from (generic cost-tier + this
    // destination's curated events), so the preview can't drift from the outcome.
    const events = eligibleTripEvents(baseCost, dest.id);
    const passportRequired = dest.requirements?.items?.includes('passport');

    // Book CTA state mirrors quoteTrip so no feature is lost.
    let ctaLabel = `Book this trip · ${formatMoney(adjustedCost)}`;
    if (!quote.ok) {
      ctaLabel =
        quote.reason === 'already-traveling'
          ? 'Already on a trip'
          : quote.reason === 'needs-passport'
          ? 'Passport required'
          : quote.reason === 'needs-money'
          ? 'Not enough cash'
          : 'Unavailable';
    }

    return (
      <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        {/* The stage (Stage 7 wave A): the fare you pay as the one number,
            number-only. The route header below is a flat card now (the
            Recipe B wash + corner disc are retired). */}
        <AppStage
          testID="travel-stage"
          hue={HUE}
          number={{ value: adjustedCost, label: `Fare to ${meta.code}`, testID: 'travel-stage-fare' }}
        />
        <View style={[getGlassCard(darkMode, 6), styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.heroInner}>

            <View style={styles.detailRouteRow}>
              <View style={styles.routeEnd}>
                <Text style={[styles.routeCode, { color: theme.text }]}>{HOME_CODE}</Text>
                <Text style={[styles.routeCity, { color: theme.textMuted }]}>Home</Text>
              </View>
              <View style={styles.routeMid}>
                <CatalogArt family="travel" id={dest.id} style={styles.destinationArt} />
                <ArrowRight size={scale(18)} color={theme.textSecondary} />
              </View>
              <View style={[styles.routeEnd, { alignItems: 'flex-end' }]}>
                <Text style={[styles.routeCode, { color: theme.text }]}>{meta.code}</Text>
                <Text style={[styles.routeCity, { color: theme.textMuted }]} numberOfLines={1}>{dest.country}</Text>
              </View>
            </View>
            <Text style={[styles.detailName, { color: theme.text }]}>{dest.name}</Text>
            <View style={styles.detailTagRow}>
              <Chip label={classForCost(baseCost)} />
              {visited && (
                <Chip label={`Visited ${visits.length}×`} icon={<CheckCircle size={scale(10)} color={theme.textSecondary} />} />
              )}
              {passportRequired && (
                <Chip
                  label={ownsPassport ? 'Passport OK' : 'Passport needed'}
                  icon={ownsPassport
                    ? <Globe size={scale(10)} color={theme.textSecondary} />
                    : <Lock size={scale(10)} color={theme.textSecondary} />}
                />
              )}
            </View>
          </View>
        </View>

        <Text style={[styles.detailDesc, { color: theme.textSecondary }]}>{dest.description}</Text>

        {/* Fare breakdown */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Fare and duration" />
          <View style={styles.fareRow}>
            <Text style={[styles.fareLabel, { color: theme.textSecondary }]}>Base fare</Text>
            <Text style={[styles.fareValue, { color: savings > 0 ? theme.textMuted : theme.text }, savings > 0 && styles.strike]}>
              {formatMoney(baseCost)}
            </Text>
          </View>
          {policySavings > 0 && (
            <View style={styles.fareRow}>
              <Text style={[styles.fareLabel, { color: accent.success }]}>Policy savings</Text>
              <Text style={[styles.fareValue, { color: accent.success }]}>−{formatMoney(policySavings)}</Text>
            </View>
          )}
          {mindsetSavings > 0 && (
            <View style={styles.fareRow}>
              <Text style={[styles.fareLabel, { color: accent.success }]}>Adventurous mindset</Text>
              <Text style={[styles.fareValue, { color: accent.success }]}>−{formatMoney(mindsetSavings)}</Text>
            </View>
          )}
          <View style={styles.fareRow}>
            <Text style={[styles.fareLabel, { color: theme.text, fontWeight: '600' }]}>You pay</Text>
            <Text style={[styles.fareValue, { color: theme.text, fontWeight: '600' }]}>{formatMoney(adjustedCost)}</Text>
          </View>
          <View style={[styles.fareDivider, { backgroundColor: theme.border }]} />
          <View style={styles.fareRow}>
            <Text style={[styles.fareLabel, { color: theme.textSecondary }]}>Duration</Text>
            <Text style={[styles.fareValue, { color: theme.text }]}>
              {adjustedDuration} wk{adjustedDuration > 1 ? 's' : ''}
              {adjustedDuration < baseDuration ? `  (base ${baseDuration})` : ''}
            </Text>
          </View>
        </View>

        {/* Stat effects - all benefits incl. stress + reputation */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Stat effects" />
          <View style={styles.benefitRow}>
            {benefitDescriptors(dest.benefits, false, mindsetEffects(gameState).travelHappiness).map((d) => (
              <BenefitChip key={d.key} Icon={d.Icon} color={theme.textSecondary} value={d.value} />
            ))}
          </View>
        </View>

        {/* Event pool - what the engine can roll for this trip (cost-eligible). */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="What could happen" />
          <Text style={[styles.cardHint, { color: theme.textMuted }]}>
            0–2 of these may fire on your return ({events.length} possible)
          </Text>
          {events.map((e) => {
            const { Icon } = eventIcon(e.category);
            return (
              <View key={e.id} style={[styles.eventRow, { backgroundColor: theme.surfaceElevated }]}>
                <View style={[styles.eventIcon, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
                  <Icon size={scale(13)} color={theme.textSecondary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.eventHeadline, { color: theme.text }]}>{e.headline}</Text>
                  <Text style={[styles.eventDesc, { color: theme.textSecondary }]} numberOfLines={2}>{e.description}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Visit history for this destination */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle
            title="Your record"
            right={<Chip label={`${visits.length} visit${visits.length === 1 ? '' : 's'}`} icon={<Stamp size={scale(11)} color={theme.textSecondary} />} />}
          />
          <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
            {lastVisit
              ? `Last stamped Week ${lastVisit.week}, Year ${lastVisit.year}.`
              : 'No stamps yet - this would be a first visit.'}
          </Text>
          {!visited && (
            <View style={[styles.firstVisitRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
              <Award size={scale(13)} color={theme.textSecondary} />
              <Text style={[styles.firstVisitText, { color: theme.text }]}>First visit unlocks a local business deal</Text>
            </View>
          )}
        </View>

        {/* Business opportunity from this destination (if unlocked) */}
        {opp && (
          <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <SectionTitle title="Local business" />
            <StorefrontBody
              name={opp.name}
              locLabel={`${dest.name} · ${meta.code}`}
              description={opp.description}
              weeklyIncome={businessOpportunityWeeklyIncome(opp)}
              cost={opp.cost}
              invested={!!opp.invested}
              theme={theme}
              onInvest={() => handleInvest(opp.id)}
            />
          </View>
        )}

        {/* Book CTA - the one loud action on this screen */}
        <Button
          testID="travel-book"
          label={ctaLabel}
          onPress={() => handleBook(dest)}
          disabled={!quote.ok}
          emphasis={quote.ok ? 'primary' : 'secondary'}
          size="lg"
          fullWidth
          icon={quote.ok ? <Plane size={scale(16)} color={BUTTON_SKINS.primary.label} /> : <Lock size={scale(16)} color={theme.textMuted} />}
          accessibilityLabel={ctaLabel}
        />
      </ScrollView>
    );
  };

  // ---- The last trip's boarding pass (IM4-02) --------------------------------
  // Read-only: the destination code, home -> there, the departure week and
  // the fare class. A finished trip records no return week, so none is shown.
  const renderPass = (pass: BoardingPassData) => {
    const dest = DESTINATIONS.find((d) => d.id === pass.destinationId);
    if (!dest) return null;
    const meta = metaFor(dest.id);
    return (
      <AppStage testID="travel-stage" hue={HUE}>
        <DepthCard level="e2" padding="none" testID="travel-last-pass" style={styles.passCard}>
          <View style={styles.passTop}>
            <Text style={[styles.passKicker, { color: theme.textMuted }]}>Last trip · {classForCost(dest.cost)}</Text>
            <View style={styles.passRouteRow}>
              <View style={styles.routeEnd}>
                <Text style={[styles.passFromCode, { color: theme.textSecondary }]}>{HOME_CODE}</Text>
                <Text style={[styles.routeCity, { color: theme.textMuted }]}>Home</Text>
              </View>
              <View style={styles.passRouteMid}>
                <View style={[styles.passRouteLine, { borderColor: theme.border }]} />
                <Plane size={scale(15)} color={theme.textSecondary} />
                <View style={[styles.passRouteLine, { borderColor: theme.border }]} />
              </View>
              <View style={styles.passToEnd}>
                <NumberHero
                  testID="travel-last-pass-code"
                  value={0}
                  format={() => meta.code}
                  accessibilityLabel={`Last trip ${meta.code}, ${dest.name}`}
                />
                <Text style={[styles.routeCity, { color: theme.textMuted }]} numberOfLines={1}>{dest.name} · {dest.country}</Text>
              </View>
            </View>
          </View>
          <View style={[styles.passPerforation, { borderColor: theme.border }]} />
          <View style={styles.passBottom}>
            <StatStrip
              items={[
                { label: 'Departed', value: formatLifeWeek(pass.departedWeek, gameState.lifeStartWeek) },
                { label: 'Trips there', value: String((travel.travelHistory || []).filter((h) => h.destinationId === dest.id).length) },
              ]}
            />
          </View>
        </DepthCard>
      </AppStage>
    );
  };

  // ---- My Trip: the BOARDING PASS ------------------------------------------
  const renderTripTab = () => {
    if (!currentTrip) {
      // IM4-02: not travelling. The last trip's pass, from the history the
      // booking wrote; the stage stands empty for a life that never left.
      const last = boardingPassFor(travel);
      return (
        <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, !last && styles.emptyPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
          {last ? (
            <>
              {renderPass(last)}
              <Button
                testID="travel-last-pass-browse"
                label="Browse destinations"
                onPress={() => setActiveTab('destinations')}
                emphasis="primary"
                fullWidth
              />
            </>
          ) : (
            <EmptyStage
              testID="travel-trip-empty"
              object={studioNightArt.passport.base}
              line="Book a destination and your boarding pass appears here."
              action={{ label: 'Browse destinations', onPress: () => setActiveTab('destinations') }}
            />
          )}
        </ScrollView>
      );
    }

    const dest = DESTINATIONS.find((d) => d.id === currentTrip.destinationId);
    if (!dest) return null;
    const meta = metaFor(dest.id);
    const startWeek = currentTrip.startWeek || 0;
    const returnWeek = currentTrip.returnWeek || 0;
    const effectiveReturn = returnWeek <= 8 && week > 8 ? week : returnWeek;
    const remaining = Math.max(0, effectiveReturn - week);
    const canReturn = remaining <= 0;
    const totalWeeks = Math.max(1, effectiveReturn - startWeek);
    const elapsed = clamp(week - startWeek, 0, totalWeeks);
    const progressPct = clamp((elapsed / totalWeeks) * 100, 0, 100);
    const fare = tripFare(dest.cost, gameState).fare;

    return (
      <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        {/* The boarding pass (S3 §B7, Wallet pass DNA) sits on the stage's
            sky pool the way Bank's card deck does: the destination code is the
            ONE hero number, then home -> there, the game weeks, the fare class
            and the fare - all real data. The old pass's FLIGHT / GATE / SEAT
            and barcode were hashes of the destination id and do not return.
            The perforation is a dashed hairline with all four sides drawn
            (zero height), never a one-sided border (Hard Rule #7). */}
        <AppStage testID="travel-stage" hue={HUE}>
          <DepthCard level="e2" padding="none" testID="travel-pass" style={styles.passCard}>
            <View style={styles.passTop}>
              <Text style={[styles.passKicker, { color: theme.textMuted }]}>Boarding pass · {classForCost(dest.cost)}</Text>
              <View style={styles.passRouteRow}>
                <View style={styles.routeEnd}>
                  <Text style={[styles.passFromCode, { color: theme.textSecondary }]}>{HOME_CODE}</Text>
                  <Text style={[styles.routeCity, { color: theme.textMuted }]}>Home</Text>
                </View>
                <View style={styles.passRouteMid}>
                  <View style={[styles.passRouteLine, { borderColor: theme.border }]} />
                  <Plane size={scale(15)} color={theme.textSecondary} />
                  <View style={[styles.passRouteLine, { borderColor: theme.border }]} />
                </View>
                <View style={styles.passToEnd}>
                  <NumberHero
                    testID="travel-pass-code"
                    value={0}
                    format={() => meta.code}
                    accessibilityLabel={`Destination ${meta.code}, ${dest.name}`}
                  />
                  <Text style={[styles.routeCity, { color: theme.textMuted }]} numberOfLines={1}>{dest.name} · {dest.country}</Text>
                </View>
              </View>
            </View>

            <View testID="travel-pass-perforation" style={[styles.passPerforation, { borderColor: theme.border }]} />

            <View style={styles.passBottom}>
              <StatStrip
                items={[
                  { label: 'Departed', value: formatLifeWeek(startWeek, gameState.lifeStartWeek) },
                  { label: 'Returns', value: formatLifeWeek(effectiveReturn, gameState.lifeStartWeek) },
                  { label: 'Fare', value: formatMoney(fare) },
                ]}
              />

              {/* Progress ring + status */}
              <View style={styles.passProgressRow}>
                <ProgressRing
                  value={progressPct}
                  size={58}
                  strokeWidth={6}
                  ambient={false}
                  state={canReturn ? 'done' : 'active'}
                  accentColor={accent.brand}
                  positiveColor={accent.success}
                  surfaceColor={theme.surface}
                  borderColor={theme.border}
                  inkColor={theme.text}
                  label="Trip progress"
                >
                  <Plane size={scale(16)} color={theme.textSecondary} />
                </ProgressRing>
                <View style={styles.passProgressText}>
                  <Text testID="travel-pass-remaining" style={[styles.passRemainValue, { color: theme.text }]}>
                    {canReturn ? 'Ready to return' : `Returning in ${remaining} week${remaining === 1 ? '' : 's'}`}
                  </Text>
                  <Text style={[styles.passStatLabel, { color: theme.textMuted }]}>
                    {totalWeeks} week trip · {Math.round(progressPct)}% elapsed
                  </Text>
                </View>
              </View>

              {bookedLine ? (
                // A small booking's confirmation, inline (S3 §1.3: no sheet).
                <View testID="travel-booked-line" style={styles.tileRow}>
                  <CheckCircle size={scale(12)} color={theme.textSecondary} />
                  <Text style={[styles.passStatLabel, { color: theme.textSecondary }]}>{bookedLine}</Text>
                </View>
              ) : null}

              {/* Return CTA - the one primary here once the trip is over. */}
              <Button
                testID="travel-return"
                label={canReturn ? 'Return home' : 'Trip in progress…'}
                onPress={handleReturn}
                disabled={remaining > 0}
                emphasis={canReturn ? 'primary' : 'secondary'}
                fullWidth
                accessibilityLabel="Return home"
              />
            </View>
          </DepthCard>
        </AppStage>

        {/* In-trip activities - the things you can DO while at the destination. */}
        {renderActivities(currentTrip.destinationId)}

        {/* Trip-edge context stays visible on the pass screen too. */}
        {renderTravelEdge()}
      </ScrollView>
    );
  };

  // ---- Business: storefront cards ------------------------------------------
  const renderBusiness = () => {
    const opps = Object.values(travel.businessOpportunities || {});
    if (opps.length === 0) {
      return (
        <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, styles.emptyPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
          <EmptyState
            icon={<Store size={scale(28)} color={theme.textSecondary} />}
            observation="You have no businesses abroad."
            nudge="The first visit to a destination unlocks a local deal you can buy into."
            ctaLabel="Browse destinations"
            onCtaPress={() => setActiveTab('destinations')}
          />
        </ScrollView>
      );
    }

    const investedOpps = opps.filter((o) => o.invested);
    const weeklyPassive = investedOpps.reduce((s, o) => s + businessOpportunityWeeklyIncome(o), 0);

    return (
      <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        {/* Portfolio summary */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <StatStrip
            items={[
              { label: 'Weekly passive income', value: `+${formatMoney(weeklyPassive)}`, tint: accent.success },
              { label: 'Storefronts owned', value: `${investedOpps.length}/${opps.length}` },
            ]}
          />
        </View>

        {opps.map((opp) => {
          const meta = metaFor(opp.destinationId);
          const destName = DESTINATIONS.find((d) => d.id === opp.destinationId)?.name || opp.name;
          return (
            <View key={opp.id} style={[getGlassCard(darkMode, 6), styles.storeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              {/* Awning */}
              <View style={[styles.storeAwning, { backgroundColor: theme.surfaceElevated }]}>
                <Store size={scale(14)} color={theme.textSecondary} />
                <Text style={[styles.storeAwningText, { color: theme.text }]} numberOfLines={1}>{destName}</Text>
                <View style={[styles.storeCode, { backgroundColor: theme.surface }]}>
                  <Text style={[styles.storeCodeText, { color: theme.text }]}>{meta.code}</Text>
                </View>
              </View>
              <View style={styles.storeBodyWrap}>
                <StorefrontBody
                  name={opp.name}
                  locLabel={`${destName} · ${meta.code}`}
                  description={opp.description}
                  weeklyIncome={businessOpportunityWeeklyIncome(opp)}
                  cost={opp.cost}
                  invested={!!opp.invested}
                  theme={theme}
                  onInvest={() => handleInvest(opp.id)}
                />
              </View>
            </View>
          );
        })}
      </ScrollView>
    );
  };

  // ---- Passport: the stamp book (IM4-02) -------------------------------------
  // Every destination has a stamp. A place the life has come back from is
  // inked with the week of its first trip; the rest are faint outlines, so the
  // book reads as a collection with its gaps showing. Always shown, so the tab
  // is never an empty state.
  const renderHistory = () => {
    const stamps = passportStamps(travel);
    const stampedCount = stamps.filter((st) => st.stamped).length;
    return (
      <ScrollView style={styles.flex1} contentContainerStyle={[styles.scrollPad, { paddingBottom: getAppScreenBottomPadding(insets.bottom) }]}>
        {/* Passport cover: the passport bake, its seal lit once it is yours. */}
        <View style={[getGlassCard(darkMode, 6), styles.coverCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.coverRow}>
            <View style={styles.coverArt}>
              <PossessionArt itemId="passport" owned={ownsPassport} testID="travel-passport-art" />
            </View>
            <View style={styles.coverText}>
              <Text testID="travel-stamp-count" style={[styles.coverTitle, { color: theme.text }]}>
                {stampedCount} of {stamps.length} stamped
              </Text>
              <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
                {historyCount} trip{historyCount === 1 ? '' : 's'} on record · {ownsPassport ? 'Passport active' : 'No passport yet'}
              </Text>
            </View>
          </View>
        </View>

        {/* Frequent-flyer milestones - a bounded one-off progression to aim for.
            Tiers are earned by distinct destinations visited; rewards apply on return. */}
        <View style={[getGlassCard(darkMode, 6), styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <SectionTitle title="Frequent flyer" right={<Chip label={`${visitedCount} visited`} />} />
          <View style={styles.milestoneRow}>
            {TRAVEL_MILESTONE_TIERS.map((t) => {
              const earned = visitedCount >= t.threshold;
              return (
                <Chip
                  key={t.id}
                  label={`${t.label} · ${t.threshold}`}
                  icon={earned ? <Award size={scale(11)} color={theme.text} /> : <Globe size={scale(11)} color={theme.textMuted} />}
                  accessibilityLabel={`${t.label}, ${t.threshold} destinations${earned ? ', earned' : ''}`}
                />
              );
            })}
          </View>
          {(() => {
            const next = TRAVEL_MILESTONE_TIERS.find((t) => visitedCount < t.threshold);
            if (!next) {
              return <Text style={[styles.cardHint, { color: theme.text }]}>Every frequent-flyer tier unlocked.</Text>;
            }
            const remaining = next.threshold - visitedCount;
            return (
              <Text style={[styles.cardHint, { color: theme.textSecondary }]}>
                {remaining} more destination{remaining === 1 ? '' : 's'} to reach {next.label} (+{next.happiness} happiness{next.reputation ? `, +${next.reputation} rep` : ''}).
              </Text>
            );
          })()}
        </View>

        <View style={styles.stampsWrap} testID="travel-stamp-book">
          {stamps.map((st) => {
            const meta = metaFor(st.id);
            const when = st.stamped && st.firstWeek !== undefined
              ? formatLifeWeek(st.firstWeek, gameState.lifeStartWeek)
              : null;
            return (
              <Pressable
                key={st.id}
                testID={`travel-stamp-${st.id}`}
                onPress={() => setDetailId(st.id)}
                accessibilityRole="button"
                accessibilityLabel={`${st.name} stamp, ${st.stamped ? (when ? `first visited ${when}` : 'visited') : 'not visited yet'}. View details`}
                style={({ pressed }) => [styles.stamp, pressed && { opacity: 0.85 }]}
              >
                <View
                  style={[
                    styles.stampInner,
                    st.stamped
                      ? { borderColor: accent.brand, backgroundColor: withAlpha(accent.brand, 0.12) }
                      : { borderColor: theme.border, opacity: 0.35 },
                  ]}
                >
                  <Text style={[styles.stampCode, { color: st.stamped ? theme.text : theme.textMuted }]}>{meta.code}</Text>
                  <Text style={[styles.stampName, { color: st.stamped ? theme.text : theme.textMuted }]} numberOfLines={1}>{st.name}</Text>
                </View>
                <Text testID={`travel-stamp-week-${st.id}`} style={[styles.stampMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                  {when ?? (st.stamped ? 'Visited' : ' ')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    );
  };

  const detailDest = detailId ? DESTINATIONS.find((d) => d.id === detailId) : undefined;
  const headerTitle = detailDest ? detailDest.name : 'Travel';

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <AppHeader
        title={headerTitle}
        onBack={() => (detailId ? setDetailId(null) : onBack())}
        backLabel={detailId ? 'Back to destinations' : 'Back'}
        right={<CashChip value={formatMoney(money)} />}
      />

      {detailDest ? (
        renderDetail(detailDest)
      ) : (
        <>
          {/* The old bar was four underlined text buttons with no label and no
              tab role - unreachable by name to a screen reader. */}
          <SegmentedControl
            scrollable
            segments={TABS}
            value={activeTab}
            onChange={setActiveTab}
            activeColor={HUE}
            style={styles.tabs}
          />

          {activeTab === 'destinations' && renderDestinations()}
          {activeTab === 'trip' && renderTripTab()}
          {activeTab === 'business' && renderBusiness()}
          {activeTab === 'history' && renderHistory()}
        </>
      )}

      <TripReturnModal
        result={returnEvents}
        onClose={() => setReturnEvents(null)}
        theme={theme}
      />

      {/* The passport (IM3-04): its own bake, the seal lit because it is now yours, the cash counting down. */}
      {passportMoment ? (() => {
        const copy = acquireCopy('passport', 'Passport');
        return (
          <AcquireSheet
            visible={passportOpen}
            onDone={() => setPassportOpen(false)}
            asset={studioNightArt[acquireArtFor('passport')].base}
            masks={possessionMasks('passport', true)}
            assetLabel="Passport"
            hue={HUE}
            kicker={copy.kicker}
            title={copy.title}
            accentLine={copy.accentLine}
            cash={{ before: passportMoment.before, after: passportMoment.after }}
            stats={[{ label: 'Price', value: formatMoney(passportMoment.price) }]}
            testID="travel-passport-acquire"
          />
        );
      })() : null}

      {/* A big booking: the destination on its stage, the cash counting down. */}
      {voyage ? (
        <AcquireSheet
          visible={voyageOpen}
          onDone={() => setVoyageOpen(false)}
          asset={destinationArt(voyage.id) ?? studioNightArt.suitcase.base}
          assetLabel={voyage.name}
          hue={HUE}
          kicker={`${HOME_CODE} → ${voyage.code}`}
          title="Bon voyage"
          accentLine={voyage.name}
          cash={{ before: voyage.before, after: voyage.after }}
          stats={[
            { label: 'Fare', value: formatMoney(voyage.fare) },
            { label: 'Trip', value: `${voyage.weeks} wk${voyage.weeks === 1 ? '' : 's'}` },
          ]}
          testID="travel-acquire"
        />
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Small presentational pieces
// ---------------------------------------------------------------------------

function StorefrontBody({
  name,
  locLabel,
  description,
  weeklyIncome,
  cost,
  invested,
  theme,
  onInvest,
}: {
  name: string;
  locLabel: string;
  description: string;
  weeklyIncome: number;
  cost: number;
  invested: boolean;
  theme: ReturnType<typeof getThemeColors>;
  onInvest: () => void;
}) {
  return (
    <View>
      <Text style={[styles.storeName, { color: theme.text }]}>{name}</Text>
      <View style={styles.tileRow}>
        <MapPin size={scale(10)} color={theme.textMuted} />
        <Text style={[styles.storeLoc, { color: theme.textSecondary }]} numberOfLines={1}>{locLabel}</Text>
      </View>
      <Text style={[styles.storeDesc, { color: theme.textSecondary }]} numberOfLines={2}>{description}</Text>
      <View style={styles.storeMetrics}>
        <Chip label={`+${formatMoney(weeklyIncome)}/wk`} tone="success" icon={<TrendingUp size={scale(11)} color={accent.success} />} />
        <Chip label={`Cost ${formatMoney(cost)}`} icon={<DollarSign size={scale(11)} color={theme.textSecondary} />} />
      </View>
      <Pressable
        onPress={onInvest}
        disabled={invested}
        accessibilityRole="button"
        accessibilityLabel={invested ? 'Already invested' : `Invest ${formatMoney(cost)}`}
        accessibilityState={{ disabled: invested }}
        style={({ pressed }) => [styles.investBtn, { backgroundColor: invested ? theme.surfaceElevated : accent.tint, borderColor: invested ? theme.border : accent.tintBorder }, pressed && { opacity: 0.85 }]}
      >
        {invested ? <CheckCircle size={scale(14)} color={theme.textSecondary} /> : <Store size={scale(14)} color={accent.brandText} />}
        <Text style={[styles.investBtnText, { color: invested ? theme.textSecondary : accent.brandText }]}>{invested ? 'Invested - earning' : 'Invest'}</Text>
      </Pressable>
    </View>
  );
}

function BenefitChip({
  Icon,
  color,
  value,
}: {
  Icon: React.ComponentType<{ size: number; color: string }>;
  color: string;
  value: string;
}) {
  return <Chip label={value} tint={color} icon={<Icon size={scale(11)} color={color} />} />;
}

// The category is the glyph alone. The per-category hues (success / info /
// warning / danger as category colours) are gone (S3 §1.5): an event's real
// outcome is its signed deltas, which carry green up / dangerText down.
function eventIcon(category: TravelEventDef['category']) {
  switch (category) {
    case 'positive':
      return { Icon: Sparkles };
    case 'opportunity':
      return { Icon: TrendingUp };
    case 'expense':
      return { Icon: Coins };
    case 'health':
      return { Icon: Skull };
    default:
      return { Icon: AlertTriangle };
  }
}

function TripReturnModal({
  result,
  onClose,
  theme,
}: {
  result: TripReturnResult | null;
  onClose: () => void;
  theme: ReturnType<typeof getThemeColors>;
}) {
  if (!result) return null;
  const events = result.events || [];
  return (
    <BaseModal
      visible={!!result}
      onClose={onClose}
      title={`Welcome back from ${result.destinationName}`}
      footer={
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Done"
          style={({ pressed }) => [styles.modalBtn, { backgroundColor: accent.fill }, pressed && { opacity: 0.85 }]}
        >
          <Text style={styles.modalBtnText}>Done</Text>
        </Pressable>
      }
    >
      <View style={styles.modalBody}>
          {events.length === 0 ? (
            <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
              A smooth, uneventful trip. Stat benefits applied.
            </Text>
          ) : (
            <View style={{ width: '100%' }}>
              <Text style={[styles.modalSub, { color: theme.textSecondary }]}>
                Some things happened along the way:
              </Text>
              {events.map((e) => {
                const { Icon } = eventIcon(e.category);
                return (
                  <View
                    key={e.id}
                    style={[styles.eventRow, { backgroundColor: theme.surfaceElevated }]}
                  >
                    <View style={[styles.eventIcon, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
                      <Icon size={scale(14)} color={theme.textSecondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.eventHeadline, { color: theme.text }]}>{e.headline}</Text>
                      <Text style={[styles.eventDesc, { color: theme.textSecondary }]}>{e.description}</Text>
                      <View style={styles.eventDeltas}>
                        {e.moneyDelta ? (
                          <Text style={{ color: signedColor(e.moneyDelta, theme.textMuted), fontSize: fs.xs, fontWeight: '600' }}>
                            {e.moneyDelta < 0 ? '−' : '+'}{formatMoney(Math.abs(e.moneyDelta))}
                          </Text>
                        ) : null}
                        {e.happinessDelta ? <Text style={{ color: signedColor(e.happinessDelta, theme.textMuted), fontSize: fs.xs }}>♥ {e.happinessDelta > 0 ? '+' : ''}{e.happinessDelta}</Text> : null}
                        {e.healthDelta ? <Text style={{ color: signedColor(e.healthDelta, theme.textMuted), fontSize: fs.xs }}>HP {e.healthDelta > 0 ? '+' : ''}{e.healthDelta}</Text> : null}
                        {e.energyDelta ? <Text style={{ color: signedColor(e.energyDelta, theme.textMuted), fontSize: fs.xs }}>EN {e.energyDelta > 0 ? '+' : ''}{e.energyDelta}</Text> : null}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          {result.milestonesEarned && result.milestonesEarned.length > 0 ? (
            <View style={{ width: '100%' }}>
              {result.milestonesEarned.map((m) => (
                <View
                  key={m.id}
                  style={[styles.eventRow, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, borderWidth: 1 }]}
                >
                  <View style={[styles.eventIcon, { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1 }]}>
                    <Award size={scale(14)} color={theme.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.eventHeadline, { color: theme.text }]}>Milestone unlocked · {m.label}</Text>
                    <Text style={[styles.eventDesc, { color: theme.textSecondary }]}>{m.description}</Text>
                    <View style={styles.eventDeltas}>
                      {m.happiness ? <Text style={{ color: signedColor(m.happiness, theme.textMuted), fontSize: fs.xs }}>♥ +{m.happiness}</Text> : null}
                      {m.reputation ? <Text style={{ color: signedColor(m.reputation, theme.textMuted), fontSize: fs.xs }}>★ +{m.reputation} rep</Text> : null}
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
      </View>
    </BaseModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginHorizontal: sp.md, marginBottom: sp.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  flex1: { flex: 1 },
  scrollPad: { padding: sp.md, gap: sp.md, paddingBottom: sp['3xl'] },
  emptyPad: { flexGrow: 1, justifyContent: 'center' },

  // Departures board / passport cover
  stageBlock: { gap: sp.xs },
  stageLine: { fontSize: fs.xs, fontVariant: ['tabular-nums'], paddingHorizontal: sp.md },

  // Travel edge
  edgeCard: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },
  edgeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  edgeGlyph: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  edgeTitle: { fontSize: fs.md, fontWeight: '600', letterSpacing: 0.2 },
  edgeChipsRow: { flexDirection: 'row', gap: sp.sm },
  edgeChip: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: sp.xs, paddingHorizontal: sp.sm, paddingVertical: sp.xs, borderRadius: br.lg, borderWidth: 1 },
  edgeChipLabel: { fontSize: fs.xs, flex: 1 },
  edgeChipValue: { fontSize: fs.xs, fontWeight: '600' },
  edgeSources: { gap: sp.xs },
  edgeRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  edgeLine: { fontSize: fs.xs, flex: 1 },

  // Passport (purchase) card
  passportCard: { flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: br.xl, borderWidth: 1 },
  passportTitle: { fontWeight: '600', fontSize: fs.md },
  passportSub: { fontSize: fs.xs, marginTop: 2 },
  passportBadge: { width: scale(32), height: scale(32), borderRadius: scale(16), alignItems: 'center', justifyContent: 'center' },

  // Section headers

  // Vibe grid
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm },
  // The grid cell carries the flex sizing (MotionPressable wraps its
  // Pressable in an Animated.View, so the cell, not the card, is the child).
  tileCell: { flexGrow: 1, flexBasis: '46%', minWidth: scale(150) },
  // No padding on the card: the art bleeds to its top edge and the card's
  // own radius + overflow clip round only the art's top corners.
  tile: { borderRadius: br.xl, borderWidth: 1, overflow: 'hidden' },
  tileArtFrame: { width: '100%', aspectRatio: 4 / 3, backgroundColor: uiPalette.artCanvas, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  tileArt: { width: '100%', height: '100%' },
  tileBody: { padding: sp.sm, gap: 2 },
  tileTitleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: sp.xs },
  destinationArt: { width: scale(72), height: scale(72), borderRadius: br.md },
  tileCodeText: { fontSize: fs.xs, fontWeight: '600', letterSpacing: 0.3 },
  tileName: { fontSize: fs.md, fontWeight: '600', flexShrink: 1 },
  tileRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs },
  tileCountry: { fontSize: fs.xs },
  tileFacts: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm, marginTop: 2 },
  tilePrice: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'], marginTop: sp.xs },
  tileMeta: { fontSize: fs.xs },

  // Detail hero
  heroCard: { borderRadius: br['2xl'], borderWidth: 1 },
  heroInner: { borderRadius: br['2xl'], overflow: 'hidden', padding: sp.lg, gap: sp.sm },
  detailRouteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  routeEnd: { minWidth: scale(64) },
  routeCode: { fontSize: fs['3xl'], fontWeight: typography.weight.bold, letterSpacing: 1 },
  routeCity: { fontSize: fs.xs },
  routeMid: { flex: 1, alignItems: 'center', gap: 2 },
  detailName: { fontSize: fs.xl, fontWeight: typography.weight.bold },
  detailTagRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: sp.xs },
  detailDesc: { fontSize: fs.sm, lineHeight: fs.lg },

  // Generic detail card
  card: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },
  cardHint: { fontSize: fs.xs },
  fareRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fareLabel: { fontSize: fs.sm },
  fareValue: { fontSize: fs.sm, fontWeight: '600', fontVariant: ['tabular-nums'] },
  fareDivider: { height: 1, marginVertical: 2 },
  strike: { textDecorationLine: 'line-through' },
  firstVisitRow: { flexDirection: 'row', alignItems: 'center', gap: sp.xs, paddingHorizontal: sp.sm, paddingVertical: sp.xs, borderRadius: br.lg, borderWidth: 1 },
  firstVisitText: { fontSize: fs.xs, fontWeight: '600', flex: 1 },

  // In-trip activities
  actRow: { flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.sm, borderRadius: br.lg, borderWidth: 1 },
  actGlyph: { width: scale(34), height: scale(34), borderRadius: br.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actBody: { flex: 1, gap: 2 },
  actName: { fontSize: fs.sm, fontWeight: '600' },
  actDesc: { fontSize: fs.xs },
  actChips: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs, marginTop: 2 },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: sp.sm, minHeight: touchTargets.minimum, borderRadius: br.full, borderWidth: 1, minWidth: scale(56), justifyContent: 'center' },
  actBtnText: { fontSize: fs.xs, fontWeight: '600' },

  // Benefits
  benefitRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },

  // Boarding pass (on the stage's pool, like Bank's deck)
  passCard: { marginHorizontal: sp.md, marginVertical: sp.sm },
  passTop: { padding: sp.md, gap: sp.sm },
  passKicker: { fontSize: fs.xs, fontWeight: '600' },
  passRouteRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  passFromCode: { fontSize: fs.lg, fontWeight: '600', letterSpacing: 1 },
  passRouteMid: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: sp.xs, paddingHorizontal: sp.sm, paddingBottom: sp.md },
  // A dotted route line: zero height, all four sides drawn dashed.
  passRouteLine: { flex: 1, height: 0, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: responsiveBorderRadius.xs },
  passToEnd: { alignItems: 'flex-end', maxWidth: '55%' },
  // The perforation: a full-width dashed hairline, four-sided (Hard Rule #7).
  passPerforation: { height: 0, borderWidth: StyleSheet.hairlineWidth, borderStyle: 'dashed', borderRadius: responsiveBorderRadius.xs, marginHorizontal: sp.md },
  passBottom: { padding: sp.md, gap: sp.md },
  passProgressRow: { flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingRight: sp.xs },
  passProgressText: { flex: 1, gap: 2 },
  passStatLabel: { fontSize: fs.xs },
  passRemainValue: { fontSize: fs.lg, fontWeight: '600' },





  storeCard: { borderRadius: br.xl, borderWidth: 1, overflow: 'hidden' },
  storeAwning: { flexDirection: 'row', alignItems: 'center', gap: sp.xs, paddingHorizontal: sp.md, paddingVertical: sp.sm },
  storeAwningText: { fontSize: fs.sm, fontWeight: '600', flex: 1 },
  storeCode: { paddingHorizontal: sp.xs, paddingVertical: 2, borderRadius: br.sm },
  storeCodeText: { fontSize: fs.xs, fontWeight: '600', letterSpacing: 0.3 },
  storeBodyWrap: { padding: sp.md, gap: sp.xs },
  storeName: { fontSize: fs.md, fontWeight: '600' },
  storeLoc: { fontSize: fs.xs },
  storeDesc: { fontSize: fs.xs, marginTop: 2 },
  storeMetrics: { flexDirection: 'row', gap: sp.xs, marginTop: sp.xs, flexWrap: 'wrap' },
  investBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: sp.xs, paddingVertical: sp.sm, borderRadius: br.full, borderWidth: 1, marginTop: sp.sm, minHeight: touchTargets.minimum },
  investBtnText: { fontSize: fs.sm, fontWeight: '600' },

  // Passport stamps
  coverCard: { padding: sp.md, borderRadius: br.xl, borderWidth: 1, gap: sp.sm },

  // Frequent-flyer milestone strip
  milestoneRow: { flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs },
  // Three round stamps a row, each at least a 44 pt target.
  stampsWrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: sp.md, paddingVertical: sp.xs },
  stamp: { width: '33.333%', alignItems: 'center', gap: sp.xs, minHeight: touchTargets.minimum },
  stampInner: {
    width: scale(84),
    height: scale(84),
    borderRadius: scale(42),
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: sp.xs,
  },
  stampCode: { fontSize: fs.lg, fontWeight: '600' },
  stampName: { fontSize: fs.xs, fontWeight: '600', maxWidth: scale(72) },
  stampMeta: { fontSize: fs.xs, fontWeight: '600', fontVariant: ['tabular-nums'] },
  coverRow: { flexDirection: 'row', alignItems: 'center', gap: sp.md },
  coverArt: { width: scale(96) },
  coverText: { flex: 1, gap: sp.xs },
  coverTitle: { fontSize: fs.lg, fontWeight: '600' },

  // Return modal
  modalSub: { fontSize: fs.sm, marginBottom: sp.sm },
  eventRow: { flexDirection: 'row', gap: sp.sm, padding: sp.sm, borderRadius: br.lg, marginBottom: sp.xs },
  eventIcon: { width: scale(30), height: scale(30), borderRadius: scale(15), alignItems: 'center', justifyContent: 'center' },
  eventHeadline: { fontSize: fs.sm, fontWeight: '600' },
  eventDesc: { fontSize: fs.xs, marginTop: 2 },
  eventDeltas: { flexDirection: 'row', gap: sp.sm, marginTop: sp.xs, flexWrap: 'wrap' },
  modalBody: { gap: sp.sm },
  modalBtn: { minHeight: touchTargets.minimum, alignItems: 'center', justifyContent: 'center', borderRadius: br.full },
  modalBtnText: { color: 'white', fontSize: fs.md, fontWeight: '600' },
});
