/**
 * Share your life: the living state of the share card (immersive Stage 8,
 * S2 M4), opened from Profile -> Your Story -> Share.
 *
 * The card is the same template the death screen exports
 * (`components/share/ShareCardFrame`): the player at their current age on the
 * plinth in front of their home with the lights on, then name, age, net worth
 * and three facts. It is drawn at the export's fixed size and scaled down to
 * fit narrow screens, so what the player sees is the shape a share would be.
 * Sharing posts the text summary (`buildShareLifeSummary`).
 *
 * Usage:
 * import ShareLifeCard from '@/components/ShareLifeCard';
 * <ShareLifeCard gameState={gameState} onClose={() => setVisible(false)} />
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, Share, Pressable, useWindowDimensions } from 'react-native';
import { Share2, X } from 'lucide-react-native';
import { GameState } from '@/contexts/game/types';
import { getThemeColors } from '@/lib/config/theme';
import { tier1Title, tier4 } from '@/lib/config/hierarchy';
import { netWorth as canonicalNetWorth } from '@/lib/progress/achievements';
import { paidWeeklyCareerSalary } from '@/lib/careers/weeklySalary';
import { getAge } from '@/lib/progress/lifeChapters';
import { formatMoney, formatMoneyCompact } from '@/utils/moneyFormatting';
import { scale, responsiveSpacing } from '@/utils/scaling';
import { logger } from '@/utils/logger';
import { shareUrlFor } from '@/lib/config/appConfig';
import { characterName as resolveCharacterName } from '@/utils/characterName';
import { hitSlopToMinTarget, CLOSE_BUTTON_A11Y } from '@/utils/touchTargets';
import Button, { BUTTON_SKINS } from '@/components/ui/Button';
import ShareCardFrame, {
  CARD_HEIGHT,
  CARD_WIDTH,
  livingLifeline,
  shareFigureOf,
  shareSceneOf,
  type ShareCardView,
  type ShareFactRow,
} from '@/components/share/ShareCardFrame';
import { PRESSED_OPACITY } from '@/lib/config/motion';

interface ShareLifeCardProps {
  gameState: GameState;
  onClose?: () => void;
}

/**
 * A plain line about the player's current life, for the shared text.
 */
function generateTagline(gameState: GameState): string {
  const { stats, family, generationNumber } = gameState;
  const netWorth = calculateNetWorth(gameState);

  // Get current career if any
  const workingCareer = gameState.careers.find(c => c.accepted);

  if (netWorth > 1000000) {
    return 'Living well';
  }

  if (family?.spouse) {
    // family.children can be undefined on old/partial saves (repairGameState does
    // not backfill `family`); guard it like buildShareLifeSummary does.
    const childCount = family.children?.length ?? 0;
    if (childCount > 0) {
      return `Building a family, ${pluralizeKids(childCount)} deep`;
    }
    return 'Married and doing well';
  }

  if (workingCareer && workingCareer.level >= 3) {
    return 'Climbing the career ladder';
  }

  if (stats?.happiness > 85) {
    return 'Happy with life';
  }

  if (generationNumber > 1) {
    return `Generation ${generationNumber}, carrying the family on`;
  }

  return 'Making a life';
}

/**
 * Total net worth - the CANONICAL figure (`lib/progress/achievements.netWorth`),
 * the same one prestige, the leaderboard, ambitions, bail cost and the stats
 * screen read. This card previously carried its own copy that summed only cash +
 * bank + real estate at PURCHASE price - no stocks, companies, vehicles, loans
 * or luxury - so a player's shareable card contradicted every other net-worth
 * surface in the game (2026-07-28 weekly audit: 5-way net-worth duplication).
 */
function calculateNetWorth(gameState: GameState): number {
  return canonicalNetWorth(gameState);
}

function pluralizeKids(count: number): string {
  return count === 1 ? '1 kid' : `${count} kids`;
}

function pluralizeChildren(count: number): string {
  return count === 1 ? '1 child' : `${count} children`;
}

/**
 * Money on the card goes through the shared formatter, so a negative net worth
 * reads "-$45k" rather than the old local copy's "$-45000".
 */
function formatCurrency(amount: number): string {
  return formatMoneyCompact(amount);
}

/**
 * The age the rest of the game shows. `GameStats` has no `age` field, so the
 * old `stats.age` read printed "Age Unknown" on every card.
 */
function formatAge(gameState: GameState): string {
  return `Age ${getAge(gameState)}`;
}

/**
 * The job title as the Work tab shows it (`levels[level].name`), not the
 * career id. The id gave "Fast_food" / "Corporate" and lost the level.
 */
