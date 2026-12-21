/**
 * HomeLeadCard - Home's zone 2, the lead (tasks/immersive/audit/S1.md §2,
 * Home target).
 *
 * The ONE `DepthCard level="e2"` on Home. `home.tsx` still decides WHAT leads
 * (lethal tip > prestige > tip > goals, unchanged); this card only decides how
 * it looks: a 56 pt studio-night object for the subject, a title, one line
 * and one primary Button that does what the old lead's action did. It sits
 * 24 pt up over the stage (the stage's contact-shadow gutter is there for it).
 *
 *   prestige  the gem in gold, lit. No gradient, no loops, no amber shadow:
 *             PrestigeButton's three loops and its "muddy orange bar" (S1 H2)
 *             are gone. The figure is `prestigeNetWorth`, the one the model
 *             gates on (LATE-1), never the raw net worth.
 *   tip       ContextualTip's ladder pick. A countdown (`LETHAL_TIPS`) is the
 *             `danger` card: full four-sided border (Hard Rule #7) and no
 *             dismiss, as the banner already had it. The button opens the same
 *             screen the banner's body opened (a parity test pins the routes).
 *   goals     GoalsCard's content, from GoalsCard's own pure `buildGoalRows`
 *             and the same `FirstSessionCoach` render-prop: the coach when it
 *             has a step, otherwise the top goal as title + fraction with its
 *             route as the button, and the next rows under it.
 *
 * Presentation only: every action is navigation or a callback the screen
 * already had.
 */
import React from 'react';
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, X } from 'lucide-react-native';
import DepthCard from '@/components/ui/DepthCard';
import Button from '@/components/ui/Button';
import HeroStage from '@/components/stage/HeroStage';
import { studioNightArt } from '@/components/stage/studioNightArt';
import FirstSessionCoach from '@/components/FirstSessionCoach';
import { type GoalsCardRow } from '@/components/GoalsCard';
import { useGoalRows } from '@/components/home/useGoalRows';
import { useGameSelector } from '@/contexts/game/useGameSelector';
import { accent, colors } from '@/lib/config/theme';
import { kicker, rhythm, tier2, tier3, tier4 } from '@/lib/config/hierarchy';
import {
  CHEAPEST_ROOM,
  cheapestRoomLine,
  LETHAL_TIPS,
  lethalVitalHeadline,
  type ContextualTipDetail,
  type ContextualTipType,
} from '@/lib/goals/vitalAlerts';
import { prestigeNetWorth } from '@/lib/prestige/prestigeNetWorth';
import { getPrestigeThreshold } from '@/lib/prestige/prestigeTypes';
import { netWorth } from '@/lib/progress/achievements';
import { computeHousingWellbeing } from '@/lib/realEstate/rentals';
import { formatMoney } from '@/utils/moneyFormatting';
import { MIN_TARGET } from '@/components/ui/primitiveFeedback';
import { responsiveSpacing, scale } from '@/utils/scaling';
import { PRESSED_OPACITY } from '@/lib/config/motion';

export type HomeLeadKind = 'prestige' | 'tip' | 'goals';

/** The lead's subject object, by name in `studioNightArt`. */
export type LeadArt =
  | 'briefcase'
  | 'keys'
  | 'gem'
  | 'pillBottle'
  | 'diploma'
  | 'coinStack'
  | 'wallet'
  | 'card'
  | 'phone'
  | 'headphones'
  | 'giftBox'
  | 'stroller'
  | 'crown'
  | 'safe'
  | 'hourglass'
  | 'frame';

/**
 * The object for each catalogue goal (`lib/goals/catalogue.ts`), by id: what
 * the goal is ABOUT, not where its button goes. Routing by destination drew
 * the house keys beside "Build a cash buffer", because that goal's button
 * opens the shop segment (owner screenshot 2026-12-20). A goal missing here
 * falls back to the title / route rules in `goalArt`.
 */
