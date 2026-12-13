import { uiPalette, withAlpha, colors, radius } from '@/lib/config/theme';
/**
 * SparkPremiumUpsellModal - Spark Plus / Ultra, IN-GAME cash subscriptions.
 *
 * The player pays with the in-game money they earn from jobs - NOT a real App
 * Store IAP. Tapping a tier subscribes weekly: subscribeSparkPremium debits
 * `stats.money` immediately (canonical applyMoneyDelta, overdraft-reject) and the
 * fee auto-renews weekly on the game tick (applySubscriptionsForWeek), lapsing if
 * the player can't afford a renewal. When already subscribed the modal shows the
 * active tier and a Cancel control.
 */
import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Check, Crown, Zap, type LucideIcon } from 'lucide-react-native';
import BaseModal from '@/components/ui/BaseModal';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { useGame } from '@/contexts/GameContext';
import { useTheme } from '@/hooks/useTheme';

import { scale, fontScale, responsiveSpacing, touchTargets } from '@/utils/scaling';
import { formatMoney } from '@/utils/moneyFormatting';
import { subscribeSparkPremium, cancelSparkPremium, sparkPremiumEndsWeek } from '@/contexts/game/actions/SparkActions';
import { SPARK_TIER_PRICING } from '@/lib/dating/sparkLogic';
import { SPARK_COLORS } from '../styles/sparkTheme';
import { sparkHaptics } from '../utils/sparkHaptics';
import { gameAlert } from '@/utils/gameAlert';
import { PRESSED_OPACITY } from '@/lib/config/motion';

const PLUS_PERKS = [
  'Unlimited swipes',
  '5 super-likes per week',
  'Rewind your last swipe free',
  '1.5× boost multiplier',
];
const ULTRA_PERKS = [
  'Everything in Plus',
  'See who liked you',
  '10 super-likes per week',
  '2.5× boost multiplier',
  'Verified badge',
  'Travel mode',
];

interface SparkPremiumUpsellModalProps {
  visible: boolean;
  onDismiss: () => void;
}

