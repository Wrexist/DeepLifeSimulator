import { getThemeColors, accent, withAlpha, typography } from '@/lib/config/theme';
import { signedCount } from '@/utils/signedAmount';
/**
 * OnionApp - Dark Web screen.
 *
 * Terminal DNA. This app keeps a deliberate SKIN - monospace, phosphor palette,
 * "> "/"$ " prompts, hex-dump wallet block, and every action as a visible
 * bracket-button like [ BUY ] - while its STRUCTURE is the shared vocabulary:
 * AppHeader (whose title is the terminal path, `onion:~/market/listing`), a
 * HeaderChip for heat, and SegmentedControl for the four command tabs.
 *
 * The chrome that measured nothing is gone: three fake traffic-light dots on
 * every panel caption, a blinking-block cursor on every panel, and a
 * 72-character ASCII rule between every panel. Stage 7 wave D (S3 §B4) brings
 * back exactly ONE cursor, on the stage's prompt line, ambient-gated. An ascii bar survives exactly where it MEASURES - heat,
 * buyer rep, stage progress. Rows navigate by being tapped rather than carrying
 * a [ VIEW ] button beside [ BUY ], and the five sub-views rely on the header's
 * back control instead of repeating it in the body.
 *
 * ZERO REMOVAL: every action (buy / start job / run stage / launder / cash out /
 * new identity) and every data readout is preserved - vendor directory,
 * per-stage odds, mixer rate table, raid-risk + heat-decay, laundering ledger.
 * No new game mechanics.
 *
 * Heat decay, marketplace rotation, laundering settlement, and police events
 * all happen in lib/darkweb/weeklyTick.ts (called from GameActionsContext.nextWeek).
 */

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
  StyleProp,
  ViewStyle,
  TextStyle,
  Pressable,
} from 'react-native';
import { ShoppingBag, Target, Wallet, Wrench } from 'lucide-react-native';
import { useGame } from '@/contexts/GameContext';
import { formatLifeWeek } from '@/utils/formatLifeWeek';
import { useItemActions } from '@/contexts/game/ItemActionsContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ErrorBoundary from '@/components/ErrorBoundary';
import { responsiveFontSize, responsiveSpacing, responsiveBorderRadius, scale, touchTargets, getAppScreenBottomPadding } from '@/utils/scaling';

import { getGlassCard, getPlatformShadows } from '@/utils/glassmorphismStyles';
import AppHeader, { HeaderChip } from '@/components/ui/AppHeader';
import SegmentedControl from '@/components/ui/SegmentedControl';
import AppStage from '@/components/stage/AppStage';
import { initialGameState } from '@/contexts/game/initialState';
import {
  DarkWebMixerTier,
  DarkWebSkillId,
  DarkWebMarketListing,
  DarkWebVendor,
  DarkWebActiveJob,
  DarkWebLaunderingTx,
} from '@/contexts/game/types';
import { heatBand, heatBandLabel, policeEventProbability, decayHeat } from '@/lib/darkweb/heat';
import { vendorScamProbability } from '@/lib/darkweb/marketplace';

import EconomyEventBanner from '@/components/shared/EconomyEventBanner';
import StartJobModal from '@/components/darkweb/StartJobModal';
import LaunderModal from '@/components/darkweb/LaunderModal';
import AmountInputModal from '@/components/banking/AmountInputModal';

import {
  buyMarketListing,
  beginDarkWebJob,
  runJobStage,
  submitMixerTransaction,
  cashOutCleanBtc,
  acquireNewIdentity,
  NEW_IDENTITY_COST_BTC,
  countLaunderingFronts,
  newIdentitySettlement,
} from '@/contexts/game/actions/CrimeActions';
import { JOB_TEMPLATES, stageSuccessProbability } from '@/lib/darkweb/jobs';
import { MIXER_TIERS, effectiveMixerParams } from '@/lib/darkweb/laundering';
import { raidShareOfPoliceEvents } from '@/lib/darkweb/weeklyTick';
import { gameAlert } from '@/utils/gameAlert';
import { useAmbientActive } from '@/hooks/useAmbientActive';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useCue } from '@/hooks/useCue';
import { duration, PRESSED_OPACITY } from '@/lib/config/motion';

// ---------------------------------------------------------------------------
// Terminal design language (local - a deliberate single-look dark console
// surface; the Slate Glass canvas/theme still branches on darkMode behind it,
// and every hairline/divider lives inside a dark panel so light mode has no
// white-on-white artifacts).
// ---------------------------------------------------------------------------

const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }) as string;

/**
 * A phosphor terminal (S3 §B4, Stage 7 wave D): ONE hue. Every token - titles,
 * vendors, rep, xp, prompts, values - is the phosphor green or a dimmer shade
 * of it. Red (`RISK`) is reserved for risk (scam risk, heat, raid, a failed
 * run), and amber (`HEAT_AMBER`) for the middle heat bands only, so the one red
 * that matters (`scam_risk=82%`) stands out. No purple anywhere.
 */
export const TERM = {
  bg: '#0A0F0B',          // near-black panel
  bgChrome: '#0B120D',    // top bar / tab strip
  bgDeep: '#060907',      // insets / hex-dump wells
  border: 'rgba(34,197,94,0.22)',
  borderDim: 'rgba(34,197,94,0.12)',
  green: '#22C55E',       // phosphor - every value, title and prompt
  greenDim: 'rgba(34,197,94,0.78)', // secondary values
  muted: 'rgba(34,197,94,0.62)',    // labels (`balance = `)
  faint: 'rgba(34,197,94,0.42)',    // decoration (`// `, hex offsets)
} as const;

/** Red is for risk only. `dangerText`, not `danger`: AA on the dark panel. */
export const RISK = accent.dangerText;
/** Amber is for the warm / hot heat band only. */
export const HEAT_AMBER = accent.amber;
/** Every colour a non-risk token may wear. */
export const PHOSPHOR_TONES: readonly string[] = [TERM.green, TERM.greenDim, TERM.muted, TERM.faint];

type BtnTone = 'phosphor' | 'danger' | 'neutral';

const TONE: Record<BtnTone, { fill: string; border: string; text: string }> = {
  phosphor: { fill: 'rgba(34,197,94,0.13)', border: 'rgba(34,197,94,0.50)', text: TERM.green },
  danger: { fill: withAlpha(accent.danger, 0.13), border: withAlpha(accent.danger, 0.5), text: RISK },
  neutral: { fill: 'transparent', border: TERM.border, text: TERM.greenDim },
};

const CATEGORY_LABEL: Record<string, string> = {
  stolenAccounts: 'accounts',
  cardedItems: 'carded',
  fakeIds: 'fake_id',
  hackingTools: 'tools',
  services: 'services',
  data: 'data',
  gear: 'gear',
};

const TIER_META: Record<string, { color: string; glyph: string }> = {
  common: { color: TERM.greenDim, glyph: '·' },
  pro: { color: TERM.green, glyph: '+' },
  elite: { color: TERM.green, glyph: '*' },
};

const MIX_META: Record<string, string> = {
  cheap: TERM.greenDim,
  standard: TERM.greenDim,
  premium: TERM.greenDim,
};

const LAUNDER_STATUS: Record<string, string> = {
  pending: TERM.greenDim,
  completed: TERM.green,
  failed: RISK,
};

const HISTORY_STATUS: Record<string, string> = {
  completed: TERM.green,
  failed: RISK,
  expired: TERM.muted,
  'in-progress': TERM.greenDim,
};

const STAGE_LABEL: Record<string, string> = {
  recon: 'recon',
  social: 'social',
  exploit: 'exploit',
  exfiltrate: 'exfil',
  fence: 'fence',
};

const SKILL_LABEL: Record<DarkWebSkillId, string> = {
  hacking: 'Hacking',
  social: 'Social Eng',
  opsec: 'OPSEC',
  laundering: 'Laundering',
};

// Heat is a risk indicator, coloured by band: phosphor while cold, amber for
// the middle bands (the one place amber is allowed), red when burning.
export const HEAT_BAND_COLOR: Record<string, string> = {
  cold: TERM.green,
  warm: HEAT_AMBER,
  hot: HEAT_AMBER,
  burning: RISK,
};

/** A mixer percentage with at most one decimal and no trailing ".0" ("2%", "1.5%"). */
export function mixerPct(fraction: number): string {
  return `${Number((fraction * 100).toFixed(1))}%`;
}

/** "1.5% (base 2%)", or just "1w" when the effective value is the base. */
export function rateWithBase(effective: string, base: string): string {
  return effective === base ? effective : `${effective} (base ${base})`;
}

/** Deterministic monospace bar, e.g. asciiBar(0.4) → "████░░░░░░░░". */
function asciiBar(pct: number, width = 12): string {
  const p = Math.max(0, Math.min(1, isFinite(pct) ? pct : 0));
  const filled = Math.round(p * width);
  return '█'.repeat(filled) + '░'.repeat(Math.max(0, width - filled));
}

/** One printed line of a transfer. `ok` lines are phosphor; nothing here is risk. */
export interface TxLine {
  text: string;
}

/**
 * The lines a successful buy prints, typed one at a time (S3 §B4 moment):
 *   $ send --to shadow.eth
 *   > tx 0.0216 ₿ → shadow.eth … ok
 *   > <the action's own message>
 * Pure: it reads the cost, the payee and the message the action returned.
 */
export function buyTxLines(costBtc: number, payee: string, message?: string): TxLine[] {
  const lines: TxLine[] = [
    { text: `$ send --to ${payee}` },
    { text: `> tx ${costBtc.toFixed(4)} ₿ → ${payee} … ok` },
  ];
  if (message) lines.push({ text: `> ${message}` });
  return lines;
}

/**
 * A police event the weekly tick logged as a RAID (the jail branch), as
 * opposed to a sting, an informant or surveillance. `lib/darkweb/weeklyTick`
 * writes every police event as `police-<week>` with the notification's text;
 * only the raid's two messages mention being raided or jail.
 */
export function isRaidEvent(evt: { id: string; text: string } | null | undefined): boolean {
  if (!evt || typeof evt.id !== 'string' || !evt.id.startsWith('police-')) return false;
  return /raided|\bjail\b/i.test(evt.text ?? '');
}