export const GOAL_ART: Readonly<Record<string, LeadArt>> = {
  now_get_hired: 'briefcase',
  now_bank_savings: 'wallet',
  now_recover_health: 'pillBottle',
  now_lift_happiness: 'headphones',
  now_clear_arrears: 'card',
  now_call_someone: 'phone',
  soon_promotion: 'briefcase',
  soon_get_qualified: 'diploma',
  soon_finish_studies: 'diploma',
  soon_first_property: 'keys',
  soon_start_business: 'briefcase',
  soon_find_partner: 'giftBox',
  soon_grow_portfolio: 'coinStack',
  soon_deepen_friendships: 'phone',
  dream_net_worth: 'coinStack',
  dream_property_empire: 'keys',
  dream_dynasty: 'crown',
  dream_financial_independence: 'coinStack',
  dream_family: 'stroller',
  dream_business_empire: 'safe',
  dream_legacy_contracts: 'hourglass',
  dream_life_quality: 'frame',
  dream_luxury_collection: 'gem',
};

const THUMB_WIDTH = scale(56);

export interface TipLead {
  title: string;
  line: string;
  cta: string;
  route: string;
  art: LeadArt;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const HEALTH_ROUTE = '/(tabs)/life?segment=health';
const SHOP_ROUTE = '/(tabs)/life?segment=shop';
const WORK_ROUTE = '/(tabs)/work';

/**
 * The lead card's words for a ContextualTip pick. Routes are ContextualTip's
 * own (pinned by `__tests__/home/homeLeadCard.render.test.tsx`), the lethal
 * line is the shared `lethalVitalHeadline`, the room is `CHEAPEST_ROOM`.
 */
export function tipLead(type: ContextualTipType, detail?: ContextualTipDetail): TipLead {
  const weeksLeft = detail?.weeksLeft ?? 1;
  switch (type) {
    // Same words as ContextualTip's lethal banner (PLAY-1): the countdown, the
    // free fix, and for a homeless life the room that stops the drain. The
    // lead card replaced that banner on Home, so dropping any of the three
    // here would bring back the week-15 Quick Play death (Stage 5 review B1).
    case 'zero_health':
      return {
        title: 'Health is at 0',
        line: `${lethalVitalHeadline('health', weeksLeft)} A walk in Life → Health is free; food in the Market helps too.${detail?.homeless ? ` ${cheapestRoomLine('health')}` : ''}`,
        cta: 'Recover in Health',
        route: HEALTH_ROUTE,
        art: 'pillBottle',
      };
    case 'zero_happiness':
      return {
        title: 'Happiness is at 0',
        line: `${lethalVitalHeadline('happiness', weeksLeft)} Meditation and a walk in Life → Health are free.${detail?.homeless ? ` ${cheapestRoomLine('happiness')}` : ''}`,
        cta: 'Recover in Health',
        route: HEALTH_ROUTE,
        art: 'pillBottle',
      };
    case 'no_home':
      return {
        title: 'Nowhere to live',
        line: `At this rate ${detail?.stat ?? 'happiness'} hits 0 in about ${plural(detail?.weeksToZero ?? 1, 'week')}. A ${CHEAPEST_ROOM.name} is $${CHEAPEST_ROOM.weeklyRent}/wk.`,
        cta: 'Find a room',
        route: SHOP_ROUTE,
        art: 'keys',
      };
    case 'low_health':
      return { title: 'Health is low', line: 'A walk in Life → Health is free; food in the Market helps too.', cta: 'Open Health', route: HEALTH_ROUTE, art: 'pillBottle' };
    case 'low_happiness':
      return { title: 'Happiness is low', line: 'Meditation and a walk in Life → Health are free.', cta: 'Open Health', route: HEALTH_ROUTE, art: 'pillBottle' };
    case 'low_energy':
      return { title: 'Low energy', line: 'Each week restores some; food in Life → Market restores it now.', cta: 'Open Market', route: SHOP_ROUTE, art: 'pillBottle' };
    case 'low_money':
      return { title: 'Running low on cash', line: 'Street jobs in the Work tab pay today.', cta: 'Find work', route: WORK_ROUTE, art: 'briefcase' };
    case 'promotion_ready':
    default:
      return { title: 'Promotion ready', line: 'Collect it in the Work tab.', cta: 'Open Work', route: WORK_ROUTE, art: 'briefcase' };
  }
}

/** The catalogue goal id a row carries (`catalogue:<id>`), if any. */
function catalogueGoalId(id: string | undefined): string | null {
  return id && id.startsWith('catalogue:') ? id.slice('catalogue:'.length) : null;
}

/**
 * The object for a goal row: the catalogue goal's own object (`GOAL_ART`),
 * else what its title is about, else where it points, else a briefcase.
 */
export function goalArt(row: (Pick<GoalsCardRow, 'route' | 'title'> & { id?: string }) | undefined | null): LeadArt {
  if (!row) return 'briefcase';
  const goalId = catalogueGoalId(row.id);
  if (goalId && Object.prototype.hasOwnProperty.call(GOAL_ART, goalId)) return GOAL_ART[goalId];
  if (/degree|study|enrol|school|educat|course|university|college/i.test(row.title)) return 'diploma';
  if (/cash|saving|buffer|bills?\b/i.test(row.title)) return 'wallet';
  const route = row.route ?? '';
  if (/room|home|rent|house|propert/i.test(row.title)) return 'keys';
  if (route.includes('segment=shop')) return 'wallet';
  if (route.includes('segment=health')) return 'pillBottle';
  return 'briefcase';
}

/** A route push the way every Home surface does it (a `ts` so a re-tap re-opens the segment). */
function withTs(route: string): string {
  return route.includes('segment=') ? `${route}${route.includes('?') ? '&' : '?'}ts=${Date.now()}` : route;
}

/**
 * A lit part keeps its own light colour; `hue` is the pool/ring (Stage 4 rule).
 * The gem's mask covers the whole stone, so tinting it with the prestige gold
 * painted a yellow pebble (Stage 5 screenshots): the stone lights in its own
 * brand blue and the gold lives in the ring under it.
 */
const PART_LIGHT = accent.brand;

function LeadObject({ art, hue, lit }: { art: LeadArt; hue?: string; lit?: boolean }) {
  const asset = studioNightArt[art];
  const masks = Object.entries(asset.masks as Record<string, ImageSourcePropType>).map(([part, source]) => ({
    part,
    source,
    active: !!lit,
    hue: PART_LIGHT,
  }));
  return (
    <View style={styles.thumb} testID={`home-lead-art-${art}`}>
      <HeroStage
        source={asset.base}
        masks={masks.length > 0 ? masks : undefined}
        size="thumb"
        glow="none"
        scrimEdges={false}
        hue={hue}
        active={!!lit}
      />
    </View>
  );
}

function LeadBody({ art, hue, lit, title, line, wrapLine = false, children }: {
  art: LeadArt;
  hue?: string;
  lit?: boolean;
  title: string;
  line?: string;
  /** A tip's line is its instruction: never clipped to two lines. */
  wrapLine?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <View style={styles.head}>
      <LeadObject art={art} hue={hue} lit={lit} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.4} accessibilityRole="header">
          {title}
        </Text>
        {!!line && (
          <Text style={styles.line} numberOfLines={wrapLine ? undefined : 2}>
            {line}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

export interface HomeLeadCardProps {
  lead: HomeLeadKind;
  tip?: ContextualTipType | null;
  tipDetail?: ContextualTipDetail;
  onDismissTip?: () => void;
  onPrestige: () => void;
  /** Goal rows with no destination open Home's "More" disclosure. */
  onShowGoalDetails: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * The Prestige lead's line. It measures `prestigeNetWorth`, which leaves out an
 * inherited family business, while the stage right above it shows the full
 * `netWorth()`. With a family business the two read "$62M" and "$12M net
 * worth" on one screen (HOME-12), so the line names what it counts and the bar
 * it is measured against. Exported for tests.
 */
export function prestigeLeadLine(worth: number, threshold: number, fullNetWorth: number): string {
  const counted = Math.round(fullNetWorth) > Math.round(worth)
    ? `${formatMoney(worth)} earned this life (family business not counted)`
    : `${formatMoney(worth)} net worth`;
  return `${counted}, of ${formatMoney(threshold)} needed. Begin a new life with your legacy.`;
}

function PrestigeLead({ onPrestige, style }: { onPrestige: () => void; style?: StyleProp<ViewStyle> }) {
  const worth = useGameSelector((s) => prestigeNetWorth(s));
  const threshold = useGameSelector((s) => getPrestigeThreshold(s.prestige?.prestigeLevel ?? 0));
  const fullNetWorth = useGameSelector((s) => netWorth(s));
  return (
    <DepthCard level="e2" style={[styles.card, style]} testID="home-lead-card">
      <LeadBody
        art="gem"
        hue={accent.gold}
        lit
        title="Prestige available"
        line={prestigeLeadLine(worth, threshold, fullNetWorth)}
      />
      <Button label="Prestige" onPress={onPrestige} fullWidth testID="home-lead-action" />
    </DepthCard>
  );
}

function TipLeadCard({ tip, tipDetail, onDismissTip, style }: {
  tip: ContextualTipType;
  tipDetail?: ContextualTipDetail;
  onDismissTip?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  const content = tipLead(tip, tipDetail);
  const lethal = LETHAL_TIPS.has(tip);
  return (
    <DepthCard
      level="e2"
      state={lethal ? 'danger' : undefined}
      style={[styles.card, style]}
      testID="home-lead-card"
    >
      <LeadBody art={content.art} title={content.title} line={content.line} wrapLine>
        {/* A countdown cannot be closed (PLAY-1); every other tip can. */}
        {!lethal && onDismissTip ? (
          <Pressable
            onPress={onDismissTip}
            style={({ pressed }) => [styles.dismiss, pressed && { opacity: PRESSED_OPACITY }]}
            accessibilityRole="button"
            accessibilityLabel="Dismiss tip"
          >
            <X size={scale(16)} color={colors.dark.textMuted} />
          </Pressable>
        ) : null}
      </LeadBody>
      <Button
        label={content.cta}
        onPress={() => router.push(withTs(content.route) as never)}
        emphasis={lethal ? 'destructive' : 'primary'}
        fullWidth
        accessibilityHint="Opens the screen this names"
        testID="home-lead-action"
      />
    </DepthCard>
  );
}

export function GoalLine({ row, onPress }: { row: GoalsCardRow; onPress?: () => void }) {
  const label = `${row.title}. ${row.fraction ?? ''}`;
  const body = (
    <>
      <View style={{ flex: 1 }}>
        <Text style={styles.nextTitle} numberOfLines={1}>{row.title}</Text>
        {!!row.fraction && <Text style={styles.nextFraction}>{row.fraction}</Text>}
      </View>
      {onPress ? <ChevronRight size={scale(15)} color={colors.dark.textMuted} /> : null}
    </>
  );
  if (!onPress) {
    return <View style={styles.nextRow} accessibilityRole="text" accessibilityLabel={label}>{body}</View>;
  }
  return (
    <Pressable style={({ pressed }) => [styles.nextRow, pressed && { opacity: PRESSED_OPACITY }]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </Pressable>
  );
}

/** GoalsCard's coach rule: under the coach, only personal and chapter goals, never the first-job step. */
export function coachGoalRows(rows: readonly GoalsCardRow[]): GoalsCardRow[] {
  return rows
    .filter((row) => (row.system === 'ambition' || row.system === 'chapter') && row.id !== 'chapter:ch1_get_job')
    .slice(0, 2);
}

/** The "Your goals" list under the coach, wherever the coach shows. */
export function CoachGoalList({ rows, pressFor }: { rows: readonly GoalsCardRow[]; pressFor: (row: GoalsCardRow) => () => void }) {
  if (rows.length === 0) return null;
  return (
    <View style={styles.next}>
      <Text style={styles.nextKicker}>Your goals</Text>
      {rows.map((row) => <GoalLine key={row.id} row={row} onPress={pressFor(row)} />)}
    </View>
  );
}

function GoalsLead({ onShowGoalDetails, style }: { onShowGoalDetails: () => void; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  // GoalsCard's own rows, re-rendering only when a row changes (HOME-16).
  const rows = useGoalRows();
  const homeless = useGameSelector((s) => (s ? computeHousingWellbeing(s).homeless : false));

  const pressFor = (row: GoalsCardRow): (() => void) =>
    row.route ? () => router.push(withTs(row.route!) as never) : onShowGoalDetails;

  return (
    <FirstSessionCoach
      embedded
      // The object art takes the coach badge's place beside the title, and
      // the coach's button runs the card's full width (it sat in a third).
      renderLeading={(step) => (
        <LeadObject
          art={homeless && (step === 'advance' || step === 'paid') ? 'keys' : step === 'paid' ? 'coinStack' : 'briefcase'}
        />
      )}
    >
      {(coach) => {
        if (coach) {
          // GoalsCard's coach rule: the coach owns the action; only personal
          // and chapter goals stay under it, never the first-job chapter step.
          const visibleRows = coachGoalRows(rows);
          return (
            <DepthCard level="e2" style={[styles.card, style]} testID="home-lead-card">
              {coach}
              <CoachGoalList rows={visibleRows} pressFor={pressFor} />
            </DepthCard>
          );
        }
        const [leadRow, ...nextRows] = rows.slice(0, 3);
        if (!leadRow) return null;
        return (
          <DepthCard level="e2" style={[styles.card, style]} testID="home-lead-card">
            <Text style={styles.kicker}>What matters now</Text>
            <LeadBody art={goalArt(leadRow)} title={leadRow.title} line={leadRow.fraction} />
            <Button
              label={leadRow.route ? 'Go' : 'See goals'}
              onPress={pressFor(leadRow)}
              fullWidth
              accessibilityLabel={leadRow.route ? `Go: ${leadRow.title}` : 'See all goals'}
              testID="home-lead-action"
            />
            {nextRows.length > 0 && (
              <View style={styles.next}>
                <Text style={styles.nextKicker}>Next</Text>
                {nextRows.map((row) => <GoalLine key={row.id} row={row} onPress={pressFor(row)} />)}
              </View>
            )}
          </DepthCard>
        );
      }}
    </FirstSessionCoach>
  );
}

function HomeLeadCard({ lead, tip, tipDetail, onDismissTip, onPrestige, onShowGoalDetails, style }: HomeLeadCardProps) {
  // No negative margin: the card used to ride 24 pt up over the stage, past
  // its 16 pt contact-shadow gutter, and hid the bottom of the scene and the
  // plinth (owner screenshot 2026-12-19, art reset phase 4). The scene now
  // sits fully above the card; Home spaces the two.
  const cardStyle = style;
  if (lead === 'prestige') return <PrestigeLead onPrestige={onPrestige} style={cardStyle} />;
  if (lead === 'tip' && tip) {
    return <TipLeadCard tip={tip} tipDetail={tipDetail} onDismissTip={onDismissTip} style={cardStyle} />;
  }
  if (lead === 'goals') return <GoalsLead onShowGoalDetails={onShowGoalDetails} style={cardStyle} />;
  return null;
}

const styles = StyleSheet.create({
  card: { gap: rhythm.tight },
  head: { flexDirection: 'row', alignItems: 'center', gap: responsiveSpacing.compact },
  thumb: { width: THUMB_WIDTH },
  text: { flex: 1 },
  kicker: { ...kicker, color: colors.dark.textMuted },
  title: { ...tier2, color: colors.dark.text },
  line: { ...tier4, color: colors.dark.textSecondary, marginTop: scale(2) },
  dismiss: { minWidth: MIN_TARGET, minHeight: MIN_TARGET, alignItems: 'center', justifyContent: 'center' },
  next: {
    gap: rhythm.tight,
    paddingTop: rhythm.tight,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.dark.border,
  },
  nextKicker: { ...kicker, color: colors.dark.textMuted },
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: scale(10), minHeight: MIN_TARGET },
  nextTitle: { ...tier3, color: colors.dark.textSecondary },
  nextFraction: { ...tier4, color: colors.dark.textMuted },
});

export default React.memo(HomeLeadCard);