export default function SparkPremiumUpsellModal({ visible, onDismiss }: SparkPremiumUpsellModalProps) {
  const { gameState, setGameState, saveGame } = useGame();
  const { theme } = useTheme();

  const premium = gameState.sparkApp?.premium;
  const activeTier = premium?.active === true ? premium.tier : null;
  const money = gameState.stats?.money ?? 0;
  // D15: a cancelled annual plan keeps its perks until the prepaid term ends.
  const endsWeek = sparkPremiumEndsWeek(premium);
  const weeksLeft = endsWeek !== null ? Math.max(0, endsWeek - (gameState.weeksLived ?? 0)) : 0;
  const isAnnualActive = premium?.active === true && premium.plan === 'annual'
    && typeof premium.paidThroughWeek === 'number' && premium.paidThroughWeek > (gameState.weeksLived ?? 0);

  // Billing cadence - annual is a prepaid 52-week block (~17% cheaper) that
  // subscribeSparkPremium fully supports; without this toggle it was
  // unreachable (the modal always passed 'weekly').
  const [plan, setPlan] = useState<'weekly' | 'annual'>('weekly');

  const handleSubscribe = useCallback(
    (tier: 'plus' | 'ultra') => {
      const result = subscribeSparkPremium(setGameState, gameState, tier, plan);
      if (result.success) {
        sparkHaptics.boost();
        saveGame();
        onDismiss();
      } else {
        gameAlert('Spark Premium', result.message);
      }
    },
    [setGameState, gameState, saveGame, onDismiss, plan],
  );

  const handleCancel = useCallback(() => {
    gameAlert(
      'Cancel Spark Premium?',
      isAnnualActive
        ? 'Your prepaid year keeps running - you keep your perks until it ends, and it will not renew.'
        : 'You will drop back to the free tier and lose your premium perks. You can resubscribe any time.',
      [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Cancel subscription',
          style: 'destructive',
          onPress: () => {
            cancelSparkPremium(setGameState);
            saveGame();
            onDismiss();
          },
        },
      ],
    );
  }, [setGameState, saveGame, onDismiss, isAnnualActive]);

  return (
    <BaseModal
      visible={visible}
      onClose={onDismiss}
      variant="bottom"
      title={activeTier ? `Spark ${activeTier === 'ultra' ? 'Ultra' : 'Plus'} active` : 'Upgrade Spark'}
      subtitle={
        activeTier
          ? endsWeek !== null
            ? 'Cancelled - not renewing.'
            : premium?.plan === 'annual'
              ? 'Prepaid from your in-game cash.'
              : 'Billed weekly from your in-game cash.'
          : 'Unlock unlimited swipes and see who likes you.'
      }
      footer={
        <View style={styles.footer}>
          {activeTier && endsWeek === null ? (
            <Pressable
              onPress={handleCancel}
              accessibilityRole="button"
              accessibilityLabel="Cancel Spark Premium subscription"
              style={({ pressed }) => [styles.cancelBtn, { borderColor: theme.border }, pressed && { opacity: PRESSED_OPACITY }]}
            >
              <Text style={[styles.cancelLabel, { color: theme.textSecondary }]}>Cancel subscription</Text>
            </Pressable>
          ) : null}
          <Text style={[styles.legal, { color: theme.textMuted }]}>
            {activeTier
              ? endsWeek !== null
                ? `Cancelled - your perks stay for ${weeksLeft} more week${weeksLeft === 1 ? '' : 's'}, then the plan ends without renewing. You can subscribe again after it ends.`
                : premium?.plan === 'annual'
                ? 'Prepaid for 52 weeks. After the term it renews weekly from your in-game cash; lapses if you run out of money.'
                : 'Auto-renews weekly until cancelled; lapses if you run out of money.'
              : plan === 'annual'
                ? `Prepaid 52 weeks from your in-game cash (${formatMoney(money)} available), then renews weekly. Save ~17% vs weekly.`
                : `Paid from your in-game cash (${formatMoney(money)} available). Auto-renews weekly until cancelled.`}
          </Text>
        </View>
      }
    >
      {/* Billing cadence - hidden while a plan is active (you can't switch
          cadence without cancelling first). */}
      {!activeTier ? (
        <SegmentedControl
          segments={[
            { key: 'weekly', label: 'Weekly' },
            { key: 'annual', label: 'Annual · Save 17%' },
          ]}
          value={plan}
          onChange={setPlan}
          activeColor={SPARK_COLORS.accent}
          style={styles.planToggle}
        />
      ) : null}

      <TierCard
        icon={Zap}
        tint={SPARK_COLORS.accent}
        name="Plus"
        price={plan === 'annual'
          ? `$${SPARK_TIER_PRICING.plus.annual.toLocaleString('en-US')}/yr`
          : `$${SPARK_TIER_PRICING.plus.weekly}/wk`}
        perks={PLUS_PERKS}
        onPress={() => handleSubscribe('plus')}
        theme={theme}
        active={activeTier === 'plus'}
        anyTierActive={activeTier !== null}
        affordable={money >= SPARK_TIER_PRICING.plus[plan]}
      />
      <TierCard
        icon={Crown}
        tint={SPARK_COLORS.tierUltra}
        name="Ultra"
        price={plan === 'annual'
          ? `$${SPARK_TIER_PRICING.ultra.annual.toLocaleString('en-US')}/yr`
          : `$${SPARK_TIER_PRICING.ultra.weekly}/wk`}
        perks={ULTRA_PERKS}
        onPress={() => handleSubscribe('ultra')}
        theme={theme}
        recommended
        active={activeTier === 'ultra'}
        anyTierActive={activeTier !== null}
        affordable={money >= SPARK_TIER_PRICING.ultra[plan]}
      />
    </BaseModal>
  );
}