/**
 * Session memory of the raid log, per life (`lineageId:generationNumber`).
 * The first look at a life's log this session seeds it (that is history);
 * after that, any raid id not yet seen is new and is handed out once.
 * Presentation only: nothing here is saved.
 */
const raidLogSeen: { life: string | null; ids: Set<string> } = { life: null, ids: new Set() };

/** True when the log holds a raid this session has not shown yet. Pure apart from the session record. */
export function takeUnseenRaids(events: readonly { id: string; text: string }[], lifeKey: string): boolean {
  if (raidLogSeen.life !== lifeKey) {
    raidLogSeen.life = lifeKey;
    raidLogSeen.ids = new Set(events.map((e) => e.id));
    return false;
  }
  let raid = false;
  for (const e of events) {
    if (raidLogSeen.ids.has(e.id)) continue;
    raidLogSeen.ids.add(e.id);
    if (isRaidEvent(e)) raid = true;
  }
  return raid;
}

/** Tests only: forget the session record. */
export function resetRaidLogSession(): void {
  raidLogSeen.life = null;
  raidLogSeen.ids = new Set();
}

// ---------------------------------------------------------------------------
// Terminal primitives
// ---------------------------------------------------------------------------

/**
 * The one blinking cursor, on the prompt line. Ambient: it blinks only while
 * `useAmbientActive` holds (screen focused, app foreground, Reduce Motion off)
 * and rests fully visible otherwise.
 */
export function BlinkingCursor({ testID }: { testID?: string }) {
  const ambient = useAmbientActive();
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!ambient) {
      opacity.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0, duration: duration.instant, delay: duration.celebrate, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: duration.instant, delay: duration.celebrate, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      opacity.setValue(1);
    };
  }, [ambient, opacity]);
  return (
    <Animated.Text testID={testID} style={[styles.cursor, { opacity }]} accessibilityElementsHidden importantForAccessibility="no">
      ▌
    </Animated.Text>
  );
}

/**
 * A panel's caption. It used to render three fake macOS traffic-light dots and
 * a blinking-block cursor beside the text - chrome that measured nothing and
 * repeated on every panel on the screen. The skin is the monospace and the
 * phosphor palette; the dots were decoration standing in for it. `accentColor`
 * stays: it tints the caption itself, which is how a panel says "this one is
 * the threat monitor / the burn notice".
 */
function TermTitleBar({ title, accentColor }: { title: string; accentColor?: string }) {
  return (
    <Text style={[styles.titleBarText, accentColor ? { color: accentColor } : null]} numberOfLines={1}>
      {title}
    </Text>
  );
}

function PromptRow({
  prompt = '>',
  promptColor = TERM.greenDim,
  color = TERM.green,
  children,
  style,
}: {
  prompt?: string;
  promptColor?: string;
  color?: string;
  children: React.ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text style={[styles.mono, { color }, style]}>
      <Text style={{ color: promptColor }}>{prompt} </Text>
      {children}
    </Text>
  );
}

function BracketButton({
  label,
  onPress,
  tone = 'phosphor',
  disabled = false,
  loud = false,
  full = false,
  accessibilityLabel,
  style,
}: {
  label: string;
  onPress: () => void;
  tone?: BtnTone;
  disabled?: boolean;
  loud?: boolean;
  full?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const t = TONE[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.bracketBtn,
        { backgroundColor: t.fill, borderColor: t.border },
        full && styles.bracketBtnFull,
        loud && !disabled ? getPlatformShadows(5, 0.3, 2, 8) : null,
        disabled && styles.bracketBtnDisabled,
        style, pressed && { opacity: PRESSED_OPACITY }]}
    >
      <Text style={[styles.bracketLabel, { color: disabled ? TERM.muted : t.text }]} numberOfLines={1}>
        [ {label} ]
      </Text>
    </Pressable>
  );
}

function TerminalPanel({
  darkMode,
  children,
  elevation = 6,
  tone = 'green',
  onPress,
  accessibilityLabel,
  style,
}: {
  darkMode: boolean;
  children: React.ReactNode;
  elevation?: number;
  tone?: 'green' | 'danger';
  /** Makes the whole panel the row's navigation target (listing / op rows). */
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const borderColor =
    tone === 'danger' ? withAlpha(accent.danger, 0.3) : TERM.border;
  const box: StyleProp<ViewStyle> = [
    getGlassCard(darkMode, elevation),
    styles.panel,
    { backgroundColor: TERM.bg, borderColor },
    style,
  ];
  const inner = (
    <View style={styles.panelInner}>
      {children}
    </View>
  );
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [box, pressed && { opacity: 0.8 }]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {inner}
      </Pressable>
    );
  }
  return <View style={box}>{inner}</View>;
}

function CmdLine({ cmd, count }: { cmd: string; count?: number }) {
  return (
    <Text style={styles.cmdLine} numberOfLines={1}>
      <Text style={{ color: TERM.greenDim }}>$ </Text>
      <Text style={{ color: TERM.green }}>{cmd}</Text>
      {typeof count === 'number' ? <Text style={{ color: TERM.greenDim }}>{`  [${count}]`}</Text> : null}
    </Text>
  );
}

function TermEmpty({ children }: { children: React.ReactNode }) {
  return (
    <Text style={styles.emptyLine}>
      <Text style={{ color: TERM.faint }}>{'// '}</Text>
      {children}
    </Text>
  );
}

interface OnionAppProps {
  onBack: () => void;
}

type Tab = 'market' | 'gear' | 'jobs' | 'wallet';

type SubView =
  | { kind: 'listing'; id: string }
  | { kind: 'vendors' }
  | { kind: 'vendor'; id: string }
  | { kind: 'job'; id: string }
  | { kind: 'ledger' }
  | null;

const TABS: { id: Tab; label: string; icon: React.ComponentType<{ size?: number; color?: string }> }[] = [
  { id: 'market', label: 'Market', icon: ShoppingBag },
  // The gear store. `buyDarkWebItem` has existed and worked since the Onion tab
  // shipped, with ZERO call sites anywhere in `components/` or `app/` - so the
  // 20-item catalogue in `initialState.darkWebItems` was unreachable, and with
  // it 18 of the 19 illegal street jobs that gate on `darkWebRequirements`.
  // Reported as "Crime tools were removed… making only job available Find Lost
  // Items" (BBQ, 2026-08-11), which is exactly what a store with no door looks
  // like from the player's side. This tab is the door.
  { id: 'gear', label: 'Gear', icon: Wrench },
  { id: 'jobs', label: 'Jobs', icon: Target },
  { id: 'wallet', label: 'Wallet', icon: Wallet },
];