function careerTitle(gameState: GameState): string {
  const careers = Array.isArray(gameState.careers) ? gameState.careers : [];
  const working = careers.find(c => c.accepted);
  if (!working) return 'Unemployed';
  const levels = Array.isArray(working.levels) ? working.levels : [];
  if (levels.length > 0) {
    const idx = Math.max(0, Math.min(working.level ?? 0, levels.length - 1));
    const name = levels[idx]?.name;
    if (name) return name;
  }
  return working.id
    .split('_')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Everything the card and the share sheet print, derived in one place. */
export function buildShareLifeSummary(gameState: GameState) {
  const characterName = resolveCharacterName(gameState) || gameState.userProfile?.displayName || 'Unknown';
  const age = formatAge(gameState);
  const careerName = careerTitle(gameState);
  // What the week actually pays, not the ladder's listed base - a share card
  // quoting a different salary than the work tab is the same conflicting-
  // numbers report, screenshotted and posted somewhere public.
  const salary = paidWeeklyCareerSalary(gameState).total;
  const netWorth = calculateNetWorth(gameState);
  const spouse = gameState.family?.spouse;
  const childrenCount = gameState.family?.children?.length || 0;
  const prestigeLevel = gameState.generationNumber || 1;
  const tagline = generateTagline(gameState);

  const lines = [
    'My DeepLife:',
    `${characterName} (${age})`,
    `${careerName} - ${formatCurrency(salary)}/week`,
    `Net worth: ${formatCurrency(netWorth)}`,
    spouse ? `Married to ${spouse.name}` : null,
    childrenCount > 0 ? pluralizeChildren(childrenCount) : null,
    `Generation ${prestigeLevel}`,
    tagline,
  ].filter((line): line is string => line !== null);

  const shareText = `${lines.join('\n')}

Live your own life in DeepLife Simulator:
${shareUrlFor('life_card')}

#DeepLifeSim`;

  return { characterName, age, careerName, salary, netWorth, spouse, childrenCount, prestigeLevel, tagline, shareText };
}

/** The living card's three facts: the job, what it pays, and who is home. */
export function livingFactRows(gameState: GameState): ShareFactRow[] {
  const { careerName, salary, spouse, childrenCount } = buildShareLifeSummary(gameState);
  const family = spouse
    ? childrenCount > 0
      ? `${spouse.name}, ${pluralizeChildren(childrenCount)}`
      : spouse.name
    : childrenCount > 0
      ? pluralizeChildren(childrenCount)
      : 'Single';
  return [
    { icon: 'career', label: 'Career', value: careerName },
    { icon: 'money', label: 'Pay', value: `${formatCurrency(salary)}/wk` },
    { icon: spouse ? 'family' : 'children', label: spouse ? 'Married to' : 'Family', value: family },
  ];
}

/** The living state of the share card, built from the save. */
export function livingCardView(gameState: GameState): ShareCardView {
  const { characterName, netWorth, prestigeLevel } = buildShareLifeSummary(gameState);
  const age = getAge(gameState);
  const lifeline = livingLifeline(age, gameState.date?.year);
  const figure = shareFigureOf(gameState);
  return {
    mode: 'living',
    name: characterName,
    lifeline: prestigeLevel > 1 ? `${lifeline} · Generation ${prestigeLevel}` : lifeline,
    netWorth: formatMoney(netWorth),
    facts: livingFactRows(gameState),
    sceneId: shareSceneOf(gameState),
    figure: { ...figure, seed: figure.seed || characterName, age },
  };
}

export default function ShareLifeCard({ gameState, onClose }: ShareLifeCardProps) {
  const [isSharing, setIsSharing] = useState(false);
  const { width } = useWindowDimensions();

  const isDarkMode = gameState.settings?.darkMode ?? true;
  const themeColors = getThemeColors(isDarkMode);

  const { characterName, shareText } = buildShareLifeSummary(gameState);
  const view = livingCardView(gameState);

  // The card is drawn at its export size and scaled to the screen, never up.
  const fit = Math.min(1, (width - responsiveSpacing.lg * 2) / CARD_WIDTH);

  const handleShare = async () => {
    try {
      setIsSharing(true);
      await Share.share({
        message: shareText,
        title: `${characterName}'s life in DeepLife Simulator`,
      });
    } catch (error) {
      logger.error('[ShareLifeCard] Share failed', error);
    } finally {
      setIsSharing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={[styles.title, { color: themeColors.text }]}>Share your life</Text>
          <Text style={[styles.subtitle, { color: themeColors.textSecondary }]}>
            A card of where your life stands this week.
          </Text>
        </View>
        {onClose ? (
          <Pressable
            style={({ pressed }) => [styles.closeButton, pressed && { opacity: PRESSED_OPACITY }]}
            onPress={onClose}
            hitSlop={hitSlopToMinTarget(scale(32))}
            {...CLOSE_BUTTON_A11Y}
          >
            <X size={scale(20)} color={themeColors.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.cardSlot, { width: CARD_WIDTH * fit, height: CARD_HEIGHT * fit }]}>
        <View
          style={[
            styles.cardScaled,
            {
              left: (CARD_WIDTH * fit - CARD_WIDTH) / 2,
              top: (CARD_HEIGHT * fit - CARD_HEIGHT) / 2,
              transform: [{ scale: fit }],
            },
          ]}
        >
          <ShareCardFrame view={view} testID="share-life-card" />
        </View>
      </View>

      <Button
        label="Share"
        onPress={handleShare}
        loading={isSharing}
        icon={<Share2 size={scale(16)} color={BUTTON_SKINS.primary.label} />}
        fullWidth
        size="lg"
        testID="share-life-card-share"
        style={styles.shareButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: responsiveSpacing.lg,
    paddingTop: responsiveSpacing.xl,
    paddingBottom: responsiveSpacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: responsiveSpacing.md,
    marginBottom: responsiveSpacing.lg,
  },
  headerText: { flex: 1 },
  title: { ...tier1Title },
  subtitle: { ...tier4, marginTop: responsiveSpacing.xs },
  closeButton: { padding: responsiveSpacing.xs },
  cardSlot: { alignSelf: 'center' },
  cardScaled: { position: 'absolute', width: CARD_WIDTH, height: CARD_HEIGHT },
  shareButton: { marginTop: responsiveSpacing.xl },
});