interface TierCardProps {
  icon: LucideIcon;
  /** Identity fill for the hero band - rose for Plus, gold for Ultra. */
  tint: string;
  name: string;
  price: string;
  perks: readonly string[];
  onPress: () => void;
  theme: ReturnType<typeof useTheme>['theme'];
  recommended?: boolean;
  active: boolean;
  /** Any tier (this or the other) is currently active - blocks buying a second tier. */
  anyTierActive: boolean;
  affordable: boolean;
}

function TierCard({
  icon: Icon, tint, name, price, perks, onPress, theme, recommended, active, anyTierActive, affordable,
}: TierCardProps): React.ReactElement {
  // While ANY tier is active, no tier is buyable: the active one shows CURRENT
  // PLAN; the other is disabled (no silent full-price plan swap / double charge).
  const buyable = !anyTierActive && affordable;
  return (
    <Pressable
      onPress={buyable ? onPress : undefined}
      disabled={!buyable}
      accessibilityRole="button"
      accessibilityLabel={active ? `Spark ${name} is your current plan` : `Subscribe to Spark ${name}, ${price}`}
      style={({ pressed }) => [
        styles.tierCard,
        { borderColor: active ? SPARK_COLORS.success : theme.border, opacity: !buyable && !active ? 0.55 : pressed ? 0.92 : 1 },
      ]}
    >
      <View style={[styles.tierHero, { backgroundColor: tint }]}>
        <Icon size={scale(28)} color={uiPalette.white} strokeWidth={2.4} />
        <View style={styles.tierHeroText}>
          <Text style={styles.tierName}>Spark {name}</Text>
          <Text style={styles.tierPrice}>{price}</Text>
        </View>
        {active ? (
          <View style={styles.recBadge}>
            <Text style={styles.recBadgeText}>Current plan</Text>
          </View>
        ) : recommended ? (
          <View style={styles.recBadge}>
            <Text style={styles.recBadgeText}>Best value</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.perksList, { backgroundColor: theme.surfaceElevated }]}>
        {perks.map((p: string) => (
          <View key={p} style={styles.perkRow}>
            <Check size={fontScale(14)} color={SPARK_COLORS.success} strokeWidth={2.8} />
            <Text style={[styles.perkText, { color: theme.text }]}>{p}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: { gap: responsiveSpacing.xs },
  planToggle: {
    marginBottom: responsiveSpacing.md,
  },
  tierCard: {
    borderRadius: scale(16),
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    marginBottom: responsiveSpacing.md,
  },
  tierHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
    padding: responsiveSpacing.md,
    position: 'relative',
  },
  tierHeroText: { flex: 1 },
  tierName: {
    color: uiPalette.white,
    fontSize: fontScale(20),
    fontWeight: '600',
  },
  tierPrice: {
    color: withAlpha(uiPalette.white, 0.92),
    fontSize: fontScale(12),
    fontWeight: '500',
    marginTop: 2,
  },
  recBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: withAlpha(colors.palette.black, 0.3),
  },
  recBadgeText: {
    color: uiPalette.white,
    fontSize: fontScale(10),
    fontWeight: '600',
  },
  perksList: {
    padding: responsiveSpacing.md,
    gap: responsiveSpacing.xs,
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: responsiveSpacing.sm,
  },
  perkText: {
    fontSize: fontScale(13),
    fontWeight: '500',
    flex: 1,
  },
  cancelBtn: {
    minHeight: touchTargets.minimum,
    justifyContent: 'center',
    paddingVertical: responsiveSpacing.md,
    borderRadius: scale(14),
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    marginTop: responsiveSpacing.xs,
    marginBottom: responsiveSpacing.sm,
  },
  cancelLabel: {
    fontSize: fontScale(14),
    fontWeight: '600',
  },
  legal: {
    fontSize: fontScale(12),
    marginTop: responsiveSpacing.sm,
  },
});