function OnionAppInner({ onBack }: OnionAppProps) {
  const { gameState, setGameState, saveGame } = useGame();
  // Log stamps are absolute `weeksLived`; show them as weeks of this life.
  const lifeWeek = (w: number) => formatLifeWeek(w, gameState.lifeStartWeek).toLowerCase();
  // The gear store's buy path. Already handles the BTC debit, the already-owned
  // guard and the insufficient-funds message - it simply had no caller.
  const { buyDarkWebItem } = useItemActions();
  const insets = useSafeAreaInsets();
  const darkMode = !!gameState.settings?.darkMode;
  const theme = getThemeColors(darkMode);
  const dw = gameState.darkWeb ?? initialGameState.darkWeb!;

  const [activeTab, setActiveTab] = useState<Tab>('market');
  const [view, setView] = useState<SubView>(null);
  const [showStartJob, setShowStartJob] = useState(false);
  const [showLaunder, setShowLaunder] = useState(false);
  const [showCashOut, setShowCashOut] = useState(false);
  // Market tab: while heat is critical the console folds to its balance line so
  // the threat monitor can lead; this reopens the folded lines in place.
  const [consoleExpanded, setConsoleExpanded] = useState(false);

  // --- Moments (S3 §B4): presentation only, read from results and state ----
  const reduceMotion = useReducedMotion();
  const fireCue = useCue();
  // A buy prints its transfer as typed lines, one per `duration.press`
  // (Reduce Motion: all at once). `txShown` is how many are on screen.
  const [txLines, setTxLines] = useState<TxLine[] | null>(null);
  const [txShown, setTxShown] = useState(0);
  const printTx = useCallback(
    (lines: TxLine[]) => {
      setTxLines(lines);
      setTxShown(reduceMotion ? lines.length : 1);
      fireCue('confirm');
    },
    [reduceMotion, fireCue],
  );
  useEffect(() => {
    if (!txLines || txShown >= txLines.length) return undefined;
    if (reduceMotion) {
      setTxShown(txLines.length);
      return undefined;
    }
    const t = setTimeout(() => setTxShown((n) => n + 1), duration.press);
    return () => clearTimeout(t);
  }, [txLines, txShown, reduceMotion]);

  // A gear buy goes through `buyDarkWebItem`, which returns nothing: the
  // transfer prints once the committed state shows the item owned.
  const [pendingGear, setPendingGear] = useState<{ id: string; costBtc: number } | null>(null);
  useEffect(() => {
    if (!pendingGear) return;
    const item = (gameState.darkWebItems ?? []).find((i) => i?.id === pendingGear.id);
    if (item?.owned) {
      setPendingGear(null);
      printTx(buyTxLines(pendingGear.costBtc, 'gear.onion', `installed ${item.name}`));
    }
  }, [gameState.darkWebItems, pendingGear, printTx]);

  // A raid: a two-frame flicker of the whole terminal (1 → 0.6 → 1 over two
  // `duration.press`, none under Reduce Motion) and the `failure` cue. Raids
  // come from the weekly tick, and a week cannot advance with this app open,
  // so the moment plays the next time the terminal OPENS after one (Stage 7D
  // review S2). The ids seen are session memory per life, never the save; the
  // log as it stood when this life was first seen this session is history.
  const flicker = useRef(new Animated.Value(1)).current;
  const recentEvents = dw.recentEvents;
  const lifeKey = `${gameState.lineageId ?? ''}:${gameState.generationNumber ?? 1}`;
  useEffect(() => {
    const fresh = takeUnseenRaids(recentEvents ?? [], lifeKey);
    if (!fresh) return;
    fireCue('failure');
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(flicker, { toValue: 0.6, duration: duration.press, useNativeDriver: true }),
      Animated.timing(flicker, { toValue: 1, duration: duration.press, useNativeDriver: true }),
    ]).start();
  }, [recentEvents, lifeKey, reduceMotion, fireCue, flicker]);

  const btcOwned = useMemo(
    () => (gameState.cryptos ?? []).find((c) => c.id === 'btc')?.owned ?? 0,
    [gameState.cryptos]
  );

  // New-identity cost preview (read-only mirror of acquireNewIdentity's settlement
  // math): base cost + the walked-away unsecured debt, priced in BTC.
  // The same settlement the action charges - one computation, not a copy.
  const idInfo = useMemo(() => {
    const s = newIdentitySettlement({
      loans: gameState.loans,
      cryptos: gameState.cryptos,
      banking: gameState.banking,
    });
    return {
      principal: s.dischargedDebt,
      settle: s.settleBtc,
      dropped: s.droppedLoans.length,
      cards: s.closedCards,
      kept: s.keptLoans.length,
      total: s.totalBtc,
    };
  }, [gameState.cryptos, gameState.loans, gameState.banking]);

  const heatColor = HEAT_BAND_COLOR[heatBand(dw.heat ?? 0)] ?? TERM.green;

  const queueSave = useCallback(() => {
    saveGame().catch(() => {});
  }, [saveGame]);

  // One back control (the header's). A vendor page pops to the directory it was
  // opened from, which is what its own in-body back button used to do before the
  // five duplicates were removed.
  const goBack = () => {
    if (view?.kind === 'vendor') setView({ kind: 'vendors' });
    else if (view) setView(null);
    else onBack();
  };

  const backLabel =
    view?.kind === 'vendor'
      ? 'Back to vendors'
      : view?.kind === 'listing' || view?.kind === 'vendors'
      ? 'Back to market'
      : view?.kind === 'job'
      ? 'Back to jobs'
      : view?.kind === 'ledger'
      ? 'Back to wallet'
      : 'Back';

  const selectTab = (t: Tab) => {
    setView(null);
    setActiveTab(t);
  };

  const pathLabel =
    view?.kind === 'listing'
      ? '~/market/listing'
      : view?.kind === 'vendors'
      ? '~/market/vendors'
      : view?.kind === 'vendor'
      ? '~/market/vendor'
      : view?.kind === 'job'
      ? '~/jobs/op'
      : view?.kind === 'ledger'
      ? '~/wallet/ledger'
      : `~/${activeTab}`;

  // --- Shared action handlers (unchanged behaviour) -----------------------
  const confirmBuy = (listing: DarkWebMarketListing, vendor: DarkWebVendor) => {
    /**
     * Name the scam risk as a NUMBER, at the moment the BTC is committed.
     *
     * The dialog used to show "Vendor rep 15/100" and nothing else. Rep is not a
     * linear scale - `vendorScamProbability` is a sigmoid, so rep 15 means a 95%
     * chance of losing the whole payment and rep 35 means 82%. A bare "15/100"
     * reads as "poor but worth a punt", and because low-rep vendors also price
     * cheapest (`priceMultiplierForReputation`), the game was steering a
     * cash-poor new player straight at its worst odds - then flagging the vendor
     * so their listings vanished for tens of weeks. That compounding is what
     * produced "buyer rep is too slow to gain" and "listings do not shuffle"
     * (BBQ, 2026-08-11).
     *
     * The burn-out itself is deliberate and covered by
     * `__tests__/economy/darkWebVendorRecovery.test.ts`, so it stays. What
     * changes is that the player can now see it coming.
     */
    const scamPct = Math.round(vendorScamProbability(vendor.reputation) * 100);
    const verdict =
      scamPct >= 60 ? 'Very likely a scam.' : scamPct >= 30 ? 'Risky.' : scamPct >= 10 ? 'Fairly safe.' : 'Trusted.';
    gameAlert(
      'Confirm purchase',
      `Buy "${listing.title}" from ${vendor.handle} for ${listing.costBtc.toFixed(4)} ₿?\n\n` +
        `Vendor rep ${vendor.reputation}/100 · scam risk ${scamPct}% - ${verdict}\n` +
        `A scam costs the full ${listing.costBtc.toFixed(4)} ₿ and delivers nothing.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Buy',
          onPress: () => {
            const res = buyMarketListing(gameState, setGameState, listing.id);
            queueSave();
            // A delivered buy prints its transfer in the terminal (the moment).
            // A scam or a refusal keeps its alert - a scam debits the full cost
            // and grants nothing, which read as a silent BTC drain without it.
            if (res.success && res.outcome !== 'scam') {
              printTx(buyTxLines(listing.costBtc, vendor.handle, res.message));
            } else {
              gameAlert(res.outcome === 'scam' ? 'Scammed' : 'Purchase failed', res.message);
            }
          },
        },
      ]
    );
  };

  const runStage = (job: DarkWebActiveJob) => {
    const res = runJobStage(gameState, setGameState, job.id);
    queueSave();
    if (!res.success) {
      gameAlert('Cannot run stage', res.message);
    } else if (res.outcome === 'completed') {
      gameAlert('Job complete', res.message);
    } else if (res.outcome === 'fail') {
      gameAlert('Stage failed', res.message);
    }
  };

  const confirmIdentity = () => {
    gameAlert(
      'Burn this identity?',
      // R3-C5: quote what will actually be spent, including the debt
      // settlement, rather than the base cost the player cannot act on.
      `This is permanent. ${idInfo.total.toFixed(2)} BTC will be spent` +
        (idInfo.settle > 0 ? ` (${NEW_IDENTITY_COST_BTC.toFixed(2)} base + ${idInfo.settle.toFixed(2)} to settle the debt you walk away from)` : '') +
        `. ` +
        `Heat resets, buyer rep resets, unsecured loans and credit cards close` +
        (idInfo.kept > 0 ? ` (your mortgage and auto loans stay)` : '') +
        `, credit score drops to 580, and ${(dw.activeJobs ?? []).length} active job${(dw.activeJobs ?? []).length === 1 ? '' : 's'} will be dropped. ` +
        `Your street criminal record is not affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Burn it',
          style: 'destructive',
          onPress: () => {
            acquireNewIdentity(setGameState);
            queueSave();
          },
        },
      ]
    );
  };

  // --- Reusable terminal rows ---------------------------------------------
  const renderListingRow = (listing: DarkWebMarketListing, vendor: DarkWebVendor) => {
    const affordable = btcOwned >= listing.costBtc;
    const meetsRep = (dw.playerReputation ?? 0) >= listing.minBuyerRep;
    const tm = TIER_META[listing.tier] ?? TIER_META.common;
    const scamPct = vendorScamProbability(vendor.reputation) * 100;
    // Round ONCE. Comparing the raw value against the bands while printing the
    // rounded one puts 29.6% on screen as "30%" inside the green band.
    const scamShown = Math.round(scamPct);
    return (
      <TerminalPanel
        key={listing.id}
        darkMode={darkMode}
        onPress={() => setView({ kind: 'listing', id: listing.id })}
        accessibilityLabel={`${listing.title}, ${listing.costBtc.toFixed(4)} bitcoin, scam risk ${scamShown} percent. Open listing`}
      >
        <View style={styles.rowHead}>
          <Text style={[styles.entryTitle, { color: tm.color }]} numberOfLines={1}>
            <Text style={{ color: TERM.faint }}>[{tm.glyph}] </Text>
            {listing.title}
          </Text>
          <Text style={styles.entryPrice} numberOfLines={1}>
            {listing.costBtc.toFixed(4)} ₿
          </Text>
        </View>
        <PromptRow>
          <Text style={{ color: TERM.greenDim }}>vendor </Text>
          <Text style={{ color: TERM.green }}>{vendor.handle}</Text>
          <Text style={{ color: TERM.muted }}>{'  rep '}</Text>
          <Text style={{ color: TERM.green }}>{vendor.reputation}/100</Text>
        </PromptRow>
        <Text style={styles.monoXs} numberOfLines={1}>
          <Text style={{ color: TERM.muted }}>cat=</Text>
          <Text style={{ color: TERM.greenDim }}>{CATEGORY_LABEL[listing.category] ?? listing.category}</Text>
          <Text style={{ color: TERM.muted }}>{'  heat='}</Text>
          <Text style={{ color: TERM.greenDim }}>+{listing.heatCost}</Text>
          <Text style={{ color: TERM.muted }}>{'  tier='}</Text>
          <Text style={{ color: tm.color }}>{listing.tier}</Text>
          {listing.minBuyerRep > 0 ? (
            <Text style={{ color: meetsRep ? TERM.greenDim : TERM.muted }}>{`  rep≥${listing.minBuyerRep}`}</Text>
          ) : null}
        </Text>
        {/* Scam risk shows on EVERY row, not only above 20%. Hiding it on safe
            listings made its absence ambiguous - a player could not tell a low
            risk from an unmeasured one, so the number never became something to
            shop on. It is the single most important figure on this card. */}
        <Text style={styles.monoXs} numberOfLines={1}>
          <Text
            style={{
              color: scamShown >= 30 ? RISK : TERM.greenDim,
            }}
          >
            {`${scamShown >= 30 ? '! ' : ''}scam_risk=${scamShown}%`}
          </Text>
          {listing.xpReward ? (
            <Text style={{ color: TERM.greenDim }}>{`  xp+${listing.xpReward.amount} ${listing.xpReward.skill}`}</Text>
          ) : null}
        </Text>
        <View style={styles.actionRow}>
          <BracketButton
            label="Buy"
            tone="phosphor"
            disabled={!affordable || !meetsRep}
            onPress={() => confirmBuy(listing, vendor)}
            accessibilityLabel={`Buy ${listing.title}`}
          />
          {!affordable ? <Text style={styles.gate}>insufficient_funds</Text> : null}
          {affordable && !meetsRep ? <Text style={styles.gate}>rep_locked</Text> : null}
        </View>
      </TerminalPanel>
    );
  };

  const renderOpRow = (job: DarkWebActiveJob) => {
    const template = JOB_TEMPLATES.find((t) => t.id === job.templateId);
    if (!template) return null;
    const totalStages = template.stages.length;
    const weeksLeft = Math.max(0, job.expiresWeek - gameState.weeksLived);
    const stage = template.stages[job.currentStage];
    const stageLvl = stage ? dw.skills[stage.skill]?.level ?? 1 : 1;
    const stageP = stage ? Math.round(stageSuccessProbability(stageLvl, stage.difficulty) * 100) : 0;
    return (
      <TerminalPanel
        key={job.id}
        darkMode={darkMode}
        onPress={() => setView({ kind: 'job', id: job.id })}
        accessibilityLabel={`${template.name}, stage ${job.currentStage} of ${totalStages}. Open operation`}
      >
        <View style={styles.rowHead}>
          <Text style={[styles.entryTitle, { color: TERM.green }]} numberOfLines={1}>
            {template.name}
          </Text>
          <Text style={[styles.entryPrice, { color: TERM.green }]} numberOfLines={1}>
            {template.payoutBtc.toFixed(3)} ₿
          </Text>
        </View>
        <View style={styles.stageWrap}>
          {template.stages.map((st, idx) => {
            const done = job.completedStages.some((cs) => cs.stage === idx && cs.outcome === 'success');
            const cur = idx === job.currentStage;
            const c = done ? TERM.green : cur ? TERM.greenDim : TERM.faint;
            const g = done ? '[x]' : cur ? '[>]' : '[ ]';
            return (
              <Text key={idx} style={[styles.stageTok, { color: c }]} numberOfLines={1}>
                {g}
                {STAGE_LABEL[st.kind] ?? st.kind}
              </Text>
            );
          })}
        </View>
        <Text style={styles.mono} numberOfLines={1}>
          <Text style={{ color: TERM.green }}>{asciiBar(job.currentStage / totalStages, 12)}</Text>
          <Text style={{ color: TERM.muted }}>{`  ${job.currentStage}/${totalStages}  ${weeksLeft}w left`}</Text>
        </Text>
        {stage ? (
          <Text style={styles.monoXs} numberOfLines={1}>
            <Text style={{ color: TERM.muted }}>next=</Text>
            <Text style={{ color: TERM.greenDim }}>{STAGE_LABEL[stage.kind] ?? stage.kind}</Text>
            <Text style={{ color: TERM.muted }}>{'  p='}</Text>
            <Text style={{ color: stageP >= 35 ? TERM.green : RISK }}>
              {stageP}%
            </Text>
            <Text style={{ color: TERM.muted }}>{'  en='}</Text>
            <Text style={{ color: TERM.greenDim }}>{stage.energyCost}</Text>
          </Text>
        ) : null}
        <View style={styles.actionRow}>
          {job.currentStage < totalStages ? (
            <BracketButton
              label={`Run stage ${job.currentStage + 1}`}
              tone="phosphor"
              onPress={() => runStage(job)}
              accessibilityLabel={`Run stage ${job.currentStage + 1} of ${template.name}`}
            />
          ) : null}
        </View>
      </TerminalPanel>
    );
  };

  const renderLaunderRow = (tx: DarkWebLaunderingTx) => {
    const weeksLeft = Math.max(0, tx.readyWeek - gameState.weeksLived);
    const feePct = tx.dirtyAmountBtc > 0 ? (1 - tx.netAmountBtc / tx.dirtyAmountBtc) * 100 : 0;
    return (
      <View key={tx.id} style={styles.launderRow}>
        <Text style={styles.mono} numberOfLines={1}>
          <Text style={{ color: MIX_META[tx.tier] ?? TERM.greenDim }}>{tx.tier.padEnd(9)}</Text>
          <Text style={{ color: LAUNDER_STATUS[tx.status] ?? TERM.muted }}>{tx.status}</Text>
        </Text>
        <Text style={styles.monoXs} numberOfLines={1}>
          <Text style={{ color: TERM.muted }}>in </Text>
          <Text style={{ color: TERM.greenDim }}>{tx.dirtyAmountBtc.toFixed(4)}</Text>
          <Text style={{ color: TERM.muted }}>{' → out '}</Text>
          <Text style={{ color: tx.status === 'failed' ? RISK : TERM.green }}>
            {tx.status === 'failed' ? '0.0000' : tx.netAmountBtc.toFixed(4)}
          </Text>
          <Text style={{ color: TERM.muted }}>{`  fee=${feePct.toFixed(1)}%`}</Text>
          {tx.status === 'pending' ? <Text style={{ color: TERM.muted }}>{`  ready ${weeksLeft}w`}</Text> : null}
        </Text>
      </View>
    );
  };

  // --- Tab: MARKET --------------------------------------------------------
  const renderMarket = () => {
    const rep = dw.playerReputation ?? 0;
    const access = rep >= 35 ? 'common+pro+elite' : rep >= 10 ? 'common+pro' : 'common';
    const band = heatBand(dw.heat ?? 0);
    // R3-C8: this printed P(any police event), but the raid - the only branch
    // that jails you - is a sub-roll worth `raidShareOfPoliceEvents` of them.
    // At heat 80+ the label read 40%/wk against a real ~10%, so a player
    // managing heat was working from a number 4x too high. The share depends on
    // the dirty wallet: with nothing to sting, the sting band becomes a raid.
    const raidRisk = policeEventProbability(dw.heat ?? 0) * raidShareOfPoliceEvents(dw.dirtyBtc) * 100;
    const opsecLvl = dw.skills.opsec?.level ?? 1;
    const weeklyDecay = Math.max(0, Math.round((dw.heat ?? 0) - decayHeat(dw.heat ?? 0, opsecLvl)));
    const listings = dw.listings ?? [];
    const events = dw.recentEvents ?? [];
    // Program 5 (primary decision + supporting information): at burning heat
    // the next raid is the decision this tab is about, so the threat monitor
    // leads with the panel's danger tone and the console folds to the one line
    // a purchase needs (balance). Below that band the console leads as before.
    const critical = band === 'burning';
    const consoleFolded = critical && !consoleExpanded;

    // Console header - buyer standing / balance / vendors (EconomyEventBanner
    // is this screen's colour moment, so this panel stays flat).
    const consolePanel = (
      <TerminalPanel darkMode={darkMode} elevation={critical ? 6 : 12}>
        <TermTitleBar title="market@onion" />
        {consoleFolded ? null : (
          <>
            <PromptRow prompt="$" promptColor={TERM.greenDim}>
              whoami
            </PromptRow>
            <PromptRow>
              <Text style={{ color: TERM.muted }}>buyer_rep = </Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>{rep}</Text>
              <Text style={{ color: TERM.muted }}>/100  </Text>
              <Text style={{ color: TERM.greenDim }}>{asciiBar(rep / 100, 10)}</Text>
            </PromptRow>
            <PromptRow>
              <Text style={{ color: TERM.muted }}>access = </Text>
              <Text style={{ color: TERM.greenDim }}>{access}</Text>
            </PromptRow>
          </>
        )}
        <PromptRow>
          <Text style={{ color: TERM.muted }}>balance = </Text>
          <Text style={{ color: TERM.green, fontWeight: '600' }}>{btcOwned.toFixed(4)} ₿</Text>
        </PromptRow>
        <View style={styles.actionRow}>
          <BracketButton
            label="Vendors"
            tone="phosphor"
            onPress={() => setView({ kind: 'vendors' })}
            accessibilityLabel="Browse vendor directory"
          />
          {critical ? (
            <BracketButton
              label={consoleExpanded ? 'Less' : 'More'}
              tone="neutral"
              onPress={() => setConsoleExpanded((v) => !v)}
              accessibilityLabel={
                consoleExpanded ? 'Hide buyer standing and access' : 'Show buyer standing and access'
              }
            />
          ) : null}
        </View>
      </TerminalPanel>
    );

    // Threat monitor (replaces + densifies HeatGauge). The danger tone and the
    // lifted elevation are the panel's own props - the terminal skin is unchanged.
    const threatPanel = (
      <TerminalPanel
        darkMode={darkMode}
        elevation={critical ? 12 : 6}
        tone={critical ? 'danger' : 'green'}
      >
        <TermTitleBar title="threat.monitor" accentColor={heatColor} />
        <View style={styles.threatRow}>
          <Text style={[styles.threatValue, { color: heatColor }]}>{Math.round(dw.heat ?? 0)}</Text>
          <View style={{ flex: 1, gap: scale(4) }}>
            <Text style={styles.mono} numberOfLines={1}>
              <Text style={{ color: TERM.muted }}>band=</Text>
              <Text style={{ color: heatColor, fontWeight: '600' }}>{heatBandLabel(band)}</Text>
            </Text>
            <Text style={styles.mono} numberOfLines={1}>
              <Text style={{ color: heatColor }}>{asciiBar((dw.heat ?? 0) / 100, 16)}</Text>
            </Text>
          </View>
        </View>
        <PromptRow>
          <Text style={{ color: TERM.muted }}>raid_risk = </Text>
          <Text style={{ color: raidRisk >= 18 ? RISK : TERM.greenDim }}>
            {raidRisk.toFixed(0)}%
          </Text>
          <Text style={{ color: TERM.muted }}> / wk</Text>
        </PromptRow>
        <PromptRow>
          <Text style={{ color: TERM.muted }}>decay = </Text>
          {/* VIS2-26: no "-0" when nothing decays this week. */}
          <Text style={{ color: weeklyDecay > 0 ? TERM.green : TERM.muted }}>{signedCount(weeklyDecay, 'out').text}</Text>
          <Text style={{ color: TERM.muted }}>{` / wk (opsec Lv${opsecLvl})`}</Text>
        </PromptRow>
      </TerminalPanel>
    );

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <EconomyEventBanner context="darkweb" />

        {critical ? threatPanel : consolePanel}
        {critical ? consolePanel : threatPanel}

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="ls -la ./listings" count={listings.length} />
          {listings.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>no listings - vendors rotate stock each week</TermEmpty>
            </TerminalPanel>
          ) : (
            listings.map((listing) => {
              const vendor = (dw.vendors ?? []).find((v) => v.id === listing.vendorId);
              if (!vendor) return null;
              return renderListingRow(listing, vendor);
            })
          )}
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="tail -f forum.log" />
          {events.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>log empty</TermEmpty>
            </TerminalPanel>
          ) : (
            <TerminalPanel darkMode={darkMode}>
              {events.slice(0, 6).map((evt, i) => (
                <React.Fragment key={evt.id}>
                  <Text style={styles.logLine} numberOfLines={2}>
                    <Text style={{ color: TERM.greenDim }}>{'> '}</Text>
                    <Text style={{ color: TERM.faint }}>{`${lifeWeek(evt.week)} `}</Text>
                    <Text style={{ color: TERM.green }}>{evt.text}</Text>
                  </Text>
                </React.Fragment>
              ))}
            </TerminalPanel>
          )}
        </View>
      </View>
    );
  };

  // --- Tab: GEAR ----------------------------------------------------------
  /**
   * The crime-tool store.
   *
   * Buys straight from `initialState.darkWebItems` through the long-orphaned
   * `buyDarkWebItem`, which already debits `cryptos.btc` and flips `owned` - so
   * this screen adds a door, not a system. `riskReduction` / `rewardBonus` are
   * both live (summed in `ItemActionsContext` when a street job resolves), and
   * are surfaced per row so the ladder reads as a progression rather than a
   * price list.
   */
  const renderGear = () => {
    const catalogue = gameState.darkWebItems ?? [];
    const owned = catalogue.filter((i) => i?.owned);
    // Cheapest-first among what's still unowned: the affordable next step is the
    // one the player is deciding about, and the catalogue's own order is a
    // content order, not a progression.
    const unowned = catalogue
      .filter((i) => i && !i.owned)
      .sort((a, b) => (a.costBtc ?? 0) - (b.costBtc ?? 0));

    const buy = (item: { id: string; name: string; costBtc: number }) => {
      gameAlert(
        'Confirm purchase',
        `Buy "${item.name}" for ${item.costBtc.toFixed(4)} ₿?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Buy',
            onPress: () => {
              setPendingGear({ id: item.id, costBtc: item.costBtc });
              buyDarkWebItem(item.id);
              queueSave();
            },
          },
        ]
      );
    };

    const renderGearRow = (item: (typeof catalogue)[number]) => {
      const affordable = btcOwned >= (item.costBtc ?? 0);
      return (
        <TerminalPanel key={item.id} darkMode={darkMode}>
          <View style={styles.rowHead}>
            <Text style={[styles.entryTitle, { color: item.owned ? TERM.greenDim : TERM.green }]} numberOfLines={1}>
              <Text style={{ color: TERM.faint }}>[{item.owned ? '✓' : '+'}] </Text>
              {item.name}
            </Text>
            <Text style={styles.entryPrice} numberOfLines={1}>
              {item.owned ? 'owned' : `${(item.costBtc ?? 0).toFixed(4)} ₿`}
            </Text>
          </View>
          <PromptRow>
            <Text style={{ color: TERM.muted }}>{item.description}</Text>
          </PromptRow>
          {item.riskReduction || item.rewardBonus ? (
            <Text style={styles.monoXs} numberOfLines={1}>
              {item.riskReduction ? (
                <Text style={{ color: TERM.green }}>{`risk-${Math.round(item.riskReduction * 100)}%`}</Text>
              ) : null}
              {item.rewardBonus ? (
                <Text style={{ color: TERM.greenDim }}>
                  {`${item.riskReduction ? '  ' : ''}payout+${Math.round(item.rewardBonus * 100)}%`}
                </Text>
              ) : null}
            </Text>
          ) : null}
          {!item.owned ? (
            <View style={styles.actionRow}>
              <BracketButton
                label="Buy"
                tone="phosphor"
                disabled={!affordable}
                onPress={() => buy(item)}
                accessibilityLabel={`Buy ${item.name} for ${(item.costBtc ?? 0).toFixed(4)} bitcoin`}
              />
              {!affordable ? <Text style={styles.gate}>insufficient_funds</Text> : null}
            </View>
          ) : null}
        </TerminalPanel>
      );
    };

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title="gear@onion" />
          <PromptRow prompt="$" promptColor={TERM.greenDim}>
            ls ~/kit
          </PromptRow>
          <PromptRow>
            <Text style={{ color: TERM.muted }}>owned = </Text>
            <Text style={{ color: TERM.green, fontWeight: '600' }}>{owned.length}</Text>
            <Text style={{ color: TERM.muted }}>/{catalogue.length}  </Text>
            <Text style={{ color: TERM.greenDim }}>
              {asciiBar(catalogue.length ? owned.length / catalogue.length : 0, 10)}
            </Text>
          </PromptRow>
          <PromptRow>
            <Text style={{ color: TERM.muted }}>balance = </Text>
            <Text style={{ color: TERM.green, fontWeight: '600' }}>{btcOwned.toFixed(4)} ₿</Text>
          </PromptRow>
          <Text style={styles.monoXs}>
            <Text style={{ color: TERM.faint }}>{'// '}</Text>
            <Text style={{ color: TERM.muted }}>
              tools unlock the illegal jobs on the Work tab that list them as requirements
            </Text>
          </Text>
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="./shop --available" count={unowned.length} />
          {unowned.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>full kit - every tool acquired</TermEmpty>
            </TerminalPanel>
          ) : (
            unowned.map(renderGearRow)
          )}
        </View>

        {owned.length > 0 ? (
          <View style={{ gap: responsiveSpacing.sm }}>
            <CmdLine cmd="./shop --owned" count={owned.length} />
            {owned.map(renderGearRow)}
          </View>
        ) : null}
      </View>
    );
  };

  // --- Tab: JOBS ----------------------------------------------------------
  const renderJobs = () => {
    const activeJobs = dw.activeJobs ?? [];
    const history = dw.jobHistory ?? [];
    const energy = Math.round(gameState.stats?.energy ?? 0);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title="jobs@onion" />
          <PromptRow>
            <Text style={{ color: TERM.muted }}>ops = </Text>
            <Text style={{ color: TERM.green, fontWeight: '600' }}>{activeJobs.length}</Text>
            <Text style={{ color: TERM.muted }}> running · </Text>
            <Text style={{ color: TERM.greenDim }}>{history.length}</Text>
            <Text style={{ color: TERM.muted }}> archived</Text>
          </PromptRow>
          <PromptRow>
            <Text style={{ color: TERM.muted }}>energy = </Text>
            <Text
              style={{
                color: TERM.green,
                fontWeight: '600',
              }}
            >
              {energy}
            </Text>
          </PromptRow>
          <View style={styles.actionRow}>
            <BracketButton
              label="+ START OP"
              tone="phosphor"
              onPress={() => setShowStartJob(true)}
              accessibilityLabel="Start a job"
            />
          </View>
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="./run --active" count={activeJobs.length} />
          {activeJobs.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>no active operations - start one above</TermEmpty>
            </TerminalPanel>
          ) : (
            activeJobs.map((job) => renderOpRow(job))
          )}
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="skills --list" />
          <TerminalPanel darkMode={darkMode}>
            {(Object.keys(dw.skills) as DarkWebSkillId[]).map((id, i) => {
              const s = dw.skills[id];
              const pct = Math.max(0, Math.min(1, s.xp / (s.nextLevelXp || 1)));
              return (
                <React.Fragment key={id}>
                  <Text style={styles.mono} numberOfLines={1}>
                    <Text style={{ color: TERM.greenDim }}>{SKILL_LABEL[id].padEnd(11)}</Text>
                    <Text style={{ color: TERM.green }}>{`Lv${String(s.level).padStart(2)} `}</Text>
                    <Text style={{ color: TERM.green }}>{asciiBar(pct, 10)}</Text>
                  </Text>
                  <Text style={styles.monoXs} numberOfLines={1}>
                    <Text style={{ color: TERM.muted }}>{`${Math.round(s.xp)}/${s.nextLevelXp} xp`}</Text>
                  </Text>
                </React.Fragment>
              );
            })}
          </TerminalPanel>
        </View>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="cat ops.history" count={history.length} />
          {history.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>no archived operations yet</TermEmpty>
            </TerminalPanel>
          ) : (
            <TerminalPanel darkMode={darkMode}>
              {history.slice(0, 5).map((j, i) => {
                const tpl = JOB_TEMPLATES.find((t) => t.id === j.templateId);
                const total = tpl?.stages.length ?? 0;
                const okStages = j.completedStages.filter((cs) => cs.outcome === 'success').length;
                return (
                  <React.Fragment key={j.id}>
                    <Text style={styles.mono} numberOfLines={1}>
                      <Text style={{ color: HISTORY_STATUS[j.status] ?? TERM.muted }}>{'● '}</Text>
                      <Text style={{ color: TERM.green }}>{tpl?.name ?? j.templateId}</Text>
                    </Text>
                    <Text style={styles.monoXs} numberOfLines={1}>
                      <Text style={{ color: HISTORY_STATUS[j.status] ?? TERM.muted }}>{j.status}</Text>
                      <Text style={{ color: TERM.muted }}>{`  ${lifeWeek(j.startedWeek)}  stages ${okStages}/${total}`}</Text>
                      {tpl ? <Text style={{ color: TERM.greenDim }}>{`  ${tpl.payoutBtc.toFixed(3)}₿`}</Text> : null}
                    </Text>
                  </React.Fragment>
                );
              })}
            </TerminalPanel>
          )}
        </View>
      </View>
    );
  };

  // --- Tab: WALLET --------------------------------------------------------
  const renderWallet = () => {
    const laundering = dw.laundering ?? [];
    const pendingCount = laundering.filter((t) => t.status === 'pending').length;
    const launderLvl = dw.skills.laundering?.level ?? 1;
    const fronts = countLaunderingFronts(gameState);
    // R3-C5: gate on the TOTAL, not the base cost. `acquireNewIdentity`
    // charges `newIdentitySettlement(state).totalBtc` (base + all of the
    // discharged loan and card debt, in BTC) and returns `prev` (log-only) when the player cannot cover it -
    // and it returns void, so nothing surfaced the refusal. With the button
    // gated on the base cost alone, a player carrying student debt (typed
    // 'personal', so it counts as discharged principal) tapped "Burn it" and
    // nothing at all happened: no alert, no state change. `idInfo.total` is
    // computed a few hundred lines up and already rendered in the panel.
    const canId = btcOwned >= idInfo.total;

    const hexRow = (offset: string, label: string, value: string, tag: string, valueColor: string) => (
      <Text key={offset} style={styles.hexLine} numberOfLines={1}>
        <Text style={{ color: TERM.faint }}>{offset}  </Text>
        <Text style={{ color: TERM.greenDim }}>{label.padEnd(7)}</Text>
        <Text style={{ color: valueColor, fontWeight: '600' }}>{value.padStart(12)}</Text>
        <Text style={{ color: TERM.muted }}>{'  '}{tag}</Text>
      </Text>
    );

    const queue = laundering
      .slice()
      .sort((a, b) => b.startedWeek - a.startedWeek)
      .slice(0, 10);

    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        {/* Hex-dump wallet block. */}
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title="wallet@onion" />
          <View style={styles.hexBlock}>
            {hexRow('0x00', 'Dirty', `${(dw.dirtyBtc ?? 0).toFixed(4)} ₿`, 'unlaundered', TERM.green)}
            {hexRow('0x01', 'Clean', `${(dw.cleanBtc ?? 0).toFixed(4)} ₿`, 'spendable', TERM.green)}
            {hexRow('0x02', 'Wallet', `${btcOwned.toFixed(4)} ₿`, 'holdings', TERM.green)}
            {hexRow('0x03', 'Mixing', String(pendingCount), 'in_transit', TERM.greenDim)}
          </View>
          <View style={styles.actionRow}>
            <BracketButton
              label="Launder"
              tone="phosphor"
              disabled={(dw.dirtyBtc ?? 0) <= 0}
              onPress={() => setShowLaunder(true)}
              accessibilityLabel="Launder dirty BTC"
            />
            <BracketButton
              label="Cash out"
              tone="phosphor"
              disabled={(dw.cleanBtc ?? 0) <= 0}
              onPress={() => setShowCashOut(true)}
              accessibilityLabel="Cash out clean BTC"
            />
            <BracketButton
              label="Ledger"
              tone="neutral"
              onPress={() => setView({ kind: 'ledger' })}
              accessibilityLabel="View laundering ledger"
            />
          </View>
        </TerminalPanel>

        {/* Mixer rate table (surfaces MIXER_TIERS + effective params + fronts). */}
        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="mixer --rates" />
          <TerminalPanel darkMode={darkMode}>
            {(Object.keys(MIXER_TIERS) as DarkWebMixerTier[]).map((t, i) => {
              const base = MIXER_TIERS[t];
              const eff = effectiveMixerParams(t, launderLvl, fronts);
              return (
                <React.Fragment key={t}>
                  <Text style={styles.monoXs}>
                    <Text style={{ color: MIX_META[t] ?? TERM.greenDim }}>{t.padEnd(9)}</Text>
                    {/* CEM-7: the effective figure, with the base in brackets only
                        when it differs. "2%→1.5%" rendered as "2%-1.5%" (a range
                        with its ends swapped) and "1w→1w" as a typo. */}
                    <Text style={{ color: TERM.muted }}>fee </Text>
                    <Text style={{ color: TERM.green }}>{rateWithBase(mixerPct(eff.feePct), mixerPct(base.feePct))}</Text>
                    <Text style={{ color: TERM.muted }}>{'  delay '}</Text>
                    <Text style={{ color: TERM.green }}>{rateWithBase(`${eff.delayWeeks}w`, `${base.delayWeeks}w`)}</Text>
                    <Text style={{ color: TERM.muted }}>{'  fail '}</Text>
                    <Text style={{ color: base.failProbability > 0.1 ? RISK : TERM.greenDim }}>
                      {(base.failProbability * 100).toFixed(1)}%
                    </Text>
                  </Text>
                </React.Fragment>
              );
            })}
            <PromptRow>
              <Text style={{ color: TERM.greenDim }}>launder</Text>
              <Text style={{ color: TERM.green }}> Lv{launderLvl}</Text>
              <Text style={{ color: TERM.muted }}>{'  fronts='}</Text>
              <Text style={{ color: fronts > 0 ? TERM.green : TERM.muted }}>{fronts}</Text>
              <Text style={{ color: TERM.muted }}>/4</Text>
            </PromptRow>
          </TerminalPanel>
        </View>

        {/* New identity - the one loud CTA of this view. */}
        <TerminalPanel darkMode={darkMode} tone="danger">
          <TermTitleBar title="identity.burn" />
          <Text style={styles.mono}>
            <Text style={{ color: RISK }}>! </Text>
            <Text style={{ color: TERM.green }}>Burn this persona. The trade-off is permanent.</Text>
          </Text>
          <View style={styles.hexBlock}>
            <Text style={styles.hexLine} numberOfLines={1}>
              <Text style={{ color: TERM.muted }}>{'cost_base   '}</Text>
              <Text style={{ color: TERM.green }}>{NEW_IDENTITY_COST_BTC.toFixed(2)} ₿</Text>
            </Text>
            {idInfo.principal > 0 ? (
              <Text style={styles.hexLine} numberOfLines={1}>
                <Text style={{ color: TERM.muted }}>{'debt_settle '}</Text>
                <Text style={{ color: TERM.greenDim }}>{`≈ ${idInfo.settle.toFixed(4)} ₿ (${idInfo.dropped} loans, ${idInfo.cards} cards)`}</Text>
              </Text>
            ) : null}
            <Text style={styles.hexLine} numberOfLines={1}>
              <Text style={{ color: TERM.muted }}>{'total_est   '}</Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>
                {idInfo.total.toFixed(4)} ₿
              </Text>
            </Text>
            <Text style={styles.hexLine} numberOfLines={1}>
              <Text style={{ color: TERM.muted }}>{'resets      '}</Text>
              <Text style={{ color: TERM.greenDim }}>heat→0 rep→0 credit→580</Text>
            </Text>
            <Text style={styles.hexLine} numberOfLines={1}>
              <Text style={{ color: TERM.muted }}>{'jobs_drop   '}</Text>
              <Text style={{ color: TERM.greenDim }}>{(dw.activeJobs ?? []).length}</Text>
            </Text>
          </View>
          <BracketButton
            label={canId ? 'Acquire new identity' : `Need ${idInfo.total.toFixed(2)} BTC`}
            tone="danger"
            loud
            full
            disabled={!canId}
            onPress={confirmIdentity}
            accessibilityLabel="Acquire new identity"
          />
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="jobs mixer" count={laundering.length} />
          {queue.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>mixer idle - submit dirty BTC to convert it to clean BTC</TermEmpty>
            </TerminalPanel>
          ) : (
            <TerminalPanel darkMode={darkMode}>
              {queue.map((tx, i) => (
                <React.Fragment key={tx.id}>
                  {renderLaunderRow(tx)}
                </React.Fragment>
              ))}
            </TerminalPanel>
          )}
        </View>
      </View>
    );
  };

  // --- Sub-view: listing detail ------------------------------------------
  const renderListingDetail = (id: string) => {
    const listing = (dw.listings ?? []).find((l) => l.id === id);
    const vendor = listing ? (dw.vendors ?? []).find((v) => v.id === listing.vendorId) : undefined;
    if (!listing || !vendor) {
      return (
        <TerminalPanel darkMode={darkMode}>
          <TermEmpty>listing expired or unavailable</TermEmpty>
        </TerminalPanel>
      );
    }
    const affordable = btcOwned >= listing.costBtc;
    const meetsRep = (dw.playerReputation ?? 0) >= listing.minBuyerRep;
    const tm = TIER_META[listing.tier] ?? TIER_META.common;
    const scamPct = vendorScamProbability(vendor.reputation) * 100;
    const expiresIn = Math.max(0, listing.postedWeek + listing.lifetimeWeeks - gameState.weeksLived);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title={`listing://${listing.id}`} accentColor={tm.color} />
          <Text style={[styles.detailTitle, { color: tm.color }]}>
            <Text style={{ color: TERM.faint }}>[{tm.glyph}] </Text>
            {listing.title}
          </Text>
          <Text style={styles.mono}>
            <Text style={{ color: TERM.green }}>{listing.description}</Text>
          </Text>
          <View style={styles.hexBlock}>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'price   '}</Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>{listing.costBtc.toFixed(4)} ₿</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'tier    '}</Text>
              <Text style={{ color: tm.color }}>{listing.tier}</Text>
              <Text style={{ color: TERM.muted }}>{'   cat '}</Text>
              <Text style={{ color: TERM.greenDim }}>{CATEGORY_LABEL[listing.category] ?? listing.category}</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'heat    '}</Text>
              <Text style={{ color: TERM.greenDim }}>+{listing.heatCost}</Text>
              <Text style={{ color: TERM.muted }}>{'   rep_gate '}</Text>
              <Text style={{ color: meetsRep ? TERM.green : TERM.muted }}>{listing.minBuyerRep}</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'expires '}</Text>
              <Text style={{ color: TERM.green }}>{expiresIn}w</Text>
              {listing.xpReward ? (
                <Text style={{ color: TERM.greenDim }}>{`   xp+${listing.xpReward.amount} ${listing.xpReward.skill}`}</Text>
              ) : null}
            </Text>
          </View>
          <PromptRow>
            <Text style={{ color: TERM.greenDim }}>vendor </Text>
            <Text style={{ color: TERM.green }}>{vendor.handle}</Text>
            {vendor.flaggedScam ? <Text style={{ color: RISK }}>{'  [Scam]'}</Text> : null}
          </PromptRow>
          <Text style={styles.monoXs} numberOfLines={1}>
            <Text style={{ color: TERM.muted }}>rep </Text>
            <Text style={{ color: TERM.green }}>{vendor.reputation}/100 </Text>
            <Text style={{ color: TERM.green }}>{asciiBar(vendor.reputation / 100, 10)}</Text>
          </Text>
          <Text style={styles.monoXs} numberOfLines={1}>
            <Text style={{ color: TERM.muted }}>reviews=</Text>
            <Text style={{ color: TERM.greenDim }}>{vendor.reviewCount}</Text>
            <Text style={{ color: TERM.muted }}>{'  scam_risk='}</Text>
            <Text style={{ color: scamPct > 20 ? RISK : TERM.greenDim }}>{Math.round(scamPct)}%</Text>
          </Text>
          <BracketButton
            label={affordable && meetsRep ? 'Buy' : !affordable ? 'Insufficient funds' : 'Rep locked'}
            tone="phosphor"
            loud
            full
            disabled={!affordable || !meetsRep}
            onPress={() => confirmBuy(listing, vendor)}
            accessibilityLabel={`Buy ${listing.title}`}
          />
          <BracketButton
            label="Vendor profile"
            tone="neutral"
            full
            onPress={() => setView({ kind: 'vendor', id: vendor.id })}
            accessibilityLabel={`View vendor ${vendor.handle}`}
          />
        </TerminalPanel>
      </View>
    );
  };

  // --- Sub-view: vendor directory ----------------------------------------
  const renderVendors = () => {
    const vendors = (dw.vendors ?? []).slice().sort((a, b) => b.reputation - a.reputation);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="cat vendors.db" count={vendors.length} />
          {vendors.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>no vendors online</TermEmpty>
            </TerminalPanel>
          ) : (
            vendors.map((vendor) => {
              const listingCount = (dw.listings ?? []).filter((l) => l.vendorId === vendor.id).length;
              const scamPct = vendorScamProbability(vendor.reputation) * 100;
              return (
                <TerminalPanel key={vendor.id} darkMode={darkMode}>
                  <View style={styles.rowHead}>
                    <Text style={[styles.entryTitle, { color: TERM.green }]} numberOfLines={1}>
                      {vendor.handle}
                    </Text>
                    {vendor.flaggedScam ? (
                      <Text style={[styles.scamTag, { color: RISK }]}>[Scam]</Text>
                    ) : null}
                  </View>
                  <Text style={styles.mono} numberOfLines={1}>
                    <Text style={{ color: TERM.muted }}>rep </Text>
                    <Text style={{ color: TERM.green }}>{`${vendor.reputation}/100 `}</Text>
                    <Text style={{ color: TERM.green }}>{asciiBar(vendor.reputation / 100, 10)}</Text>
                  </Text>
                  <Text style={styles.monoXs} numberOfLines={1}>
                    <Text style={{ color: TERM.muted }}>reviews=</Text>
                    <Text style={{ color: TERM.greenDim }}>{vendor.reviewCount}</Text>
                    <Text style={{ color: TERM.muted }}>{'  scam='}</Text>
                    <Text style={{ color: scamPct > 20 ? RISK : TERM.greenDim }}>{Math.round(scamPct)}%</Text>
                    <Text style={{ color: TERM.muted }}>{'  listings='}</Text>
                    <Text style={{ color: TERM.green }}>{listingCount}</Text>
                  </Text>
                  <View style={styles.actionRow}>
                    <BracketButton
                      label="View"
                      tone="neutral"
                      onPress={() => setView({ kind: 'vendor', id: vendor.id })}
                      accessibilityLabel={`View vendor ${vendor.handle}`}
                    />
                  </View>
                </TerminalPanel>
              );
            })
          )}
        </View>
      </View>
    );
  };

  // --- Sub-view: vendor detail -------------------------------------------
  const renderVendorDetail = (id: string) => {
    const vendor = (dw.vendors ?? []).find((v) => v.id === id);
    if (!vendor) {
      return (
        <TerminalPanel darkMode={darkMode}>
          <TermEmpty>vendor not found</TermEmpty>
        </TerminalPanel>
      );
    }
    const scamPct = vendorScamProbability(vendor.reputation) * 100;
    const vendorListings = (dw.listings ?? []).filter((l) => l.vendorId === vendor.id);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title={`vendor://${vendor.handle}`} />
          <Text style={[styles.detailTitle, { color: TERM.green }]}>
            {vendor.handle}
            {vendor.flaggedScam ? <Text style={{ color: RISK }}>{'  [Scam]'}</Text> : null}
          </Text>
          <Text style={styles.mono} numberOfLines={1}>
            <Text style={{ color: TERM.muted }}>rep </Text>
            <Text style={{ color: TERM.green }}>{`${vendor.reputation}/100 `}</Text>
            <Text style={{ color: TERM.green }}>{asciiBar(vendor.reputation / 100, 14)}</Text>
          </Text>
          <PromptRow>
            <Text style={{ color: TERM.muted }}>reviews = </Text>
            <Text style={{ color: TERM.greenDim }}>{vendor.reviewCount}</Text>
            <Text style={{ color: TERM.muted }}>{'   scam_risk = '}</Text>
            <Text style={{ color: scamPct > 20 ? RISK : TERM.greenDim }}>{Math.round(scamPct)}%</Text>
          </PromptRow>
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd={`ls ./${vendor.handle}`} count={vendorListings.length} />
          {vendorListings.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>no active listings from this vendor</TermEmpty>
            </TerminalPanel>
          ) : (
            vendorListings.map((listing) => renderListingRow(listing, vendor))
          )}
        </View>
      </View>
    );
  };

  // --- Sub-view: job detail ----------------------------------------------
  const renderJobDetail = (id: string) => {
    const job = (dw.activeJobs ?? []).find((j) => j.id === id);
    const template = job ? JOB_TEMPLATES.find((t) => t.id === job.templateId) : undefined;
    if (!job || !template) {
      return (
        <TerminalPanel darkMode={darkMode}>
          <TermEmpty>operation no longer active</TermEmpty>
        </TerminalPanel>
      );
    }
    const totalStages = template.stages.length;
    const weeksLeft = Math.max(0, job.expiresWeek - gameState.weeksLived);
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title={`op://${template.id}`} />
          <Text style={[styles.detailTitle, { color: TERM.green }]}>{template.name}</Text>
          <Text style={styles.mono}>
            <Text style={{ color: TERM.green }}>{template.description}</Text>
          </Text>
          <View style={styles.hexBlock}>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'payout   '}</Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>{template.payoutBtc.toFixed(3)} ₿</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'progress '}</Text>
              <Text style={{ color: TERM.green }}>{job.currentStage}/{totalStages}</Text>
              <Text style={{ color: TERM.muted }}>{'   expires '}</Text>
              <Text style={{ color: TERM.green }}>{weeksLeft}w</Text>
            </Text>
          </View>
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="stages --plan" count={totalStages} />
          <TerminalPanel darkMode={darkMode}>
            {template.stages.map((st, idx) => {
              const done = job.completedStages.some((cs) => cs.stage === idx && cs.outcome === 'success');
              const cur = idx === job.currentStage;
              const lvl = dw.skills[st.skill]?.level ?? 1;
              const p = Math.round(stageSuccessProbability(lvl, st.difficulty) * 100);
              const glyph = done ? '[x]' : cur ? '[>]' : '[ ]';
              const glyphColor = done ? TERM.green : cur ? TERM.greenDim : TERM.faint;
              return (
                <React.Fragment key={idx}>
                  <Text style={styles.mono} numberOfLines={1}>
                    <Text style={{ color: glyphColor }}>{glyph} </Text>
                    <Text style={{ color: done ? TERM.greenDim : TERM.green }}>{`#${idx + 1} ${STAGE_LABEL[st.kind] ?? st.kind}`}</Text>
                  </Text>
                  <Text style={styles.monoXs} numberOfLines={1}>
                    <Text style={{ color: TERM.muted }}>skill=</Text>
                    <Text style={{ color: TERM.greenDim }}>{`${st.skill} Lv${lvl}`}</Text>
                    <Text style={{ color: TERM.muted }}>{'  diff='}</Text>
                    <Text style={{ color: TERM.green }}>{st.difficulty}</Text>
                    <Text style={{ color: TERM.muted }}>{'  p='}</Text>
                    <Text style={{ color: p >= 35 ? TERM.green : RISK }}>{p}%</Text>
                    <Text style={{ color: TERM.muted }}>{'  en='}</Text>
                    <Text style={{ color: TERM.greenDim }}>{st.energyCost}</Text>
                    <Text style={{ color: TERM.muted }}>{'  heat+'}</Text>
                    <Text style={{ color: TERM.greenDim }}>{st.heatOnFail}</Text>
                  </Text>
                </React.Fragment>
              );
            })}
          </TerminalPanel>
        </View>

        {job.completedStages.length > 0 ? (
          <View style={{ gap: responsiveSpacing.sm }}>
            <CmdLine cmd="tail attempts.log" count={job.completedStages.length} />
            <TerminalPanel darkMode={darkMode}>
              {job.completedStages.map((cs, i) => (
                <React.Fragment key={`${cs.stage}-${cs.week}-${i}`}>
                  <Text style={styles.monoXs} numberOfLines={1}>
                    <Text style={{ color: TERM.greenDim }}>{'> '}</Text>
                    <Text style={{ color: TERM.faint }}>{`${lifeWeek(cs.week)} `}</Text>
                    <Text style={{ color: TERM.greenDim }}>{`stage#${cs.stage + 1} `}</Text>
                    <Text style={{ color: cs.outcome === 'success' ? TERM.green : RISK }}>{cs.outcome}</Text>
                  </Text>
                </React.Fragment>
              ))}
            </TerminalPanel>
          </View>
        ) : null}

        {job.currentStage < totalStages ? (
          <BracketButton
            label={`Run stage ${job.currentStage + 1}`}
            tone="phosphor"
            loud
            full
            onPress={() => runStage(job)}
            accessibilityLabel={`Run stage ${job.currentStage + 1} of ${template.name}`}
          />
        ) : null}
      </View>
    );
  };

  // --- Sub-view: laundering ledger ---------------------------------------
  const renderLedger = () => {
    const all = (dw.laundering ?? []).slice().sort((a, b) => b.startedWeek - a.startedWeek);
    const totalIn = all.reduce((s, t) => s + t.dirtyAmountBtc, 0);
    const totalOut = all.reduce((s, t) => s + (t.status === 'failed' ? 0 : t.netAmountBtc), 0);
    const failed = all.filter((t) => t.status === 'failed').length;
    return (
      <View style={{ gap: responsiveSpacing.lg }}>
        <TerminalPanel darkMode={darkMode} elevation={12}>
          <TermTitleBar title="ledger.full" />
          <View style={styles.hexBlock}>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'total_in  '}</Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>{totalIn.toFixed(4)} ₿</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'total_out '}</Text>
              <Text style={{ color: TERM.green, fontWeight: '600' }}>{totalOut.toFixed(4)} ₿</Text>
            </Text>
            <Text style={styles.hexLine}>
              <Text style={{ color: TERM.muted }}>{'runs      '}</Text>
              <Text style={{ color: TERM.green }}>{all.length}</Text>
              <Text style={{ color: TERM.muted }}>{'   failed '}</Text>
              <Text style={{ color: failed > 0 ? RISK : TERM.greenDim }}>{failed}</Text>
            </Text>
          </View>
        </TerminalPanel>

        <View style={{ gap: responsiveSpacing.sm }}>
          <CmdLine cmd="cat mixer.ledger" count={all.length} />
          {all.length === 0 ? (
            <TerminalPanel darkMode={darkMode}>
              <TermEmpty>ledger empty</TermEmpty>
            </TerminalPanel>
          ) : (
            <TerminalPanel darkMode={darkMode}>
              {all.map((tx, i) => (
                <React.Fragment key={tx.id}>
                  {renderLaunderRow(tx)}
                </React.Fragment>
              ))}
            </TerminalPanel>
          )}
        </View>
      </View>
    );
  };

  const renderBody = () => {
    if (view?.kind === 'listing') return renderListingDetail(view.id);
    if (view?.kind === 'vendors') return renderVendors();
    if (view?.kind === 'vendor') return renderVendorDetail(view.id);
    if (view?.kind === 'job') return renderJobDetail(view.id);
    if (view?.kind === 'ledger') return renderLedger();
    if (activeTab === 'market') return renderMarket();
    if (activeTab === 'gear') return renderGear();
    if (activeTab === 'jobs') return renderJobs();
    return renderWallet();
  };

  return (
    <Animated.View testID="onion-root" style={[styles.root, { backgroundColor: theme.background, paddingTop: 0, opacity: flicker }]}>
      {/* The terminal path IS the title: `onion:~/market/listing` says both which
          app this is and where in it you are. Heat keeps its BAND colour - it is
          a risk readout, not the app's identity tint. */}
      <AppHeader
        title={`onion:${pathLabel}`}
        onBack={goBack}
        backLabel={backLabel}
        right={<HeaderChip label="Heat" value={String(Math.round(dw.heat ?? 0))} tint={heatColor} />}
        style={styles.topBar}
      />

      {/* Command tabs - hidden inside detail sub-views (full-page). */}
      {view === null && (
        <SegmentedControl
          segments={TABS.map((t) => ({ key: t.id, label: t.label.toLowerCase(), icon: t.icon }))}
          value={activeTab}
          onChange={selectTab}
          activeColor={TERM.green}
          style={styles.tabs}
        />
      )}

      <ScrollView
        style={{ flex: 1 }}
        // Clear the tab strip / floating chrome - a short padding left the bottom
        // buttons (Run Stage, cash-out) untappable underneath it.
        contentContainerStyle={{ padding: responsiveSpacing.md, paddingBottom: getAppScreenBottomPadding(insets.bottom) }}
      >
        {/* The app stage (S3 §1.2), on the four command tabs only: the wallet
            as the one number, in phosphor, on the green pool (the terminal's
            one hue). A terminal has no hero object (S3 B4), so it is
            number-only; under it the prompt line carries the one cursor. */}
        {view === null ? (
          <View style={styles.stageWell} testID="onion-stage-well">
          <AppStage
            testID="onion-stage"
            hue={TERM.green}
            number={{ value: btcOwned, label: 'Balance', format: (n) => `${n.toFixed(4)} ₿`, tint: TERM.green }}
            style={styles.stage}
          >
            <View style={styles.promptLine}>
              <Text style={styles.stageLine} numberOfLines={1}>
                <Text style={{ color: TERM.muted }}>{'$ '}</Text>
                {`dirty ${(dw.dirtyBtc ?? 0).toFixed(4)} ₿ · clean ${(dw.cleanBtc ?? 0).toFixed(4)} ₿ · rep ${dw.playerReputation ?? 0}/100`}
              </Text>
              <BlinkingCursor testID="onion-cursor" />
            </View>
          </AppStage>
          </View>
        ) : null}
        {txLines ? (
          <TerminalPanel darkMode={darkMode} style={styles.txPanel}>
            <TermTitleBar title="tx.log" />
            {txLines.slice(0, txShown).map((line, i) => (
              <Text key={`${i}-${line.text}`} testID="onion-tx-line" style={styles.logLine} numberOfLines={2}>
                {line.text}
              </Text>
            ))}
          </TerminalPanel>
        ) : null}
        {renderBody()}
      </ScrollView>

      <StartJobModal
        visible={showStartJob}
        darkWeb={dw}
        weeksLived={gameState.weeksLived ?? 0}
        darkMode={darkMode}
        onClose={() => setShowStartJob(false)}
        onStart={(templateId) => {
          beginDarkWebJob(setGameState, templateId);
          queueSave();
          setShowStartJob(false);
        }}
      />

      <LaunderModal
        visible={showLaunder}
        dirtyBtc={dw.dirtyBtc ?? 0}
        launderingSkillLevel={dw.skills.laundering?.level ?? 1}
        frontCount={countLaunderingFronts(gameState)}
        darkMode={darkMode}
        onClose={() => setShowLaunder(false)}
        onSubmit={(tier: DarkWebMixerTier, amountBtc) => {
          submitMixerTransaction(setGameState, tier, amountBtc);
          queueSave();
          setShowLaunder(false);
        }}
      />

      {/* `?? 0` guards: a partial darkWeb save can lack cleanBtc/dirtyBtc, and
          this modal is always mounted - an unguarded .toFixed threw in render. */}
      <AmountInputModal
        visible={showCashOut}
        title="Cash out clean BTC"
        subtitle={`Clean wallet: ${(dw.cleanBtc ?? 0).toFixed(4)} ₿. Moves into your regular BTC holdings.`}
        confirmLabel="Cash Out"
        maxAmount={dw.cleanBtc ?? 0}
        currency="btc"
        presets={[0.1, 0.5, 1]}
        darkMode={darkMode}
        onClose={() => setShowCashOut(false)}
        onConfirm={(amt) => {
          cashOutCleanBtc(setGameState, amt);
          queueSave();
          setShowCashOut(false);
        }}
      />
    </Animated.View>
  );
}

export default function OnionApp(props: OnionAppProps) {
  return (
    <ErrorBoundary>
      <OnionAppInner {...props} />
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // Terminal window title bar - dark chrome in both modes (a deliberate single-look
  // console surface). The canvas behind still branches on darkMode.
  topBar: {
    backgroundColor: TERM.bgChrome,
    borderBottomWidth: 1,
    borderBottomColor: TERM.border,
  },
  tabs: { marginHorizontal: responsiveSpacing.md, marginVertical: responsiveSpacing.sm },

  // Panels
  panel: {
    borderRadius: responsiveBorderRadius.lg,
    borderWidth: 1,
  },
  panelInner: {
    borderRadius: responsiveBorderRadius.lg,
    overflow: 'hidden',
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.sm,
  },

  // The app stage: full-bleed (undoes the scroll's inset), one mono line.
  // The terminal's own near-black, in both themes: phosphor green on the light
  // canvas measured about 2.2:1 (Stage 7D review S3).
  // The well spans the full width (the stage sizes its own box narrower).
  stageWell: { marginHorizontal: -responsiveSpacing.md, marginTop: -responsiveSpacing.md, marginBottom: responsiveSpacing.sm, backgroundColor: TERM.bg },
  stage: {},
  promptLine: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: responsiveSpacing.md, paddingBottom: responsiveSpacing.sm },
  stageLine: { flexShrink: 1, fontFamily: MONO, fontSize: responsiveFontSize.xs, color: TERM.greenDim },
  cursor: { fontFamily: MONO, fontSize: responsiveFontSize.xs, color: TERM.green, marginLeft: scale(2) },
  txPanel: { marginBottom: responsiveSpacing.lg },

  titleBarText: { fontFamily: MONO, fontSize: responsiveFontSize.xs, color: TERM.greenDim, letterSpacing: 0.3, marginLeft: scale(4) },


  // Mono text
  mono: { fontFamily: MONO, fontSize: responsiveFontSize.sm, lineHeight: scale(18), color: TERM.green },
  monoXs: { fontFamily: MONO, fontSize: responsiveFontSize.xs, lineHeight: scale(15), color: TERM.muted },
  cmdLine: { fontFamily: MONO, fontSize: responsiveFontSize.sm, fontWeight: '600', paddingHorizontal: scale(2), color: TERM.green },
  emptyLine: { fontFamily: MONO, fontSize: responsiveFontSize.xs, color: TERM.muted },
  logLine: { fontFamily: MONO, fontSize: responsiveFontSize.xs, lineHeight: scale(16), color: TERM.green },

  // Entry rows
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: responsiveSpacing.sm },
  entryTitle: { flex: 1, fontFamily: MONO, fontSize: responsiveFontSize.md, fontWeight: '600', color: TERM.green },
  entryPrice: { fontFamily: MONO, fontSize: responsiveFontSize.md, fontWeight: '600', color: TERM.green, fontVariant: ['tabular-nums'] },
  detailTitle: { fontFamily: MONO, fontSize: responsiveFontSize.lg, fontWeight: typography.weight.bold, color: TERM.green },
  scamTag: { fontFamily: MONO, fontSize: responsiveFontSize.xs, fontWeight: '600' },

  // Actions
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    flexWrap: 'wrap',
    marginTop: scale(2),
  },
  bracketBtn: {
    minHeight: touchTargets.minimum,
    paddingHorizontal: responsiveSpacing.md,
    paddingVertical: responsiveSpacing.sm,
    borderRadius: responsiveBorderRadius.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bracketBtnFull: { alignSelf: 'stretch' },
  bracketBtnDisabled: { opacity: 0.5 },
  bracketLabel: { fontFamily: MONO, fontSize: responsiveFontSize.sm, fontWeight: '600', letterSpacing: 0.3 },
  gate: { fontFamily: MONO, fontSize: responsiveFontSize.xs, color: TERM.muted },

  // Threat monitor
  threatRow: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.md },
  threatValue: { fontFamily: MONO, fontSize: responsiveFontSize['4xl'], fontWeight: typography.weight.bold, fontVariant: ['tabular-nums'] },

  // Hex-dump block
  hexBlock: {
    backgroundColor: TERM.bgDeep,
    borderColor: TERM.borderDim,
    borderWidth: 1,
    borderRadius: responsiveBorderRadius.md,
    padding: responsiveSpacing.sm,
    gap: scale(3),
  },
  hexLine: { fontFamily: MONO, fontSize: responsiveFontSize.xs, lineHeight: scale(16), color: TERM.green },

  // Skills / stages / laundering
  stageWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: scale(6) },
  stageTok: { fontFamily: MONO, fontSize: responsiveFontSize.xs },
  launderRow: { gap: scale(2) },
});
